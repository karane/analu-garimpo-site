// Códigos de recuperação de uso único. Só o hash (HMAC com o segredo do servidor) fica no banco;
// o código em claro aparece UMA vez, na hora da geração, e nunca é registrado em log.
import crypto from "node:crypto";
import { query, run } from "@/lib/db";
import { hashKey } from "@/lib/security";

const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sem 0/O/1/I/L
const norm = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const hashCode = (code) => hashKey("recovery:" + norm(code));

function newCode() {
  const bytes = crypto.randomBytes(10);
  let out = "";
  for (const b of bytes) out += ALPHA[b % ALPHA.length];
  return out.slice(0, 5) + "-" + out.slice(5);
}

/** Gera 10 códigos novos e invalida os anteriores ainda não usados. Retorna os códigos em claro (mostrar uma vez). */
export async function generateRecoveryCodes(n = 10) {
  await run("DELETE FROM recovery_codes WHERE used_at IS NULL");
  const codes = Array.from({ length: n }, newCode);
  for (const c of codes) await run("INSERT INTO recovery_codes (code_hash, created_at) VALUES (?, ?)", [hashCode(c), Date.now()]);
  return codes;
}

/** Consome um código válido (atômico: só um consumo por código). */
export async function consumeRecoveryCode(input) {
  if (norm(input).length !== 10) return false;
  const r = await run("UPDATE recovery_codes SET used_at = ? WHERE code_hash = ? AND used_at IS NULL", [Date.now(), hashCode(input)]);
  return r.rowsAffected === 1;
}

export async function remainingRecoveryCodes() {
  const [r] = await query("SELECT COUNT(*) n FROM recovery_codes WHERE used_at IS NULL");
  return Number(r.n);
}
