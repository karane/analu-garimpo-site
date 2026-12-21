// Criptografia local gratuita de backups (sem dependências): scrypt (senha → chave) + AES-256-GCM. Formato:
// "GSBK1" | salt(16) | iv(12) | tag(16) | texto cifrado. A senha NUNCA é gravada: vem de BACKUP_PASSPHRASE no momento do uso.
// Quem perder a senha perde os dados cifrados: não há recuperação (por desenho). Veja docs/security/criptografia-e-chaves.md.
import crypto from "node:crypto";
const MAGIC = Buffer.from("GSBK1");
const KEY = (pass, salt) => crypto.scryptSync(pass, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
export function checkPassphrase(p) {
  if (typeof p !== "string" || p.length < 12) throw new Error("senha curta: use ao menos 12 caracteres (de preferência 5+ palavras aleatórias)");
}
export function encryptBuffer(plain, pass) {
  checkPassphrase(pass);
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", KEY(pass, salt), iv);
  c.setAAD(MAGIC);
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), ct]);
}
export function decryptBuffer(blob, pass) {
  if (blob.length < 49 || !blob.subarray(0, 5).equals(MAGIC)) throw new Error("arquivo não é um backup cifrado deste sistema");
  const d = crypto.createDecipheriv("aes-256-gcm", KEY(pass, blob.subarray(5, 21)), blob.subarray(21, 33));
  d.setAAD(MAGIC); d.setAuthTag(blob.subarray(33, 49));
  try { return Buffer.concat([d.update(blob.subarray(49)), d.final()]); } catch { throw new Error("senha incorreta ou arquivo adulterado"); }
}
