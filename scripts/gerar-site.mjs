// Gera o site estático a partir de data/ofertas.json (fonte da verdade). Sem banco, sem servidor, sem dependências.
//   node scripts/gerar-site.mjs            -> dist/          (só itens com "ativo": true; é o que vai ao ar)
//   node scripts/gerar-site.mjs --previa   -> dist-previa/   (mostra também os inativos; NÃO publicar)
// As regras da Central de Conformidade viram checagens de build: o que não cumpre não entra, ou o build para.
import fs from "node:fs"; import path from "node:path";
import { instaIconSvg } from "../src/lib/icons.js";

const root = path.resolve(import.meta.dirname, "..");
const argv = process.argv.slice(2), previa = argv.includes("--previa");
const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const dataFile = arg("--dados") || path.join(root, "data", "ofertas.json");
const out = path.resolve(arg("--saida") || path.join(root, previa ? "dist-previa" : "dist"));
const siteDir = path.join(root, "site");
const videosOut = out + "-videos";

const AD_LABEL = "Publicidade · Link de afiliada";
const CATEGORIAS = ["Casa", "Skincare", "Maquiagem", "Cabelo", "Moda"];
const LOJAS = { shopee: "Shopee", tiktok_shop: "TikTok Shop", mercado_livre: "Mercado Livre", shein: "SHEIN" };
const MAX_ARQ = 25 * 1024 * 1024, AVISO_VIDEO = 8 * 1024 * 1024;
const PAGINA = 12;

const erros = [], avisos = [];
const dados = JSON.parse(fs.readFileSync(dataFile, "utf8"));
// Endereço dos vídeos (ex.: bucket R2 com domínio próprio). Vem de --videos-base, da variável VIDEOS_BASE_URL ou de site.videos_base_url.
// Sem configuração, os vídeos são arquivos locais dentro do site (como na prévia).
let videosBase = arg("--videos-base") || process.env.VIDEOS_BASE_URL || dados.site.videos_base_url || null, videosOrigem = null;
if (videosBase) {
  try { const u = new URL(videosBase); if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash || (u.port && u.port !== "443") || /^[\d.]+$/.test(u.hostname)) throw 0; videosOrigem = u.origin; videosBase = (u.origin + u.pathname).replace(/\/+$/, ""); }
  catch { console.log("ERRO: endereço dos vídeos inválido (use https://dominio/pasta, sem usuário, porta, ? ou #)."); process.exit(1); }
}
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dm = (iso) => iso.split("-").reverse().slice(0, 2).join("/");
const okIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !Number.isNaN(Date.parse(s));

