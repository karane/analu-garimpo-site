// Fonte única dos ícones usados tanto pelo site estático (scripts/gerar-site.mjs, HTML cru)
// quanto pelo painel/app Next.js (src/app/page.js, JSX): mudar aqui muda nos dois.
export const INSTA_ICON = { rx: 5, circleR: 4, dotCx: 17.5, dotCy: 6.5, dotR: 1 };

export function instaIconSvg(size = 16) {
  const { rx, circleR, dotCx, dotCy, dotR } = INSTA_ICON;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="${rx}"/><circle cx="12" cy="12" r="${circleR}"/><circle cx="${dotCx}" cy="${dotCy}" r="${dotR}" fill="currentColor" stroke="none"/></svg>`;
}
