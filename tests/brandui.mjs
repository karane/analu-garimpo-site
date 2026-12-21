// Painel Brand DNA no navegador real (banco e pasta de arquivos isolados).
import { chromium } from "playwright-core";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { startEnv, login, counter, BASE } from "./lib/harness.mjs";
const c = counter(), t = c.t;
const assets = fs.mkdtempSync(path.join(os.tmpdir(), "brandui-"));
const env = await startEnv("brandui", { BRAND_ASSET_DIR: assets });
const X = (sql, args = []) => env.db.execute({ sql, args });
let browser;
try {
  const un = await fetch(BASE + "/admin/marca", { redirect: "manual" });
  t("sem login: /admin/marca redireciona", un.status >= 300 && un.status < 400);
  const un2 = await fetch(BASE + "/admin/marca/arquivo/1", { redirect: "manual" });
  t("sem login: arquivo não é entregue", un2.status >= 300 && un2.status < 400 || un2.status === 401 || un2.status === 404);
  browser = await chromium.launch({ channel: "chrome" });
  const page = await (await browser.newContext()).newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await login(page);
  await page.goto(BASE + "/admin/marca");
  t("biblioteca vazia no início (nada pré-cadastrado)", (await page.textContent("body")).includes("Nenhum item cadastrado"));
  t("aviso de criativos bloqueados", (await page.textContent("body")).includes("bloqueados"));
  // upload malicioso com nome .png
  const bad = path.join(assets, "falso.png"); fs.writeFileSync(bad, "<script>alert(1)</script>");
  await page.selectOption("select[name=kind]", "logotipo");
  await page.fill("input[name=title]", "Logo falso");
  await page.setInputFiles("input[name=arquivo]", bad);
  await page.getByRole("button", { name: "Salvar como rascunho" }).click();
  await page.waitForURL(/erro=/);
  t("arquivo falso rejeitado com mensagem", decodeURIComponent(page.url()).includes("Tipo não permitido"));
  t("nada foi salvo", (await X("SELECT COUNT(*) c FROM brand_items")).rows[0].c === 0);
  // upload real
  const png = path.join(assets, "logo.png"); fs.writeFileSync(png, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]));
  await page.goto(BASE + "/admin/marca");
  await page.selectOption("select[name=kind]", "logotipo");
  await page.fill("input[name=title]", "Logo (fictício)");
  await page.fill("input[name=source]", "arquivo de teste");
  await page.setInputFiles("input[name=arquivo]", png);
  await page.getByRole("button", { name: "Salvar como rascunho" }).click();
  await page.waitForURL(/ok=1/);
  const [row] = (await X("SELECT * FROM brand_items")).rows;
  t("item salvo como rascunho", row?.status === "rascunho" && row.created_by);
  t("arquivo gravado com nome do hash", /^[a-f0-9]{64}\.png$/.test(row.asset_file) && fs.existsSync(path.join(assets, row.asset_file)));
  const f = await page.request.get(BASE + `/admin/marca/arquivo/${row.id}`);
  t("arquivo entregue ao admin com tipo correto e nosniff", f.status() === 200 && f.headers()["content-type"] === "image/png" && f.headers()["x-content-type-options"] === "nosniff");
  // aprovar
  await page.locator("details summary").first().click();
  await page.getByRole("button", { name: /Aprovar/ }).click();
  for (let i = 0; i < 40; i++) { if ((await X("SELECT status FROM brand_items")).rows[0].status === "aprovado") break; await new Promise((r) => setTimeout(r, 250)); }
  const [ap] = (await X("SELECT * FROM brand_items")).rows;
  t("aprovado por pessoa, com data", ap.status === "aprovado" && ap.approved_by && ap.approved_at);
  t("histórico com criação e aprovação", (await X("SELECT COUNT(*) c FROM brand_versions")).rows[0].c >= 2);
  t("evento registrado na trilha de segurança", (await X("SELECT COUNT(*) c FROM security_log WHERE event='brand_item_aprovado'")).rows[0].c === 1);
  await page.goto(BASE + "/admin/marca");
  t("ainda bloqueado: faltam paleta e tipografia", (await page.textContent("body")).includes("Paleta de cores"));
  const mob = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  await login(mob); await mob.goto(BASE + "/admin/marca");
  t("celular: sem rolagem horizontal", (await mob.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1);
  t("sem erros de console/página", errs.length === 0);
  if (errs.length) console.log(errs.slice(0, 3));
} catch (e) { console.log("ERRO NO TESTE:", e.message); c.fail++; }
finally { try { await browser?.close(); } catch {} await env.stop(); try { fs.rmSync(assets, { recursive: true, force: true }); } catch {} }
process.exit(c.end("brand ui"));
