// Governança da Central de Conformidade: o servidor deve bloquear tudo que não tiver permissão válida.
import { chromium } from "playwright-core";
import { startEnv, login, counter, BASE } from "./lib/harness.mjs";
const c = counter(), t = c.t;
const env = await startEnv("gov"); const db = env.db;
const X = (sql, args = []) => db.execute({ sql, args });
const home = async () => (await (await fetch(BASE + "/")).text());
const shown = async (title) => (await home()).includes(title);
const PUB = "https://exemplo.test/termos";
const grant = (key, set = "") => X(`UPDATE permissions SET status='permitida',basis='oficial',doc_url=?,clause='cl. 1',evidence='arquivo de teste',doc_date='2026-12-01',verified_at='2026-12-01',valid_until='2099-01-01',approved_by='teste',approved_at='2026-12-01'${set} WHERE store='shopee' AND perm_key=?`, [PUB, key]);
const reset = (key) => X("UPDATE permissions SET status='nao_verificada',doc_url=NULL,clause=NULL,evidence=NULL,protocol=NULL,approved_by=NULL,approved_at=NULL,valid_until=NULL,conditions=NULL WHERE store='shopee' AND perm_key=?", [key]);
let browser;
try {
  await fetch(BASE + "/");
  t("80 permissões semeadas (4 lojas × 20)", (await X("SELECT COUNT(*) c FROM permissions")).rows[0].c === 80);
  t("todas nascem não verificadas", (await X("SELECT COUNT(*) c FROM permissions WHERE status!='nao_verificada'")).rows[0].c === 0);

  // linhas arquivadas de uma loja removida (Amazon) ficam no banco, mas não podem aparecer nem gerar pendência
  await X("INSERT OR IGNORE INTO platforms(store) VALUES('amazon')"); await X("INSERT OR IGNORE INTO permissions(store,perm_key,status) VALUES('amazon','publicar_site','aguardando')");
  // plataforma "legada": aprovada pelos 6 requisitos antigos, mas SEM a permissão publicar_site
  await X("UPDATE platforms SET status='aprovado',media_approved=1,verified_at='2026-12-01',doc_url=?,proof='p',link_domains='s.shopee.com.br',prices_allowed=1,images_allowed=1 WHERE store='shopee'", [PUB]);
  await X("INSERT INTO products(title,store,affiliate_url,active) VALUES('Fictício Ativo','shopee','https://s.shopee.com.br/AAA',1)");
  await X("INSERT INTO products(title,store,affiliate_url,active) VALUES('Fictício Inativo','shopee','https://s.shopee.com.br/BBB',0)");
  t("sem permissão publicar_site: produto ativo no banco fica oculto", !(await shown("Fictício Ativo")));
  await grant("publicar_site");
  t("com permissão válida: aparece", await shown("Fictício Ativo"));
  await X("UPDATE permissions SET valid_until='2020-01-01' WHERE store='shopee' AND perm_key='publicar_site'");
  t("vencida: oculta", !(await shown("Fictício Ativo")));
  await grant("publicar_site"); await X("UPDATE permissions SET status='proibida' WHERE store='shopee' AND perm_key='publicar_site'");
  t("proibida: oculta", !(await shown("Fictício Ativo")));
  await grant("publicar_site"); await X("UPDATE permissions SET status='aguardando' WHERE store='shopee' AND perm_key='publicar_site'");
  t("aguardando resposta: oculta", !(await shown("Fictício Ativo")));
  await grant("publicar_site", ",evidence=NULL,doc_url=NULL,protocol=NULL");
  t("sem evidência: oculta", !(await shown("Fictício Ativo")));
  await grant("publicar_site", ",approved_by=NULL,approved_at=NULL");
  t("sem aprovação nominal: oculta", !(await shown("Fictício Ativo")));
  await grant("publicar_site", ",status='permitida_condicoes',conditions=NULL");
  t("'com condições' sem condições registradas: oculta", !(await shown("Fictício Ativo")));
  await grant("publicar_site", ",status='permitida_condicoes',conditions='somente com aviso X'");
  t("'com condições' com condições registradas: aparece", await shown("Fictício Ativo"));
  await grant("publicar_site", ",status='revogada_inexistente'");
  t("status desconhecido: oculta (falha fechada)", !(await shown("Fictício Ativo")));
  await grant("publicar_site");
  t("restaurada: aparece", await shown("Fictício Ativo"));

  // preço/desconto/imagem dependem de permissões próprias
  const iso = new Date(Date.now() - 3600e3).toISOString();
  await X("UPDATE products SET price=10,price_verified=1,price_checked_at=?,original_price=20,original_proven=1,image_url='https://exemplo.test/i.jpg',image_authorized=1,image_source='teste' WHERE title='Fictício Ativo'", [iso]);
  t("preço oculto sem permissão 'precos'", !(await home()).includes("10,00"));
  await grant("precos"); t("preço aparece com 'precos'", (await home()).includes("10,00"));
  t("desconto oculto sem permissão 'descontos'", !(await home()).includes("20,00"));
  await grant("descontos"); t("desconto aparece com 'descontos'", (await home()).includes("20,00"));
  await X("UPDATE permissions SET status='proibida' WHERE store='shopee' AND perm_key='precos'");
  t("preço volta a ocultar quando 'precos' é proibida (e desconto junto)", !(await home()).includes("10,00") && !(await home()).includes("20,00"));
  await reset("precos"); await reset("descontos");

  // ---- interface em navegador real ----
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const pg = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
  let replay = null; const errs = []; pg.on("pageerror", (e) => errs.push(e.message)); pg.on("request", (r) => { const a = r.headers()["next-action"]; if (a && r.method() === "POST" && r.url().includes("permissoes")) replay = { a, ct: r.headers()["content-type"], body: r.postData() }; }); pg.on("response", (r) => r.status() === 404 && console.log("   404:", r.url())); pg.on("console", (m) => m.type() === "error" && !m.location().url.includes("exemplo.test") && errs.push(m.text() + " @" + (m.location().url || "")));

  // acesso direto sem sessão
  for (const r of ["/admin/conformidade/permissoes", "/admin/conformidade/regras", "/admin/conformidade/acompanhamento", "/admin/produtos"]) {
    const res = await fetch(BASE + r, { redirect: "manual" });
    t(`sem sessão ${r} não entrega conteúdo (${res.status})`, res.status >= 300 && res.status < 400);
  }
  await login(pg);
  for (const r of ["/admin/conformidade/permissoes", "/admin/conformidade/regras", "/admin/conformidade/acompanhamento"]) {
    const res = await pg.goto(BASE + r);
    t(`página ${r} abre`, res.status() === 200 && (await pg.locator("h1").count()) === 1);
    t(`  ${r}: abas de conformidade presentes`, (await pg.locator(".tabs a, .tabs .tab").count()) >= 4);
  }
  await pg.goto(BASE + "/admin/conformidade/permissoes?loja=shopee");
  t("lista 20 permissões da Shopee", (await pg.locator("details.perm").count()) === 20);

  // salvar 'permitida' SEM evidência pela interface → rebaixada
  await pg.goto(BASE + "/admin/conformidade/permissoes?loja=shopee&perm=ia#ia");
  const f = pg.locator("details#ia form");
  await f.locator("select[name=status]").selectOption("permitida");
  await f.locator("button[type=submit]").click();
  await pg.waitForURL(/erro=incompleta/);
  t("interface: 'permitida' sem evidência é recusada com aviso", (await pg.locator(".callout.bad").count()) === 1);
  t("  e gravada como 'nao_verificada'", (await X("SELECT status FROM permissions WHERE store='shopee' AND perm_key='ia'")).rows[0].status === "nao_verificada");
  // com evidência completa
  await pg.goto(BASE + "/admin/conformidade/permissoes?loja=shopee&perm=ia#ia");
  const g = pg.locator("details#ia form");
  await g.locator("select[name=status]").selectOption("permitida");
  await g.locator("select[name=basis]").selectOption("oficial");
  await g.locator("input[name=doc_url]").fill(PUB); await g.locator("input[name=clause]").fill("cl. teste");
  await g.locator("input[name=verified_at]").fill("2026-12-01"); await g.locator("input[name=valid_until]").fill("2099-01-01");
  await g.locator("button[type=submit]").click(); await pg.waitForURL(/ok=/);
  const row = (await X("SELECT status,approved_by,approved_at FROM permissions WHERE store='shopee' AND perm_key='ia'")).rows[0];
  t("interface: permissão completa é gravada e aprovada com nome e data", row.status === "permitida" && !!row.approved_by && !!row.approved_at);
  t("histórico registra as duas tentativas", (await X("SELECT COUNT(*) c FROM permission_log WHERE perm_key='ia'")).rows[0].c >= 2);
  // URL não-https
  await pg.goto(BASE + "/admin/conformidade/permissoes?loja=shopee&perm=ia#ia");
  const h = pg.locator("details#ia form");
  await h.locator("input[name=doc_url]").evaluate((e) => { e.type = "text"; }); await h.locator("input[name=doc_url]").fill("javascript:alert(1)");
  await h.locator("button[type=submit]").click(); await pg.waitForURL(/erro=url/);
  t("URL de documento não-https é recusada", (await pg.locator(".callout.bad").count()) === 1);

  // contagem 7 requisitos: o número exibido bate com a lista "O que falta"
  await pg.goto(BASE + "/admin/conformidade");
  const card = pg.locator("section.pcard").filter({ hasText: "Shopee" }).first();
  const txt = await card.innerText(); const m = txt.match(/(\d) de 7 requisitos/); const falta = txt.match(/O que falta \((\d)\)/);
  const done = await card.locator(".chkl li.yes").count(), total = await card.locator(".chkl li").count();
  t("7 requisitos por plataforma", total === 7);
  t("Conformidade mostra 4 plataformas (Shopee, Mercado Livre, TikTok Shop, SHEIN) e nenhuma Amazon", (await pg.locator("section.pcard").count()) === 4 && !/amazon/i.test(await pg.locator("body").innerText()));
  t("X de 7 = itens marcados", !!m && Number(m[1]) === done);
  t("'O que falta (N)' = 7 − X", done === 7 ? !falta : !!falta && Number(falta[1]) === 7 - done);

  // bloqueios: tentar ativar produto em plataforma sem publicar_site (revoga e testa)
  await X("UPDATE permissions SET status='proibida' WHERE store='shopee' AND perm_key='publicar_site'");
  await pg.goto(BASE + "/admin/produtos");
  const row2 = pg.locator("tr", { hasText: "Fictício Inativo" });
  await row2.locator("input[name=ids]").check();
  await pg.getByRole("button", { name: "Ativar", exact: true }).click(); await pg.waitForURL(/erro=plataforma/);
  t("ação em massa 'Ativar' recusada sem permissão", (await X("SELECT active FROM products WHERE title='Fictício Inativo'")).rows[0].active === 0);
  await pg.goto(BASE + "/admin/produtos"); await pg.locator("tr", { hasText: "Fictício Ativo" }).getByRole("button", { name: /Duplicar/ }).click();
  await pg.waitForURL(/\/admin\/produtos\/\d+/);
  const dup = (await X("SELECT active,price_checked_at FROM products WHERE title='Fictício Ativo (cópia)'")).rows[0];
  t("duplicação nasce inativa e sem conferência de preço", dup && dup.active === 0 && dup.price_checked_at === null);
  const id = (await X("SELECT id FROM products WHERE title='Fictício Inativo'")).rows[0].id;
  await pg.goto(`${BASE}/admin/produtos/${id}`);
  await pg.locator("input[name=active]").check(); await pg.getByRole("button", { name: "Salvar alterações" }).click(); await pg.waitForLoadState("networkidle");
  t("edição individual marcando 'ativo' é recusada sem permissão", (await X("SELECT active FROM products WHERE id=?", [id])).rows[0].active === 0);
  // forçar ativo direto no banco (como se a barreira da tela falhasse): o site ainda oculta
  await X("UPDATE products SET active=1 WHERE id=?", [id]);
  t("ativo forçado no banco continua oculto no site público", !(await shown("Fictício Inativo")));
  // repetição direta da Server Action real (mesmo corpo), mas SEM cookie de sessão
  t("capturou uma Server Action real para repetir", !!replay);
  const logBefore = (await X("SELECT COUNT(*) c FROM permission_log")).rows[0].c;
  const res = await fetch(BASE + "/admin/conformidade/permissoes", { method: "POST", headers: { "Next-Action": replay.a, "content-type": replay.ct }, body: replay.body, redirect: "manual" });
  t(`Server Action repetida sem sessão não grava nada (HTTP ${res.status})`, (await X("SELECT COUNT(*) c FROM permission_log")).rows[0].c === logBefore);
  // Observação: não existe importação em massa no sistema; se vier a existir, precisa de teste aqui.
  // celular
  const mob = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  await login(mob);
  for (const r of ["/admin/conformidade/permissoes", "/admin/conformidade/regras", "/admin/conformidade/acompanhamento"]) {
    await mob.goto(BASE + r);
    const overflow = await mob.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    t(`celular ${r}: sem rolagem horizontal da página (${overflow}px)`, overflow <= 1);
  }

  if (errs.length) console.log("   erros:", [...new Set(errs)].slice(0, 5).join(" | "));
  t("sem erros de console/página", errs.length === 0);
} catch (e) { console.log("ERRO NO TESTE:", e.message); c.fail++; }
finally { try { await browser?.close(); } catch {} await env.stop(); }
process.exit(c.end("governança"));
