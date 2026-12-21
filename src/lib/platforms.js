import net from "node:net";
import { query } from "@/lib/db";
import { loadPermissionRows, evaluateStore } from "@/lib/governance";
import { STORE_KEYS } from "@/lib/perm-defs";

/** Mapa { shopee: {...}, ... } com a conformidade de cada plataforma. */
export async function getPlatforms() {
  const [rows, permRows] = await Promise.all([query("SELECT * FROM platforms"), loadPermissionRows()]);
  // "perm": permissões da Central de Conformidade já avaliadas AGORA (validade, evidência, aprovação).
  return Object.fromEntries(rows.filter((r) => STORE_KEYS.includes(r.store)).map((r) => [r.store, { ...r, perm: evaluateStore(permRows[r.store]) }]));
}

// Regra interna: divulgação em grupos de WhatsApp/Telegram permanece BLOQUEADA para o Mercado Livre
// até a conta ter os termos aplicáveis confirmados por escrito. Para liberar, é preciso mudar este código
// de propósito (não basta marcar uma caixa).
export const GROUPS_LOCKED = ["mercado_livre"];

/** Domínios permitidos: lista de hostnames "puros" (sem esquema, caminho, porta, curinga, IP ou IDN). */
export function parseLinkDomains(raw) {
  const out = [];
  for (const part of String(raw || "").split(/[,\s]+/)) {
    const d = part.trim().toLowerCase().replace(/\.$/, "");
    if (!d) continue;
    if (!/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(d)) return null; // formato inválido
    if (net.isIP(d)) return null;
    if (d.includes("xn--")) return null; // evita domínios com caracteres parecidos (homógrafos)
    out.push(d);
  }
  return [...new Set(out)];
}

/** Pode publicar produtos desta plataforma? Só com status "aprovado", mídia aprovada E domínios cadastrados. */
export function canPublish(p) {
  return (
    !!p && p.status === "aprovado" && !!p.media_approved && (parseLinkDomains(p.link_domains) || []).length > 0 &&
    !!p.perm?.publicar_site?.allowed // permissão "Publicação no site" válida na Central de Conformidade
  );
}

/** Preço só pode aparecer com permissão explícita da plataforma. */
export function canShowPrice(store, p) {
  return !!p && !!p.prices_allowed && !!p.perm?.precos?.allowed && canPublish(p);
}

export function canShowImage(p) {
  return !!p && !!p.images_allowed && !!p.perm?.imagens?.allowed && canPublish(p);
}

export function canShowVideo(p) {
  return !!p && !!p.images_allowed && !!p.perm?.videos?.allowed && canPublish(p);
}

/** Desconto/preço original: exige permissão própria, além da de preços. */
export function canShowDiscount(store, p) {
  return canShowPrice(store, p) && !!p.perm?.descontos?.allowed;
}

// Decisão da titular (17/12/2026): o preço aparece sempre com a data da conferência; passados 7 dias o card
// continua no ar e mostra "Ver o preço de hoje" no lugar do valor. O preço ANTIGO continua exigindo prova.
export const PRICE_TTL_HOURS = 168;

/** Preço conferido ainda dentro da validade? (TTL por plataforma, padrão 7 dias). */
export function priceFresh(product, plat, now = Date.now()) {
  if (!product.price_verified || product.price == null || !product.price_checked_at) return false;
  const t = Date.parse(product.price_checked_at);
  if (!Number.isFinite(t)) return false;
  const ttl = Math.max(1, Number(plat?.price_ttl_hours) || PRICE_TTL_HOURS) * 3600 * 1000;
  return now - t >= 0 && now - t <= ttl;
}

/**
 * Valida o link de afiliado: https, porta padrão, sem usuário/senha, hostname ASCII e IGUAL a um domínio
 * cadastrado ou subdomínio dele (o ponto antes impede "meusite-shopee.com.br" de passar por "shopee.com.br").
 * Sem domínios cadastrados, nada passa. Retorna a URL original (sem alterar nada) ou null.
 */
export function validAffiliateUrl(raw, linkDomains) {
  let u;
  try {
    u = new URL(String(raw || "").trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  if (u.port && u.port !== "443") return null;
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (net.isIP(host) || host.includes("xn--")) return null;
  const allowed = parseLinkDomains(linkDomains);
  if (!allowed || allowed.length === 0) return null;
  if (!allowed.some((d) => host === d || host.endsWith("." + d))) return null;
  return String(raw).trim(); // preserva integralmente a URL fornecida pela plataforma
}
