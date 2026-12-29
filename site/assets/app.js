// Comportamento da página estática. Sem dependências, sem rede. A regra dos 7 dias roda aqui, no navegador de quem visita.
(() => {
  "use strict";
  document.documentElement.classList.add("js");
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // 1) Prazo do preço: a conferência vale do início do dia (Brasília) até data-ttl horas depois.
  function atualizaPrecos() {
    const agora = Date.now();
    for (const el of $$("[data-conf]")) {
      const ini = Date.parse(el.dataset.conf + "T00:00:00-03:00");
      const ttl = Number(el.dataset.ttl) || 168;
      el.classList.toggle("fresh", Number.isFinite(ini) && agora >= ini && agora < ini + ttl * 3600e3);
    }
  }
  // 2) "publicado há X dias"
  function atualizaAgo() {
    const agora = Date.now();
    for (const el of $$("[data-pub]")) {
      const alvo = $(".ago", el); if (!alvo) continue;
      const t = Date.parse(el.dataset.pub + "T00:00:00-03:00");
      if (!Number.isFinite(t) || t > agora) { alvo.textContent = ""; continue; }
      const d = Math.floor((agora - t) / 864e5), w = Math.floor(d / 7);
      alvo.textContent = d < 1 ? "publicado hoje" : d === 1 ? "publicado há 1 dia" : d < 14 ? `publicado há ${d} dias` : w < 9 ? `publicado há ${w} semanas` : "publicado há mais de 2 meses";
    }
  }
  atualizaPrecos(); atualizaAgo();
  setInterval(() => { atualizaPrecos(); atualizaAgo(); }, 10 * 60e3);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { atualizaPrecos(); atualizaAgo(); } });

  // 3) Abas, categorias e "ver mais"
  const grade = $("#grade");
  if (grade) {
    const cards = $$(".oc", grade), PAGINA = 12;
    let aba = grade.dataset.abaInicial, cat = "", limite = PAGINA;
    const render = () => {
      const lista = cards.filter((c) => (!cat || c.dataset.cat === cat) && (aba !== "destaques" || (c.dataset.destaque && !c.dataset.encerrado)));
      cards.forEach((c) => c.classList.add("oculto"));
      lista.slice(0, limite).forEach((c) => c.classList.remove("oculto"));
      $("#vazio").hidden = lista.length > 0;
      $("#mais").hidden = lista.length <= limite;
      $$(".tabs button").forEach((b) => { const on = b.dataset.aba === aba; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
      $$(".chips button").forEach((b) => { const on = b.dataset.cat === cat; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    };
    $$(".tabs button").forEach((b) => b.addEventListener("click", () => { aba = b.dataset.aba; limite = PAGINA; render(); }));
    $$(".chips button").forEach((b) => b.addEventListener("click", () => { cat = b.dataset.cat; limite = PAGINA; render(); }));
    $("#mais").addEventListener("click", () => { limite += PAGINA; render(); });
    const hash = () => {
      const m = location.hash.match(/^#cat-([a-z]+)$/), hit = m && $$(".chips button").find((b) => b.dataset.cat.toLowerCase() === m[1]);
      if (hit) { cat = hit.dataset.cat; limite = PAGINA; render(); $("#ofertas").scrollIntoView({ behavior: "smooth" }); }
    };
    render(); hash(); addEventListener("hashchange", hash);
  }

  // Botão flutuante: só aparece quando o botão do topo não está na tela
  const flutua = $(".flutua"), ctaTopo = $(".topo .cta");
  if (flutua && ctaTopo) new IntersectionObserver(([e]) => flutua.classList.toggle("escondida", e.isIntersecting)).observe(ctaTopo);

  // 4) Cupom
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-cupom]"); if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.cupom); const t = b.textContent; b.textContent = "Copiado"; setTimeout(() => { b.textContent = t; }, 2000); } catch {}
  });

  // 5) Vídeos: mudos, em loop, capa primeiro, pausam fora da tela (no máximo 3 tocando)
  const conn = navigator.connection;
  const auto = !matchMedia("(prefers-reduced-motion: reduce)").matches && !(conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || "")));
  const vivos = [];
  const carrega = (v) => { if (!v.getAttribute("src")) { v.setAttribute("src", v.dataset.src); v.load(); } };
  for (const card of $$(".vcard")) {
    const v = $("video", card), box = $(".vmedia", card); if (!v) continue;
    const bTocar = $('[data-acao="tocar"]', card), bSom = $('[data-acao="som"]', card), bTela = $('[data-acao="tela"]', card);
    let pausadoPelaUsuaria = false; v.muted = true;
    if (document.fullscreenEnabled) bTela.hidden = false;
    new IntersectionObserver(([e]) => { if (e.isIntersecting && auto) carrega(v); }, { rootMargin: "300px" }).observe(v);
    new IntersectionObserver(([e]) => { if (e.isIntersecting) { if (auto && !pausadoPelaUsuaria) { carrega(v); v.play().catch(() => {}); } } else v.pause(); }, { threshold: 0.55 }).observe(v);
    v.addEventListener("play", () => { bTocar.setAttribute("aria-label", "Pausar vídeo"); vivos.push(v); while (vivos.length > 3) vivos.shift().pause(); });
    v.addEventListener("pause", () => { bTocar.setAttribute("aria-label", "Reproduzir vídeo"); const i = vivos.indexOf(v); if (i >= 0) vivos.splice(i, 1); });
    bTocar.addEventListener("click", () => { if (v.paused) { pausadoPelaUsuaria = false; carrega(v); v.play().catch(() => {}); } else { pausadoPelaUsuaria = true; v.pause(); } });
    bSom.addEventListener("click", () => {
      v.muted = !v.muted; bSom.setAttribute("aria-pressed", String(!v.muted)); bSom.setAttribute("aria-label", v.muted ? "Ativar som" : "Desativar som");
      if (!v.muted) for (const o of $$(".vcard video")) if (o !== v) { o.muted = true; }
    });
    bTela.addEventListener("click", () => { if (document.fullscreenElement) document.exitFullscreen(); else box.requestFullscreen?.(); });
  }
})();
