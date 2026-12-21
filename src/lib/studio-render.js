// Renderização de layouts HTML/CSS → PNG com Chrome headless (playwright-core). NÃO é geração de imagem por IA.
// Segurança: JavaScript desligado, toda rede bloqueada (só data:), um navegador por vez, tempo máximo.
import { chromium } from "playwright-core";
import sharp from "sharp";
import { SIZES } from "@/lib/studio-templates";

let chain = Promise.resolve();
/** htmls: [string]; devolve [{ png: Buffer, thumb: Buffer }] */
export function renderSlides(kind, htmls) {
  const job = chain.then(async () => {
    const { w, h } = SIZES[kind];
    const browser = await chromium.launch({ channel: process.env.STUDIO_CHROME_CHANNEL || "chrome", args: ["--disable-gpu"] });
    try {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, javaScriptEnabled: false, deviceScaleFactor: 1, offline: true });
      await ctx.route("**/*", (r) => (r.request().url().startsWith("data:") ? r.continue() : r.abort()));
      const out = [];
      for (const html of htmls) {
        const page = await ctx.newPage();
        await page.setContent(html, { waitUntil: "load", timeout: 15000 });
        await page.evaluate(() => document.fonts?.ready).catch(() => {});
        const png = await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: w, height: h } });
        const meta = await sharp(png).metadata();
        if (meta.width !== w || meta.height !== h) throw new Error(`dimensão inesperada ${meta.width}x${meta.height}`);
        out.push({ png, thumb: await sharp(png).resize({ width: 360 }).webp({ quality: 70 }).toBuffer() });
        await page.close();
      }
      return out;
    } finally { await browser.close(); }
  });
  chain = job.catch(() => {});
  return job;
}
