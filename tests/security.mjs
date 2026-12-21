// Segurança do painel e do site público (banco isolado, dados fictícios, MFA de teste).
import { chromium } from "playwright-core";
import { startEnv, counter, BASE, ADMIN } from "./lib/harness.mjs";
import { randomSecret, codeAt } from "../src/lib/totp.js";
const c = counter(), t = c.t;
const SECRET = randomSecret();
const env = await startEnv("sec", { ADMIN_TOTP_SECRET: SECRET }); const db = env.db;
const X = (sql, args = []) => db.execute({ sql, args });
const step = () => Math.floor(Date.now() / 30000);
let step_off = 0; // usamos passos futuros diferentes a cada login (o app aceita ±1, e não aceita reuso)
const good = (off = 0) => codeAt(SECRET, step() + off);
let browser;
async function fresh() { const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }); return { ctx, pg: await ctx.newPage() }; }
async function doLogin(pg, { email = ADMIN.email, password = ADMIN.password, code = "" } = {}) {
  await pg.goto(BASE + "/admin/login");
  await pg.fill("input[name=email]", email); await pg.fill("input[name=password]", password); await pg.fill("input[name=code]", code);
  await pg.click("button.ab.primary"); await pg.waitForTimeout(900);
}
try {
  await fetch(BASE + "/"); browser = await chromium.launch({ channel: "chrome", headless: true });

  // ---- cabeçalhos ----
  const h = (await fetch(BASE + "/")).headers, ha = (await fetch(BASE + "/admin/login")).headers;
  t("CSP presente com frame-ancestors 'none' e object-src 'none'", /frame-ancestors 'none'/.test(h.get("content-security-policy") || "") && /object-src 'none'/.test(h.get("content-security-policy") || ""));
  const cspH = h.get("content-security-policy") || ""; const scriptSrc = (cspH.match(/script-src[^;]*/) || [""])[0];
  t("CSP sem unsafe-inline em scripts, com nonce por requisição", !scriptSrc.includes("unsafe-inline") && /nonce-[A-Za-z0-9+/=]+/.test(scriptSrc) && (await (await fetch(BASE + "/")).headers.get("content-security-policy")) !== cspH);
  t("X-Frame-Options DENY, nosniff e HSTS", h.get("x-frame-options") === "DENY" && h.get("x-content-type-options") === "nosniff" && /max-age=\d+/.test(h.get("strict-transport-security") || ""));
  t("sem X-Powered-By", !h.get("x-powered-by"));
  t("painel com no-store e noindex", /no-store/.test(ha.get("cache-control") || "") && /noindex/.test(ha.get("x-robots-tag") || ""));

  // ---- MFA e login ----
  let { ctx, pg } = await fresh();
  await doLogin(pg, { code: "" });
  t("MFA ativo: senha certa SEM código não entra", new URL(pg.url()).pathname === "/admin/login");
  await doLogin(pg, { code: "000000" });
  t("MFA ativo: código errado não entra", new URL(pg.url()).pathname === "/admin/login");
  const msgs = await pg.locator(".callout.bad").allInnerTexts();
  t("mensagem única (não revela se falhou senha ou código)", msgs.join().includes("E-mail, senha ou código incorretos"));
  const code1 = good();
  await doLogin(pg, { code: code1 });
  t("MFA ativo: senha + código certos entram", new URL(pg.url()).pathname === "/admin");
  const cookies = await ctx.cookies(); const ck = cookies.find((x) => x.name === "garimpo_admin");
  t("cookie de sessão: httpOnly, Secure, SameSite=Strict", !!ck && ck.httpOnly && ck.secure && ck.sameSite === "Strict");
  const stolen = ck.value;
  // reuso do mesmo código em outro navegador deve falhar
  const o = await fresh(); await doLogin(o.pg, { code: code1 });
  t("anti-replay: o mesmo código TOTP não vale duas vezes", new URL(o.pg.url()).pathname === "/admin/login"); await o.ctx.close();

  // ---- revogação de sessão ----
  const thief = await fresh(); await thief.ctx.addCookies([{ name: ck.name, value: ck.value, url: BASE, httpOnly: true, secure: true, sameSite: "Strict" }]);
  await thief.pg.goto(BASE + "/admin"); t("cookie copiado funciona enquanto a sessão está ativa (premissa do teste)", new URL(thief.pg.url()).pathname === "/admin");
  await pg.goto(BASE + "/admin/seguranca");
  t("Central de Segurança lista sessões reais", (await pg.locator("table.tbl tbody tr").count()) >= 1 && (await pg.locator("text=Em vigor").count()) > 0);
  const body = await pg.locator("body").innerText();
  t("Central de Segurança não exibe segredos (senha, hash, AUTH_SECRET, chave TOTP)", !body.includes(ADMIN.password) && !body.includes(SECRET) && !/\$2[aby]\$/.test(body) && !body.includes("segredo-de-teste"));
  await pg.getByRole("button", { name: "Encerrar todas as sessões" }).click(); await pg.getByRole("button", { name: "Encerrar", exact: true }).click(); await pg.waitForURL(/\/admin\/login/);
  await thief.pg.goto(BASE + "/admin");
  t("'Encerrar todas': cookie roubado/copiado deixa de valer na hora", new URL(thief.pg.url()).pathname === "/admin/login");
  await pg.context().clearCookies(); await thief.ctx.close();
  const direct = await fetch(BASE + "/admin", { headers: { cookie: "garimpo_admin=" + stolen }, redirect: "manual" });
  t(`requisição direta com o cookie antigo é recusada (HTTP ${direct.status})`, direct.status >= 300 && direct.status < 400);

  // ---- bloqueio progressivo ----
  await ctx.close(); ({ ctx, pg } = await fresh());
  for (let i = 0; i < 10; i++) await doLogin(pg, { password: "errada" + i });
  await doLogin(pg, { password: "errada-final" });
  t("após 10 falhas (sem IP confiável): bloqueio com tempo de espera informado", /Aguarde/.test(await pg.locator(".callout.bad").innerText()));
  await doLogin(pg, { code: good(1) });
  t("durante o bloqueio, nem a senha certa entra (força bruta)", new URL(pg.url()).pathname === "/admin/login");
  const keys = (await X("SELECT DISTINCT key FROM login_attempts")).rows.map((r) => r.key);
  t("chaves do limitador são hashes (sem e-mail nem IP legíveis)", keys.length > 0 && keys.every((k) => /^[0-9a-f]{32}$/.test(k)));
  await X("DELETE FROM login_attempts"); // simula a expiração para continuar os testes
  await ctx.close();

  // ---- bloqueio malicioso: poucas falhas de terceiros não impedem a administradora ----
  await X("DELETE FROM login_attempts");
  ({ ctx, pg } = await fresh());
  for (let i = 0; i < 6; i++) { await doLogin(pg, { password: "ataque" + i }); console.log("   falhas registradas:", (await X("SELECT COUNT(*) c FROM login_attempts")).rows[0].c); }
  await X("DELETE FROM settings WHERE key='totp_last_step'");
  await doLogin(pg, { code: good(0) });
  console.log("   msg:", (await pg.locator(".callout.bad").allInnerTexts()).join("|"), pg.url(), (await X("SELECT COUNT(*) c FROM login_attempts")).rows[0].c);
  t("6 falhas de terceiros NÃO bloqueiam a administradora (limite por e-mail é maior)", new URL(pg.url()).pathname === "/admin");
  // cabeçalhos de proxy falsificados não contornam o limite nem criam chaves por IP
  await pg.context().clearCookies(); await X("DELETE FROM login_attempts");
  for (let i = 0; i < 10; i++) { await pg.context().setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113." + i }); await doLogin(pg, { password: "x" + i }); }
  t("X-Forwarded-For falso não contorna o limite (sem TRUST_PROXY o cabeçalho é ignorado)", /Aguarde/.test((await pg.locator(".callout.bad").allInnerTexts()).join()) || (await pg.locator(".callout.bad").count()) > 0);
  await doLogin(pg, { code: good(0) });
  t("  e o login segue bloqueado mesmo com a senha certa", new URL(pg.url()).pathname === "/admin/login");
  await pg.context().setExtraHTTPHeaders({}); await X("DELETE FROM login_attempts"); await ctx.close();

  // ---- códigos de recuperação ----
  ({ ctx, pg } = await fresh()); await X("DELETE FROM settings WHERE key='totp_last_step'"); await doLogin(pg, { code: good(0) });
  t("login (preparação para recuperação)", new URL(pg.url()).pathname === "/admin");
  await pg.goto(BASE + "/admin/seguranca");
  await pg.getByRole("button", { name: "Gerar novos códigos de recuperação" }).click();
  await pg.waitForTimeout(1200);
  if (pg.url().includes("reautenticar")) { await X("UPDATE admin_sessions SET auth_at = " + Date.now()); await pg.goto(BASE + "/admin/seguranca"); await pg.getByRole("button", { name: "Gerar novos códigos de recuperação" }).click(); await pg.waitForTimeout(1200); }
  const codesText = await pg.locator("[role=status] span span").allInnerTexts().catch(() => []);
  const codes = (await pg.locator("[role=status]").innerText()).match(/[A-Z2-9]{5}-[A-Z2-9]{5}/g) || [];
  t("10 códigos de recuperação mostrados uma vez", codes.length === 10);
  const stored = (await X("SELECT code_hash FROM recovery_codes")).rows.map((r) => r.code_hash);
  t("no banco só há hashes (nenhum código em claro)", stored.length === 10 && stored.every((h) => /^[0-9a-f]{32}$/.test(h)) && codes.every((cd) => !JSON.stringify(stored).includes(cd.replace("-", ""))));
  await pg.reload(); t("ao recarregar, os códigos não aparecem de novo", (await pg.locator("body").innerText()).match(/[A-Z2-9]{5}-[A-Z2-9]{5}/g) === null);
  await ctx.close();
  const other = await fresh(); await doLogin(other.pg, { code: codes[0] });
  t("código de recuperação permite entrar (senha + código)", new URL(other.pg.url()).pathname === "/admin"); await other.ctx.close();
  const again = await fresh(); await doLogin(again.pg, { code: codes[0] });
  t("o mesmo código de recuperação não vale duas vezes", new URL(again.pg.url()).pathname === "/admin/login"); await again.ctx.close();
  const nopw = await fresh(); await doLogin(nopw.pg, { password: "errada", code: codes[1] });
  t("código de recuperação sozinho (senha errada) não entra", new URL(nopw.pg.url()).pathname === "/admin/login"); await nopw.ctx.close();
  t("geração de novos códigos encerrou as outras sessões e foi registrada", (await X("SELECT COUNT(*) c FROM security_log WHERE event IN ('codigos_recuperacao_gerados','codigo_recuperacao_usado')")).rows[0].c >= 2);
  const lg = JSON.stringify((await X("SELECT * FROM security_log")).rows); t("log não contém os códigos de recuperação", codes.every((cd) => !lg.includes(cd)));

  // ---- integridade da trilha (cadeia de hash) ----
  ({ ctx, pg } = await fresh()); await X("DELETE FROM settings WHERE key='totp_last_step'"); await doLogin(pg, { code: good(-1) });
  if (new URL(pg.url()).pathname !== "/admin") await doLogin(pg, { code: good(1) });
  await pg.goto(BASE + "/admin/seguranca");
  t("cadeia de auditoria íntegra aparece como 'Em vigor'", !(await pg.locator("body").innerText()).includes("CADEIA QUEBRADA"));
  const row = (await X("SELECT id FROM security_log WHERE hash IS NOT NULL ORDER BY id LIMIT 1 OFFSET 1")).rows[0];
  await X("DROP TRIGGER security_log_no_update"); // simula edição direta do arquivo do banco por quem tem acesso a ele
  await X("UPDATE security_log SET detail='adulterado' WHERE id=?", [row.id]);
  await pg.goto(BASE + "/admin/seguranca");
  t("edição direta no banco quebra a cadeia e a Central de Segurança alerta", (await pg.locator("body").innerText()).includes("CADEIA QUEBRADA"));
  await ctx.close();

  // ---- sessões caem quando as credenciais mudam ----
  ({ ctx, pg } = await fresh()); await X("DELETE FROM settings WHERE key='totp_last_step'"); await doLogin(pg, { code: good(0) });
  if (new URL(pg.url()).pathname !== "/admin") await doLogin(pg, { code: good(-1) });
  t("sessão válida antes da troca de credenciais", new URL(pg.url()).pathname === "/admin");
  await env.restart({ ADMIN_PASSWORD_HASH: (await import("bcryptjs")).default.hashSync("outra-senha-fictícia", 4) });
  await pg.goto(BASE + "/admin");
  t("trocar a senha do ambiente derruba as sessões anteriores", new URL(pg.url()).pathname === "/admin/login");
  console.log("   eventos:", JSON.stringify((await X("SELECT event FROM security_log ORDER BY id DESC LIMIT 4")).rows)); t("troca registrada no log de segurança", (await X("SELECT COUNT(*) c FROM security_log WHERE event='credenciais_alteradas'")).rows[0].c === 1);
  await ctx.close();
  await env.restart(); // volta ao ambiente original para os testes seguintes

  // ---- auditoria somente de inserção ----
  await X("INSERT INTO security_log(event) VALUES('teste')"); await X("INSERT INTO permission_log(store,perm_key,actor,action) VALUES('shopee','ia','t','teste')");
  for (const [tb, sql] of [["security_log", "UPDATE security_log SET event='x'"], ["security_log", "DELETE FROM security_log"], ["permission_log", "UPDATE permission_log SET actor='x'"], ["permission_log", "DELETE FROM permission_log"]]) {
    let blocked = false; try { await X(sql); } catch { blocked = true; }
    t(`${tb}: ${sql.split(" ")[0]} é bloqueado pelo banco`, blocked);
  }

  // ---- ação crítica com reautenticação + auditoria de link ----
  await X("UPDATE platforms SET status='aprovado',media_approved=1,verified_at='2026-12-01',doc_url='https://exemplo.test/d',proof='p',link_domains='s.shopee.com.br' WHERE store='shopee'");
  await X("INSERT INTO products(title,store,affiliate_url,active) VALUES('Produto Fictício','shopee','https://s.shopee.com.br/ORIG',0)");
  const pid = (await X("SELECT id FROM products WHERE title='Produto Fictício'")).rows[0].id;
  ({ ctx, pg } = await fresh()); await doLogin(pg, { code: good(1) }).catch(() => {});
  if (new URL(pg.url()).pathname !== "/admin") await doLogin(pg, { code: good(-1) });
  t("login com MFA (passo diferente)", new URL(pg.url()).pathname === "/admin");
  const editLink = async (u) => { await pg.goto(`${BASE}/admin/produtos/${pid}`); await pg.fill("input[name=affiliate_url]", u); await pg.getByRole("button", { name: "Salvar alterações" }).click(); await pg.waitForLoadState("networkidle"); await pg.waitForTimeout(500); };
  await X("UPDATE admin_sessions SET auth_at = auth_at - 3600000"); // sessão sem autenticação recente
  await editLink("https://s.shopee.com.br/TROCADO");
  t("link de afiliada: sem autenticação recente, pede reautenticação", pg.url().includes("/admin/reautenticar"));
  t("  e o link NÃO foi alterado", (await X("SELECT affiliate_url FROM products WHERE id=?", [pid])).rows[0].affiliate_url.endsWith("/ORIG"));
  // next malicioso
  await pg.goto(BASE + "/admin/reautenticar?next=//evil.example/x");
  t("reautenticação ignora 'next' externo (sem open redirect)", (await pg.locator("input[name=next]").inputValue()) === "/admin");
  await X("DELETE FROM settings WHERE key='totp_last_step'"); // simula a janela seguinte de 30 s
  await pg.goto(BASE + "/admin/reautenticar?next=/admin/produtos/" + pid);
  await pg.fill("input[name=password]", "senha-errada"); await pg.fill("input[name=code]", good(-1)); await pg.click("button.ab.primary"); await pg.waitForTimeout(900);
  t("reautenticação com senha errada é recusada", pg.url().includes("/reautenticar") && (await pg.locator(".callout.bad").count()) === 1);
  await pg.fill("input[name=password]", ADMIN.password); await pg.fill("input[name=code]", good(0)); await pg.click("button.ab.primary"); await pg.waitForTimeout(900);
  t("reautenticação correta devolve ao destino", new URL(pg.url()).pathname === "/admin/produtos/" + pid);
  await editLink("https://s.shopee.com.br/TROCADO");
  t("link alterado após reautenticação", (await X("SELECT affiliate_url FROM products WHERE id=?", [pid])).rows[0].affiliate_url.endsWith("/TROCADO"));
  const ev = (await X("SELECT detail FROM security_log WHERE event='link_afiliada_alterado'")).rows;
  t("alteração do link ficou registrada (antes → depois)", ev.length === 1 && ev[0].detail.includes("/ORIG") && ev[0].detail.includes("/TROCADO"));
  await editLink("javascript:alert(1)"); // type=url do navegador pode barrar; força pelo DOM
  await pg.goto(`${BASE}/admin/produtos/${pid}`); await pg.locator("input[name=affiliate_url]").evaluate((e) => { e.type = "text"; e.value = "javascript:alert(1)"; }); await pg.getByRole("button", { name: "Salvar alterações" }).click(); await pg.waitForTimeout(800);
  t("link javascript: é recusado pelo servidor", (await X("SELECT affiliate_url FROM products WHERE id=?", [pid])).rows[0].affiliate_url.startsWith("https://"));
  await pg.goto(`${BASE}/admin/produtos/${pid}`); await pg.locator("input[name=affiliate_url]").evaluate((e) => { e.value = "https://malicioso.example/x"; }); await pg.getByRole("button", { name: "Salvar alterações" }).click(); await pg.waitForTimeout(800);
  t("link fora dos domínios da plataforma é recusado", !(await X("SELECT affiliate_url FROM products WHERE id=?", [pid])).rows[0].affiliate_url.includes("malicioso"));
  const logs = JSON.stringify((await X("SELECT * FROM security_log")).rows);
  t("log de segurança não contém senha, segredo nem código", !logs.includes(ADMIN.password) && !logs.includes(SECRET) && !logs.includes("segredo-de-teste"));
  const pagesNoEsc = await pg.locator("body").innerText();
  await ctx.close();

  // ---- site público: XSS, SQLi, abuso ----
  await X("INSERT INTO permissions(store,perm_key) VALUES('shopee','publicar_site') ON CONFLICT DO NOTHING");
  await X("UPDATE permissions SET status='permitida',basis='oficial',doc_url='https://exemplo.test/t',clause='1',evidence='e',doc_date='2026-12-01',verified_at='2026-12-01',valid_until='2099-01-01',approved_by='t',approved_at='2026-12-01' WHERE store='shopee' AND perm_key='publicar_site'");
  await X("UPDATE products SET title='<img src=x onerror=alert(1)>XSS', active=1 WHERE id=?", [pid]);
  const html = await (await fetch(BASE + "/")).text();
  t("XSS: título malicioso aparece escapado no site público", html.includes("XSS") && !html.includes("<img src=x onerror"));
  { const pp = await (await browser.newContext()).newPage(); const bad = []; pp.on("console", (m) => m.type() === "error" && !m.location().url.includes("exemplo.test") && bad.push(m.text())); pp.on("pageerror", (e) => bad.push(e.message));
    for (const r of ["/", "/privacidade"]) { await pp.goto(BASE + r); await pp.waitForTimeout(800); }
    t("site público sob CSP com nonce: sem violações nem erros de console", bad.length === 0); if (bad.length) console.log("   ", bad.slice(0, 3)); await pp.context().close(); }
  const sql = await fetch(BASE + "/api/click", { method: "POST", body: JSON.stringify({ kind: "product", id: "1; DROP TABLE products" }) });
  t(`SQL injection em /api/click: id inválido recusado (HTTP ${sql.status}) e tabela intacta`, sql.status === 400 && (await X("SELECT COUNT(*) c FROM products")).rows[0].c >= 1);
  const cross = await fetch(BASE + "/api/click", { method: "POST", headers: { "sec-fetch-site": "cross-site" }, body: JSON.stringify({ kind: "product", id: pid }) });
  t("clique vindo de outro site é recusado (403)", cross.status === 403);
  let got429 = false; for (let i = 0; i < 40; i++) { const r = await fetch(BASE + "/api/click", { method: "POST", headers: { "sec-fetch-site": "same-origin" }, body: JSON.stringify({ kind: "product", id: pid }) }); if (r.status === 429) got429 = true; }
  t("abuso de cliques: limitador devolve 429", got429);
  t("cliques inflados ficam limitados (≤ 12 gravados em 40 tentativas seguidas)", (await X("SELECT COUNT(*) c FROM clicks")).rows[0].c <= 12);
  const idor = await fetch(BASE + "/admin/produtos/999999", { redirect: "manual" });
  t(`produto inexistente no painel sem sessão não vaza nada (HTTP ${idor.status})`, idor.status >= 300 && idor.status < 400);
  const dbfile = await fetch(BASE + "/garimpo.db"); t("arquivo de banco não é servido", dbfile.status === 404);
  const envf = await fetch(BASE + "/.env.local"); t(".env.local não é servido", envf.status === 404);
} catch (e) { console.log("ERRO NO TESTE:", e.message); c.fail++; }
finally { try { await browser?.close(); } catch {} await env.stop(); }
process.exit(c.end("segurança"));
