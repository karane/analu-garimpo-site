// Criptografia/assinatura do canal runtime↔painel. Módulo PURO (só node:crypto), usado também pelos testes.
import crypto from "node:crypto";
export const sha256hex = (b) => crypto.createHash("sha256").update(b).digest("hex");
export const genSecret = () => crypto.randomBytes(32).toString("hex");
export const genServiceId = () => "svc-" + crypto.randomBytes(6).toString("hex");

function key(authSecret) {
  if (!authSecret) throw new Error("AUTH_SECRET não configurado");
  return Buffer.from(crypto.hkdfSync("sha256", authSecret, "garimpo-agent-v1", "secret-enc", 32));
}
/** O painel precisa do segredo para conferir HMAC: guarda cifrado (AES-256-GCM) com chave derivada do AUTH_SECRET. */
export function encryptSecret(secret, authSecret) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key(authSecret), iv);
  const ct = Buffer.concat([c.update(secret, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}
export function decryptSecret(enc, authSecret) {
  const b = Buffer.from(enc, "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", key(authSecret), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
export const canonical = ({ method, path, ts, nonce, idem, bodyHash }) => [method.toUpperCase(), path, String(ts), nonce, idem || "", bodyHash].join("\n");
export const sign = (secret, parts) => crypto.createHmac("sha256", secret).update(canonical(parts)).digest("hex");
export function verifySig(secret, parts, sig) {
  const a = Buffer.from(sign(secret, parts), "hex"), b = Buffer.from(String(sig), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
