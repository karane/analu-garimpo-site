// Backup local do banco libsql/SQLite: cópia consistente (VACUUM INTO), verificação de integridade,
// manifesto com SHA-256 e contagens, retenção limitada, log de sucesso/falha. Sem custo, sem serviço externo.
// ATENÇÃO: backup no mesmo computador NÃO protege contra perda física, roubo, ransomware ou falha do disco.
// Copie periodicamente a pasta de backups para um pen drive/HD externo guardado separadamente.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, appendFileSync, statSync, copyFileSync, chmodSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve, basename } from "node:path";
const require = createRequire(import.meta.url);
const { createClient } = require("@libsql/client");

const PATTERN = /^garimpo-\d{8}-\d{6}(-\d+)?\.db$/;
const sha256 = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
const stamp = () => new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14).replace(/^(\d{8})(\d{6})$/, "$1-$2");
const q = (p) => p.replace(/'/g, "''");

export function config(env = process.env) {
  const url = env.TURSO_DATABASE_URL || "file:garimpo.db";
  if (!url.startsWith("file:")) throw new Error("backup local só funciona com banco em arquivo (file:). Para banco remoto use o mecanismo do provedor.");
  return { dbFile: resolve(url.slice(5)), assetsDir: resolve(env.BRAND_ASSET_DIR || "brand-assets"), inboxDir: resolve(env.AGENT_INBOX_DIR || "agent-inbox"), studioDir: resolve(env.STUDIO_DIR || "studio-out"), mediaDir: resolve(env.MEDIA_DIR || "media-store"), dir: resolve(env.BACKUP_DIR || "backups"), keep: Math.max(1, Math.min(365, parseInt(env.BACKUP_KEEP || "14", 10) || 14)) };
}

function protectDir(dir) {
  try {
    if (process.platform === "win32") execFileSync("icacls", [dir, "/inheritance:r", "/grant:r", `${process.env.USERNAME}:(OI)(CI)F`], { stdio: "ignore" });
    else chmodSync(dir, 0o700);
  } catch { /* melhor esforço: o aviso fica na documentação */ }
}

async function tableCounts(file) {
  const db = createClient({ url: "file:" + file });
  try {
    const integrity = (await db.execute("PRAGMA integrity_check")).rows[0];
    const ok = Object.values(integrity)[0] === "ok";
    const names = (await db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")).rows.map((r) => r.name);
    const counts = {};
    for (const n of names) counts[n] = Number((await db.execute(`SELECT COUNT(*) c FROM "${n.replace(/"/g, '""')}"`)).rows[0].c);
    return { ok, counts };
  } finally { db.close(); }
}

// Grupos de arquivos que o banco referencia. Todos têm nome = SHA-256 do conteúdo (imutáveis) e são gravados ANTES do registro,
// então as referências lidas da CÓPIA do banco já existiam em disco. Itens e versões antigas contam.
const GROUPS = {
  assets: { suffix: ".assets", dirKey: "assetsDir", label: "Brand DNA", re: /^[a-f0-9]{64}\.(png|jpg|webp|pdf)$/,
    async refs(db) { const n = new Set(); if (!(await has(db, "brand_items"))) return n;
      for (const r of (await db.execute("SELECT asset_file FROM brand_items WHERE asset_file IS NOT NULL")).rows) n.add(r.asset_file);
      for (const r of (await db.execute("SELECT snapshot FROM brand_versions")).rows) { try { const a = JSON.parse(r.snapshot).asset_file; if (a) n.add(a); } catch {} } return n; } },
  inbox: { suffix: ".inbox", dirKey: "inboxDir", label: "entregas dos agentes", re: /^[a-f0-9]{64}\.(png|jpg|webp|pdf)$/,
    async refs(db) { const n = new Set(); if (!(await has(db, "agent_deliveries"))) return n;
      for (const r of (await db.execute("SELECT file FROM agent_deliveries WHERE file IS NOT NULL AND status IN ('aguardando_revisao','aprovada')")).rows) n.add(r.file); return n; } },
  studio: { suffix: ".studio", dirKey: "studioDir", label: "Creative Studio", re: /^[a-f0-9]{64}\.(png|webp)$/,
    async refs(db) { const n = new Set(); if (!(await has(db, "studio_versions"))) return n;
      for (const r of (await db.execute("SELECT files FROM studio_versions")).rows) { try { for (const x of JSON.parse(r.files)) { if (x.file) n.add(x.file); if (x.thumb) n.add(x.thumb); } } catch {} } return n; } },
};
GROUPS.media = { suffix: ".media", dirKey: "mediaDir", label: "fotos e vídeos das ofertas", re: /^[a-f0-9]{64}\.(mp4|jpg|png|webp)$/,
  async refs(db) { const n = new Set(); if (!(await has(db, "products"))) return n;
    let rows = []; try { rows = (await db.execute("SELECT image_url, video_url FROM products")).rows; } catch { return n; } // banco antigo, sem as colunas
    for (const r of rows) for (const u of [r.image_url, r.video_url]) { const m = String(u || "").match(/^\/midia\/([a-f0-9]{64}\.[a-z0-9]+)$/); if (m) n.add(m[1]); } return n; } };
const has = async (db, t) => (await db.execute({ sql: "SELECT name FROM sqlite_master WHERE name=?", args: [t] })).rows.length > 0;
async function referenced(dbCopy, g) { const db = createClient({ url: "file:" + dbCopy }); try { return await GROUPS[g].refs(db); } finally { db.close(); } }
const groupDirOf = (dbBackup, g) => dbBackup.replace(/\.db$/, GROUPS[g].suffix);
const assetsDirOf = (dbBackup) => groupDirOf(dbBackup, "assets");

function log(dir, line) { appendFileSync(join(dir, "backup.log"), `${new Date().toISOString()} ${line}\n`); }
function status(dir, s) { writeFileSync(join(dir, "status.json"), JSON.stringify(s, null, 2)); }

export async function runBackup(cfg = config()) {
  mkdirSync(cfg.dir, { recursive: true }); protectDir(cfg.dir);
  const prev = existsSync(join(cfg.dir, "status.json")) ? JSON.parse(readFileSync(join(cfg.dir, "status.json"), "utf8")) : {};
  const attempt = new Date().toISOString();
  try {
    if (!existsSync(cfg.dbFile)) throw new Error("banco de origem não encontrado");
    let name = `garimpo-${stamp()}.db`, dest = join(cfg.dir, name);
    // dois backups no mesmo segundo (ex.: testes): espera o próximo segundo em vez de colidir no nome do arquivo;
    // depois de algumas tentativas (ex.: relógio do sistema voltou no tempo), usa um sufixo em vez de esperar pra sempre
    for (let i = 0; existsSync(dest) && i < 10; i++) {
      await new Promise((r) => setTimeout(r, 200));
      name = `garimpo-${stamp()}.db`; dest = join(cfg.dir, name);
    }
    for (let i = 1; existsSync(dest); i++) { name = `garimpo-${stamp()}-${i}.db`; dest = join(cfg.dir, name); }
    const src = createClient({ url: "file:" + cfg.dbFile });
    try { await src.execute(`VACUUM INTO '${q(dest)}'`); } finally { src.close(); }
    const v = await tableCounts(dest);
    if (!v.ok) { rmSync(dest, { force: true }); throw new Error("verificação de integridade FALHOU na cópia (descartada)"); }
    // arquivos referenciados pela cópia (Brand DNA, entregas dos agentes, Creative Studio)
    const groups = {};
    for (const g of Object.keys(GROUPS)) {
      groups[g] = { files: {}, missing: [] };
      const srcDir = cfg[GROUPS[g].dirKey]; if (!srcDir) continue;
      const gd = groupDirOf(dest, g);
      for (const n of await referenced(dest, g)) {
        const src = join(srcDir, n);
        if (!GROUPS[g].re.test(n) || !existsSync(src)) { groups[g].missing.push(n); continue; }
        const h = sha256(src);
        if (h !== n.split(".")[0]) { groups[g].missing.push(n + " (conteúdo não confere com o hash)"); continue; }
        mkdirSync(gd, { recursive: true }); copyFileSync(src, join(gd, n)); groups[g].files[n] = h;
      }
    }
    const assets = groups.assets, missingAll = Object.entries(groups).flatMap(([g, v]) => v.missing.map((m) => `${GROUPS[g].label}: ${m}`));
    const manifest = { file: name, bytes: statSync(dest).size, sha256: sha256(dest), createdAt: attempt, tables: v.counts, assets: groups.assets, inbox: groups.inbox, studio: groups.studio, media: groups.media };
    writeFileSync(dest + ".json", JSON.stringify(manifest, null, 2));
    // retenção: só depois de ter uma cópia nova VERIFICADA
    const all = readdirSync(cfg.dir).filter((f) => PATTERN.test(f)).sort();
    const rm = { force: true, maxRetries: 8, retryDelay: 250 };
    for (const old of all.slice(0, Math.max(0, all.length - cfg.keep))) {
      try { rmSync(join(cfg.dir, old), rm); rmSync(join(cfg.dir, old + ".json"), rm); for (const g of Object.keys(GROUPS)) rmSync(groupDirOf(join(cfg.dir, old), g), { ...rm, recursive: true }); }
      catch (e) { log(cfg.dir, `AVISO retenção: não removeu ${old} (${e.code})`); } // o backup novo continua válido
    }
    if (missingAll.length) {
      // o banco foi copiado, mas há registro apontando para arquivo ausente/alterado: NÃO declarar sucesso
      const msg = `inconsistência: ${missingAll.length} arquivo(s) ausente(s)/alterado(s): ${missingAll.slice(0, 3).join(", ")}`;
      log(cfg.dir, `FALHA ${msg}`);
      status(cfg.dir, { ok: false, lastOk: prev.lastOk || null, lastAttempt: attempt, file: name, message: "Último backup INCONSISTENTE: " + msg });
      return { ok: false, error: msg, name, manifest };
    }
    log(cfg.dir, `OK ${name} ${manifest.bytes}B sha256=${manifest.sha256.slice(0, 12)}… tabelas=${Object.keys(v.counts).length} arquivos=${Object.values(groups).reduce((n, g) => n + Object.keys(g.files).length, 0)}`);
    status(cfg.dir, { ok: true, lastOk: attempt, lastAttempt: attempt, file: name, message: "Último backup verificado com sucesso." });
    return { ok: true, name, manifest };
  } catch (e) {
    log(cfg.dir, `FALHA ${e.message}`);
    status(cfg.dir, { ok: false, lastOk: prev.lastOk || null, lastAttempt: attempt, message: "Último backup FALHOU: " + e.message });
    return { ok: false, error: e.message };
  }
}

/** Verifica arquivo de backup: hash do manifesto, integridade e contagens. */
export async function verifyBackup(file) {
  const man = JSON.parse(readFileSync(file + ".json", "utf8"));
  if (sha256(file) !== man.sha256) return { ok: false, reason: "hash diferente do manifesto (arquivo alterado ou corrompido)" };
  const v = await tableCounts(file);
  if (!v.ok) return { ok: false, reason: "integrity_check falhou" };
  for (const [t, n] of Object.entries(man.tables)) if (v.counts[t] !== n) return { ok: false, reason: `contagem divergente em ${t}` };
  let total = 0;
  for (const g of Object.keys(GROUPS)) {
    const mg = man[g]; if (!mg) continue;
    const gd = groupDirOf(file, g);
    for (const [n, h] of Object.entries(mg.files || {})) {
      const p = join(gd, n);
      if (!GROUPS[g].re.test(n) || !existsSync(p)) return { ok: false, reason: `arquivo (${GROUPS[g].label}) ausente no backup: ${n}` };
      if (sha256(p) !== h || h !== n.split(".")[0]) return { ok: false, reason: `arquivo (${GROUPS[g].label}) alterado: ${n}` };
      total++;
    }
    // todo arquivo citado pelo banco restaurado precisa estar no backup
    for (const n of await referenced(file, g)) if (!mg.files[n]) return { ok: false, reason: `registro do banco cita arquivo (${GROUPS[g].label}) fora do backup: ${n}` };
  }
  if (man.assets || man.inbox || man.studio || man.media) return { ok: true, tables: v.counts, assets: Object.keys(man.assets?.files || {}).length, files: total };
  return { ok: true, tables: v.counts };
}

/** Teste real de restauração em pasta isolada (não toca no banco em uso). */
export async function restoreTest(file, tmpRoot) {
  const dir = join(tmpRoot, "restore-" + Date.now()); mkdirSync(dir, { recursive: true });
  try {
    const copy = join(dir, basename(file)); copyFileSync(file, copy); copyFileSync(file + ".json", copy + ".json");
    for (const g of Object.keys(GROUPS)) { const ad = groupDirOf(file, g); if (existsSync(ad)) { mkdirSync(groupDirOf(copy, g), { recursive: true }); for (const n of readdirSync(ad)) copyFileSync(join(ad, n), join(groupDirOf(copy, g), n)); } }
    const r = await verifyBackup(copy);
    if (r.ok) { const db = createClient({ url: "file:" + copy }); try { await db.execute("SELECT COUNT(*) FROM products"); } finally { db.close(); } }
    return r;
  } finally { await new Promise((r) => setTimeout(r, 300)); try { rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch { /* sobra só uma cópia temporária; o sistema limpa a pasta temp */ } }
}

/** Restauração manual: nunca sobrescreve; grava em novo caminho informado. */
/** dests: pasta de destino por grupo ({ assets, inbox, studio, media }); string = só assets (compatível). */
export async function restoreTo(file, dest, dests = {}) {
  if (typeof dests === "string") dests = { assets: dests };
  if (existsSync(dest)) throw new Error("destino já existe: não sobrescrevo. Renomeie o banco atual antes.");
  const r = await verifyBackup(file); if (!r.ok) throw new Error("backup inválido: " + r.reason);
  for (const g of Object.keys(GROUPS)) {
    const ad = groupDirOf(file, g); if (!existsSync(ad)) continue;
    const dd = dests[g]; if (!dd) throw new Error(`este backup tem arquivos de ${GROUPS[g].label}: informe a pasta de destino (${g}) — arquivos do Brand DNA`);
    mkdirSync(dd, { recursive: true });
    for (const n of readdirSync(ad)) { const d = join(dd, n); if (existsSync(d) && sha256(d) !== sha256(join(ad, n))) throw new Error("arquivo já existe com conteúdo diferente: " + n); }
    for (const n of readdirSync(ad)) copyFileSync(join(ad, n), join(dd, n));
  }
  copyFileSync(file, dest); return r;
}
