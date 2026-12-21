// Semeadura da grade a partir de um pacote (fictício): inativo, foto de loja SEM autorização, vídeo próprio, "no Pix", "a partir de", 7 dias.
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { spawnSync } from "node:child_process";
import sharp from "sharp";
import { chromium } from "playwright-core";
import { startEnv, counter, BASE, GRANT } from "./lib/harness.mjs";
import { parsePreco, parsePacote } from "../src/lib/pacote.js";
const c = counter(), t = c.t;

t("preço: no Pix", JSON.stringify(parsePreco("R$ 81,70 no Pix, conferido em 14/dez/2026")) === JSON.stringify({ valor: 81.7, from: false, note: "no Pix", data: "2026-12-14" }));
t("preço: a partir de", (() => { const p = parsePreco("a partir de R$ 20,88, conferido em 16/dez/2026"); return p.from && p.valor === 20.88 && p.note === null; })());
t("preço: milhar e formato inválido", parsePreco("R$ 1.234,50, conferido em 1/jan/2027").valor === 1234.5 && parsePreco("R$ 10, conferido em hoje") === null && parsePreco("R$ 10,00") === null);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pac-"));
const pkg = path.join(tmp, "pacote"); fs.mkdirSync(path.join(pkg, "midia"), { recursive: true });
const jpg = await sharp({ create: { width: 80, height: 80, channels: 3, background: "#c9a88e" } }).jpeg().toBuffer();
const webp = await sharp({ create: { width: 80, height: 80, channels: 3, background: "#a88ec9" } }).webp().toBuffer();
const box = (type, ...parts) => { const body = Buffer.concat(parts); const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length, 0); h.write(type, 4, "latin1"); return Buffer.concat([h, body]); };
const mvhd = Buffer.alloc(100); mvhd.writeUInt32BE(1000, 12); mvhd.writeUInt32BE(10000, 16);
const tkhd = Buffer.alloc(84); tkhd.writeInt32BE(65536, 40); tkhd.writeUInt32BE(720 * 65536, 76); tkhd.writeUInt32BE(1280 * 65536, 80);
const mp4 = Buffer.concat([box("ftyp", Buffer.from("isom0000isom", "latin1")), box("moov", box("mvhd", mvhd), box("trak", box("tkhd", tkhd))), box("mdat", Buffer.alloc(2000))]);
fs.writeFileSync(path.join(pkg, "midia", "01-v.mp4"), mp4); fs.writeFileSync(path.join(pkg, "midia", "01-capa.jpg"), jpg);
fs.writeFileSync(path.join(pkg, "midia", "02-foto.jpg"), webp); // extensão .jpg com conteúdo WebP, como no pacote real
const daysAgo = (n) => { const d = new Date(Date.now() - n * 86400e3); return `${d.getDate()}/${["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"][d.getMonth()]}/${d.getFullYear()}`; };
const md = (link2 = "https://s.shopee.com.br/FOTO02") => `# teste\n| # | Nome | Loja | Categoria | Preço | Link | Mídia |\n|---|---|---|---|---|---|---|\n` +
  `| 1 | Item fictício com vídeo | Shopee | Skincare | R$ 81,70 no Pix, conferido em ${daysAgo(2)} | https://s.shopee.com.br/VID01 | \`01-v.mp4\`, capa \`01-capa.jpg\` |\n` +
  `| 2 | Item fictício com foto de loja | Shopee | Casa | a partir de R$ 20,88, conferido em ${daysAgo(9)} | ${link2} | \`02-foto.jpg\` |\n`;
fs.writeFileSync(path.join(pkg, "dados.md"), md());
t("pacote: lê 2 itens com mídia por papel", (() => { const r = parsePacote(md()); return r.items.length === 2 && r.items[0].midia.video === "01-v.mp4" && r.items[0].midia.poster === "01-capa.jpg" && r.items[1].midia.image === "02-foto.jpg" && r.errors.length === 0; })());

