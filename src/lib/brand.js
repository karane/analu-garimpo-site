// Brand DNA: cadastro, versionamento, aprovação humana. Regras:
// - Agentes só PROPÕEM: rascunho + hipótese. Nunca aprovam, nunca promovem hipótese a regra.
// - Aprovar/promover é ação humana (actor sem prefixo "agente:") e elementos oficiais exigem "fonte".
// - Todo cadastro/edição/aprovação grava um instantâneo imutável em brand_versions.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { query, run } from "@/lib/db";
import { BRAND_KINDS, OFFICIAL_KINDS, REQUIRED_FOR_CREATIVES, RULE_LEVELS, sniffAsset, validUrl } from "@/lib/brand-defs";
import { validateMeta, META_KINDS } from "@/lib/brand-meta";
import { contrast } from "@/lib/studio-templates";

const isAgent = (actor) => String(actor || "").startsWith("agente:");
const ASSET_DIR = () => path.resolve(process.env.BRAND_ASSET_DIR || path.join(process.cwd(), "brand-assets"));
const fail = (m) => { throw Object.assign(new Error(m), { code: "BRAND_INVALIDO" }); };

async function snapshot(id, actor, action) {
  const [it] = await query("SELECT * FROM brand_items WHERE id = ?", [id]);
  await run("INSERT INTO brand_versions (item_id, version, actor, action, snapshot) VALUES (?,?,?,?,?)", [id, it.version, actor, action, JSON.stringify(it)]);
  return it;
}

function saveAsset(buf) {
  const s = sniffAsset(buf);
  if (!s.ok) fail(s.reason);
  const sha = crypto.createHash("sha256").update(buf).digest("hex");
  const dir = ASSET_DIR();
  fs.mkdirSync(dir, { recursive: true });
  const file = `${sha}.${s.ext}`; // nome vem do conteúdo, nunca do usuário (sem path traversal)
  fs.writeFileSync(path.join(dir, file), buf);
  return { asset_file: file, asset_mime: s.mime, asset_sha256: sha };
}
export function assetPath(file) {
  if (!/^[a-f0-9]{64}\.(png|jpg|webp|pdf)$/.test(file || "")) return null;
  return path.join(ASSET_DIR(), file);
}

export async function createItem({ kind, title, body, url, source, rule_level, file, meta }, actor) {
  if (!BRAND_KINDS[kind]) fail("Tipo desconhecido");
  if (!String(title || "").trim()) fail("Título obrigatório");
  if (!validUrl(url)) fail("Link deve ser https");
  // agentes só propõem hipóteses; pessoas escolhem o nível, mas tudo nasce como rascunho
  const level = isAgent(actor) ? "hipotese" : (RULE_LEVELS[rule_level] ? rule_level : "hipotese");
  const mv = META_KINDS.includes(kind) ? validateMeta(kind, meta) : { ok: true, meta: null };
  if (!mv.ok) fail(mv.error);
  const asset = file ? saveAsset(file) : { asset_file: null, asset_mime: null, asset_sha256: null };
  const r = await run(`INSERT INTO brand_items (kind,title,body,url,source,rule_level,status,created_by,asset_file,asset_mime,asset_sha256,meta,updated_at)
    VALUES (?,?,?,?,?,?,'rascunho',?,?,?,?,?,datetime('now'))`, [kind, String(title).trim().slice(0, 200), (body || "").slice(0, 8000), url || null, (source || "").slice(0, 500) || null, level, actor, asset.asset_file, asset.asset_mime, asset.asset_sha256, mv.meta ? JSON.stringify(mv.meta) : null]);
  const id = Number(r.lastInsertRowid);
  await snapshot(id, actor, "criado");
  return id;
}

/** Edição cria nova versão e VOLTA a rascunho (precisa de nova aprovação). */
export async function editItem(id, { title, body, url, source, file, meta }, actor) {
  const [it] = await query("SELECT * FROM brand_items WHERE id = ?", [id]);
  if (!it) fail("Item inexistente");
  if (!validUrl(url)) fail("Link deve ser https");
  let metaJson = it.meta;
  if (meta !== undefined && META_KINDS.includes(it.kind)) { const mv = validateMeta(it.kind, meta); if (!mv.ok) fail(mv.error); metaJson = mv.meta ? JSON.stringify(mv.meta) : null; }
  const asset = file ? saveAsset(file) : { asset_file: it.asset_file, asset_mime: it.asset_mime, asset_sha256: it.asset_sha256 };
  await run(`UPDATE brand_items SET meta=?, title=?, body=?, url=?, source=?, asset_file=?, asset_mime=?, asset_sha256=?, version=version+1,
    status='rascunho', approved_by=NULL, approved_at=NULL, updated_at=datetime('now') WHERE id=?`,
    [metaJson, String(title ?? it.title).trim().slice(0, 200) || it.title, (body ?? it.body ?? "").slice(0, 8000), url ?? it.url, source ?? it.source, asset.asset_file, asset.asset_mime, asset.asset_sha256, id]);
  await snapshot(id, actor, "editado");
}

