import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import crypto from "node:crypto";
import { query, run } from "@/lib/db";

const COOKIE = "garimpo_admin";
const DEV = process.env.NODE_ENV !== "production";

function secret() {
  const s = process.env.AUTH_SECRET || (DEV ? "dev-only-secret-change-me-dev-only-secret" : "");
  if (!s) return null;
  return new TextEncoder().encode(s);
}

/** Confere e-mail e senha. Em produção só funciona com as variáveis de ambiente. */
export async function checkCredentials(email, password) {
  let adminEmail = process.env.ADMIN_EMAIL;
  let hash = process.env.ADMIN_PASSWORD_HASH;
  if (DEV && !adminEmail) {
    adminEmail = "admin@garimpo.local";
    hash = bcrypt.hashSync("garimpo-dev", 4);
  }
  if (!adminEmail || !hash) return false;
  // sempre compara o hash, para não revelar por tempo se o e-mail existe
  const passOk = await bcrypt.compare(String(password), hash);
  return passOk && String(email).trim().toLowerCase() === adminEmail.toLowerCase();
}

const TTL_S = 60 * 60 * 8;
const FRESH_MS = 10 * 60 * 1000; // reautenticação exigida para ações críticas após 10 min

/** Cria a sessão: registro no servidor (revogável) + cookie assinado com o id. */
export async function createSession(who = "admin") {
  const key = secret();
  if (!key) throw new Error("AUTH_SECRET não configurado");
  const jti = crypto.randomBytes(24).toString("hex");
  const now = Date.now();
  await run("INSERT INTO admin_sessions (id, who, created_at, expires_at, auth_at) VALUES (?, ?, ?, ?, ?)", [jti, String(who).slice(0, 120), now, now + TTL_S * 1000, now]);
  await run("DELETE FROM admin_sessions WHERE expires_at < ?", [now - 7 * 86400000]); // limpeza de sessões antigas
  const token = await new SignJWT({ role: "admin" })
    .setSubject(String(who).slice(0, 120))
    .setJti(jti)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(key);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "strict", secure: !DEV, path: "/", maxAge: TTL_S });
}

let fpPromise = null; // uma única verificação por processo, mesmo com requisições simultâneas
/** Se e-mail, senha, chave TOTP ou segredo de sessão mudarem no ambiente, todas as sessões anteriores são revogadas. */
function checkCredentialFingerprint() {
  fpPromise ||= doFingerprintCheck().catch((e) => { fpPromise = null; throw e; });
  return fpPromise;
}
async function doFingerprintCheck() {
  const fp = crypto.createHmac("sha256", process.env.AUTH_SECRET || "dev").update([process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD_HASH, process.env.ADMIN_TOTP_SECRET].map((v) => v || "-").join("|")).digest("hex");
  const [old] = await query("SELECT value FROM settings WHERE key = 'cred_fp'");
  if (old && old.value !== fp) {
    const r = await run("UPDATE admin_sessions SET revoked_at = ? WHERE revoked_at IS NULL", [Date.now()]);
    const { logSecurity } = await import("@/lib/security");
    await logSecurity("credenciais_alteradas", null, `${r.rowsAffected} sessão(ões) encerrada(s) automaticamente`);
  }
  if (!old || old.value !== fp) await run("INSERT INTO settings (key, value) VALUES ('cred_fp', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [fp]);
}

async function currentSession() {
  await checkCredentialFingerprint();
  const key = secret();
  const token = (await cookies()).get(COOKIE)?.value;
  if (!key || !token) return null;
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    if (!payload.jti) return null; // sessões antigas, sem registro no servidor, não valem mais
    const [row] = await query("SELECT * FROM admin_sessions WHERE id = ?", [String(payload.jti)]);
    if (!row || row.revoked_at || Number(row.expires_at) < Date.now()) return null;
    return row;
  } catch {
    return null;
  }
}

/** Encerra a sessão atual no servidor (o cookie roubado deixa de valer) e apaga o cookie. */
export async function destroySession() {
  const s = await currentSession();
  if (s) await run("UPDATE admin_sessions SET revoked_at = ? WHERE id = ?", [Date.now(), s.id]);
  (await cookies()).delete(COOKIE);
}

/** Encerra TODAS as sessões ativas. Retorna quantas foram encerradas. */
export async function revokeAllSessions() {
  const r = await run("UPDATE admin_sessions SET revoked_at = ? WHERE revoked_at IS NULL AND expires_at > ?", [Date.now(), Date.now()]);
  return r.rowsAffected;
}

/** Encerra todas as sessões, exceto a atual (após mudanças de segurança). */
export async function revokeOtherSessions() {
  const cur = await currentSessionId();
  const r = await run("UPDATE admin_sessions SET revoked_at = ? WHERE revoked_at IS NULL AND expires_at > ? AND id != ?", [Date.now(), Date.now(), cur || ""]);
  return r.rowsAffected;
}

export async function listSessions() {
  return query("SELECT id, who, created_at, expires_at, auth_at, revoked_at FROM admin_sessions WHERE revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC", [Date.now()]);
}

export async function currentSessionId() {
  return (await currentSession())?.id || null;
}

export async function isAdmin() {
  return !!(await currentSession());
}

/** Use no início de toda página e server action do painel. */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}

/** Para ações críticas (links de afiliada, permissões, exclusões, ações em massa): exige autenticação recente. */
export async function requireFreshAuth(next = "/admin") {
  const s = await currentSession();
  if (!s) redirect("/admin/login");
  if (Date.now() - Number(s.auth_at) > FRESH_MS) redirect("/admin/reautenticar?next=" + encodeURIComponent(next));
}

export async function markFreshAuth() {
  const s = await currentSession();
  if (s) await run("UPDATE admin_sessions SET auth_at = ? WHERE id = ?", [Date.now(), s.id]);
}

/** Quem está logada (para registrar responsável por aprovações). */
export async function adminName() {
  return (await currentSession())?.who || null;
}
