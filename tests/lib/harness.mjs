// Ambiente de teste isolado: banco temporário + servidor de produção local em porta própria.
// Só dados fictícios; nenhuma credencial real. O banco é apagado ao final.
import { spawn, execSync } from "node:child_process";
import { tmpdir } from "node:os";
import { rmSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import bcrypt from "bcryptjs";
const require = createRequire(import.meta.url);
const { createClient } = require("@libsql/client");

export const PORT = Number(process.env.TEST_PORT || 3002);
export const BASE = `http://localhost:${PORT}`;
export const ADMIN = { email: "teste@garimpo.local", password: "senha-de-teste-fictícia" };

export function counter() {
  const c = { pass: 0, fail: 0 };
  c.t = (name, cond) => { console.log((cond ? "PASS " : "FAIL ") + name); cond ? c.pass++ : c.fail++; };
  c.end = (label) => { console.log(`\n${label}: ${c.pass} passaram, ${c.fail} falharam`); return c.fail ? 1 : 0; };
  return c;
}

export async function startEnv(name, extraEnv = {}) {
  const file = `${tmpdir().replace(/\\/g, "/")}/garimpo-test-${name}-${process.pid}.db`;
  const env = { ...process.env, TURSO_DATABASE_URL: `file:${file}`, ADMIN_EMAIL: ADMIN.email, ADMIN_PASSWORD_HASH: bcrypt.hashSync(ADMIN.password, 4), AUTH_SECRET: "segredo-de-teste-apenas-local-0123456789abcdef", NODE_ENV: "production", ...extraEnv };
  delete env.TURSO_AUTH_TOKEN;
  let srv;
  const boot = async (e) => {
    srv = spawn("npx", ["next", "start", "-p", String(PORT)], { env: e, shell: true, stdio: "ignore", detached: process.platform !== "win32" });
    let up = false;
    for (let i = 0; i < 60 && !up; i++) { try { await fetch(BASE + "/"); up = true; } catch { await new Promise((r) => setTimeout(r, 750)); } }
    if (!up) throw new Error("servidor de teste não subiu (rode npm run build antes)");
  };
  const kill = async () => {
    if (!srv) return;
    try {
      if (process.platform === "win32") execSync(`taskkill /F /T /PID ${srv.pid}`, { stdio: "ignore" });
      else process.kill(-srv.pid, "SIGKILL");
    } catch { try { srv.kill(); } catch {} }
    await new Promise((r) => setTimeout(r, 2000));
  };
  // porta ocupada por servidor antigo = testar o banco errado: falha cedo
  if (await fetch(BASE + "/").then(() => true, () => false)) throw new Error(`porta ${PORT} já está em uso (servidor de teste antigo?). Encerre-o antes.`);
  await boot(env);
  const db = createClient({ url: `file:${file}` });
  // o servidor cria o esquema na primeira requisição: espera terminar (80 permissões = 4 lojas × 20, semeadas por último)
  await fetch(BASE + "/").catch(() => {});
  for (let i = 0; i < 80; i++) { try { if (Number((await db.execute("SELECT COUNT(*) c FROM permissions")).rows[0].c) >= 80 && (await db.execute("SELECT name FROM sqlite_master WHERE name='studio_events'")).rows.length) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  return {
    db, file,
    /** Reinicia o servidor com variáveis diferentes (mesmo banco), por exemplo para simular troca de senha. */
    async restart(extra = {}) { await kill(); await boot({ ...env, ...extra }); },
    async stop() {
      try { db.close(); } catch {}
      await kill();
      for (const f of [file, file + "-journal", file + "-wal", file + "-shm"]) { try { if (existsSync(f)) rmSync(f); } catch {} }
    },
  };
}

export async function login(page) {
  await page.goto(BASE + "/admin/login");
  await page.fill("input[name=email]", ADMIN.email);
  await page.fill("input[name=password]", ADMIN.password);
  await page.click("button.ab.primary");
  await page.waitForURL((u) => u.pathname === "/admin");
}

export const GRANT = (store, key, extra = {}) => ({
  sql: `UPDATE permissions SET status='permitida',basis='oficial',doc_url='https://exemplo.test/termos',clause='cl. 1',evidence='arquivo de teste',doc_date='2026-12-01',verified_at='2026-12-01',valid_until='2099-01-01',approved_by='teste',approved_at='2026-12-01' WHERE store=? AND perm_key=?`,
  args: [store, key], extra,
});
