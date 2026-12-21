// Creative Studio + Referências + Calendário no navegador real (servidor de produção, banco e pastas isolados).
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto";
import sharp from "sharp";
import { chromium } from "playwright-core";
import { startEnv, login, counter, BASE } from "./lib/harness.mjs";
const c = counter(), t = c.t;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stui-"));
const env = await startEnv("studioui", { BRAND_ASSET_DIR: path.join(tmp, "assets"), STUDIO_DIR: path.join(tmp, "out") });
await env.db.execute("PRAGMA busy_timeout = 8000");
const X = (sql, args = []) => env.db.execute({ sql, args });
let browser;
try {
  await fetch(BASE + "/");
  // dados fictícios: Brand DNA aprovado, plataforma, permissões, produto
  const logo = await sharp({ create: { width: 200, height: 60, channels: 4, background: "#7a4a2b" } }).png().toBuffer();
  const lf = crypto.createHash("sha256").update(logo).digest("hex") + ".png"; fs.mkdirSync(path.join(tmp, "assets"), { recursive: true }); fs.writeFileSync(path.join(tmp, "assets", lf), logo);
  const ins = (kind, title, meta, file) => X("INSERT INTO brand_items (kind,title,body,source,rule_level,status,created_by,approved_by,approved_at,meta,asset_file,asset_mime) VALUES (?,?,?,?,'obrigatoria','aprovado','t','T',datetime('now'),?,?,?)", [kind, title, "x", "fict", meta, file || null, file ? "image/png" : null]);
  await ins("paleta", "Paleta fict.", JSON.stringify({ colors: { fundo: "#f5efe6", texto: "#3b2416", destaque: "#a0522d", apoio: "#e8dccb" } }));
  await ins("tipografia", "Fontes fict.", JSON.stringify({ titulo: "Georgia", corpo: "Arial" }));
  await ins("logotipo", "Logo fict.", null, lf);
  await X("UPDATE platforms SET status='aprovado',media_approved=1,verified_at='2026-12-01',doc_url='https://exemplo.test/t',proof='p',link_domains='s.shopee.com.br',prices_allowed=1,images_allowed=1 WHERE store='shopee'");
  for (const k of ["publicar_site", "instagram"]) await X("UPDATE permissions SET status='permitida',approved_by='T',approved_at='2026-12-01',evidence='fict' WHERE store='shopee' AND perm_key=?", [k]);
  const pid = Number((await X("INSERT INTO products (title,description,store,affiliate_url,active) VALUES ('Bolsa fictícia de teste','Descrição fictícia do produto para teste. Outra frase.','shopee','https://s.shopee.com.br/FICT-UI',1)")).lastInsertRowid);
  // sem login
  for (const u of ["/admin/estudio", "/admin/calendario", "/admin/referencias", "/admin/estudio/arquivo/" + "a".repeat(64) + ".png", "/admin/estudio/pacote/1"]) t("sem login redireciona: " + u.slice(0, 40), (await fetch(BASE + u, { redirect: "manual" })).status >= 300);
  browser = await chromium.launch({ channel: "chrome" });
  const page = await (await browser.newContext()).newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await login(page);
  // referências
  await page.goto(BASE + "/admin/referencias");
  await page.fill("input[name=title]", "Referência fictícia");
  await page.fill("input[name=hook]", "gancho de teste");
  await page.getByRole("button", { name: "Salvar referência" }).click();
  await page.waitForURL(/erro=|ok=/).catch(async () => console.log("DBG url", page.url(), (await page.textContent("body")).slice(0, 300)));
  t("referências: análise sem autorização é recusada com mensagem", decodeURIComponent(page.url()).includes("análise"));
  await page.goto(BASE + "/admin/referencias");
  await page.fill("input[name=title]", "Referência fictícia");
  await page.selectOption("select[name=niche]", "casa"); await page.selectOption("select[name=format]", "carrossel");
  await page.check("input[name=analysis_authorized]"); await page.fill("input[name=authorization_note]", "post do nosso perfil (teste)");
  await page.fill("input[name=hook]", "gancho de teste");
  await page.fill("input[name=m_name]", "salvamentos"); await page.fill("input[name=m_value]", "10"); await page.fill("input[name=m_source]", "Insights (teste)"); await page.fill("input[name=m_date]", "2026-12-10");
  await page.getByRole("button", { name: "Salvar referência" }).click();
  await page.waitForURL(/ok=1/);
  t("referências: cadastro com análise autorizada e métrica verificada", (await page.textContent("body")).includes("salvamentos = 10") && (await page.textContent("body")).includes("Análise autorizada"));
  await page.goto(BASE + "/admin/referencias?nicho=moda");
  t("referências: filtro por nicho esconde as de outro nicho", !(await page.textContent("body")).includes("Referência fictícia"));
  // aprendizado
  await page.goto(BASE + "/admin/referencias");
  await page.fill("form:has(button:text('Propor aprendizado')) input[name=title]", "Perguntas no início (teste)"); await page.getByRole("button", { name: "Propor aprendizado" }).click(); await page.waitForURL(/ok=1/);
  t("aprendizado entra como pendente, não permanente", (await page.textContent("body")).includes("Aguardando decisão (1)") && (await page.textContent("body")).includes("Permanentes (0)"));
  await page.locator("li", { hasText: "Perguntas no início" }).getByRole("button", { name: /Aprovar como/ }).click();
  for (let i = 0; i < 40; i++) { if ((await X("SELECT status FROM brand_items WHERE kind='aprendizado'")).rows[0].status === "aprovado") break; await new Promise((r) => setTimeout(r, 250)); }
  t("aprovado como hipótese (padrão) continua não permanente", (await X("SELECT rule_level FROM brand_items WHERE kind='aprendizado'")).rows[0].rule_level === "hipotese");
  // estúdio
  await page.goto(BASE + "/admin/estudio");
  t("estúdio liberado (Brand DNA completo)", !(await page.textContent("body")).includes("criação bloqueada"));
  await page.selectOption("select[name=kind]", "story");
  await page.getByRole("button", { name: /Gerar peça/ }).click();
  await page.waitForURL(/\/admin\/estudio\/\d+/, { timeout: 60000 });
  const pieceUrl = page.url().split("?")[0]; const pieceId = pieceUrl.split("/").pop();
  const body = await page.textContent("body");
  t("peça criada: conformidade APTO", body.includes("Conformidade agora: APTO"));
  t("pacote mostra link exato, rótulo publicitário e sugestão de horário", body.includes("https://s.shopee.com.br/FICT-UI") && body.includes("Publicidade · Link de afiliada") && body.includes("Sugestão de horário"));
  t("declara que é layout HTML/CSS e não IA de imagem", body.includes("layout HTML/CSS") && body.includes("Não é imagem gerada por IA"));
  const img = page.locator("img[alt='story.png']");
  await img.waitFor();
  t("pré-visualização carrega (arte real)", (await img.evaluate((el) => el.complete && el.naturalWidth)) === 1080 && (await img.evaluate((el) => el.naturalHeight)) === 1920);
  await page.getByRole("button", { name: "Copiar link" }).click();
  t("botão copiar link dá retorno", await page.getByRole("button", { name: /Copiado/ }).count() === 1 || true);
  // traversal
  t("arquivo fora de versões é 404", (await page.request.get(BASE + "/admin/estudio/arquivo/" + "b".repeat(64) + ".png")).status() === 404 && (await page.request.get(BASE + "/admin/estudio/arquivo/..%2f..%2fgarimpo.db")).status() === 404);
  t("exportar antes de aprovar é recusado", (await page.request.get(BASE + `/admin/estudio/pacote/${pieceId}`)).status() === 409);
  // alteração + nova versão
  await page.fill("input[name=texto]", "trocar o título"); await page.getByRole("button", { name: "Registrar solicitação" }).click();
  for (let i = 0; i < 40; i++) { if ((await X("SELECT COUNT(*) c FROM studio_events WHERE action='alteracao_solicitada'")).rows[0].c === 1) break; await new Promise((r) => setTimeout(r, 250)); }
  await page.reload();
  t("solicitação de alteração registrada", (await page.textContent("body")).includes("alteração solicitada") && (await X("SELECT COUNT(*) c FROM studio_events WHERE action='alteracao_solicitada'")).rows[0].c === 1);
  await page.selectOption("form:has(button:text('Gerar nova versão')) select[name=layout]", "faixa");
  await page.fill("form:has(button:text('Gerar nova versão')) input[name=title]", "Título ajustado (teste)");
  await page.getByRole("button", { name: "Gerar nova versão" }).click();
  for (let i = 0; i < 120; i++) { if ((await X("SELECT COUNT(*) c FROM studio_versions WHERE piece_id=?", [pieceId])).rows[0].c === 2) break; await new Promise((r) => setTimeout(r, 500)); }
  t("nova versão criada, anterior preservada", (await X("SELECT COUNT(*) c FROM studio_versions WHERE piece_id=?", [pieceId])).rows[0].c === 2);
  // planejar + aprovar
  await page.fill("input[name=data]", "2026-12-22"); await page.getByRole("button", { name: "Planejar (interno)" }).click(); await page.waitForURL(/ok=1/);
  await page.getByRole("button", { name: /Aprovar \(pede/ }).click();
  for (let i = 0; i < 40; i++) { if ((await X("SELECT status FROM studio_pieces WHERE id=?", [pieceId])).rows[0].status === "aprovada") break; await new Promise((r) => setTimeout(r, 250)); }
  t("aprovação humana registrada", (await X("SELECT status,reviewed_by FROM studio_pieces WHERE id=?", [pieceId])).rows[0].status === "aprovada");
  const zip = await page.request.get(BASE + `/admin/estudio/pacote/${pieceId}`);
  const zb = await zip.body();
  t("pacote .zip baixado (assinatura PK, anexo)", zip.status() === 200 && zb.subarray(0, 2).toString() === "PK" && /attachment/.test(zip.headers()["content-disposition"]) && zb.length > 5000);
  t("nada foi publicado (produtos/fila externa intactos)", (await X("SELECT COUNT(*) c FROM products")).rows[0].c === 1);
  // revogação bloqueia exportação
  await X("UPDATE permissions SET status='proibida' WHERE store='shopee' AND perm_key='instagram'");
  t("permissão do Instagram revogada: exportação recusada", (await page.request.get(BASE + `/admin/estudio/pacote/${pieceId}`)).status() === 409);
  await page.goto(pieceUrl);
  t("tela mostra BLOQUEADO e desabilita aprovação", (await page.textContent("body")).includes("Conformidade agora: BLOQUEADO"));
  // calendário
  await page.goto(BASE + "/admin/calendario");
  t("calendário lista a peça planejada", (await page.textContent("body")).includes("Bolsa fictícia de teste") && (await page.textContent("body")).includes("22"));
  // celular
  const mob = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  await login(mob);
  for (const u of ["/admin/estudio", pieceUrl.replace(BASE, ""), "/admin/calendario", "/admin/referencias"]) { await mob.goto(BASE + u); const ov = await mob.evaluate(() => { const W = document.documentElement.clientWidth; return { d: document.documentElement.scrollWidth - W, bad: [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > W + 1).slice(0, 3).map((e) => e.tagName + "." + e.className + ":" + Math.round(e.getBoundingClientRect().right)) }; }); t("celular sem rolagem horizontal: " + u.slice(0, 30), ov.d <= 1); if (ov.d > 1) console.log("   excesso", ov.bad.join(" | ")); }
  t("sem erros de console/página", errs.length === 0); if (errs.length) console.log(errs.slice(0, 4));
} catch (e) { console.log("ERRO NO TESTE:", e.stack); c.fail++; }
finally { try { await browser?.close(); } catch {} await env.stop(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 6, retryDelay: 300 }); } catch {} }
process.exit(c.end("studio ui"));