const hostOk = (link, dominios) => {
  let u; try { u = new URL(link); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return false;
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (/^[\d.]+$/.test(h) || h.includes(":") || h.includes("xn--")) return false;
  return String(dominios || "").split(/[,\s]+/).filter(Boolean).some((d) => h === d.toLowerCase() || h.endsWith("." + d.toLowerCase()));
};
const arquivo = (rel) => { const f = path.join(siteDir, rel); return fs.existsSync(f) && fs.statSync(f).isFile() ? f : null; };

// ---------- regras por item ----------
const cards = [], fora = [], copiar = new Set();
for (const it of dados.itens) {
  const tag = `#${it.n} ${it.nome}`;
  if (!it.ativo && !previa) continue;
  const plat = dados.plataformas[it.loja];
  if (!plat || !plat.aprovada) { fora.push(`${tag}: plataforma ${LOJAS[it.loja] || it.loja} não aprovada, fica fora`); continue; }
  if (!hostOk(it.link, plat.dominios)) { erros.push(`${tag}: o link não está nos domínios cadastrados da plataforma`); continue; }
  if (!CATEGORIAS.includes(it.categoria)) { erros.push(`${tag}: categoria fora da lista (${it.categoria})`); continue; }
  if (it.cupom && !/^[A-Z0-9_-]{2,30}$/.test(it.cupom)) { erros.push(`${tag}: cupom inválido`); continue; }
  const checa = (rel, papel) => {
    const f = arquivo(rel);
    if (!f) { erros.push(`${tag}: arquivo de ${papel} ausente (${rel})`); return null; }
    const sz = fs.statSync(f).size;
    if (sz >= MAX_ARQ) { erros.push(`${tag}: ${rel} tem ${(sz / 1048576).toFixed(1)} MB; o limite do Cloudflare Pages é 25 MiB por arquivo`); return null; }
    if (papel === "vídeo" && sz > AVISO_VIDEO) avisos.push(`${tag}: vídeo com ${(sz / 1048576).toFixed(1)} MB (acima de 8 MB, pode pesar no celular)`);
    return rel;
  };
  // preço: só com permissão de preço da plataforma, valor e data válidos (nunca inventado)
  const temPreco = plat.mostra_preco && it.preco > 0 && okIso(it.preco_conferido_em) && !it.encerrado;
  // foto: permissão da plataforma + registro da decisão da titular + fonte registrada
  const foto = plat.mostra_foto && it.foto && it.foto_autorizada && it.foto_fonte ? checa(it.foto, "foto") : null;
  // vídeo: só vídeo próprio da titular, com fonte registrada e permissão de vídeo
  const video = plat.mostra_video && it.video && it.video_proprio && it.video_fonte ? checa(it.video, "vídeo") : null;
  const capa = it.capa_video && video ? checa(it.capa_video, "capa") : null;
  if (it.video && !video) avisos.push(`${tag}: vídeo não entra (sem permissão, sem registro de "vídeo próprio" ou arquivo com problema)`);
  const cover = foto || capa;
  [foto, video, capa].forEach((f) => f && copiar.add(f));
  cards.push({ ...it, plat, temPreco, foto: cover, video, ttl: plat.prazo_preco_horas || 168 });
}

// ---------- páginas ----------
const grupo = dados.site.grupo_whatsapp && /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+$/.test(dados.site.grupo_whatsapp) ? dados.site.grupo_whatsapp : null;
const insta = /^[A-Za-z0-9._]{1,30}$/.test(dados.site.instagram || "") ? dados.site.instagram : null;
const fotoTopo = dados.site.foto_topo && arquivo(dados.site.foto_topo) ? dados.site.foto_topo : null;
if (!insta) erros.push("site.instagram vazio ou inválido em data/ofertas.json (o Instagram é um dos dois destinos do site)");
// Pixel da Meta: só entra com número válido e "aprovado": true em site.pixel.
const pixel = dados.site.pixel?.aprovado === true && /^\d{8,20}$/.test(String(dados.site.pixel.id || "")) ? String(dados.site.pixel.id) : null;
if (dados.site.pixel?.id && !pixel) avisos.push("Pixel: número inválido ou sem aprovação. Nada será carregado.");
const pixelHead = pixel ? `<script src="/assets/pixel.js" data-pixel="${pixel}"></script>\n` : "";
const pixelNoscript = pixel ? `<noscript><img height="1" width="1" style="display:none" alt="" src="https://www.facebook.com/tr?id=${pixel}&amp;ev=PageView&amp;noscript=1"></noscript>\n` : "";

const rel = "sponsored nofollow noopener";
const precoHtml = (c, cls) => !c.temPreco ? "" :
  `<p class="${cls} pr-fresh">${c.preco_a_partir_de ? `<span class="pfrom">a partir de </span>` : ""}${brl(c.preco)}${c.preco_nota ? `<span class="pnote"> ${esc(c.preco_nota)}</span>` : ""}<small class="pchk">${cls === "price" ? "conferido em" : "preço conferido em"} ${dm(c.preco_conferido_em)}</small>${c.aviso_preco ? `<small class="pchk">${esc(c.aviso_preco)}</small>` : ""}</p>`;
const extras = (c) => (c.frete_gratis || c.cupom) ? `${c.frete_gratis ? `<span class="vship">Frete grátis</span>` : ""}${c.cupom ? `<button type="button" class="vcoupon" data-cupom="${esc(c.cupom)}" aria-label="Copiar o cupom ${esc(c.cupom)}">Cupom ${esc(c.cupom)}</button>` : ""}` : "";
const dataAttrs = (c) => `data-cat="${esc(c.categoria)}"${c.destaque ? ' data-destaque="1"' : ""}${c.encerrado ? ' data-encerrado="1"' : ""}${c.temPreco ? ` data-conf="${c.preco_conferido_em}" data-ttl="${c.ttl}"` : ""}${c.publicado_em ? ` data-pub="${c.publicado_em}"` : ""}`;
const capaHtml = (c) => c.foto ? `<img src="${esc(c.foto)}" alt="" loading="lazy" decoding="async">` : `<div class="ph" aria-hidden="true"><span class="ph-initial">${esc(c.nome.trim().charAt(0).toUpperCase())}</span></div>`;

const abertos = cards.filter((c) => !c.encerrado);
const selos = new Set(abertos.filter((c) => c.destaque).slice(0, 2).map((c) => c.n));
const recentes = [...cards].sort((a, b) => (b.publicado_em || "").localeCompare(a.publicado_em || "") || a.n - b.n);
recentes.sort((a, b) => Number(!!a.encerrado) - Number(!!b.encerrado)); // encerradas por último (ordenação estável)

const cardOferta = (c) => {
  const loja = LOJAS[c.loja];
  const pic = `${capaHtml(c)}<span class="vbadge" role="note">${AD_LABEL}</span>${selos.has(c.n) ? `<span class="oc-seal">Achado da Analu</span>` : ""}`;
  const meta = `<p class="oc-meta"><b>${esc(loja)}</b><span class="ago"></span></p>`;
  if (c.encerrado) return `<article class="oc closed" ${dataAttrs(c)}><div class="oc-pic">${pic}</div><div class="oc-body">${meta}<h3>${esc(c.nome)}</h3><p class="oc-price soft">Oferta encerrada</p></div></article>`;
  return `<article class="oc" ${dataAttrs(c)}>
  <a class="oc-pic" href="${esc(c.link)}" target="_blank" rel="${rel}" aria-label="${esc(c.nome)}. ${AD_LABEL}. Abre na ${esc(loja)}">${pic}</a>
  <div class="oc-body">${meta}<h3>${esc(c.nome)}</h3>${c.frete_gratis ? `<span class="vship">Frete grátis</span>` : ""}
    ${precoHtml(c, "oc-price")}<p class="oc-price soft pr-stale">Ver o preço de hoje</p>
    ${c.aviso ? `<p class="oc-aviso">${esc(c.aviso)}</p>` : ""}
    ${c.cupom ? `<button type="button" class="vcoupon" data-cupom="${esc(c.cupom)}" aria-label="Copiar o cupom ${esc(c.cupom)}">Cupom ${esc(c.cupom)}</button>` : ""}
    <a class="btn oc-cta" href="${esc(c.link)}" target="_blank" rel="${rel}" aria-label="Ver a oferta de ${esc(c.nome)}. ${AD_LABEL}">Ver a oferta</a>
  </div></article>`;
};
const ICO = { play: "M7 4l13 8-13 8z", off: "M11 5L6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6", full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" };
const ico = (d) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const icoInsta = instaIconSvg;
const cardVideo = (c) => {
  const loja = LOJAS[c.loja];
  return `<article class="vcard" ${dataAttrs(c)}>
  <div class="vmedia">
    <video muted loop playsinline preload="none" disablepictureinpicture controlslist="nodownload nofullscreen noremoteplayback" data-src="${esc(videosBase ? videosBase + "/" + path.basename(c.video) : c.video)}"${c.foto ? ` poster="${esc(c.foto)}"` : ""} aria-label="Vídeo do produto: ${esc(c.nome)}"></video>
    <a class="vhit" href="${esc(c.link)}" target="_blank" rel="${rel}" aria-label="${esc(c.nome)}. ${AD_LABEL}. Abre na ${esc(loja)}"></a>
    <span class="vbadge" role="note">${AD_LABEL}</span><span class="vtag">${esc(loja)}</span>
    <div class="vctl"><button type="button" data-acao="tocar" aria-label="Reproduzir vídeo">${ico(ICO.play)}</button><button type="button" data-acao="som" aria-label="Ativar som" aria-pressed="false">${ico(ICO.off)}</button><button type="button" data-acao="tela" aria-label="Tela cheia" hidden>${ico(ICO.full)}</button></div>
    <a class="vfscta" href="${esc(c.link)}" target="_blank" rel="${rel}">Ver na ${esc(loja)} ›</a>
  </div>
  <a class="vbody" href="${esc(c.link)}" target="_blank" rel="${rel}" aria-label="${esc(c.nome)}. ${AD_LABEL}, abre na ${esc(loja)}">
    <h3>${esc(c.nome)}</h3>${precoHtml(c, "price")}<p class="price soft pr-stale">Ver o preço de hoje</p>${c.aviso ? `<span class="aviso">${esc(c.aviso)}</span>` : ""}
    <span class="ad">${AD_LABEL}</span><span class="go">Ver na ${esc(loja)} ›</span></a>
  ${extras(c) ? `<div class="voffer">${extras(c)}</div>` : ""}
</article>`;
};

// Home enxuta: se houver itens com "home": true, só eles aparecem (vídeos, teaser e grade). Sem marcação, aparecem todos.
const naHome = cards.some((c) => c.home) ? recentes.filter((c) => c.home) : recentes;
const videos = dados.site.videos_na_home === false ? [] : cards.filter((c) => c.video && !c.encerrado && naHome.includes(c));
const temDestaque = naHome.some((c) => c.destaque && !c.encerrado);
const categoriasHome = CATEGORIAS.filter((cat) => naHome.some((c) => c.categoria === cat));
const OFERTAS_HOJE = "https://garimposociety.linkdivulgador.com.br/";
const BOTAO_GRUPO = "Quero entrar no grupo grátis";
const Entrar = (cls, txt) => grupo ? `<a class="btn ${cls}" href="${esc(grupo)}" target="_blank" rel="nofollow noopener">${txt}</a>` : "";
const instaUrl = insta ? `https://www.instagram.com/${insta}/` : null;
const LEAD = "Eu garimpo casa, beleza e skincare pra ninguém pagar caro. Sou afiliada: eu não vendo nada, só mostro o que tá valendo a pena.";
const CRITERIO = "Eu só mostro o que eu garimpei de verdade, com preço conferido e a data do lado. Produto esgotado, loja estranha ou preço bom demais pra ser verdade não entra. Eu ganho comissão pelo link e você não paga nada a mais por isso.";

const shell = (titulo, desc, corpo, extraBody = "") => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="icon" href="data:,">
<link rel="stylesheet" href="/assets/estilo.css">
${pixelHead}</head>
<body>
${pixelNoscript}${previa ? `<p class="previa">PRÉVIA LOCAL: mostra itens inativos. Não é o que vai ao ar.</p>` : ""}${corpo}
${extraBody}</body>
</html>
`;

const home = shell("Analu · Garimpo Society: achados e promoções", "Oi, eu sou a Analu. Achados e promoções no meu grupo do WhatsApp e no Instagram.", `
<header class="nav" id="top"><div class="nav-in">
  <a class="brand" href="#top">Analu <em>Garimpo Society</em></a>
  <nav class="cats" aria-label="Categorias">${categoriasHome.map((c) => `<a href="#cat-${c.toLowerCase()}">${c}</a>`).join("")}</nav>
</div></header>
<main>
<section class="topo" aria-labelledby="titulo-topo">
  ${fotoTopo ? `<div class="topo-foto"><img src="/${esc(fotoTopo)}" alt="Analu" width="800" height="1000" fetchpriority="high" decoding="async"></div>` : ""}
  <p class="oi">oi, amiga! eu sou a Analu</p>
  <h1 id="titulo-topo">Os achados bons de verdade chegam antes no <em>seu WhatsApp</em></h1>
  <p class="apoio">Todo dia eu garimpo Shopee, SHEIN e Mercado Livre e mando no grupo só o que vale a pena, com preço e cupom conferidos. Quem tá no grupo pega antes de esgotar. Quem não tá, fica sabendo depois.</p>
  ${grupo ? `<div class="topo-cta"><a class="btn big cta" href="${esc(grupo)}" target="_blank" rel="nofollow noopener">${BOTAO_GRUPO}</a><p class="fine">é grátis · só ofertas, sem bate-papo · sai quando quiser</p>${instaUrl ? `<a class="btn ghost cta2" href="${instaUrl}" target="_blank" rel="noopener">${icoInsta()} me acompanha no Instagram</a>` : ""}</div>` : ""}
  <ul class="dentro" aria-label="O que rola no grupo">
    <li><span class="ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3z"/><path d="M9 6v12" stroke-dasharray="2 3"/></svg></span><h3>Cupom sem pegadinha</h3><p>Quando tem cupom, eu te digo o código e como usar. O que eu indico pessoalmente, eu confiro no carrinho antes de mandar.</p></li>
    <li><span class="ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.4 5.6L20 9.3l-4.4 3.9L17 19l-5-3-5 3 1.4-5.8L4 9.3l5.6-.7z"/></svg></span><h3>Achado do dia</h3><p>No grupo eu mando achados da Shopee, Mercado Livre, SHEIN e TikTok Shop, sempre com preço que vale a pena e a data em que conferi. Aqui embaixo, por enquanto, a grade é da Shopee.</p></li>
    <li><span class="ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 3h6"/></svg></span><h3>Oferta que some rápido</h3><p>Preço bom que pode acabar logo eu aviso primeiro pra quem já está no grupo.</p></li>
    <li><span class="ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7v9H3z"/><path d="M9 20v-6h6v6"/></svg></span><h3>Casa, beleza e skincare</h3><p>Do coreano ao organizador de cozinha, só entra o que eu indicaria pra uma amiga.</p></li>
  </ul>
  <figure class="confianca"><blockquote>Se eu não indicaria pra minha amiga, não posto. É simples assim.</blockquote><figcaption>com carinho, Analu 🤎</figcaption></figure>
  <p class="desce"><a href="#${naHome.length ? "hoje" : "ofertas"}">e os achados de hoje estão aqui embaixo <span aria-hidden="true">↓</span></a></p>
</section>
${naHome.length ? `<section class="hoje" id="hoje" aria-labelledby="titulo-hoje"><h2 id="titulo-hoje">achados de <em>hoje</em></h2><p class="hoje-link"><a class="btn ghost" href="${OFERTAS_HOJE}" target="_blank" rel="${rel}">Confira os achados de hoje</a></p><div class="ogrid">
${naHome.slice(0, 3).map(cardOferta).join("\n")}
${grupo ? `<div class="mais-grupo"><div class="borrado" aria-hidden="true"><i></i><i></i><i></i></div><div class="mais-txt"><p>o resto tá no grupo</p>${Entrar("cta-teaser", BOTAO_GRUPO)}</div></div>` : ""}
</div></section>` : ""}
${videos.length ? `<section class="vids" id="videos"><p class="kicker">Olha isso</p><h2>Meus <em>vídeos</em></h2><div class="vrow">${videos.map(cardVideo).join("\n")}</div></section>` : ""}
<section class="shelf" id="ofertas">
  <p class="kicker">Garimpei</p><h2>Mais <em>achados</em></h2>
  <p class="adhint">Os links são meus: eu ganho comissão se você comprar, sem pagar nada a mais por isso.</p>
  ${naHome.length === 0 ? `<p class="empty">Em breve, os primeiros achados por aqui.</p>` : `
  ${temDestaque ? `<div class="tabs" role="tablist" aria-label="Ofertas"><button type="button" role="tab" data-aba="destaques" aria-selected="true" class="on">Destaques do dia</button><button type="button" role="tab" data-aba="recentes" aria-selected="false">Recentes</button></div>` : ""}
  <div class="chips" aria-label="Categorias"><button type="button" data-cat="" aria-pressed="true" class="on">Tudo</button>${categoriasHome.map((c) => `<button type="button" data-cat="${c}" aria-pressed="false">${c}</button>`).join("")}</div>
  <div class="ogrid" id="grade" data-aba-inicial="${temDestaque ? "destaques" : "recentes"}">
${naHome.map((c, i) => cardOferta(c) + (i === 7 && grupo ? `\n<div class="meio-cta">${Entrar("cta-meio", BOTAO_GRUPO)}</div>` : "")).join("\n")}
  </div>
  <p class="empty" id="vazio" hidden>Ainda não tem oferta nessa categoria. Volta já já.</p>
  <p><button type="button" class="btn ghost" id="mais" hidden>Ver mais achados</button></p>`}
  <p><a class="btn ofertas-hoje" href="${OFERTAS_HOJE}" target="_blank" rel="${rel}">Ver as ofertas de hoje</a></p>
  <p class="adnotice" role="note"><strong>Publicidade.</strong> Eu ganho comissão quando você compra pelo meu link, e você não paga nada a mais por isso. A compra acontece direto na plataforma indicada em cada item.</p>
</section>
<section class="criterio" id="como-escolho"><p class="kicker">Meu critério</p><h2>Como eu <em>escolho</em></h2><p>${CRITERIO}</p></section>
${grupo ? `<section class="panel"><h2>Vem pro meu grupo<br>de achados.</h2><p>As ofertas que eu garimpo chegam no seu WhatsApp. Só ofertas, sem bate-papo e sem corrente.</p>${Entrar("light big", BOTAO_GRUPO)}</section>` : ""}
</main>
<footer class="foot">
  <span class="brand">Analu <em>Garimpo Society</em></span>
  <p>Oi, eu sou a Analu. Eu garimpo casa, beleza e skincare e mostro aqui o que encontrei, com o preço e a data em que conferi.</p>
  ${instaUrl ? `<p><a class="foot-insta" href="${instaUrl}" target="_blank" rel="noopener">${icoInsta(14)} @${esc(insta)}</a></p>` : ""}
  <p><strong>Aviso de afiliada:</strong> eu ganho comissão quando você compra pelo meu link, você não paga nada a mais por isso, e preço e estoque são da loja e podem mudar.</p>
  <p>O Garimpo Society é uma curadoria independente. Não é loja e não representa, nem é parceiro oficial ou endossado por nenhuma das plataformas citadas.</p>
  <p><a href="/privacidade/">Privacidade e links de afiliados</a></p>
</footer>
${Entrar("flutua", BOTAO_GRUPO)}`, `<script src="/assets/app.js" defer></script>\n`);

const NAO_DEF = "Ainda não definido pelo responsável pelo site.";
const priv = shell("Privacidade e links de afiliados | Garimpo Society", "Como este site trata dados e links de afiliada.", `
<main class="legal">
<p><a href="/">← Voltar ao início</a></p>
<h1>Privacidade e links de afiliados</h1>
<h2>Quem somos</h2>
<p>A Garimpo Society é uma curadoria independente de ofertas online. Não é loja e não representa, nem é parceira oficial ou endossada por nenhuma das plataformas citadas.</p>
<h2>Responsável e contato</h2>
<p><strong>Responsável pelo site:</strong> ${esc(dados.site.responsavel || NAO_DEF)}<br><strong>Contato para assuntos de privacidade:</strong> ${esc(dados.site.contato || NAO_DEF)}<br><strong>Encarregado (DPO):</strong> Não informado.</p>
<h2>Publicidade e links de afiliada</h2>
<p>Os produtos exibidos são links de afiliada: se você comprar depois de clicar, podemos receber uma comissão, sem custo extra para você. Cada item é identificado como publicidade. Ao clicar, você vai direto ao site da plataforma indicada, que cuida de pagamento, entrega e atendimento. Preços e disponibilidade mudam nas plataformas, então confira sempre lá. Cada preço aparece com a data em que foi conferido; passados 7 dias, o site deixa de mostrar o valor e convida a ver o preço de hoje na loja.</p>
<h2>O que este site registra</h2>
<ul>
${pixel ? `<li><strong>Cliques e visualizações:</strong> são registrados pelo Pixel da Meta, como explicado abaixo. O próprio site não mantém cadastro de quem visita.</li>` : `<li><strong>Cliques e visualizações:</strong> este site não conta cliques nem visualizações e não guarda dados de quem visita.</li>`}
${pixel ? `<li><strong>Cookies:</strong> o site usa o Pixel da Meta, que usa cookies e registra a visita e os cliques nos botões do grupo do WhatsApp e nas ofertas, para medir resultados e montar públicos de anúncios. A compra acontece na plataforma da loja, fora do site.</li>` : `<li><strong>Cookies:</strong> o site não usa cookies, nem de rastreamento nem de publicidade, e não usa Google Analytics, pixels ou ferramentas semelhantes.</li>`}
<li><strong>Hospedagem:</strong> o serviço que hospeda o site pode registrar dados técnicos de acesso (como endereço IP) em seus próprios registros, para segurança e operação.</li>
<li><strong>Imagens e vídeos:</strong> são arquivos do próprio site, não vêm de servidores de terceiros.</li>
</ul>
<h2>Sites de terceiros</h2>
<p>Ao clicar em um produto, no convite do grupo ou no Instagram, você sai do nosso site. A plataforma ou o aplicativo passa a tratar seus dados conforme a própria política de privacidade.</p>
<h2>Seus direitos</h2>
<p>Como não mantemos cadastro nem dados que identifiquem você neste site, não há conta para consultar ou apagar. Se tiver dúvidas, fale com a gente pelo Instagram${insta ? ` @${esc(insta)}` : ""}.</p>
</main>`);

// ---------- checagens do texto gerado ----------
for (const [nome, html] of [["index", home], ["privacidade", priv]]) {
  if (/[\u2014\u2013]/.test(html)) erros.push(`${nome}: há travessão no texto da página`);
  if (/pinterest|youtube|facebook|tiktok\.com\/@/i.test(html.replace(pixelNoscript, ""))) erros.push(`${nome}: menção a destino que não faz parte do site`);
}
if (!/Publicidade · Link de afiliada/.test(home) && cards.length) erros.push("rótulo de publicidade ausente");

for (const f of fora) console.log("FORA: " + f);
for (const a of avisos) console.log("AVISO: " + a);
if (erros.length) { console.log("\nERROS (nada foi gerado):"); erros.forEach((e) => console.log(" - " + e)); process.exit(1); }

// ---------- escreve ----------
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "assets"), { recursive: true }); fs.mkdirSync(path.join(out, "midia"), { recursive: true }); fs.mkdirSync(path.join(out, "privacidade"), { recursive: true });
fs.writeFileSync(path.join(out, "index.html"), home); fs.writeFileSync(path.join(out, "privacidade", "index.html"), priv);
fs.cpSync(path.join(siteDir, "assets"), path.join(out, "assets"), { recursive: true });
if (fotoTopo) fs.copyFileSync(arquivo(fotoTopo), path.join(out, fotoTopo));
const ehVideo = (m) => /\.(mp4|webm)$/i.test(m);
fs.rmSync(videosOut, { recursive: true, force: true });
for (const m of copiar) {
  if (videosBase && ehVideo(m)) { fs.mkdirSync(videosOut, { recursive: true }); fs.copyFileSync(path.join(siteDir, m), path.join(videosOut, path.basename(m))); }
  else fs.copyFileSync(path.join(siteDir, m), path.join(out, m));
}
{ let h = fs.readFileSync(path.join(siteDir, "_headers"), "utf8"); if (videosOrigem) h = h.replace("media-src 'self'", `media-src 'self' ${videosOrigem}`); if (pixel) h = h.replace("script-src 'self'", "script-src 'self' https://connect.facebook.net").replace("img-src 'self' data:", "img-src 'self' data: https://www.facebook.com").replace("connect-src 'none'", "connect-src https://www.facebook.com https://connect.facebook.net"); fs.writeFileSync(path.join(out, "_headers"), h); }
fs.writeFileSync(path.join(out, "robots.txt"), previa ? "User-agent: *\nDisallow: /\n" : "User-agent: *\nAllow: /\n");

let n = 0, bytes = 0;
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { n++; bytes += fs.statSync(p).size; } } })(out);
if (videosBase) console.log(`VÍDEOS FORA DO SITE: ${fs.existsSync(videosOut) ? fs.readdirSync(videosOut).length : 0} arquivo(s) em ${path.relative(root, videosOut)} para subir em ${videosBase}/ (o site aponta para lá).`);
console.log(`\nGerado em ${path.relative(root, out) || out}: ${cards.length} cards (${videos.length} com vídeo), ${n} arquivos, ${(bytes / 1048576).toFixed(1)} MB.`);
