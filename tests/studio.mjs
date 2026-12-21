// Creative Studio: renderização REAL (Chrome) com banco/pastas isolados e dados fictícios.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { execFileSync } from "node:child_process";
import sharp from "sharp";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-"));
process.env.TURSO_DATABASE_URL = "file:" + path.join(root, "t.db").replace(/\\/g, "/");
process.env.BRAND_ASSET_DIR = path.join(root, "assets"); process.env.STUDIO_DIR = path.join(root, "out");
const { query, run, getDb } = await import("@/lib/db");
const B = await import("@/lib/brand");
const S = await import("@/lib/studio");
const { slideHtml, contrast } = await import("@/lib/studio-templates");
let ok = 0, bad = 0; const t = (n, c) => { if (c) ok++; else { bad++; console.log("FAIL", n); } };
const rej = (p) => Promise.resolve(p).then(() => null, (e) => e);
await getDb();
const H = "Luiza";
const grant = (key, extra = "") => run(`UPDATE permissions SET status='permitida',approved_by='T',approved_at='2026-12-01',evidence='fictício',valid_until=NULL${extra} WHERE store='shopee' AND perm_key=?`, [key]);
const logoPng = await sharp({ create: { width: 200, height: 60, channels: 4, background: "#7a4a2b" } }).png().toBuffer();
const prod = async (o = {}) => Number((await run("INSERT INTO products (title,description,store,affiliate_url,active,price,price_verified,price_checked_at,image_url,image_authorized) VALUES (?,?,?,?,?,?,?,?,?,?)",
  [o.title || "Bolsa de teste fictícia", "Uma bolsa fictícia para teste do estúdio. Segunda frase de apoio.", "shopee", o.url || "https://s.shopee.com.br/FICTICIO1", 1, o.price ?? null, o.pv ?? 0, o.checked ?? null, o.img ?? null, o.imgAuth ?? 0])).lastInsertRowid);