/** Aprovação humana. Elementos oficiais exigem fonte confirmada. */
export async function approveItem(id, actor, { level } = {}) {
  if (isAgent(actor)) fail("Agentes não podem aprovar");
  const [it] = await query("SELECT * FROM brand_items WHERE id = ?", [id]);
  if (!it) fail("Item inexistente");
  if (OFFICIAL_KINDS.includes(it.kind) && !String(it.source || "").trim()) fail("Elemento oficial exige a fonte da confirmação");
  if (OFFICIAL_KINDS.includes(it.kind) && !(it.body || it.asset_file)) fail("Elemento oficial sem conteúdo");
  const newLevel = level && RULE_LEVELS[level] ? level : it.rule_level;
  await run("UPDATE brand_items SET status='aprovado', rule_level=?, approved_by=?, approved_at=datetime('now'), version=version+1, updated_at=datetime('now') WHERE id=?", [newLevel, actor, id]);
  await snapshot(id, actor, level && level !== it.rule_level ? `aprovado e promovido a ${newLevel}` : "aprovado");
}

export async function archiveItem(id, actor) {
  if (isAgent(actor)) fail("Agentes não podem arquivar");
  await run("UPDATE brand_items SET status='arquivado', version=version+1, updated_at=datetime('now') WHERE id=?", [id]);
  await snapshot(id, actor, "arquivado");
}

export const listItems = () => query("SELECT * FROM brand_items ORDER BY kind, id DESC");
export const itemHistory = (id) => query("SELECT id,version,at,actor,action FROM brand_versions WHERE item_id=? ORDER BY id DESC", [id]);

/** Itens aprovados que os agentes podem consultar (rascunhos e hipóteses não viram regra). */
export const approvedItems = () => query("SELECT * FROM brand_items WHERE status='aprovado' ORDER BY kind, id");

/** Pronto para criar criativos? Exige paleta, tipografia e logotipo aprovados como regra obrigatória. */
export async function brandDnaStatus() {
  const rows = await query("SELECT kind FROM brand_items WHERE status='aprovado' AND rule_level='obrigatoria'");
  const have = new Set(rows.map((r) => r.kind));
  const missing = REQUIRED_FOR_CREATIVES.filter((k) => !have.has(k));
  return { ready: missing.length === 0, missing, missingLabels: missing.map((k) => BRAND_KINDS[k]) };
}
export async function requireBrandDna() {
  let st;
  try { st = await brandDnaStatus(); } catch { st = { ready: false, missingLabels: ["(falha ao consultar)"] }; }
  if (!st.ready) throw Object.assign(new Error("Brand DNA incompleto — falta aprovar: " + st.missingLabels.join(", ")), { code: "BRAND_DNA_AUSENTE" });
}

/** Tema para renderização: só com paleta/tipografia/logotipo APROVADOS como regra obrigatória e com campos legíveis. Nada é presumido. */
export async function brandTheme() {
  const rows = await query("SELECT * FROM brand_items WHERE status='aprovado' AND rule_level='obrigatoria' AND kind IN ('paleta','tipografia','logotipo') ORDER BY id DESC");
  const pick = (k) => rows.find((r) => r.kind === k);
  const pal = pick("paleta"), tip = pick("tipografia"), logo = pick("logotipo");
  const miss = [];
  const colors = pal?.meta ? JSON.parse(pal.meta).colors : null;
  const fonts = tip?.meta ? JSON.parse(tip.meta) : null;
  if (!colors || !colors.fundo || !colors.texto || !colors.destaque) miss.push("paleta aprovada com cores fundo, texto e destaque");
  if (colors?.fundo && colors?.texto && contrast(colors.fundo, colors.texto) < 4.5) miss.push("contraste entre fundo e texto da paleta abaixo de 4,5:1 (ilegível)");
  if (!fonts || !fonts.titulo || !fonts.corpo) miss.push("tipografia aprovada com fonte de título e de corpo");
  if (!logo?.asset_file || !String(logo.asset_mime).startsWith("image/")) miss.push("logotipo aprovado com arquivo de imagem");
  if (miss.length) return { ready: false, missing: miss };
  const p = assetPath(logo.asset_file);
  return { ready: true, colors, fonts, logoDataUri: `data:${logo.asset_mime};base64,${fs.readFileSync(p).toString("base64")}`, snapshot: [pal, tip, logo].map((r) => ({ id: r.id, kind: r.kind, version: r.version, approved_by: r.approved_by, approved_at: r.approved_at })) };
}

/** Biblioteca de referências (parte do Brand DNA, não uma segunda biblioteca): filtros por nicho/formato. */
export async function listReferences({ niche, format } = {}) {
  const rows = await query("SELECT * FROM brand_items WHERE kind IN ('ref_instagram','ref_externa') AND status != 'arquivado' ORDER BY id DESC");
  return rows.map((r) => ({ ...r, meta: r.meta ? JSON.parse(r.meta) : {} })).filter((r) => (!niche || r.meta.niche === niche) && (!format || r.meta.format === format));
}
/** Aprendizados PERMANENTES = aprovados por pessoa como regra obrigatória ou preferência. Hipóteses e rascunhos não contam. */
export async function permanentLearnings() {
  return (await query("SELECT * FROM brand_items WHERE kind='aprendizado' AND status='aprovado' AND rule_level IN ('obrigatoria','preferencia') ORDER BY id DESC")).map((r) => ({ ...r, meta: r.meta ? JSON.parse(r.meta) : {} }));
}
export async function pendingLearnings() {
  return (await query("SELECT * FROM brand_items WHERE kind='aprendizado' AND status='rascunho' ORDER BY id DESC")).map((r) => ({ ...r, meta: r.meta ? JSON.parse(r.meta) : {} }));
}
