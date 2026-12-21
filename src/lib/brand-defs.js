// Definições puras do Brand DNA (sem banco). NENHUM valor oficial é pré-cadastrado: paleta, fontes e logotipos
// só existem depois de cadastrados, confirmados (campo "fonte") e aprovados por uma pessoa.
export const BRAND_KINDS = {
  paleta: "Paleta de cores", tipografia: "Tipografia", logotipo: "Logotipos", identidade: "Identidade visual oficial",
  ref_instagram: "Referência do nosso Instagram", ref_externa: "Referência externa", exemplo_aprovado: "Criativo aprovado",
  exemplo_rejeitado: "Criativo rejeitado", checklist: "Checklist (carrosséis lucrativos)", estrategia: "Estratégia de conteúdo viral",
  padrao_story: "Padrão de Stories", padrao_reel: "Padrão de Reels", padrao_carrossel: "Padrão de carrosséis", padrao_anuncio: "Padrão de anúncios",
  tom_de_voz: "Tom de voz", preferencia_diretoria: "Preferência da diretoria", historico_produto: "Histórico de produto publicado", aprendizado: "Aprendizado criativo",
};
// Elementos "oficiais": exigem origem confirmada (campo fonte) para serem aprovados.
export const OFFICIAL_KINDS = ["paleta", "tipografia", "logotipo", "identidade"];
// Mínimo para produzir criativos: estes três precisam estar aprovados como regra obrigatória.
export const REQUIRED_FOR_CREATIVES = ["paleta", "tipografia", "logotipo"];
export const RULE_LEVELS = { obrigatoria: "Regra obrigatória", preferencia: "Preferência flexível", hipotese: "Hipótese a testar" };
export const STATUSES = { rascunho: "Rascunho", aprovado: "Aprovado", arquivado: "Arquivado" };

export const ASSET_LIMIT = 5 * 1024 * 1024;
// Só tipos que sabemos validar pelos primeiros bytes. SVG fica de fora (pode conter script).
const SIGS = [
  ["image/png", (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "png"],
  ["image/jpeg", (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, "jpg"],
  ["image/webp", (b) => b.length > 12 && b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP", "webp"],
  ["application/pdf", (b) => b.length > 5 && b.subarray(0, 5).toString("latin1") === "%PDF-", "pdf"],
];
/** Detecta o tipo pelo conteúdo (ignora nome/extensão/Content-Type enviados). */
export function sniffAsset(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return { ok: false, reason: "Arquivo vazio" };
  if (buf.length > ASSET_LIMIT) return { ok: false, reason: "Arquivo acima de 5 MB" };
  const hit = SIGS.find(([, test]) => test(buf));
  if (!hit) return { ok: false, reason: "Tipo não permitido (aceitos: PNG, JPG, WebP, PDF)" };
  return { ok: true, mime: hit[0], ext: hit[2] };
}
export function validUrl(u) {
  if (!u) return true;
  try { return new URL(u).protocol === "https:"; } catch { return false; }
}
