// Autenticação dos serviços de agentes: identificação individual, HMAC, expiração, anti-replay, limite por minuto,
// revogação imediata e rotação. Cada pedido consulta o banco: revogar/pausar vale na hora.
import { query, run } from "@/lib/db";
import { logSecurity } from "@/lib/security";
import { encryptSecret, decryptSecret, genSecret, genServiceId, sha256hex, verifySig } from "@/lib/agent-crypto";

const SECRET = () => process.env.AUTH_SECRET || (process.env.NODE_ENV !== "production" ? "dev-only-secret-change-me-dev-only-secret" : "");
export const SKEW_MS = 5 * 60 * 1000;
const fails = new Map(); // id → [timestamps] (freio de força bruta por serviço, em memória)

export async function createService(name, actor) {
  const id = genServiceId(), secret = genSecret();
  await run("INSERT INTO agent_services (id,name,secret_enc) VALUES (?,?,?)", [id, String(name).trim().slice(0, 80) || "serviço", encryptSecret(secret, SECRET())]);
  await logSecurity("agente_servico_criado", actor, id);
  return { id, secret };
}
/** Rotação: nova credencial vale na hora; a anterior deixa de valer imediatamente. */
export async function rotateService(id, actor) {
  const secret = genSecret();
  const r = await run("UPDATE agent_services SET secret_enc=?, key_version=key_version+1, rotated_at=datetime('now') WHERE id=? AND status='ativa'", [encryptSecret(secret, SECRET()), id]);
  if (!r.rowsAffected) throw new Error("serviço inexistente ou revogado");
  await logSecurity("agente_credencial_rotacionada", actor, id);
  return { id, secret };
}
export async function revokeService(id, actor) {
  await run("UPDATE agent_services SET status='revogada', revoked_at=datetime('now') WHERE id=?", [id]);
  await logSecurity("agente_servico_revogado", actor, id);
}
export const listServices = () => query("SELECT id,name,status,paused,key_version,max_per_min,max_file_bytes,max_total_bytes,created_at,rotated_at,revoked_at,last_seen_at FROM agent_services ORDER BY created_at DESC");
export async function setPaused(id, on, actor) { await run("UPDATE agent_services SET paused=? WHERE id=?", [on ? 1 : 0, id]); await logSecurity(on ? "agente_pausado" : "agente_retomado", actor, id); }
export async function globalPaused() { const [r] = await query("SELECT value FROM settings WHERE key='agents_paused'"); return r?.value !== "0"; } // padrão: PAUSADO
export async function setGlobalPaused(on, actor) { await run("INSERT INTO settings(key,value) VALUES('agents_paused',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [on ? "1" : "0"]); await logSecurity(on ? "agentes_pausa_global" : "agentes_retomada_global", actor, ""); }

const fail = (status, code) => ({ ok: false, status, code });
/** Autentica um pedido. `raw` = corpo exato recebido (Buffer). Retorna { ok, service } ou { ok:false, status, code }. */
export async function authenticateAgent(req, raw, now = Date.now()) {
  const h = (k) => req.headers.get(k) || "";
  const id = h("x-agent-id"), ts = Number(h("x-timestamp")), nonce = h("x-nonce"), idem = h("x-idempotency-key"), sig = h("x-signature");
  if (!/^svc-[a-f0-9]{12}$/.test(id) || !/^[a-f0-9]{32}$/.test(nonce) || !/^[a-f0-9]{64}$/.test(sig) || !/^[A-Za-z0-9._-]{0,80}$/.test(idem) || !Number.isFinite(ts)) return fail(401, "credencial_invalida");
  const recent = (fails.get(id) || []).filter((x) => now - x < 60000);
  if (recent.length >= 10) return fail(429, "muitas_falhas");
  const [svc] = await query("SELECT * FROM agent_services WHERE id = ?", [id]);
  const bad = async (why) => { fails.set(id, [...recent, now]); await logSecurity("agente_auth_falhou", null, `${id.slice(0, 16)} ${why}`); return fail(401, "credencial_invalida"); };
  if (!svc || svc.status !== "ativa") return bad(svc ? "revogada" : "desconhecida");
  if (Math.abs(now - ts) > SKEW_MS) return bad("expirada");
  let secret; try { secret = decryptSecret(svc.secret_enc, SECRET()); } catch { return bad("segredo_ilegivel"); }
  const url = new URL(req.url);
  if (!verifySig(secret, { method: req.method, path: url.pathname, ts, nonce, idem, bodyHash: sha256hex(raw) }, sig)) return bad("assinatura");
  // anti-replay: cada nonce só vale uma vez dentro da janela
  const ins = await run("INSERT OR IGNORE INTO agent_nonces (service_id,nonce,at) VALUES (?,?,?)", [id, nonce, now]);
  if (!ins.rowsAffected) { await logSecurity("agente_replay", null, id); return fail(401, "replay"); }
  if (Math.random() < 0.05) await run("DELETE FROM agent_nonces WHERE at < ?", [now - 2 * SKEW_MS]);
  const [{ n }] = await query("SELECT COUNT(*) n FROM agent_nonces WHERE service_id=? AND at>?", [id, now - 60000]);
  if (n > svc.max_per_min) return fail(429, "limite_por_minuto");
  await run("UPDATE agent_services SET last_seen_at=datetime('now') WHERE id=?", [id]);
  fails.delete(id);
  return { ok: true, service: svc, idem };
}
export { sha256hex };
