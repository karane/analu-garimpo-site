// Registro de eventos de segurança. NUNCA grava senhas, códigos, tokens, cookies nem segredos.
import crypto from "node:crypto";
import { query } from "@/lib/db";
import { appendAudit } from "@/lib/auditlog";

const clean = (v, n) => String(v ?? "").replace(/[\r\n\t]+/g, " ").slice(0, n);

export async function logSecurity(event, actor = null, detail = "") {
  try {
    await appendAudit("security_log", { event: clean(event, 60), actor: actor ? clean(actor, 120) : null, detail: clean(detail, 400) });
  } catch {
    /* o registro nunca pode derrubar a ação principal */
  }
}

export async function recentSecurity(limit = 50) {
  return query("SELECT * FROM security_log ORDER BY id DESC LIMIT ?", [limit]);
}

/** Chaves de limite de tentativas guardadas só como hash (sem IP nem e-mail legíveis no banco). */
export function hashKey(raw) {
  const pepper = process.env.AUTH_SECRET || "dev-pepper";
  return crypto.createHmac("sha256", pepper).update(String(raw)).digest("hex").slice(0, 32);
}
