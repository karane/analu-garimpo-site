// TOTP (RFC 6238, HMAC-SHA1, 6 dígitos, 30 s) com a biblioteca crypto do Node: sem dependência externa.
import crypto from "node:crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function randomSecret() {
  const buf = crypto.randomBytes(20);
  let bits = "", out = "";
  for (const b of buf) bits += b.toString(2).padStart(8, "0");
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out; // 32 caracteres
}

function decode(b32) {
  let bits = "";
  for (const ch of String(b32).replace(/[\s=]/g, "").toUpperCase()) {
    const v = B32.indexOf(ch);
    if (v < 0) return null;
    bits += v.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function codeAt(secretB32, step) {
  const key = decode(secretB32);
  if (!key || key.length < 10) return null;
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac("sha1", key).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

/** Retorna o passo (step) aceito ou null. Tolera ±1 passo de diferença de relógio. O chamador impede reuso do passo. */
export function verifyTotp(secretB32, code, now = Date.now()) {
  const c = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const cur = Math.floor(now / 30000);
  for (const s of [cur, cur - 1, cur + 1]) {
    const exp = codeAt(secretB32, s);
    if (exp && crypto.timingSafeEqual(Buffer.from(exp), Buffer.from(c))) return s;
  }
  return null;
}

export const mfaSecret = () => (process.env.ADMIN_TOTP_SECRET || "").trim();
export const mfaEnabled = () => !!mfaSecret();
export const otpauthUri = (secret, account = "admin") =>
  `otpauth://totp/Garimpo%20Society:${encodeURIComponent(account)}?secret=${secret}&issuer=Garimpo%20Society&digits=6&period=30`;
