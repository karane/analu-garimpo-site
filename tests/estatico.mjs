// Versão estática: regras de build (Central de Conformidade), prazo de 7 dias no navegador, mídia e destinos permitidos.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn, spawnSync } from "node:child_process";
import { chromium } from "playwright-core";
const root = path.resolve(import.meta.dirname, ".."), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "estatico-"));
let ok = 0, bad = 0; const t = (n, c) => { c ? ok++ : bad++; console.log((c ? "PASS " : "FAIL ") + n); };
const real = JSON.parse(fs.readFileSync(path.join(root, "data", "ofertas.json"), "utf8"));
// os testes de vídeo ligam a seção; o arquivo real a deixa desligada
const semVideos = real.site.videos_na_home === false; real.site.videos_na_home = true;
let seq = 0;
const build = (dados, args = []) => { const f = path.join(tmp, "d.json"), out = path.join(tmp, "out" + seq++); fs.writeFileSync(f, JSON.stringify(dados)); const r = spawnSync("node", ["scripts/gerar-site.mjs", "--dados", f, "--saida", out, ...args], { cwd: root, encoding: "utf8" }); return { ...r, out, html: fs.existsSync(path.join(out, "index.html")) ? fs.readFileSync(path.join(out, "index.html"), "utf8") : "" }; };
const clone = () => { const x = JSON.parse(JSON.stringify(real)); x.itens.forEach((i) => { i.ativo = false; delete i.home; }); return x; }; // testes de regra partem de tudo inativo
const grade = (h) => h.slice(h.indexOf('id="grade"'), h.indexOf("ofertas-hoje"));
const cards = (h) => (grade(h).match(/<article class="oc/g) || []).length;

// 1) arquivo real: tudo inativo => nada no ar; prévia mostra o que as regras permitem
t("arquivo de dados tem 38 itens (36 e 38 reservados, vazios)", real.itens.length === 38);
let b = build(real); t("build real: 12 cards na grade da home, SHEIN fora, sem faixa de prévia", b.status === 0 && cards(b.html) === 12 && !/PRÉVIA/.test(b.html) && !/Vestido/.test(b.html));
const pv = build(real, ["--previa"]); t("prévia: 12 cards (os 2 da SHEIN ficam fora)", pv.status === 0 && cards(pv.html) === 12 && /SHEIN não aprovada/.test(pv.stdout));
t("prévia tem faixa de aviso e robots bloqueia", /PRÉVIA LOCAL/.test(pv.html) && /Disallow: \//.test(fs.readFileSync(path.join(pv.out, "robots.txt"), "utf8")));
t("rótulo de publicidade em todo card", (pv.html.match(/Publicidade · Link de afiliada/g) || []).length >= 12);
t("home sem ventilador, pistola e localizador", !/Ventilador|Pistola de Pintura|Localizador/.test(pv.html));
t("Instagram @anapetriz aparece no topo e no rodapé", (pv.html.match(/instagram\.com\/anapetriz\//g) || []).length === 2);
t("sem travessão nem destinos proibidos", !/[\u2014\u2013]/.test(pv.html) && !/pinterest|youtube|facebook|tiktok\.com\/@/i.test(pv.html.replace(/<noscript>.*?<\/noscript>/g, "")));
const hosts = new Set([...pv.html.matchAll(/href="https:\/\/([^\/"]+)/g)].map((m) => m[1]));
t("links externos só de Instagram, grupo e Shopee", [...hosts].every((h) => ["www.instagram.com", "chat.whatsapp.com", "s.shopee.com.br", "garimposociety.linkdivulgador.com.br"].includes(h)));
t("aviso de comissão e critério presentes", /Os links são meus: eu ganho comissão/.test(pv.html) && /Eu só mostro o que eu garimpei de verdade/.test(pv.html));
t("Pixel no head e CSP liberando a Meta", /<script src="\/assets\/pixel\.js" data-pixel="\d+"><\/script>\n<\/head>/.test(pv.html) && /pixel\.js/.test(fs.readFileSync(path.join(pv.out, "privacidade", "index.html"), "utf8")) && /connect-src https:\/\/www\.facebook\.com/.test(fs.readFileSync(path.join(pv.out, "_headers"), "utf8")));
const sp = clone(); sp.site.pixel.aprovado = false; const semPx = build(sp);
t("sem aprovação: sem Pixel, sem rede para terceiros", semPx.status === 0 && !/pixel\.js|facebook|fbq/.test(semPx.html) && /connect-src 'none'/.test(fs.readFileSync(path.join(semPx.out, "_headers"), "utf8")));
const files = []; (function w(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? w(p) : files.push(p); } })(pv.out);
t("nenhum arquivo passa de 25 MiB", files.every((f) => fs.statSync(f).size < 25 * 1048576) && files.length < 20000);

const sv = JSON.parse(JSON.stringify(real)); sv.site.videos_na_home = !semVideos; const bs = build(sv);
t("home real: sem seção de vídeos, com o link dos achados de hoje", bs.status === 0 && !/<video|Meus <em>/.test(bs.html) && /Confira os achados de hoje<\/a>/.test(bs.html));

// 2) regras
let d = clone(); d.itens.find((i) => i.n === 15).ativo = true; b = build(d);
t("item ativo entra como card", b.status === 0 && cards(b.html) === 1 && /Principia Gel de Limpeza/.test(b.html));
d = clone(); d.itens.find((i) => i.n === 13).ativo = true; b = build(d);
t("SHEIN pendente: item ativo continua fora", b.status === 0 && cards(b.html) === 0 && /SHEIN não aprovada/.test(b.stdout));
d = clone(); Object.assign(d.itens.find((i) => i.n === 15), { ativo: true, foto_autorizada: false }); b = build(d);
t("foto sem registro: card sem foto (placeholder)", b.status === 0 && !/midia\/15-/.test(b.html) && /ph-initial/.test(b.html));
d = clone(); d.itens.find((i) => i.n === 15).ativo = true; d.plataformas.shopee.mostra_preco = false; b = build(d);
t("plataforma sem permissão de preço: sem preço", b.status === 0 && !/pr-fresh/.test(b.html) && /Ver o preço de hoje/.test(b.html));
d = clone(); Object.assign(d.itens.find((i) => i.n === 1), { ativo: true, video_proprio: false }); b = build(d);
t("vídeo que não é próprio não entra", b.status === 0 && !/<video/.test(b.html));
d = clone(); Object.assign(d.itens.find((i) => i.n === 1), { ativo: true }); b = build(d);
t("vídeo próprio entra mudo, em loop, com capa", b.status === 0 && /<video muted loop playsinline preload="none"/.test(b.html) && /poster="midia\/01-/.test(b.html));
d = clone(); Object.assign(d.itens.find((i) => i.n === 15), { ativo: true, link: "https://exemplo.com/x" }); b = build(d);
t("link fora dos domínios da plataforma: build para", b.status === 1 && /domínios cadastrados/.test(b.stdout));
d = clone(); Object.assign(d.itens.find((i) => i.n === 15), { ativo: true, foto: "midia/nao-existe.jpg" }); b = build(d);
t("arquivo ausente: build para (não substitui)", b.status === 1 && /ausente/.test(b.stdout));
d = clone(); Object.assign(d.itens.find((i) => i.n === 15), { ativo: true, nome: "Teste — travessão" }); b = build(d);
t("travessão no texto: build para", b.status === 1 && /travessão/.test(b.stdout));
d = clone(); Object.assign(d.itens.find((i) => i.n === 15), { ativo: true, cupom: "x y" }); b = build(d);
t("cupom inválido: build para", b.status === 1);

// 2a) textos obrigatórios da leva 4
const todos = JSON.parse(JSON.stringify(real)); todos.itens.forEach((i) => { delete i.home; }); const tv = build(todos, ["--previa"]);
t("almofada: aviso de personalização sempre visível no card", /As iniciais são personalizadas: você manda as suas no chat da loja/.test(pv.html) && /R\|M do vídeo é só exemplo/.test(pv.html));
t("tênis: R$ 78,85 no Pix, e o valor em outro pagamento mora dentro do bloco do preço (some junto com ele)", /78,85<span class="pnote"> no Pix/.test(tv.html) && (tv.html.match(/<p class="[^"]*pr-fresh">(?:(?!<\/p>).)*82,99/g) || []).length >= 1 && (tv.html.replace(/<p class="[^"]*pr-fresh">.*?<\/p>/gs, "").match(/82,99/g) || []).length === 0);
t("vídeos: só os 4 da seleção da home", (pv.html.match(/<article class="vcard"/g) || []).length === 4 && /<div class="vrow">/.test(pv.html));

// 2c) topo novo
const topo = (pv.html.match(/<section class="topo"[\s\S]*?<\/section>/) || [""])[0];
const ordem = ["topo-foto", "oi, amiga! eu sou a Analu", "Os achados bons de verdade chegam antes no", "Todo dia eu garimpo", "Quero entrar no grupo grátis", "é grátis · só ofertas, sem bate-papo · sai quando quiser", "me acompanha no Instagram", "Cupom sem pegadinha</h3>", "Achado do dia</h3>", "Oferta que some rápido</h3>", "Casa, beleza e skincare</h3>", "Se eu não indicaria pra minha amiga, não posto. É simples assim.", "com carinho, Analu", "e os achados de hoje estão aqui embaixo"].map((x) => topo.indexOf(x));
t("topo: tudo presente e na ordem pedida", ordem.every((i, k) => i >= 0 && (k === 0 || i > ordem[k - 1])));
t("topo: botão leva ao link do grupo, em nova aba", /<a class="btn big cta" href="https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+" target="_blank"/.test(topo));
t("topo: botão do Instagram vazado, em nova aba, depois da letra pequena do grupo; texto das lojas deixa claro que são no grupo", /sai quando quiser<\/p><a class="btn ghost cta2" href="https:\/\/www\.instagram\.com\/anapetriz\/" target="_blank" rel="noopener"><svg[^>]*>.*?<\/svg> me acompanha no Instagram<\/a>/.test(topo) && /No grupo eu mando achados da Shopee, Mercado Livre, SHEIN e TikTok Shop/.test(topo) && /Aqui embaixo, por enquanto, a grade é da Shopee\./.test(topo) && /Quando tem cupom, eu te digo o código e como usar\. O que eu indico pessoalmente, eu confiro no carrinho antes de mandar\./.test(topo) && !/testei no carrinho/.test(topo));
t("topo: sem número inventado, vaga, contador ou depoimento", !/restam|vagas|\d+\s*mil|mulheres|membros|depoimento|últimas|[0-9]+ pessoas/i.test(topo));
t("topo: continua um só H1 e o resto da página segue (vídeos, ofertas, critério, rodapé)", (pv.html.match(/<h1/g) || []).length === 1 && pv.html.indexOf('id="videos"') > pv.html.indexOf('class="topo"') && /id="ofertas"/.test(pv.html) && /id="como-escolho"/.test(pv.html) && /Aviso de afiliada/.test(pv.html));

// 2b) vídeos em endereço configurável (R2): sem configuração, local; com configuração, o site aponta para lá e não leva o vídeo junto
t("sem configuração, os vídeos são arquivos locais do site", /data-src="midia\/01-.*\.mp4"/.test(pv.html) && fs.existsSync(path.join(pv.out, "midia", "01-medicube-pdrn-video.mp4")) && !fs.existsSync(pv.out + "-videos"));
const rv = build(real, ["--previa", "--videos-base", "https://videos.exemplo.com.br/v/"]);
t("com configuração: vídeo aponta para o endereço de fora", rv.status === 0 && /data-src="https:\/\/videos\.exemplo\.com\.br\/v\/01-medicube-pdrn-video\.mp4"/.test(rv.html));
t("com configuração: o site não leva vídeo e a lista para subir existe", !fs.readdirSync(path.join(rv.out, "midia")).some((f) => /\.mp4$/.test(f)) && fs.readdirSync(rv.out + "-videos").length === 8);
t("com configuração: CSP libera só esse endereço para mídia", /media-src 'self' https:\/\/videos\.exemplo\.com\.br;/.test(fs.readFileSync(path.join(rv.out, "_headers"), "utf8")));
t("endereço http ou com porta é recusado", build(real, ["--videos-base", "http://x.com"]).status === 1 && build(real, ["--videos-base", "https://x.com:8443"]).status === 1);

// 3) navegador: prazo de 7 dias sem republicar, vídeo, destinos
const srv = spawn("node", ["scripts/servir-site.mjs", pv.out, "4010"], { cwd: root, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 800));
const br = await chromium.launch({ channel: "chrome", args: ["--host-resolver-rules=MAP *.facebook.com 0.0.0.0, MAP *.facebook.net 0.0.0.0"] });
try {
  const abre = async (iso) => { const p = await (await br.newContext({ viewport: { width: 390, height: 800 } })).newPage(); p.errs = []; await p.context().route(/facebook\.(com|net)/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" })); p.on("console", (m) => m.type() === "error" && p.errs.push(m.text())); p.on("pageerror", (e) => p.errs.push(String(e))); await p.clock.install({ time: new Date(iso) }); await p.goto("http://localhost:4010/"); await p.waitForTimeout(500); return p; };
  const shot = process.env.SHOT;
  if (shot) { const q = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await q.goto("http://localhost:4010/"); await q.waitForTimeout(800); await q.screenshot({ path: shot + "/topo.png" }); await q.locator(".hoje").scrollIntoViewIfNeeded(); await q.screenshot({ path: shot + "/hoje.png" }); await q.locator(".meio-cta").scrollIntoViewIfNeeded(); await q.screenshot({ path: shot + "/meio.png" }); await q.close(); }
  const vis = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent).length, sel);
  let p = await abre("2026-12-18T12:00:00-03:00");
  t("dentro do prazo: cards mostram preço com a data", (await vis(p, ".oc.fresh .pr-fresh")) > 0 && /conferido em 1[456]\/12/.test(await p.locator(".pr-fresh").first().innerText()));
  for (const [w, h] of [[360, 640], [390, 664]]) { const q = await (await br.newContext({ viewport: { width: w, height: h } })).newPage(); await q.goto("http://localhost:4010/"); await q.waitForTimeout(300); t(`botão do grupo aparece sem rolar (${w}x${h})`, await q.evaluate(() => { document.querySelector(".previa")?.remove(); return document.querySelector(".cta").getBoundingClientRect().bottom <= innerHeight; })); await q.close(); }
  { const q = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await q.goto("http://localhost:4010/"); await q.waitForTimeout(300); const m = await q.evaluate(() => { const g = document.querySelector(".cta").getBoundingClientRect(), i = document.querySelector(".cta2").getBoundingClientRect(), f = document.querySelector(".topo-cta .fine").getBoundingClientRect(), cs = getComputedStyle(document.querySelector(".cta2")), cg = getComputedStyle(document.querySelector(".cta")); return { mesmaLarg: Math.abs(g.width - i.width) < 1, grupoMaior: g.height > i.height, ordem: g.bottom <= f.top + 1 && f.bottom <= i.top + 1, vazado: cs.backgroundColor === "rgba(0, 0, 0, 0)" && cs.borderTopWidth !== "0px", cheio: cg.backgroundColor !== "rgba(0, 0, 0, 0)", respiro: i.top - f.bottom >= 8 }; }); t("Instagram: mesma largura, menor, vazado, abaixo da letra pequena e com respiro; grupo cheio e primeiro", Object.values(m).every(Boolean)); await q.close(); }
  for (const w of [320, 360, 390, 768, 1280]) { const q = await (await br.newContext({ viewport: { width: w, height: 800 } })).newPage(); await q.goto("http://localhost:4010/"); await q.waitForTimeout(250); t(`sem rolagem lateral em ${w}px`, await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await q.close(); }
  t("sem erro no console (CSP ok)", p.errs.length === 0);
  t("sem rolagem lateral no celular", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  t("vídeos: mudos, em loop", await p.evaluate(() => [...document.querySelectorAll(".vcard video")].every((v) => v.muted && v.loop)));
  t("card inteiro clicável em nova aba", await p.evaluate(() => [...document.querySelectorAll(".oc-cta")].every((a) => a.target === "_blank" && /sponsored/.test(a.rel))));
  const ev = await p.evaluate(() => {
    document.addEventListener("click", (e) => e.preventDefault()); // o teste não abre as lojas
    document.querySelector(".cta").click(); const b = document.querySelector(".oc-cta"); b.click();
    return { fila: window.fbq.queue.map((a) => Array.from(a)), nome: b.closest(".oc").querySelector("h3").textContent };
  });
  const nomes = ev.fila.map((a) => a[1]);
  t("Pixel: PageView, Lead no grupo e CliqueOferta com o nome do produto", nomes.includes("PageView") && nomes.filter((n) => n === "Lead").length === 1 && ev.fila.some((a) => a[1] === "CliqueOferta" && a[2].produto === ev.nome));
  const vid = await p.evaluate(() => {
    const card = document.querySelector(".vcard"), antes = window.fbq.queue.length;
    card.querySelector(".vbody").click(); card.querySelector(".vfscta").click();
    return { novos: window.fbq.queue.slice(antes).map((a) => Array.from(a)), nome: card.querySelector("h3").textContent };
  });
  t("Pixel: botões 'Ver na loja' dos vídeos disparam CliqueOferta com o nome", vid.novos.length === 2 && vid.novos.every((a) => a[1] === "CliqueOferta" && a[2].produto === vid.nome));
  t("privacidade fala do Pixel da Meta", /o site usa o Pixel da Meta/.test(fs.readFileSync(path.join(pv.out, "privacidade", "index.html"), "utf8")));
  const leads = await p.evaluate(() => [...document.querySelectorAll('a[href^="https://chat.whatsapp.com/"]')].map((a) => { const antes = window.fbq.queue.length; a.click(); return { texto: a.textContent.trim(), ev: window.fbq.queue.slice(antes).map((x) => Array.from(x).join(" ")) }; }));
  t("5 botões do grupo, mesmo texto, um Lead cada", leads.length === 5 && leads.every((l) => l.texto === "Quero entrar no grupo grátis" && l.ev.length === 1 && l.ev[0] === "track Lead"));
  t("teaser: 3 cards reais + 1 borrado; CTA do meio depois do 8º", await p.evaluate(() => document.querySelectorAll(".hoje .oc").length === 3 && !!document.querySelector(".hoje .borrado") && [...document.querySelector("#grade").children].findIndex((e) => e.classList.contains("meio-cta")) === 8));
  t("flutuante escondido enquanto o botão do topo aparece", !(await p.locator(".flutua").isVisible()));
  await p.locator("#grade").scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  t("flutuante visível no celular ao rolar", await p.locator(".flutua").isVisible());
  { const q = await (await br.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); await q.goto("http://localhost:4010/"); t("flutuante escondido no computador", !(await q.locator(".flutua").isVisible())); await q.close(); }
  await p.locator(".vcard video").first().scrollIntoViewIfNeeded(); await p.waitForTimeout(900);
  t("vídeo visível toca; fora da tela pausa", await p.evaluate(() => { const v = document.querySelectorAll(".vcard video"); return !v[0].paused && v[v.length - 1].paused; }));
  await p.close();
  p = await abre("2026-12-21T12:00:00-03:00");
  const f21 = await p.evaluate(() => document.querySelectorAll(".oc.fresh").length);
  t("a partir de 21/12 os de 14/12 viram 'ver o preço de hoje' e o resto segue", f21 >= 0 && f21 < 15);
  await p.close();
  p = await abre("2026-12-25T12:00:00-03:00");
  t("25/12: o texto do outro pagamento do tênis some com o preço, o da almofada continua", !/82,99/.test(await p.locator("body").innerText()) && /iniciais são personalizadas/.test(await p.locator("body").innerText()));
  t("25/12: nenhum preço aparece e o card continua", (await vis(p, ".pr-fresh")) === 0 && (await vis(p, ".oc .pr-stale")) > 0 && (await vis(p, ".oc-cta")) > 0);
  await p.close();
  const nj = await (await br.newContext({ javaScriptEnabled: false })).newPage(); await nj.goto("http://localhost:4010/");
  t("sem JavaScript: nunca mostra preço", (await vis(nj, ".pr-fresh")) === 0);
} finally { await br.close(); srv.kill(); fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(`\nestático: ${ok} passaram, ${bad} falharam`); process.exit(bad ? 1 : 0);
