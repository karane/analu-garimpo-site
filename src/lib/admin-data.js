// Funções de leitura e regras de apoio do painel. Só leitura: nada aqui altera dados nem libera publicação.
import { query } from "@/lib/db";
import { getPlatforms, canPublish, parseLinkDomains, priceFresh } from "@/lib/platforms";

export const DAY = 86400000;

// "AAAA-MM-DDTHH:mm" digitado no painel é horário de Brasília.
export function parseLocal(s) {
  if (!s) return null;
  const t = Date.parse(String(s).length === 16 ? `${s}:00-03:00` : s);
  return Number.isFinite(t) ? t : null;
}

export function lastCheckMs(p) {
  const a = parseLocal(p.i_checked_at);
  const b = p.price_checked_at ? Date.parse(p.price_checked_at) : null;
  const m = Math.max(a || 0, Number.isFinite(b) ? b : 0);
  return m || null;
}

// Conferência vencida = nunca conferido, ou última conferência mais antiga que a validade da plataforma.
export function needsRecheck(p, plat, now = Date.now()) {
  const t = lastCheckMs(p);
  const ttl = (Number(plat?.price_ttl_hours) || 168) * 3600 * 1000;
  return !t || now - t > ttl;
}

export function fmtDateTime(ms) {
  if (!ms) return null;
  return new Date(ms).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

// Fonte ÚNICA dos requisitos de uma plataforma: a contagem "X de N" e a lista "o que falta" saem do mesmo vetor.
export function platformRequirements(pl) {
  const domains = (parseLinkDomains(pl?.link_domains) || []).length;
  return [
    { k: "status", label: "Status marcado como aprovado", ok: pl?.status === "aprovado" },
    { k: "doc", label: "Documento oficial registrado (URL)", ok: !!pl?.doc_url },
    { k: "date", label: "Data da verificação", ok: !!pl?.verified_at },
    { k: "proof", label: "Protocolo ou comprovação", ok: !!pl?.proof },
    { k: "media", label: "Mídia (este site) aprovada pelo programa", ok: !!pl?.media_approved },
    { k: "domains", label: "Domínio permitido para os links", ok: domains > 0 },
    { k: "perm", label: "Permissão \"Publicação no site\" válida (aba Permissões)", ok: !!pl?.perm?.publicar_site?.allowed },
  ];
}
export const platformChecklist = platformRequirements; // compatibilidade

export function productIssues(p, plat, now = Date.now()) {
  const missing = [];
  if (!p.description) missing.push("descrição");
  if (!p.i_category) missing.push("categoria");
  if (!p.i_seller) missing.push("vendedor");
  if (!p.i_orig_url) missing.push("URL original");
  if (!p.i_priority) missing.push("prioridade");
  return {
    semImagem: !(p.image_url && p.image_authorized),
    semComissao: p.i_comm_pct == null && p.i_comm_est == null,
    incompleto: missing.length > 0,
    missing,
    reconferir: needsRecheck(p, plat, now),
    precoVencido: p.price != null && !!p.price_verified && !priceFresh(p, plat, now),
    plataforma: !canPublish(plat),
  };
}

/** Carrega tudo o que as telas administrativas precisam (somente leitura). */
export async function loadAdmin() {
  const [products, platforms] = await Promise.all([query("SELECT * FROM products ORDER BY id DESC"), getPlatforms()]);
  const now = Date.now();
  const rows = products.map((p) => {
    const plat = platforms[p.store] || {};
    const last = lastCheckMs(p);
    return {
      raw: p,
      issues: productIssues(p, plat, now),
      lastCheck: last,
      publishable: canPublish(plat),
    };
  });
  return { rows, platforms, now };
}

export const brl = (n) => (n == null ? null : Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
export const pct = (n) => (n == null ? null : `${Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`);

export function lastDays(n) {
  const out = [];
  const now = Date.now();
  for (let i = n - 1; i >= 0; i--) out.push(new Date(now - i * DAY).toISOString().slice(0, 10));
  return out;
}
