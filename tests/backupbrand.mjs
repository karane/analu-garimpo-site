// Backup + restauração COMPLETA do Brand DNA (banco, versões, aprovações e arquivos). Tudo isolado.
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bkbrand-"));
const dbf = path.join(root, "t.db").replace(/\\/g, "/");
process.env.TURSO_DATABASE_URL = "file:" + dbf;
process.env.BRAND_ASSET_DIR = path.join(root, "assets");
const { query, getDb } = await import("@/lib/db");
const B = await import("@/lib/brand");
const L = await import("../scripts/backup-lib.mjs");
const { createClient } = await import("@libsql/client");
let ok = 0, bad = 0;
const t = (n, c) => { if (c) ok++; else { bad++; console.log("FAIL", n); } };
await getDb();
const png = (n) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("conteudo-" + n)]);
const id1 = await B.createItem({ kind: "logotipo", title: "Logo v1", file: png(1), source: "fict" }, "Luiza");
await B.editItem(id1, { body: "v2", file: png(2) }, "Luiza");   // versão antiga cita outro arquivo
await B.approveItem(id1, "Luiza", { level: "obrigatoria" });
await B.createItem({ kind: "ref_externa", title: "Ref", url: "https://exemplo.test/x" }, "agente:pesquisa");
// entregas dos agentes e Creative Studio entram no mesmo backup
const crypto = await import("node:crypto");
const inboxDir = path.join(root, "inbox"), studioDir = path.join(root, "studio"); fs.mkdirSync(inboxDir); fs.mkdirSync(studioDir);
const put = (dir, ext, buf) => { const n = crypto.createHash("sha256").update(buf).digest("hex") + "." + ext; fs.writeFileSync(path.join(dir, n), buf); return n; };
const fIn = put(inboxDir, "png", png("entrega-aprovada")), fRej = put(inboxDir, "png", png("entrega-rejeitada")), fSt = put(studioDir, "png", png("arte")), fStT = put(studioDir, "webp", Buffer.from("RIFFxxxxWEBPthumb"));
await query("SELECT 1");
const { run } = await import("@/lib/db");
await run("INSERT INTO agent_deliveries (service_id,idem,request_hash,store,tipo,titulo,mime,bytes,sha256,file,status,received_at) VALUES ('svc-x','i1','h','shopee','teste_infra','ok','image/png',10,?,?,'aprovada',datetime('now','-90 days'))", [fIn.split(".")[0], fIn]);
await run("INSERT INTO agent_deliveries (service_id,idem,request_hash,store,tipo,titulo,mime,bytes,sha256,file,status,received_at) VALUES ('svc-x','i2','h','shopee','teste_infra','rej','image/png',10,?,?,'rejeitada',datetime('now','-90 days'))", [fRej.split(".")[0], fRej]);
await run("INSERT INTO studio_pieces (kind,product_id,title,created_by) VALUES ('story',1,'p','t')");
await run("INSERT INTO studio_versions (piece_id,version,layout,hook_style,spec,files,link_url,compliance,brand_snapshot,created_by) VALUES (1,1,'editorial','achado','{}',?,'https://x','{}','[]','t')", [JSON.stringify([{ name: "story.png", file: fSt, thumb: fStT }])]);
const cfg = { ...L.config(process.env), inboxDir, studioDir, dir: path.join(root, "bk"), keep: 3 };
const r = await L.runBackup(cfg);
t("backup com arquivos do Brand DNA tem sucesso", r.ok);
t("manifesto lista os 2 arquivos do Brand DNA (atual e de versão anterior)", Object.keys(r.manifest.assets.files).length === 2);
t("manifesto inclui entrega aprovada (NÃO a rejeitada) e arte do estúdio (arquivo + miniatura)", Object.keys(r.manifest.inbox.files).join() === fIn && Object.keys(r.manifest.studio.files).length === 2);
t("verificação do backup inclui os arquivos", (await L.verifyBackup(path.join(cfg.dir, r.name))).assets === 2);
const before = {
  items: (await query("SELECT * FROM brand_items ORDER BY id")), versions: (await query("SELECT * FROM brand_versions ORDER BY id")),
};
// desastre: apaga arquivos e troca banco
const assetFiles = fs.readdirSync(process.env.BRAND_ASSET_DIR);
for (const f of assetFiles) fs.rmSync(path.join(process.env.BRAND_ASSET_DIR, f));
const rt = await L.restoreTest(path.join(cfg.dir, r.name), root);
t("teste de restauração isolada passa com arquivos", rt.ok && rt.assets === 2);
const destDb = path.join(root, "restaurado.db"), destAssets = path.join(root, "assets-restaurado");
const destInbox = path.join(root, "inbox-rest"), destStudio = path.join(root, "studio-rest");
await L.restoreTo(path.join(cfg.dir, r.name), destDb, { assets: destAssets, inbox: destInbox, studio: destStudio });
const rdb = createClient({ url: "file:" + destDb.replace(/\\/g, "/") });
const items = (await rdb.execute("SELECT * FROM brand_items ORDER BY id")).rows, vers = (await rdb.execute("SELECT * FROM brand_versions ORDER BY id")).rows;
t("itens restaurados idênticos (status, nível, aprovador, data)", items.length === before.items.length && items.every((x, i) => ["id", "title", "status", "rule_level", "approved_by", "approved_at", "version", "asset_file", "asset_sha256", "created_by"].every((k) => x[k] === before.items[i][k])));
t("histórico de versões restaurado idêntico", vers.length === before.versions.length && vers.every((x, i) => x.snapshot === before.versions[i].snapshot && x.actor === before.versions[i].actor));
t("todo arquivo citado (atual e versões antigas) restaurado e íntegro", [...new Set([...items.map((x) => x.asset_file), ...vers.map((v) => JSON.parse(v.snapshot).asset_file)].filter(Boolean))].every((n) => fs.existsSync(path.join(destAssets, n))));
t("histórico restaurado segue imutável", await rdb.execute("UPDATE brand_versions SET actor='x'").then(() => false, () => true));
t("arquivos das entregas e do estúdio restaurados", fs.existsSync(path.join(destInbox, fIn)) && fs.existsSync(path.join(destStudio, fSt)) && fs.existsSync(path.join(destStudio, fStT)));
rdb.close();
t("restauração não sobrescreve banco existente", await L.restoreTo(path.join(cfg.dir, r.name), destDb, destAssets).then(() => false, () => true));
t("restauração de backup com arquivos exige pasta de destino", await L.restoreTo(path.join(cfg.dir, r.name), path.join(root, "outro.db")).then(() => false, (e) => /Brand DNA/.test(e.message)));
// adulteração de arquivo dentro do backup
const adir = path.join(cfg.dir, r.name.replace(/\.db$/, ".assets")); const victim = fs.readdirSync(adir)[0];
const keep = fs.readFileSync(path.join(adir, victim)); fs.writeFileSync(path.join(adir, victim), Buffer.concat([keep, Buffer.from("x")]));
t("arquivo adulterado no backup é detectado", !(await L.verifyBackup(path.join(cfg.dir, r.name))).ok);
fs.writeFileSync(path.join(adir, victim), keep);
fs.rmSync(path.join(adir, victim));
t("arquivo ausente no backup é detectado", !(await L.verifyBackup(path.join(cfg.dir, r.name))).ok);
// inconsistência na origem: registro cita arquivo que não existe mais
const r2 = await L.runBackup(cfg);
t("backup com arquivo ausente na origem NÃO é declarado sucesso", !r2.ok && /inconsistência/.test(r2.error));
t("status registra a inconsistência", JSON.parse(fs.readFileSync(path.join(cfg.dir, "status.json"), "utf8")).ok === false);
// pasta de arquivos vazia, sem Brand DNA: backup normal
// retenção: apagar rejeitadas antigas (e só elas)
const { purgeInbox } = await import("../scripts/inbox-lib.mjs");
fs.writeFileSync(path.join(inboxDir, "f".repeat(64) + ".png"), png("orfao")); fs.utimesSync(path.join(inboxDir, "f".repeat(64) + ".png"), new Date(Date.now() - 3 * 86400000), new Date(Date.now() - 3 * 86400000));
const pr = await purgeInbox({ dbFile: dbf.replace("file:", ""), inboxDir, days: 30 });
t("retenção: arquivo de entrega rejeitada antiga é apagado; aprovada permanece", !fs.existsSync(path.join(inboxDir, fRej)) && fs.existsSync(path.join(inboxDir, fIn)) && pr.deleted.includes(fRej));
t("retenção: arquivo órfão antigo removido", pr.orphans.length === 1);
t("retenção: registro da entrega rejeitada permanece (auditoria) sem arquivo", (await query("SELECT file,status FROM agent_deliveries WHERE idem='i2'"))[0].file === null);
// criptografia
const C = await import("../scripts/backup-crypto.mjs");
const secret = Buffer.from("conteúdo de teste do backup");
const enc = C.encryptBuffer(secret, "frase-de-teste-longa-123");
t("cifra: roundtrip com a senha certa", C.decryptBuffer(enc, "frase-de-teste-longa-123").equals(secret) && !enc.includes(Buffer.from("conteúdo")));
t("cifra: senha errada falha", (() => { try { C.decryptBuffer(enc, "outra-frase-de-teste-456"); return false; } catch (e) { return /senha incorreta/.test(e.message); } })());
const tam = Buffer.from(enc); tam[tam.length - 3] ^= 1;
t("cifra: arquivo adulterado falha", (() => { try { C.decryptBuffer(tam, "frase-de-teste-longa-123"); return false; } catch { return true; } })());
t("cifra: senha curta recusada", (() => { try { C.encryptBuffer(secret, "curta"); return false; } catch { return true; } })());
t("cifra: duas cifras do mesmo texto diferem (sal/iv aleatórios)", !C.encryptBuffer(secret, "frase-de-teste-longa-123").equals(C.encryptBuffer(secret, "frase-de-teste-longa-123")));
// fotos e vídeos das ofertas (media-store) entram no backup, com hash e restauração
{
  const mediaDir = path.join(root, "media"); fs.mkdirSync(mediaDir);
  const vid = Buffer.from("video-ficticio-de-teste"), img = Buffer.from("foto-ficticia-de-teste");
  const kV = crypto.createHash("sha256").update(vid).digest("hex") + ".mp4", kI = crypto.createHash("sha256").update(img).digest("hex") + ".jpg";
  fs.writeFileSync(path.join(mediaDir, kV), vid); fs.writeFileSync(path.join(mediaDir, kI), img);
  await run("INSERT INTO products (title,store,affiliate_url,image_url,video_url) VALUES ('p-midia','shopee','https://s.shopee.com.br/x',?,?)", ["/midia/" + kI, "/midia/" + kV]);
  const cfg2 = { ...cfg, assetsDir: destAssets, mediaDir, dir: path.join(root, "bk2"), keep: 3 };
  const r2 = await L.runBackup(cfg2);
  t("media: backup ok e manifesto lista foto e vídeo", r2.ok && Object.keys(r2.manifest.media.files).sort().join() === [kI, kV].sort().join());
  t("media: verificação confere hash", (await L.verifyBackup(path.join(cfg2.dir, r2.name))).ok);
  fs.appendFileSync(path.join(cfg2.dir, r2.name.replace(/\.db$/, ".media"), kV), "adulterado");
  t("media: arquivo adulterado no backup é detectado", !(await L.verifyBackup(path.join(cfg2.dir, r2.name))).ok);
  fs.writeFileSync(path.join(cfg2.dir, r2.name.replace(/\.db$/, ".media"), kV), vid);
  const dm = path.join(root, "media-rest");
  await L.restoreTo(path.join(cfg2.dir, r2.name), path.join(root, "rest2.db"), { assets: path.join(root, "a2"), inbox: path.join(root, "i2"), studio: path.join(root, "s2"), media: dm });
  t("media: restauração devolve os arquivos", fs.readFileSync(path.join(dm, kV)).equals(vid) && fs.readFileSync(path.join(dm, kI)).equals(img));
  await run("DELETE FROM products WHERE title='p-midia'");
}
console.log(`backupbrand: ${ok}/${ok + bad}`);
setTimeout(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch {} process.exit(bad ? 1 : 0); }, 300);
