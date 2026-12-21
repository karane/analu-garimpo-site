// Layouts do Creative Studio: HTML/CSS PUROS (renderização de layout, NÃO geração de imagem por IA).
// Todo texto é escapado; nada de script; fontes só por nome (instaladas no sistema). Módulo puro.
export const SIZES = { story: { w: 1080, h: 1920 }, carrossel: { w: 1080, h: 1350 } };
export const LAYOUTS = { editorial: "Editorial (imagem no topo)", cartao: "Cartão centralizado", faixa: "Faixa de destaque", minimal: "Tipográfico minimalista" };
export const HOOK_STYLES = { achado: "Achado da curadoria", pergunta: "Pergunta", lista: "Lista curta" };
export const AD_LABEL_TEXT = "Publicidade · Link de afiliada";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** content: { kicker, title, body, priceLine, meta, imageDataUri, page, pages } ; theme: { colors, fonts, logoDataUri } */
export function slideHtml({ kind, layout, theme, content }) {
  const { w, h } = SIZES[kind]; const c = theme.colors; const story = kind === "story";
  const padX = 84, top = story ? 270 : 70, bottom = story ? 340 : 70; // zonas de segurança do Story (barra superior / resposta)
  const img = content.imageDataUri;
  const label = `<div class="ad">${esc(AD_LABEL_TEXT)}</div>`;
  const logo = `<img class="logo" src="${theme.logoDataUri}" alt="">`;
  const kicker = content.kicker ? `<div class="kicker">${esc(content.kicker)}</div>` : "";
  const title = `<h1>${esc(content.title)}</h1>`;
  const body = content.body ? `<p class="body">${esc(content.body)}</p>` : "";
  const price = content.priceLine ? `<div class="price">${esc(content.priceLine)}</div>` : "";
  const meta = content.meta ? `<div class="meta">${esc(content.meta)}</div>` : "";
  const pager = content.pages > 1 ? `<div class="pager">${content.page}/${content.pages}</div>` : "";
  const visual = img ? `<div class="vis" style="background-image:url('${img}')"></div>` : `<div class="vis plain"></div>`;
  const inner = {
    editorial: `${visual}<div class="txt">${kicker}${title}${body}${price}${meta}</div>`,
    cartao: `<div class="card">${img ? `<div class="vis sq" style="background-image:url('${img}')"></div>` : ""}${kicker}${title}${body}${price}${meta}</div>`,
    faixa: `${visual}<div class="band">${kicker}${title}</div><div class="txt low">${body}${price}${meta}</div>`,
    minimal: `<div class="mini">${kicker}${title}${body}${price}${meta}</div>`,
  }[layout] || "";
  const css = `
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:${w}px;height:${h}px;overflow:hidden}
  body{background:${c.fundo};color:${c.texto};font-family:'${theme.fonts.corpo}',sans-serif;position:relative}
  h1{font-family:'${theme.fonts.titulo}',serif;font-weight:700;font-size:${story ? 88 : 80}px;line-height:1.08;letter-spacing:-0.5px}
  .kicker{font-size:30px;letter-spacing:4px;text-transform:uppercase;color:${c.destaque};font-weight:700;margin-bottom:22px}
  .body{font-size:40px;line-height:1.35;margin-top:28px}
  .price{font-size:54px;font-weight:700;margin-top:30px;color:${c.texto}}
  .meta{font-size:30px;margin-top:14px;opacity:.85}
  .ad{position:absolute;left:${padX}px;top:${top - (story ? 70 : 0)}px;background:${c.texto};color:${c.fundo};font-size:32px;font-weight:700;padding:12px 26px;border-radius:999px;z-index:5}
  .logo{position:absolute;right:${padX}px;top:${top - (story ? 70 : 0)}px;height:64px;max-width:240px;object-fit:contain;z-index:5}
  .pager{position:absolute;right:${padX}px;bottom:44px;font-size:30px;opacity:.8}
  .vis{background-size:cover;background-position:center;background-color:${c.apoio || c.destaque}}
  .vis.plain{background:${c.apoio || c.destaque}}
  .txt{position:absolute;left:${padX}px;right:${padX}px}
  .vis.sq{width:100%;height:${story ? 760 : 560}px;border-radius:28px;margin-bottom:40px}
  ${{
    editorial: `.vis{position:absolute;left:0;right:0;top:0;height:${story ? 1000 : 700}px}.txt{top:${story ? 1060 : 750}px;bottom:${bottom}px}`,
    cartao: `.card{position:absolute;left:${padX}px;right:${padX}px;top:${top + 90}px;bottom:${bottom}px;background:${c.apoio ? c.apoio : c.fundo};border:6px solid ${c.destaque};border-radius:40px;padding:56px;display:flex;flex-direction:column;justify-content:center}`,
    faixa: `.vis{position:absolute;left:0;right:0;top:0;bottom:${story ? 760 : 520}px}.band{position:absolute;left:0;right:0;bottom:${story ? 560 : 380}px;background:${c.destaque};color:${c.fundo};padding:46px ${padX}px}.band .kicker{color:${c.fundo}}.txt.low{bottom:${bottom}px;top:auto;height:${story ? 520 : 360}px}`,
    minimal: `.mini{position:absolute;left:${padX}px;right:${padX}px;top:${top + 120}px;bottom:${bottom}px;display:flex;flex-direction:column;justify-content:center;border-left:14px solid ${c.destaque};padding-left:48px}`,
  }[layout] || ""}`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${css}</style></head><body>${label}${logo}${inner}${pager}</body></html>`;
}
