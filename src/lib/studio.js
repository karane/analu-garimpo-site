// Creative Studio (versão 1): monta Stories 1080×1920 e carrosséis 1080×1350 por LAYOUTS (HTML/CSS → PNG) a partir de
// produtos cadastrados + Brand DNA aprovado. NÃO usa IA de imagem nem IA de texto: legendas/roteiros vêm de modelos fixos
// que só reorganizam dados do cadastro. Nada é inventado: preço só com verificação vigente e permissão; sem desconto nesta versão.
// Nada é publicado ou agendado externamente; aprovar/exportar exigem Central de Conformidade válida no momento.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { query, run } from "@/lib/db";
import { brandTheme } from "@/lib/brand";
import { checkOperation } from "@/lib/governance";
import { getPlatforms, canShowPrice, canShowImage, priceFresh, validAffiliateUrl } from "@/lib/platforms";
import { slideHtml, LAYOUTS, HOOK_STYLES, AD_LABEL_TEXT } from "@/lib/studio-templates";
import { renderSlides } from "@/lib/studio-render";
import { sniffAsset } from "@/lib/brand-defs";
import { makeZip, safeName } from "@/lib/zip";

export const KINDS = { story: "Story (1080×1920)", carrossel: "Carrossel (1080×1350)" };
const DIR = () => path.resolve(process.env.STUDIO_DIR || path.join(process.cwd(), "studio-out"));
export function studioFilePath(name) { return /^[a-f0-9]{64}\.(png|webp)$/.test(name || "") ? path.join(DIR(), name) : null; }
const fail = (code, m) => { throw Object.assign(new Error(m), { code }); };
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const brl = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dt = (iso) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const firstSentence = (t, n) => { const s = String(t || "").replace(/\s+/g, " ").trim(); const m = s.match(/^.{20,}?[.!?](\s|$)/); return (m ? m[0].trim() : s).slice(0, n); };
const trunc = (t, n) => (String(t).length > n ? String(t).slice(0, n - 1).trimEnd() + "…" : String(t));
const KICKER = { achado: "Achado da curadoria", pergunta: "Já viu esse achado?", lista: "Na nossa lista de achados" };

async function event(pieceId, actor, action, detail) { await run("INSERT INTO studio_events (piece_id,actor,action,detail) VALUES (?,?,?,?)", [pieceId, actor, action, detail ? String(detail).slice(0, 600) : null]); }

// Criativos (Stories/carrossel) são imagens fixas: o preço impresso na arte vale só 24 h, mesmo que o site aceite 7 dias.
const STUDIO_PRICE_TTL_H = 24;