const env = await startEnv("pacote", { MEDIA_DIR: path.join(tmp, "media") });
await env.db.execute("PRAGMA busy_timeout = 8000");
const X = (sql, args = []) => env.db.execute({ sql, args });
const seed = (extra = []) => spawnSync(process.execPath, ["--import", "./tests/lib/alias.mjs", "scripts/seed-pacote.mjs", pkg, ...extra], { env: { ...process.env, TURSO_DATABASE_URL: "file:" + env.file.replace(/\\/g, "/"), MEDIA_DIR: path.join(tmp, "media") }, encoding: "utf8" });
let browser;
try {
  await X("UPDATE platforms SET status='aprovado',media_approved=1,verified_at='2026-12-01',doc_url='https://exemplo.test/t',proof='p',link_domains='s.shopee.com.br',prices_allowed=1,images_allowed=1 WHERE store='shopee'");
  for (const k of ["publicar_site", "precos", "videos"]) { const g = GRANT("shopee", k); await X(g.sql, g.args); } // 'imagens' fica SEM aprovar

  const dry = seed();
  t("sem --aplicar só mostra o plano e não grava", dry.status === 0 && /Plano: 2 itens/.test(dry.stdout) && Number((await X("SELECT COUNT(*) n FROM products WHERE title LIKE 'Item fictício%'")).rows[0].n) === 0);
  fs.writeFileSync(path.join(pkg, "dados.md"), md("https://evil.example.org/x"));
  const bad = seed(["--aplicar"]);
  t("link fora do domínio: nada é gravado", bad.status === 1 && /fora dos domínios/.test(bad.stdout) && Number((await X("SELECT COUNT(*) n FROM products WHERE title LIKE 'Item fictício%'")).rows[0].n) === 0);
  fs.writeFileSync(path.join(pkg, "dados.md"), md());
  const ok = seed(["--aplicar"]);
  t("aplicar grava 2 itens", ok.status === 0 && /Gravados: 2/.test(ok.stdout));
  const rows = (await X("SELECT * FROM products WHERE title LIKE 'Item fictício%' ORDER BY id DESC")).rows;
  t("todos inativos e na ordem da tabela (o 1º tem o maior id)", rows.length === 2 && rows.every((r) => r.active === 0) && rows[0].title.includes("vídeo"));
  const [v, f] = rows;
  t("vídeo próprio: autorizado, titular Analu, capa do vídeo, sem foto de loja", v.video_authorized === 1 && v.video_owner === "Analu" && /^\/midia\/.+\.mp4$/.test(v.video_url) && /^\/midia\/.+\.jpg$/.test(v.video_poster) && v.image_url === null);
  t("foto de loja entra SEM autorização e sem fonte", f.image_authorized === 0 && f.image_source === null && /^\/midia\/.+\.webp$/.test(f.image_url) && f.video_url === null);
  t("preço guardado com data, 'no Pix' e 'a partir de'", v.price === 81.7 && v.price_note === "no Pix" && v.price_from === 0 && f.price === 20.88 && f.price_from === 1 && v.price_verified === 1 && !!v.price_checked_at);
  t("permissão de imagens da Shopee continua sem aprovar", (await X("SELECT status s FROM permissions WHERE store='shopee' AND perm_key='imagens'")).rows[0].s !== "permitida");
  const again = seed(["--aplicar"]);
  t("rodar de novo não duplica", /Gravados: 0 .*Já existiam: 2/.test(again.stdout) && Number((await X("SELECT COUNT(*) n FROM products WHERE title LIKE 'Item fictício%'")).rows[0].n) === 2);

  // site: ativa os dois (só para ver) e confere o que aparece
  await X("UPDATE products SET active=1 WHERE title LIKE 'Item fictício%'");
  browser = await chromium.launch({ channel: "chrome" });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "Recentes" }).click();
  const body = await page.innerText("body");
  const card1 = page.locator(".oc", { hasText: "com vídeo" }), card2 = page.locator(".oc", { hasText: "foto de loja" });
  t("vídeo próprio aparece (fileira de vídeos) com a capa dele", await page.locator("#videos video").count() === 1 && (await card1.locator("img").getAttribute("src")).includes("/midia/"));
  t("preço do vídeo: 'R$ 81,70 no Pix' com a data só do dia (sem horário inventado)", /R\$\s*81,70\s*no Pix/.test(await card1.innerText()) && /preço conferido em \d{2}\/\d{2}\s*$/m.test(await card1.innerText()));
  t("foto de loja NÃO aparece (sem autorização e sem permissão de imagens)", await card2.locator("img").count() === 0 && !(await page.content()).includes((await X("SELECT image_url u FROM products WHERE title LIKE '%foto de loja%'")).rows[0].u));
  t("conferido há 9 dias: o card fica e mostra 'Ver o preço de hoje'", (await card2.innerText()).includes("Ver o preço de hoje") && !(await card2.innerText()).includes("20,88"));
  t("linha de comissão no começo da seção", body.includes("Os links são meus: eu ganho comissão se você comprar, sem pagar nada a mais por isso."));
  const href = await card1.locator("a.oc-cta").getAttribute("href");
  t("o card leva direto ao link de afiliada, em nova aba", href === "https://s.shopee.com.br/VID01" && (await card1.locator("a.oc-cta").getAttribute("target")) === "_blank");
  t("card inteiro clicável (o botão cobre o card)", await card1.locator("a.oc-cta").evaluate((a) => getComputedStyle(a, "::after").position === "absolute"));
  const media = await fetch(BASE + (await X("SELECT video_url u FROM products WHERE title LIKE '%com vídeo%'")).rows[0].u, { headers: { Range: "bytes=0-9" } });
  t("o vídeo é entregue com Range (206)", media.status === 206);
  t("sem travessão nem 'testei' nos textos", !/[—–]/.test(body) && !/\btestei|\busei\b/i.test(body));
} catch (e) { console.log("ERRO NO TESTE:", e.stack); c.fail++; }
finally { try { await browser?.close(); } catch {} await env.stop(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 6, retryDelay: 300 }); } catch {} }
process.exit(c.end("pacote"));
