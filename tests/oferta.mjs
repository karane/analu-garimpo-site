// Cadastro de oferta: envio de foto/vídeo, armazenamento separado, cupom, frete, encerramento e regra de preço de 7 dias.
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import sharp from "sharp";
import { chromium } from "playwright-core";
import { startEnv, login, counter, BASE, GRANT } from "./lib/harness.mjs";
import { mp4Info, videoWarnings } from "../src/lib/mp4-info.js";
import { mediaRef, KEY_RE } from "../src/lib/media-store.js";
const c = counter(), t = c.t;

// mp4 sintético mínimo: ftyp + moov(mvhd + trak(tkhd)) + mdat
const box = (type, ...parts) => { const body = Buffer.concat(parts); const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length, 0); h.write(type, 4, "latin1"); return Buffer.concat([h, body]); };
function fakeMp4({ secs = 12, w = 720, h = 1280, moovFirst = true, pad = 0 } = {}) {
  const mvhd = Buffer.alloc(100); mvhd.writeUInt32BE(1000, 12); mvhd.writeUInt32BE(secs * 1000, 16);
  const tkhd = Buffer.alloc(84); tkhd.writeInt32BE(65536, 40); tkhd.writeInt32BE(0, 44); tkhd.writeUInt32BE(w * 65536, 76); tkhd.writeUInt32BE(h * 65536, 80);
  const moov = box("moov", box("mvhd", mvhd), box("trak", box("tkhd", tkhd)));
  const mdat = box("mdat", Buffer.alloc(64 + pad));
  const ftyp = box("ftyp", Buffer.from("isom0000isom", "latin1"));
  return Buffer.concat(moovFirst ? [ftyp, moov, mdat] : [ftyp, mdat, moov]);
}
const i = mp4Info(fakeMp4());
t("mp4: duração, dimensões e início rápido", i && Math.round(i.duration) === 12 && i.width === 720 && i.height === 1280 && i.faststart === true);
t("mp4: sem índice no começo é avisado", videoWarnings(mp4Info(fakeMp4({ moovFirst: false })), 1000).some((w) => /otimizado/.test(w)));
t("avisos: duração, horizontal e peso", (() => { const w = videoWarnings(mp4Info(fakeMp4({ secs: 30, w: 1280, h: 720 })), 9 * 1048576); return w.length === 3 && /pesado/.test(w[0]) && /30\.0 s/.test(w[1]) && /vertical/.test(w[2]); })());
t("mp4: arquivo que não é mp4 é recusado", mp4Info(Buffer.from("isto não é um vídeo, só texto")) === null);
t("endereço de mídia: só /midia/<chave> ou https", mediaRef("/midia/" + "a".repeat(64) + ".mp4") && !mediaRef("/midia/../../etc/passwd") && !mediaRef("http://x.com/a.jpg") && mediaRef("https://x.com/a.jpg") && !KEY_RE.test("../" + "a".repeat(64) + ".mp4"));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "of-"));
const env = await startEnv("oferta", { MEDIA_DIR: path.join(tmp, "media") });
await env.db.execute("PRAGMA busy_timeout = 8000");
const X = (sql, args = []) => env.db.execute({ sql, args });
let browser;
try {
  await fetch(BASE + "/");
  await X("UPDATE platforms SET status='aprovado',media_approved=1,verified_at='2026-12-01',doc_url='https://exemplo.test/t',proof='p',link_domains='s.shopee.com.br',prices_allowed=1,images_allowed=1 WHERE store='shopee'");
  for (const k of ["publicar_site", "precos", "imagens"]) { const g = GRANT("shopee", k); await X(g.sql, g.args); }
  t("preço padrão passou para 7 dias (168 h)", Number((await X("SELECT price_ttl_hours h FROM platforms WHERE store='shopee'")).rows[0].h) === 168);
  t("SHEIN cadastrada e pendente", (await X("SELECT status s FROM platforms WHERE store='shein'")).rows[0]?.s === "pendente");

  const anon = await fetch(BASE + "/api/admin/midia", { method: "POST", body: new FormData() });
  t("envio sem login é recusado (401)", anon.status === 401);

  browser = await chromium.launch({ channel: "chrome" });
  const page = await (await browser.newContext()).newPage();
  await login(page);
  const up = async (kind, buf, name, type) => { const r = await page.request.post(BASE + "/api/admin/midia", { multipart: { kind, file: { name, mimeType: type, buffer: buf } } }); return { status: r.status(), body: await r.json().catch(() => ({})) }; };
  const jpg = await sharp({ create: { width: 90, height: 160, channels: 3, background: "#c9a88e" } }).jpeg().toBuffer();
  const im = await up("image", jpg, "foto.jpg", "image/jpeg");
  t("foto enviada: 200 e caminho /midia/<chave>.jpg", im.status === 200 && /^\/midia\/[a-f0-9]{64}\.jpg$/.test(im.body.url));
  const got = await fetch(BASE + im.body.url);
  t("foto é servida com o tipo certo", got.status === 200 && got.headers.get("content-type") === "image/jpeg" && got.headers.get("x-content-type-options") === "nosniff");
  t("texto disfarçado de imagem é recusado (415)", (await up("image", Buffer.from("<script>alert(1)</script>"), "a.jpg", "image/jpeg")).status === 415);
  t("texto disfarçado de vídeo é recusado (415)", (await up("video", Buffer.from("não sou vídeo"), "a.mp4", "video/mp4")).status === 415);
  const vid = await up("video", fakeMp4({ secs: 12, pad: 2000 }), "v.mp4", "video/mp4");
  t("vídeo enviado sem avisos quando está bom", vid.status === 200 && /\.mp4$/.test(vid.body.url) && vid.body.warnings.length === 0 && Math.round(vid.body.info.duration) === 12);
  const heavy = await up("video", fakeMp4({ secs: 30, w: 1280, h: 720, pad: 9 * 1048576 }), "g.mp4", "video/mp4");
  t("vídeo pesado/horizontal/longo passa com 3 avisos", heavy.status === 200 && heavy.body.warnings.length === 3);
  t("vídeo acima de 30 MB é recusado (413)", (await up("video", fakeMp4({ pad: 31 * 1048576 }), "m.mp4", "video/mp4")).status === 413);
  const part = await fetch(BASE + vid.body.url, { headers: { Range: "bytes=0-99" } });
  t("vídeo aceita Range (206) para tocar no celular", part.status === 206 && part.headers.get("content-range")?.startsWith("bytes 0-99/") && (await part.arrayBuffer()).byteLength === 100);
  t("chave inventada ou com ../ dá 404", (await fetch(BASE + "/midia/" + "b".repeat(64) + ".mp4")).status === 404 && (await fetch(BASE + "/midia/..%2F..%2Fgarimpo.db")).status === 404);
  t("o mesmo arquivo não é guardado duas vezes", (await up("image", jpg, "outra.jpg", "image/jpeg")).body.url === im.body.url);
  t("arquivos ficam na pasta separada (não em public/)", fs.readdirSync(path.join(tmp, "media")).length >= 3 && !fs.existsSync("public/midia"));

  // cadastro pelo painel
  await page.goto(BASE + "/admin/produtos/novo");
  await page.fill("input[name=title]", "Produto fictício de teste");
  await page.fill("input[name=affiliate_url]", "https://s.shopee.com.br/teste123");
  await page.setInputFiles('input[type=file][accept="video/mp4"]', { name: "v.mp4", mimeType: "video/mp4", buffer: fakeMp4({ secs: 12, pad: 500 }) });
  await page.waitForFunction(() => /^\/midia\/.+\.mp4$/.test(document.querySelector('[name=video_url]').value), null, { timeout: 15000 });
  t("painel: upload do vídeo preenche o endereço", true);
  await page.waitForSelector("text=Falta salvar o produto");
  t("painel: avisa quando não consegue gerar a capa sozinho", (await page.textContent("body")).includes("Não consegui gerar a capa"));
  await page.setInputFiles('input[type=file][accept^="image/png"]', { name: "f.jpg", mimeType: "image/jpeg", buffer: jpg });
  await page.waitForFunction(() => /^\/midia\/.+\.jpg$/.test(document.querySelector('[name=image_url]').value), null, { timeout: 15000 });
  await page.getByRole("button", { name: /Este vídeo é meu/ }).click();
  t("painel: botão 'é meu' preenche a autorização do vídeo", (await page.inputValue("input[name=video_owner]")) === "Analu" && await page.isChecked("input[name=video_authorized]"));
  await page.check("input[name=image_authorized]"); await page.fill("input[name=image_source]", "foto fictícia de teste");
  await page.fill("input[name=coupon_code]", "garimpo10");
  await page.check("input[name=free_shipping]"); await page.check("input[name=price_verified]").catch(() => {});
  await page.fill("input[name=price]", "49,90"); await page.check("input[name=price_verified]"); await page.check("input[name=price_checked_now]");
  await page.check("input[name=active]");
  await page.getByRole("button", { name: /Criar produto|Salvar alterações/ }).first().click();
  await page.waitForURL(/salvo=1|erro=/);
  const row = (await X("SELECT * FROM products WHERE title='Produto fictício de teste'")).rows[0];
  t("salvou cupom em maiúsculas, frete e vídeo enviado", row && row.coupon_code === "GARIMPO10" && row.free_shipping === 1 && /^\/midia\//.test(row.video_url) && /^\/midia\//.test(row.image_url) && row.video_authorized === 1 && row.active === 1);
  await page.goto(BASE + "/admin/produtos/" + row.id);
  await page.fill("input[name=coupon_code]", "cupom inválido!");
  await page.getByRole("button", { name: /Criar produto|Salvar alterações/ }).first().click();
  await page.waitForURL(/erro=cupom/);
  t("cupom inválido é recusado com mensagem", (await page.textContent("body")).includes("Cupom: use só letras"));

  // site público
  const pub = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  const showAll = async () => { await pub.goto(BASE + "/"); await pub.getByRole("tab", { name: "Recentes" }).click(); };
  await X("UPDATE products SET coupon_code='GARIMPO10' WHERE id=?", [row.id]);
  await showAll();
  let body = await pub.textContent("body");
  t("site: preço novo com a data da conferência, cupom e frete grátis", body.includes("49,90") && body.includes("conferido em") && body.includes("Cupom GARIMPO10") && body.includes("Frete grátis"));
  t("site: 'Publicidade · Link de afiliada' continua no card", body.includes("Publicidade · Link de afiliada"));
  await X("UPDATE products SET price_checked_at=? WHERE id=?", [new Date(Date.now() - 6 * 86400e3).toISOString(), row.id]); await showAll();
  t("site: com 6 dias o preço ainda aparece", (await pub.textContent("body")).includes("49,90"));
  await X("UPDATE products SET price_checked_at=? WHERE id=?", [new Date(Date.now() - 8 * 86400e3).toISOString(), row.id]); await showAll();
  body = await pub.textContent("body");
  t("site: com 8 dias o card continua e mostra 'Ver o preço de hoje' sem preço", !body.includes("49,90") && body.includes("Ver o preço de hoje") && body.includes("Produto fictício de teste"));
  await X("UPDATE products SET original_price=99.9, original_proven=0, price_checked_at=? WHERE id=?", [new Date().toISOString(), row.id]); await showAll();
  t("site: preço antigo sem prova não aparece", !(await pub.textContent("body")).includes("99,90"));
  await X("UPDATE products SET closed_at=? WHERE id=?", [new Date().toISOString(), row.id]); await showAll();
  body = await pub.textContent("body");
  const closedCard = pub.locator("article.oc.closed");
  t("site: oferta encerrada fica em cinza, sem preço, cupom e link de compra", await closedCard.count() === 1 && body.includes("Oferta encerrada") && !body.includes("49,90") && !body.includes("Cupom GARIMPO10") && await closedCard.locator("a").count() === 0);
  t("site: nenhuma menção a TikTok pessoal, Pinterest, YouTube ou Facebook", !/pinterest|youtube|facebook|luizafalou/i.test(await pub.content()));
} catch (e) { console.log("ERRO NO TESTE:", e.stack); c.fail++; }
finally { try { await browser?.close(); } catch {} await env.stop(); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 6, retryDelay: 300 }); } catch {} }
process.exit(c.end("oferta"));
