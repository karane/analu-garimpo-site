// Página da Analu: estrutura, regras de texto, contraste do blush e Pixel desligado por padrão (isolado, Chrome real).
import fs from "node:fs";
import { chromium } from "playwright-core";
import { startEnv, counter, BASE, GRANT } from "./lib/harness.mjs";
import { pixelConfig } from "../src/lib/pixel.js";
const c = counter(), t = c.t;
const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
t("blush: chocolate sobre #E3B7B0 e sobre #C98A82 passa AA (4,5)", ratio("#3b2a22", "#E3B7B0") >= 4.5 && ratio("#3b2a22", "#C98A82") >= 4.5);
t("blush nunca é cor de texto (não passaria AA sobre bege)", ratio("#C98A82", "#f1e6d8") < 4.5 && !/(?<![-\w])color:\s*var\(--blush(-d)?\)/.test(fs.readFileSync("src/app/globals.css", "utf8").replace(/\.cookie a \{[^}]*\}/, "")));
t("pixel: sem número ou sem aprovação fica desligado", pixelConfig({}) === null && pixelConfig({ META_PIXEL_ID: "123456789012345" }) === null && pixelConfig({ META_PIXEL_ID: "abc", META_PIXEL_APPROVED: "1" }) === null && pixelConfig({ META_PIXEL_ID: "123456789012345", META_PIXEL_APPROVED: "1" })?.id === "123456789012345");

const run = async (extra, fn) => {
  const env = await startEnv("pagina", extra);
  await env.db.execute("PRAGMA busy_timeout = 8000");
  const X = (sql, args = []) => env.db.execute({ sql, args });
  let browser;
  try { await fetch(BASE + "/"); browser = await chromium.launch({ channel: "chrome" }); await fn(X, browser); }
  catch (e) { console.log("ERRO NO TESTE:", e.stack); c.fail++; }
  finally { try { await browser?.close(); } catch {} await env.stop(); }
};
const seed = async (X) => {
  await X("UPDATE platforms SET status='aprovado',media_approved=1,verified_at='2026-12-01',doc_url='https://exemplo.test/t',proof='p',link_domains='s.shopee.com.br',prices_allowed=1,images_allowed=1 WHERE store='shopee'");
  for (const k of ["publicar_site", "precos"]) { const g = GRANT("shopee", k); await X(g.sql, g.args); }
  await X("UPDATE communities SET url='https://chat.whatsapp.com/TESTE123', active=1 WHERE slug='grupo'");
  const ins = (title, cat, feat, closed) => X("INSERT INTO products (title,store,affiliate_url,price,price_verified,price_checked_at,active,featured,i_category,closed_at) VALUES (?, 'shopee','https://s.shopee.com.br/t',19.9,1,?,1,?,?,?)", [title, new Date().toISOString(), feat, cat, closed ? new Date().toISOString() : null]);
  await ins("Item fictício casa", "Casa", 1, 0); await ins("Item fictício skincare", "Skincare", 0, 0); await ins("Item fictício moda", "Moda", 1, 1);
};

