// Campos estruturados ("meta") dos itens do Brand DNA, validados por tipo. Módulo PURO.
// Nada é presumido: paleta/fontes só existem se uma pessoa cadastrou. Referências só aceitam análise quando a análise está autorizada.
const HEX = /^#[0-9a-fA-F]{6}$/;
const FONT = /^[A-Za-zÀ-ÿ0-9 _-]{1,60}$/;
export const COLOR_KEYS = ["fundo", "texto", "destaque", "apoio"];
export const NICHES = ["moda", "casa", "beleza", "organizacao", "tecnologia", "bebes", "pets", "presentes", "outro"];
export const FORMATS = ["story", "reel", "carrossel", "post", "anuncio", "outro"];
const str = (v, n) => String(v ?? "").trim().slice(0, n);

export function validateMeta(kind, raw) {
  if (raw == null || raw === "") return { ok: true, meta: null };
  const m = typeof raw === "string" ? (() => { try { return JSON.parse(raw); } catch { return undefined; } })() : raw;
  if (!m || typeof m !== "object" || Array.isArray(m)) return { ok: false, error: "meta inválido" };
  if (kind === "paleta") {
    const colors = {};
    for (const k of COLOR_KEYS) { const v = m.colors?.[k]; if (v == null || v === "") continue; if (!HEX.test(v)) return { ok: false, error: `cor "${k}" deve ser #RRGGBB` }; colors[k] = v.toLowerCase(); }
    return Object.keys(colors).length ? { ok: true, meta: { colors } } : { ok: true, meta: null };
  }
  if (kind === "tipografia") {
    const out = {};
    for (const k of ["titulo", "corpo"]) { const v = m[k]; if (v == null || v === "") continue; if (!FONT.test(v)) return { ok: false, error: `fonte "${k}" inválida` }; out[k] = v; }
    return Object.keys(out).length ? { ok: true, meta: out } : { ok: true, meta: null };
  }
  if (kind === "ref_instagram" || kind === "ref_externa") {
    const out = { analysis_authorized: m.analysis_authorized === true };
    if (m.niche) { if (!NICHES.includes(m.niche)) return { ok: false, error: "nicho inválido" }; out.niche = m.niche; }
    if (m.format) { if (!FORMATS.includes(m.format)) return { ok: false, error: "formato inválido" }; out.format = m.format; }
    out.authorization_note = str(m.authorization_note, 300) || undefined;
    const analysis = { hook: str(m.hook, 300), composition: str(m.composition, 300), strategy: str(m.strategy, 500) };
    const hasAnalysis = Object.values(analysis).some(Boolean);
    if (hasAnalysis && !out.analysis_authorized) return { ok: false, error: "análise de referência só pode ser registrada quando a análise está autorizada (informe a base da autorização)" };
    if (hasAnalysis && !out.authorization_note) return { ok: false, error: "informe como a análise foi autorizada (ex.: conteúdo próprio, link compartilhado manualmente, API oficial)" };
    Object.assign(out, analysis);
    const metrics = [];
    for (const x of Array.isArray(m.metrics) ? m.metrics.slice(0, 20) : []) {
      const name = str(x?.name, 60), value = str(x?.value, 60), src = str(x?.source, 200), at = str(x?.verified_at, 10);
      if (!name || !value) return { ok: false, error: "métrica sem nome ou valor" };
      if (!src || !/^\d{4}-\d{2}-\d{2}$/.test(at)) return { ok: false, error: "métrica só vale com fonte e data da verificação (AAAA-MM-DD)" };
      metrics.push({ name, value, source: src, verified_at: at });
    }
    if (metrics.length) out.metrics = metrics;
    return { ok: true, meta: out };
  }
  if (kind === "aprendizado") {
    const refs = (Array.isArray(m.refs) ? m.refs : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 20);
    const scope = ["gancho", "composicao", "estrategia", "formato", "tom"].includes(m.scope) ? m.scope : null;
    return { ok: true, meta: { refs, scope } };
  }
  return { ok: false, error: "este tipo não usa campos estruturados" };
}
export const META_KINDS = ["paleta", "tipografia", "ref_instagram", "ref_externa", "aprendizado"];
