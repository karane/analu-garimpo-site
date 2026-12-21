// Exporta os itens do pacote (já semeados no banco local) para data/ofertas.json, a fonte da verdade da versão estática,
// e copia as mídias para site/midia/ com nome legível. Uso único (ou para reexportar do painel local):
//   node --import ./tests/lib/alias.mjs scripts/exportar-dados.mjs <pasta-leva-1> <pasta-leva-2> [--aplicar]
// Não apaga nada. Sem --aplicar só mostra o plano.
import fs from "node:fs"; import path from "node:path";
import { query } from "@/lib/db";
import { getPlatforms, canPublish, canShowPrice, canShowImage, canShowVideo } from "@/lib/platforms";
import { parsePacote } from "@/lib/pacote";
import { instagramHandle } from "@/lib/profile";

const dirs = process.argv.slice(2).filter((a) => !a.startsWith("--")), apply = process.argv.includes("--aplicar");
if (!dirs.length) { console.log("Uso: exportar-dados.mjs <pasta-pacote>... [--aplicar]"); process.exit(2); }
const byLink = new Map();
for (const d of dirs) for (const it of parsePacote(fs.readFileSync(path.join(d, "dados.md"), "utf8")).items) byLink.set(it.link, it);

const rows = await query("SELECT * FROM products WHERE i_notes LIKE 'Pacote inicial de%'");
const store = process.env.MEDIA_DIR || "media-store";
const copies = [], itens = [], problems = [];
const keyOf = (u) => (u && /^\/midia\/[0-9a-f]{64}\.[a-z0-9]+$/.test(u) ? u.slice(7) : null);
for (const p of rows) {
  const it = byLink.get(p.affiliate_url);
  if (!it) { problems.push(`produto ${p.id} (${p.title}): link não está em nenhum pacote`); continue; }
  const nn = String(it.n).padStart(2, "0");
  const base = (f) => (f ? f.replace(/\.[^.]+$/, "") : null);
  const slug = (base(it.midia.image) || base(it.midia.video) || nn).replace(/-(capa|video)$/, "");
  const put = (u, role, ext) => { const k = keyOf(u); if (!k) return null; const name = `${nn}-${slug.replace(/^\d+-/, "")}-${role}.${k.split(".").pop()}`; copies.push([path.join(store, k), path.join("site", "midia", name)]); return `midia/${name}`; };
  const foto = put(p.image_url, "foto"), video = put(p.video_url, "video"), capa = put(p.video_poster, "capa");
  itens.push({
    n: it.n, nome: p.title, loja: p.store, categoria: p.i_category || null,
    preco: p.price != null ? Number(p.price) : null, preco_a_partir_de: !!p.price_from, preco_nota: p.price_note || null,
    preco_conferido_em: p.price_checked_at ? new Date(p.price_checked_at).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) : null,
    link: p.affiliate_url,
    foto, foto_autorizada: !!p.image_authorized, foto_fonte: p.image_source || null,
    video, capa_video: capa, video_proprio: !!p.video_authorized, video_fonte: p.video_source || null,
    cupom: p.coupon_code || null, frete_gratis: !!p.free_shipping, destaque: !!p.featured, encerrado: !!p.closed_at,
    ativo: !!p.active, publicado_em: p.published_at ? new Date(p.published_at).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) : null,
  });
}
itens.sort((a, b) => a.n - b.n);
const plats = await getPlatforms(), plataformas = {};
for (const [k, v] of Object.entries(plats)) {
  plataformas[k] = { aprovada: !!canPublish(v), mostra_preco: !!canShowPrice(k, v), mostra_foto: !!canShowImage(v), mostra_video: !!canShowVideo(v), dominios: v.link_domains || null, prazo_preco_horas: Number(v.price_ttl_hours) || 168 };
}
const [grupo] = await query("SELECT url FROM communities WHERE slug='grupo' AND active=1");
const dados = {
  _leia: "Fonte da verdade do site estático. Item novo entra aqui (mesmo formato dos pacotes do Muse). 'ativo' liga ou desliga o card. O build recusa o que não cumpre as regras (link fora dos domínios, preço sem permissão, foto sem registro, vídeo que não é seu, mídia acima de 25 MB).",
  site: { nome: "Analu Garimpo Society", instagram: instagramHandle({}), grupo_whatsapp: grupo?.url || null, foto_topo: "analu.jpg", pixel: { id: null, aprovado: false } },
  plataformas, itens,
};
console.log(`${itens.length} itens, ${copies.length} arquivos de mídia.`);
for (const x of problems) console.log("PROBLEMA: " + x);
for (const [a] of copies) if (!fs.existsSync(a)) problems.push("arquivo ausente: " + a);
if (problems.length) { console.log(problems.join("\n")); process.exit(1); }
if (!apply) { console.log("Dry-run. Use --aplicar."); process.exit(0); }
fs.mkdirSync("site/midia", { recursive: true });
for (const [a, b] of copies) fs.copyFileSync(a, b);
fs.writeFileSync("data/ofertas.json", JSON.stringify(dados, null, 2) + "\n");
console.log("Gravado data/ofertas.json e site/midia/.");