await run({}, async (X, browser) => {
  await seed(X);
  const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  const reqs = []; page.on("request", (r) => reqs.push(r.url()));
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  const body = await page.innerText("body"), html = await page.content();
  t("topo: nome, cinco categorias e botão do grupo", await page.locator("header .brand").innerText().then((x) => x.includes("Analu")) && (await page.locator("header .cats a").allInnerTexts()).join() === "Casa,Skincare,Maquiagem,Cabelo,Moda" && await page.locator("header a.btn").count() === 1);
  t("apresentação: 'oi amiga, eu sou a Analu' e grupo sem rolar", body.includes("Oi amiga, eu sou a Analu") && await page.locator(".hero a.btn.big").isVisible() && (await page.locator(".hero a.btn.big").boundingBox()).y < 800);
  t("texto pequeno e honesto sobre o grupo", body.includes("Grupo só de ofertas, sem bate-papo e sem corrente."));
  t("pílulas das 4 lojas, sem logo oficial", (await page.locator(".stores li").allInnerTexts()).join() === "Shopee,TikTok Shop,Mercado Livre,SHEIN" && await page.locator(".stores img, .stores svg").count() === 0);
  t("ofertas: abas Destaques do dia e Recentes", await page.getByRole("tab", { name: "Destaques do dia" }).isVisible() && await page.getByRole("tab", { name: "Recentes" }).isVisible());
  t("destaques mostra só o destaque aberto (o encerrado não)", await page.locator(".oc").count() === 1 && body.includes("Item fictício casa"));
  await page.getByRole("tab", { name: "Recentes" }).click();
  t("recentes: abertas primeiro e encerrada em cinza no fim", await page.locator(".oc").count() === 3 && await page.locator(".oc.closed").count() === 1 && (await page.locator(".oc").last().getAttribute("class")).includes("closed"));
  t("card: loja, há quanto tempo, preço grande, data da conferência e botão", (await page.locator(".oc").first().innerText()).match(/Shopee · publicado/) && (await page.locator(".oc").first().innerText()).includes("R$") && (await page.locator(".oc").first().innerText()).includes("preço conferido em") && await page.locator(".oc a.oc-cta").first().isVisible());
  t("card: identificação de publicidade visível em todos", await page.locator(".oc .vbadge").count() === 3);
  t("selo de curadoria é escasso (no máximo 2)", await page.locator(".oc-seal").count() <= 2);
  await page.locator('.cats a[href="#cat-skincare"]').click();
  await page.waitForFunction(() => document.querySelectorAll(".oc").length === 1);
  t("categoria do topo filtra as ofertas", (await page.locator(".oc").first().innerText()).includes("skincare"));
  t("o único botão do WhatsApp aponta ao grupo e há só Instagram além dele", [...await page.locator("a[href^=http]").evaluateAll((a) => a.map((x) => x.href))].every((h) => /chat\.whatsapp\.com|instagram\.com\/anapetriz|s\.shopee\.com\.br/.test(h)));
  t("sem Pinterest, YouTube, Facebook, TikTok pessoal, travessão ou 'testei'", !/pinterest|youtube|facebook|luizafalou|tiktok\.com/i.test(html) && !/[—–]/.test(body) && !/\btestei|\busei\b|aprovei|terminei/i.test(body));
  t("rodapé: aviso de afiliada explícito", body.includes("eu ganho comissão quando você compra pelo meu link") && body.includes("você não paga nada a mais por isso") && body.includes("preço e") && body.includes("podem mudar"));
  t("sem Pixel: nenhuma conexão com a Meta e nenhum banner", !reqs.some((u) => /facebook|fbevents/.test(u)) && await page.locator(".cookie").count() === 0 && !html.includes("fbq"));
  t("convite final: botão do grupo legível (texto diferente do fundo)", await page.locator(".panel a.btn").evaluate((a) => { const c = getComputedStyle(a); return a.innerText.trim().length > 5 && c.color !== c.backgroundColor; }));
  t("sem destaque marcado, a página abre em Recentes (não numa aba vazia)", await (async () => { await X("UPDATE products SET featured=0"); await page.goto(BASE + "/", { waitUntil: "networkidle" }); return await page.getByRole("tab", { name: "Recentes" }).getAttribute("aria-selected") === "true" && await page.locator(".oc").count() >= 1; })());
  t("sem rolagem horizontal no celular", await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
});

await run({ META_PIXEL_ID: "123456789012345", META_PIXEL_APPROVED: "1" }, async (X, browser) => {
  await seed(X);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const page = await ctx.newPage();
  const meta = []; await ctx.route(/facebook\.(com|net)/, (r) => { meta.push(r.request().url()); r.fulfill({ status: 200, contentType: "text/javascript", body: "" }); });
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  t("pixel ligado: aviso de cookies aparece e nada da Meta é pedido antes do aceite", await page.locator(".cookie").isVisible() && meta.length === 0);
  await page.getByRole("button", { name: "Recusar" }).click(); await page.reload({ waitUntil: "networkidle" });
  t("recusar: aviso some, escolha lembrada e nada da Meta", await page.locator(".cookie").count() === 0 && meta.length === 0);
  await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Aceitar" }).click(); await page.waitForTimeout(800);
  t("aceitar: só então o script da Meta é pedido, com o número da variável", meta.some((u) => u.includes("fbevents.js")));
  const calls = await page.evaluate(() => { window.__c = []; const o = window.fbq; window.fbq = function () { window.__c.push([...arguments]); }; return true; });
  await page.locator(".hero a.btn.big").evaluate((a) => a.addEventListener("click", (e) => e.preventDefault(), { once: true }));
  await page.locator(".hero a.btn.big").click(); await page.locator(".oc a.oc-cta").first().evaluate((a) => a.addEventListener("click", (e) => e.preventDefault(), { once: true })); await page.locator(".oc a.oc-cta").first().click();
  const ev = await page.evaluate(() => window.__c);
  t("eventos: CliqueGrupo e CliqueOferta (com categoria e loja), sem 'compra'", ev.some((e) => e[1] === "CliqueGrupo") && ev.some((e) => e[1] === "CliqueOferta" && e[2].store === "Shopee" && e[2].category === "Casa") && !JSON.stringify(ev).match(/purchase|compra|convers/i));
});
process.exit(c.end("pagina"));
