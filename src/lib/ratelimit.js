import { query, run } from "@/lib/db";
import { hashKey } from "@/lib/security";

// Bloqueio progressivo no login, guardado no banco. Chaves são hashes (sem IP/e-mail legíveis).
// Nunca bloqueia para sempre: espera 30 s a partir do limite, dobrando até 15 min; as falhas expiram em 15 min.
// Contra bloqueio malicioso da administradora: o limite por IP é baixo (5), mas o limite por e-mail é alto (20, ou 10
// se não há IP confiável), então um atacante precisa de muitas falhas vindas de IPs diferentes para atrasá-la.
const WINDOW_MS = 15 * 60 * 1000;
const BASE_S = 30;
const CAP_S = 15 * 60;

export function loginKeys(ip, email) {
  return ip
    ? [{ key: hashKey("ip:" + ip), free: 5 }, { key: hashKey("email:" + email), free: 20 }]
    : [{ key: hashKey("email:" + email), free: 10 }];
}

/** { locked, retryAfter } — retryAfter em segundos (use como Retry-After). */
export async function lockStatus(keys) {
  const now = Date.now();
  let retry = 0;
  for (const { key, free } of keys) {
    const rows = await query("SELECT ts FROM login_attempts WHERE key = ? AND ts > ? ORDER BY ts DESC", [key, now - WINDOW_MS]);
    if (rows.length >= free) {
      const wait = Math.min(CAP_S, BASE_S * 2 ** Math.min(20, rows.length - free));
      retry = Math.max(retry, Math.ceil((Number(rows[0].ts) + wait * 1000 - now) / 1000));
    }
  }
  return { locked: retry > 0, retryAfter: Math.max(0, retry) };
}

export async function recordFailure(keys) {
  const now = Date.now();
  for (const { key } of keys) await run("INSERT INTO login_attempts (key, ts) VALUES (?, ?)", [key, now]);
  await run("DELETE FROM login_attempts WHERE ts < ?", [now - WINDOW_MS]);
}

export async function clearFailures(keys) {
  for (const { key } of keys) await run("DELETE FROM login_attempts WHERE key = ?", [key]);
}
