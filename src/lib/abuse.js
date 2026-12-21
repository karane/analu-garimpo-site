import crypto from "node:crypto";
import { clientIp } from "@/lib/clientip";

// Proteção contra requisições abusivas nos endpoints públicos (/api/click e /api/view),
// SEM guardar dado pessoal: o IP só existe na memória do servidor, já "embaralhado" com um sal
// aleatório criado a cada inicialização e nunca gravado. Nada disso vai para o banco ou para logs.
// Limite: é por instância do servidor (em ambiente serverless cada instância conta separado),
// então reduz abuso simples, mas não impede um ataque distribuído.

const SALT = crypto.randomBytes(16).toString("hex");
const buckets = new Map(); // chave -> { n, reset }
const MAX_KEYS = 20000;

function hit(key, limit, windowMs) {
  const now = Date.now();
  if (buckets.size > MAX_KEYS) {
    for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    if (buckets.size > MAX_KEYS) buckets.clear(); // proteção de memória
  }
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  b.n += 1;
  return b.n <= limit;
}

export function clientKey(request) {
  const ip = clientIp((k) => request.headers.get(k)) || "sem-ip-confiavel";
  return crypto.createHash("sha256").update(SALT + ip).digest("hex").slice(0, 16);
}

/** Aceita só requisições vindas do próprio site (Origin/Sec-Fetch-Site) e de tamanho pequeno. */
export function sameSiteRequest(request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = request.headers.get("origin");
  if (origin) {
    const host = request.headers.get("host");
    try {
      if (new URL(origin).host !== host) return false;
    } catch {
      return false;
    }
  }
  const len = Number(request.headers.get("content-length") || 0);
  return len <= 2048;
}

/**
 * Retorna true se pode contar. Três travas:
 *  - por visitante: 30 eventos/min no total;
 *  - por visitante+item: o mesmo clique só conta 1x a cada 10 s (duplo clique/loop);
 *  - por item (global): no máximo 120/min (teto de inflação por robôs).
 */
export function allowEvent(request, item) {
  const who = clientKey(request);
  return (
    hit(`u:${who}`, 30, 60_000) &&
    hit(`ui:${who}:${item}`, 1, 10_000) &&
    hit(`i:${item}`, 120, 60_000)
  );
}