/** Contexto comercial do produto: SÓ o que o cadastro + Central permitem. */
export async function productContext(productId, { fetchImage } = {}) {
  const [p] = await query("SELECT * FROM products WHERE id = ?", [Number(productId)]);
  if (!p) fail("PRODUTO", "Produto inexistente");
  const plat = (await getPlatforms())[p.store];
  const link = plat ? validAffiliateUrl(p.affiliate_url, plat.link_domains) : null;
  const price = !!(plat && canShowPrice(p.store, plat) && priceFresh(p, { ...plat, price_ttl_hours: STUDIO_PRICE_TTL_H }));
  const ttlMs = STUDIO_PRICE_TTL_H * 3600 * 1000;
  let image = null, imageNote = "sem imagem (não autorizada ou sem permissão): arte tipográfica";
  if (p.image_authorized && p.image_url && plat && canShowImage(plat)) {
    try {
      if (!/^https:\/\//i.test(p.image_url)) throw new Error("imagem não é https");
      const get = fetchImage || (async (u) => (await (await import("@/lib/safe-fetch")).safeFetch(u)).body);
      const buf = await get(p.image_url); const s = sniffAsset(buf);
      if (!s.ok || !s.mime.startsWith("image/")) throw new Error("conteúdo não é imagem permitida");
      image = `data:${s.mime};base64,${buf.toString("base64")}`; imageNote = "imagem autorizada do cadastro";
    } catch (e) { imageNote = "imagem não carregada (" + e.message + "): arte tipográfica"; }
  }
  return {
    product: p, plat, link, image, imageNote, showPrice: price,
    priceLine: price ? brl(p.price) : null,
    verifiedAt: price ? p.price_checked_at : null,
    validUntil: price ? new Date(Date.parse(p.price_checked_at) + ttlMs).toISOString() : null,
  };
}

/** Conformidade AGORA: Central (canal Instagram + usos), link válido, Brand DNA. */
export async function studioCompliance(ctx, theme) {
  const reasons = [];
  if (!theme?.ready) reasons.push("Brand DNA incompleto: " + (theme?.missing || []).join("; "));
  if (!ctx.link) reasons.push("link de afiliada inválido ou domínio não cadastrado na plataforma");
  const d = await checkOperation(ctx.product.store, "exportar", { canal: "instagram", usaIA: false, usaImagem: !!ctx.image, usaVideo: false, usaPreco: !!ctx.showPrice, usaDesconto: false, usaAvaliacoes: false });
  if (!d.allowed) reasons.push(d.reason);
  return { status: reasons.length ? "bloqueado" : "apto", reasons, checkedAt: new Date().toISOString(), uses: { imagem: !!ctx.image, preco: !!ctx.showPrice, desconto: false } };
}

function contentFor(kind, hook, ctx, edits = {}) {
  const p = ctx.product, title = trunc(edits.title || p.title, 90), kicker = KICKER[hook];
  const desc = edits.body ?? firstSentence(p.description, 150);
  const meta = ctx.showPrice ? `Preço conferido em ${dt(ctx.verifiedAt)}. Pode mudar sem aviso.` : null;
  if (kind === "story") return [{ kicker, title, body: desc || null, priceLine: ctx.priceLine, meta, imageDataUri: ctx.image }];
  return [
    { kicker, title, imageDataUri: ctx.image, page: 1, pages: 3 },
    { kicker: "Sobre o achado", title: trunc(p.title, 70), body: edits.body ?? (String(p.description || "").replace(/\s+/g, " ").trim().slice(0, 260) || "Veja os detalhes na página da loja."), priceLine: ctx.priceLine, meta, page: 2, pages: 3 },
    { kicker: "Quer ver?", title: "Confira a oferta", body: "O link e as informações estão na legenda. A oferta pode mudar na loja.", page: 3, pages: 3 },
  ];
}
function captionFor(hook, ctx, edits) {
  const p = ctx.product, desc = edits.body ?? firstSentence(p.description, 220);
  const lines = [`${KICKER[hook]}: ${edits.title || p.title}`, desc, ctx.showPrice ? `${ctx.priceLine} (preço conferido em ${dt(ctx.verifiedAt)}; pode mudar sem aviso).` : "Consulte o preço na loja.", `Link da oferta: ${ctx.link || "(link inválido)"}`, AD_LABEL_TEXT].filter(Boolean);
  return lines.join("\n\n");
}
function scriptFor(hook, ctx, edits) {
  const p = ctx.product;
  return [`1. Abertura (2 s): "${KICKER[hook]}" — mostrar o produto "${edits.title || p.title}".`, `2. Produto (4 s): ${edits.body ?? firstSentence(p.description, 120) ?? "apresentar o produto"}${ctx.showPrice ? ` Preço conferido: ${ctx.priceLine}.` : " Sem preço na arte."}`, `3. Chamada (3 s): "Link no adesivo do Story" e mostrar o rótulo ${AD_LABEL_TEXT}.`, "(Roteiro montado por modelo fixo, sem IA; revise antes de usar.)"].join("\n");
}

async function pickLeast(col, options) {
  const rows = await query(`SELECT ${col} k, COUNT(*) n, MAX(created_at) last FROM studio_versions WHERE created_at >= datetime('now','-30 days') GROUP BY ${col}`);
  const by = Object.fromEntries(rows.map((r) => [r.k, r]));
  return [...options].sort((a, b) => (by[a]?.n || 0) - (by[b]?.n || 0) || String(by[a]?.last || "").localeCompare(String(by[b]?.last || "")))[0];
}
/** Anti-repetição: contagem dos últimos 30 dias e alerta de uso consecutivo. */
export async function repetitionReport() {
  const l = await query("SELECT layout k, COUNT(*) n FROM studio_versions WHERE created_at >= datetime('now','-30 days') GROUP BY layout");
  const h = await query("SELECT hook_style k, COUNT(*) n FROM studio_versions WHERE created_at >= datetime('now','-30 days') GROUP BY hook_style");
  const last = await query("SELECT layout FROM studio_versions ORDER BY id DESC LIMIT 3");
  return { layouts: l, hooks: h, warning: last.length === 3 && new Set(last.map((x) => x.layout)).size === 1 ? `O layout "${LAYOUTS[last[0].layout]}" foi usado nas 3 últimas versões: varie.` : null };
}

/** Gera uma NOVA versão (nunca altera as anteriores). */
export async function renderVersion(pieceId, { layout, hook, edits = {}, note = null } = {}, actor, deps = {}) {
  const [piece] = await query("SELECT * FROM studio_pieces WHERE id = ?", [pieceId]);
  if (!piece) fail("PECA", "Peça inexistente");
  const theme = await brandTheme();
  if (!theme.ready) fail("BRAND_DNA_AUSENTE", "Brand DNA incompleto — falta: " + theme.missing.join("; "));
  const ctx = await productContext(piece.product_id, deps);
  const lay = LAYOUTS[layout] ? layout : await pickLeast("layout", Object.keys(LAYOUTS));
  const hk = HOOK_STYLES[hook] ? hook : await pickLeast("hook_style", Object.keys(HOOK_STYLES));
  const slides = contentFor(piece.kind, hk, ctx, edits);
  const rendered = await (deps.render || renderSlides)(piece.kind, slides.map((c) => slideHtml({ kind: piece.kind, layout: lay, theme, content: c })));
  fs.mkdirSync(DIR(), { recursive: true });
  const files = rendered.map((r, i) => { const png = sha(r.png) + ".png", th = sha(r.thumb) + ".webp"; fs.writeFileSync(path.join(DIR(), png), r.png); fs.writeFileSync(path.join(DIR(), th), r.thumb); return { name: piece.kind === "story" ? "story.png" : `slide-${i + 1}.png`, file: png, thumb: th, sha256: sha(r.png) }; });
  const compliance = await studioCompliance(ctx, theme);
  const version = piece.current_version + 1;
  await run(`INSERT INTO studio_versions (piece_id,version,layout,hook_style,spec,caption,script,files,link_url,verified_at,valid_until,compliance,brand_snapshot,note,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [pieceId, version, lay, hk, JSON.stringify({ edits, imageNote: ctx.imageNote, slides: slides.length }), captionFor(hk, ctx, edits), scriptFor(hk, ctx, edits), JSON.stringify(files), ctx.link || ctx.product.affiliate_url, ctx.verifiedAt, ctx.validUntil, JSON.stringify(compliance), JSON.stringify(theme.snapshot), note, actor]);
  await run("UPDATE studio_pieces SET current_version=?, status='em_revisao', reviewed_by=NULL, reviewed_at=NULL WHERE id=?", [version, pieceId]);
  await event(pieceId, actor, "versao_criada", `v${version} layout=${lay} gancho=${hk}${note ? " — " + note : ""}`);
  return { version, layout: lay, hook: hk, compliance, files };
}

export async function createPiece({ kind, productId, layout, hook }, actor, deps) {
  if (!KINDS[kind]) fail("TIPO", "Tipo inválido");
  const [p] = await query("SELECT id,title FROM products WHERE id = ?", [Number(productId)]);
  if (!p) fail("PRODUTO", "Produto inexistente");
  const r = await run("INSERT INTO studio_pieces (kind,product_id,title,created_by) VALUES (?,?,?,?)", [kind, p.id, p.title.slice(0, 120), actor]);
  const id = Number(r.lastInsertRowid);
  await event(id, actor, "peca_criada", `${kind} produto ${p.id}`);
  try { await renderVersion(id, { layout, hook }, actor, deps); } catch (e) { await event(id, actor, "falha_renderizacao", e.message); throw Object.assign(e, { pieceId: id }); }
  return id;
}

export async function requestChanges(pieceId, text, actor) {
  const t = String(text || "").trim().slice(0, 500); if (!t) fail("VAZIO", "Descreva a alteração");
  await run("UPDATE studio_pieces SET status='alteracao_solicitada', reviewed_by=?, reviewed_at=datetime('now') WHERE id=?", [actor, pieceId]);
  await event(pieceId, actor, "alteracao_solicitada", t);
}
async function current(pieceId) {
  const [piece] = await query("SELECT * FROM studio_pieces WHERE id = ?", [pieceId]); if (!piece) fail("PECA", "Peça inexistente");
  const [ver] = await query("SELECT * FROM studio_versions WHERE piece_id = ? AND version = ?", [pieceId, piece.current_version]);
  return { piece, ver };
}
/** Revalida a conformidade com os dados DE AGORA (a da versão pode estar velha). */
export async function liveCompliance(pieceId, deps) {
  const { piece, ver } = await current(pieceId);
  const ctx = await productContext(piece.product_id, deps);
  const spec = JSON.parse(ver.compliance);
  // usos efetivamente presentes NA ARTE da versão (não o que o produto permitiria hoje)
  const used = { image: spec.uses.imagem, price: spec.uses.preco };
  const reasons = [];
  const theme = await brandTheme();
  if (!theme.ready) reasons.push("Brand DNA incompleto: " + theme.missing.join("; "));
  if (!ctx.link || ctx.link !== ver.link_url) reasons.push("link de afiliada inválido ou diferente do cadastro atual");
  const d = await checkOperation(ctx.product.store, "exportar", { canal: "instagram", usaIA: false, usaImagem: used.image, usaVideo: false, usaPreco: used.price, usaDesconto: false, usaAvaliacoes: false });
  if (!d.allowed) reasons.push(d.reason);
  if (used.price && (!ver.valid_until || Date.parse(ver.valid_until) < Date.now())) reasons.push("a validade do preço que aparece na arte venceu: gere nova versão");
  if (used.price && !(ctx.showPrice && ctx.verifiedAt === ver.verified_at)) reasons.push("o preço da arte não corresponde mais à verificação vigente do cadastro");
  return { status: reasons.length ? "bloqueado" : "apto", reasons, checkedAt: new Date().toISOString() };
}
export async function reviewPiece(pieceId, decision, actor, note, deps) {
  if (!["aprovada", "rejeitada"].includes(decision)) fail("DECISAO", "Decisão inválida");
  const { piece } = await current(pieceId);
  if (!piece.current_version) fail("SEM_VERSAO", "Peça sem versão");
  if (decision === "aprovada") { const c = await liveCompliance(pieceId, deps); if (c.status !== "apto") fail("CONFORMIDADE", "Não pode aprovar: " + c.reasons.join("; ")); }
  await run("UPDATE studio_pieces SET status=?, reviewed_by=?, reviewed_at=datetime('now') WHERE id=?", [decision, actor, pieceId]);
  await event(pieceId, actor, decision, note);
}

const SLOTS = ["12:00", "19:00", "21:00"];
/** Sugestão de horário: rodízio interno entre janelas fixas. NÃO se baseia em dados de audiência. */
export async function suggestSlot(date) {
  const rows = await query("SELECT planned_time t, COUNT(*) n FROM studio_pieces WHERE planned_date = ? GROUP BY planned_time", [date]);
  const by = Object.fromEntries(rows.map((r) => [r.t, r.n]));
  return [...SLOTS].sort((a, b) => (by[a] || 0) - (by[b] || 0))[0];
}
export async function planPiece(pieceId, date, time, actor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fail("DATA", "Data/horário inválidos");
  await run("UPDATE studio_pieces SET planned_date=?, planned_time=? WHERE id=?", [date, time, pieceId]);
  await event(pieceId, actor, "planejada", `${date} ${time} (calendário interno; nada é agendado externamente)`);
}

/** Pacote completo (ZIP). Só peça APROVADA e conforme AGORA. Registrado no histórico. Não publica nada. */
export async function exportPackage(pieceId, actor, deps) {
  const { piece, ver } = await current(pieceId);
  if (piece.status !== "aprovada") fail("NAO_APROVADA", "Só peças aprovadas podem ser exportadas");
  const c = await liveCompliance(pieceId, deps);
  if (c.status !== "apto") fail("CONFORMIDADE", "Exportação bloqueada: " + c.reasons.join("; "));
  const ctx = await productContext(piece.product_id, deps);
  const files = JSON.parse(ver.files);
  const slot = piece.planned_time || (await suggestSlot(piece.planned_date || new Date().toISOString().slice(0, 10)));
  const manifest = {
    tipo: piece.kind, versao: ver.version, produto: { id: ctx.product.id, titulo: ctx.product.title, loja: ctx.product.store },
    link_afiliada_exato: ver.link_url, texto_complementar: ver.caption, identificacao_publicitaria: AD_LABEL_TEXT,
    data_verificacao_preco: ver.verified_at || "preço não exibido na arte (sem verificação vigente)", validade_oferta: ver.valid_until || "não se aplica (sem preço na arte)",
    status_conformidade: { ...c }, sugestao_horario: { horario: slot, observacao: "rodízio interno; não se baseia em dados de audiência", data_planejada: piece.planned_date || null },
    brand_dna: JSON.parse(ver.brand_snapshot), arquivos: files.map((f) => ({ nome: f.name, sha256: f.sha256 })),
    aviso: "Pacote para uso MANUAL. Nada foi publicado ou agendado. Arte criada por layout (HTML/CSS), sem IA de imagem.", exportado_por: actor, exportado_em: new Date().toISOString(),
  };
  const zipFiles = [{ name: "pacote.json", data: JSON.stringify(manifest, null, 2) }, { name: "legenda.txt", data: ver.caption }, { name: "roteiro.txt", data: ver.script }, { name: "link-afiliada.txt", data: ver.link_url }, { name: "LEIA-ME.txt", data: `Pacote ${piece.kind} v${ver.version}\nProduto: ${ctx.product.title}\n${AD_LABEL_TEXT}\nLink exato em link-afiliada.txt (não altere nem encurte).\nVerificação do preço: ${manifest.data_verificacao_preco}\nValidade: ${manifest.validade_oferta}\nConformidade: ${c.status}\nSugestão de horário: ${slot} (interna)\n` }];
  for (const f of files) zipFiles.push({ name: f.name, data: fs.readFileSync(studioFilePath(f.file)) });
  await event(pieceId, actor, "exportada", `v${ver.version}`);
  return { zip: makeZip(zipFiles), name: safeName(`pacote-${piece.kind}-${piece.id}-v${ver.version}.zip`) };
}
export const pieceFiles = async (pieceId) => { const { ver } = await current(pieceId); return ver ? JSON.parse(ver.files) : []; };