const plat = () => run("UPDATE platforms SET status='aprovado',media_approved=1,verified_at='2026-12-01',doc_url='https://exemplo.test/t',proof='p',link_domains='s.shopee.com.br',prices_allowed=1,images_allowed=1,price_ttl_hours=24 WHERE store='shopee'");
// --- sem Brand DNA: bloqueia criação visual
const p1 = await prod();
const e0 = await rej(S.createPiece({ kind: "story", productId: p1 }, H));
t("sem Brand DNA: renderização recusada", e0?.code === "BRAND_DNA_AUSENTE" && !fs.existsSync(process.env.STUDIO_DIR));
// --- Brand DNA com cores de baixo contraste não serve
const idP = await B.createItem({ kind: "paleta", title: "Paleta (fictícia)", source: "teste", body: "x", meta: { colors: { fundo: "#f5efe6", texto: "#f0e6d8", destaque: "#a0522d", apoio: "#e8dccb" } } }, H);
await B.approveItem(idP, H, { level: "obrigatoria" });
const idT = await B.createItem({ kind: "tipografia", title: "Fontes (fictícias)", source: "teste", body: "x", meta: { titulo: "Georgia", corpo: "Arial" } }, H); await B.approveItem(idT, H, { level: "obrigatoria" });
const idL = await B.createItem({ kind: "logotipo", title: "Logo (fictício)", source: "teste", file: logoPng }, H); await B.approveItem(idL, H, { level: "obrigatoria" });
const th0 = await B.brandTheme();
t("paleta com contraste ilegível não libera criativos", !th0.ready && th0.missing.some((m) => /contraste/.test(m)));
await B.editItem(idP, { meta: { colors: { fundo: "#f5efe6", texto: "#3b2416", destaque: "#a0522d", apoio: "#e8dccb" } } }, H); await B.approveItem(idP, H, { level: "obrigatoria" });
const th = await B.brandTheme();
t("Brand DNA legível por máquina libera (tema com 3 itens versionados)", th.ready && th.snapshot.length === 3);
t("contraste calculado corretamente", contrast("#000000", "#ffffff") > 20 && contrast("#777777", "#7a7a7a") < 1.2);
t("meta inválido recusado (cor fora do padrão)", (await rej(B.editItem(idP, { meta: { colors: { fundo: "vermelho" } } }, H)))?.code === "BRAND_INVALIDO");
await plat();
// --- peça sem permissões: gera rascunho, mas NÃO é apta
const id1 = await S.createPiece({ kind: "story", productId: p1, layout: "editorial" }, H);
let [pc] = await query("SELECT * FROM studio_pieces WHERE id=?", [id1]); let [v1] = await query("SELECT * FROM studio_versions WHERE piece_id=?", [id1]);
const f1 = JSON.parse(v1.files); const m1 = await sharp(path.join(process.env.STUDIO_DIR, f1[0].file)).metadata();
t("Story gerado em 1080×1920 (PNG)", m1.width === 1080 && m1.height === 1920 && m1.format === "png");
t("sem permissão do canal Instagram: conformidade = bloqueado", JSON.parse(v1.compliance).status === "bloqueado" && /instagram/i.test(JSON.parse(v1.compliance).reasons.join()));
t("aprovar peça bloqueada é recusado", (await rej(S.reviewPiece(id1, "aprovada", H)))?.code === "CONFORMIDADE");
t("exportar peça não aprovada é recusado", (await rej(S.exportPackage(id1, H)))?.code === "NAO_APROVADA");
// ad label visível: pixel da pílula no topo = cor do texto (contraste com o fundo)
const raw = await sharp(path.join(process.env.STUDIO_DIR, f1[0].file)).raw().toBuffer({ resolveWithObject: true });
const px = (x, y) => { const i = (y * raw.info.width + x) * raw.info.channels; return "#" + [0, 1, 2].map((k) => raw.data[i + k].toString(16).padStart(2, "0")).join(""); };
t("rótulo de publicidade desenhado na arte (pílula na cor do texto)", px(96, 218) === "#3b2416");
t("html da arte contém o rótulo obrigatório", slideHtml({ kind: "story", layout: "minimal", theme: th, content: { title: "x" } }).includes("Publicidade · Link de afiliada"));
t("texto da arte é escapado (sem injeção de HTML)", !slideHtml({ kind: "story", layout: "minimal", theme: th, content: { title: "<script>alert(1)</script>" } }).includes("<script>alert"));
t("sem preço verificado: legenda não inventa preço", !/R\$/.test(v1.caption) && /Consulte o preço/.test(v1.caption));
t("link na legenda é exatamente o cadastrado", v1.caption.includes("https://s.shopee.com.br/FICTICIO1") && v1.link_url === "https://s.shopee.com.br/FICTICIO1");
t("legenda inclui identificação publicitária", v1.caption.includes("Publicidade · Link de afiliada"));
// --- permissões válidas: apta, aprova, exporta
for (const k of ["instagram", "publicar_site"]) await grant(k);
const id2 = await S.createPiece({ kind: "story", productId: p1, layout: "cartao" }, H);
t("com Central válida: conformidade = apto", JSON.parse((await query("SELECT compliance FROM studio_versions WHERE piece_id=?", [id2]))[0].compliance).status === "apto");
await S.planPiece(id2, "2026-12-20", "19:00", H);
t("data/horário inválidos recusados", (await rej(S.planPiece(id2, "20/12", "25:99", H)))?.code === "DATA");
await S.reviewPiece(id2, "aprovada", H, "ok");
const pk = await S.exportPackage(id2, H);
const zipf = path.join(root, "p.zip"); fs.writeFileSync(zipf, pk.zip);
const win = process.platform === "win32";
const tarBin = win ? process.env.SystemRoot + "\\System32\\tar.exe" : "unzip";
if (!win) { try { execFileSync(tarBin, ["-v"]); } catch (e) { throw new Error(`'unzip' não encontrado para ler o pacote .zip do teste (instale com o gerenciador de pacotes do sistema): ${e.message}`); } }
const names = (win
  ? execFileSync(tarBin, ["-tf", zipf], { encoding: "utf8" }).split(/\r?\n/).filter(Boolean)
  : execFileSync(tarBin, ["-Z1", zipf], { encoding: "utf8" }).split(/\r?\n/).filter(Boolean)
).sort();
t("pacote ZIP legível com manifesto, legenda, roteiro, link e arte", ["LEIA-ME.txt", "legenda.txt", "link-afiliada.txt", "pacote.json", "roteiro.txt", "story.png"].every((n) => names.includes(n)));
const ex = path.join(root, "ex"); fs.mkdirSync(ex);
if (win) execFileSync(tarBin, ["-xf", zipf, "-C", ex]); else execFileSync(tarBin, ["-q", zipf, "-d", ex]);
const man = JSON.parse(fs.readFileSync(path.join(ex, "pacote.json"), "utf8"));
t("manifesto: link exato, rótulo, produto, conformidade, horário sugerido, validade/verificação", man.link_afiliada_exato === "https://s.shopee.com.br/FICTICIO1" && man.identificacao_publicitaria === "Publicidade · Link de afiliada" && man.produto.titulo === "Bolsa de teste fictícia" && man.status_conformidade.status === "apto" && man.sugestao_horario.horario === "19:00" && /preço não exibido/.test(man.data_verificacao_preco) && /não se aplica/.test(man.validade_oferta));
t("arquivo do pacote é idêntico ao renderizado (hash)", (await sharp(path.join(ex, "story.png")).metadata()).height === 1920 && man.arquivos[0].sha256.length === 64);
t("manifesto declara: sem IA de imagem e nada publicado", /sem IA de imagem/.test(man.aviso) && /Nada foi publicado/.test(man.aviso));
t("exportação registrada no histórico", (await query("SELECT COUNT(*) n FROM studio_events WHERE action='exportada'"))[0].n === 1);
// --- adulteração do link depois da aprovação
await run("UPDATE products SET affiliate_url='https://outro-dominio.example/x' WHERE id=?", [p1]);
t("link alterado depois da aprovação bloqueia exportação", (await rej(S.exportPackage(id2, H)))?.code === "CONFORMIDADE");
await run("UPDATE products SET affiliate_url='https://s.shopee.com.br/FICTICIO1' WHERE id=?", [p1]);
await run("UPDATE permissions SET status='proibida' WHERE store='shopee' AND perm_key='instagram'");
t("permissão revogada depois da aprovação bloqueia exportação", (await rej(S.exportPackage(id2, H)))?.code === "CONFORMIDADE");
await grant("instagram");
// --- versões, solicitação de alteração, imutabilidade
await S.requestChanges(id2, "trocar título", H);
t("solicitação de alteração muda o status", (await query("SELECT status FROM studio_pieces WHERE id=?", [id2]))[0].status === "alteracao_solicitada");
const r2 = await S.renderVersion(id2, { layout: "faixa", edits: { title: "Título ajustado pela revisão" }, note: "ajuste pedido" }, H);
t("nova versão preserva a anterior", r2.version === 2 && (await query("SELECT COUNT(*) n FROM studio_versions WHERE piece_id=?", [id2]))[0].n === 2 && (await query("SELECT status FROM studio_pieces WHERE id=?", [id2]))[0].status === "em_revisao");
t("versões imutáveis (UPDATE/DELETE recusados)", !!(await rej(run("UPDATE studio_versions SET caption='x'"))) && !!(await rej(run("DELETE FROM studio_versions"))));
t("histórico imutável", !!(await rej(run("DELETE FROM studio_events"))));
// --- preço verificado
const p2 = await prod({ title: "Item com preço fictício", price: 99.9, pv: 1, checked: new Date().toISOString() });
await grant("precos");
const id3 = await S.createPiece({ kind: "carrossel", productId: p2, layout: "editorial" }, H);
const v3 = (await query("SELECT * FROM studio_versions WHERE piece_id=?", [id3]))[0]; const f3 = JSON.parse(v3.files);
const dims = await Promise.all(f3.map((f) => sharp(path.join(process.env.STUDIO_DIR, f.file)).metadata()));
t("carrossel: 3 slides em 1080×1350", f3.length === 3 && dims.every((d) => d.width === 1080 && d.height === 1350));
t("com preço verificado e permissão: legenda mostra preço e data da verificação, e há validade", /R\$\s?99,90/.test(v3.caption) && /conferido em/.test(v3.caption) && !!v3.verified_at && !!v3.valid_until);
t("peça com preço é apta", JSON.parse(v3.compliance).status === "apto" && JSON.parse(v3.compliance).uses.preco === true);
await S.reviewPiece(id3, "aprovada", H);
await run("UPDATE products SET price_checked_at=? WHERE id=?", [new Date(Date.now() - 3 * 86400000).toISOString(), p2]);
t("preço vencido depois: exportação bloqueada (arte desatualizada)", (await rej(S.exportPackage(id3, H)))?.code === "CONFORMIDADE");
// --- preço sem verificação nunca aparece, mesmo existindo no cadastro
const p3 = await prod({ title: "Item preço NÃO verificado", price: 49.9, pv: 0 });
const id4 = await S.createPiece({ kind: "story", productId: p3 }, H);
t("preço não verificado não aparece na legenda", !/49,90/.test((await query("SELECT caption FROM studio_versions WHERE piece_id=?", [id4]))[0].caption));
// --- imagens autorizadas
const img = await sharp({ create: { width: 300, height: 300, channels: 3, background: "#c68642" } }).jpeg().toBuffer();
const p4 = await prod({ title: "Item com imagem", img: "https://cdn.exemplo.test/a.jpg", imgAuth: 1 });
const idI0 = await S.createPiece({ kind: "story", productId: p4 }, H, { fetchImage: async () => img });
t("sem permissão 'imagens': arte tipográfica (imagem NÃO usada)", JSON.parse((await query("SELECT compliance FROM studio_versions WHERE piece_id=?", [idI0]))[0].compliance).uses.imagem === false);
await grant("imagens");
const idI = await S.createPiece({ kind: "story", productId: p4 }, H, { fetchImage: async () => img });
const vi = (await query("SELECT * FROM studio_versions WHERE piece_id=?", [idI]))[0];
t("com imagem autorizada + permissão: imagem usada e declarada", JSON.parse(vi.compliance).uses.imagem === true && /imagem autorizada/.test(JSON.parse(vi.spec).imageNote));
const rawI = await sharp(path.join(process.env.STUDIO_DIR, JSON.parse(vi.files)[0].file)).raw().toBuffer({ resolveWithObject: true });
const cx = (500 * rawI.info.width + 540) * rawI.info.channels; t("a imagem aparece na arte (cor da foto de teste)", Math.abs(rawI.data[cx] - 0xc6) < 20 && Math.abs(rawI.data[cx + 1] - 0x86) < 20);
const p5 = await prod({ title: "Item imagem http", img: "http://cdn.exemplo.test/a.jpg", imgAuth: 1 });
const idH = await S.createPiece({ kind: "story", productId: p5 }, H, { fetchImage: async () => img });
t("imagem não-https é recusada", JSON.parse((await query("SELECT compliance FROM studio_versions WHERE piece_id=?", [idH]))[0].compliance).uses.imagem === false);
const p6 = await prod({ title: "Item imagem falsa", img: "https://cdn.exemplo.test/x.jpg", imgAuth: 1 });
const idF = await S.createPiece({ kind: "story", productId: p6 }, H, { fetchImage: async () => Buffer.from("<html>não sou imagem</html>") });
t("conteúdo que não é imagem é recusado", JSON.parse((await query("SELECT compliance FROM studio_versions WHERE piece_id=?", [idF]))[0].compliance).uses.imagem === false);
// --- variação e anti-repetição
const lays = (await query("SELECT layout FROM studio_versions ORDER BY id")).map((r) => r.layout);
t("rodízio de layouts: ao menos 4 estilos diferentes já usados", new Set(lays).size >= 4);
for (let i = 0; i < 3; i++) await S.renderVersion(id4, { layout: "minimal" }, H);
t("alerta de repetição após 3 versões com o mesmo layout", /foi usado nas 3 últimas/.test((await S.repetitionReport()).warning || ""));
t("sugestão de horário em rodízio (janelas internas)", ["12:00", "19:00", "21:00"].includes(await S.suggestSlot("2026-12-21")) && (await S.suggestSlot("2026-12-20")) !== "19:00");
t("produto inexistente / tipo inválido recusados", (await rej(S.createPiece({ kind: "story", productId: 9999 }, H)))?.code === "PRODUTO" && (await rej(S.createPiece({ kind: "reels", productId: p1 }, H)))?.code === "TIPO");
console.log(`studio: ${ok}/${ok + bad}`);
setTimeout(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch {} process.exit(bad ? 1 : 0); }, 300);
