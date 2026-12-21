// Semeia a grade "mais achados" a partir de um pacote (pasta com dados.md + midia/). SEMPRE inativo.
// Uso:  node --import ./tests/lib/alias.mjs scripts/seed-pacote.mjs <pasta-do-pacote> [--aplicar]
// Sem --aplicar só mostra o plano. Idempotente (o link de afiliada identifica o item). Não inventa nada:
// o que não está na tabela fica vazio. Foto de loja entra SEM autorização (image_authorized=0): só você decide depois.
import fs from "node:fs"; import path from "node:path";
import sharp from "sharp";
import { query, run, STORES } from "@/lib/db";
import { getPlatforms, validAffiliateUrl } from "@/lib/platforms";
import { mediaStore } from "@/lib/media-store";
import { mp4Info, videoWarnings } from "@/lib/mp4-info";
import { sniffAsset } from "@/lib/brand-defs";
import { CATEGORIES } from "@/lib/internal";
import { parsePacote } from "@/lib/pacote";

const dir = process.argv[2], apply = process.argv.includes("--aplicar");
// --fotos-registradas: a titular decidiu (18/12/2026) que a foto do produto entra como material de divulgação dela; nenhuma autorização de loja é registrada.
const fotosReg = process.argv.includes("--fotos-registradas");
const FOTO_FONTE = "Material de divulgação do produto usado pela titular como afiliada da Shopee, decisão dela em 18/12/2026 (sem autorização de loja registrada)";
if (!dir) { console.log("Uso: seed-pacote.mjs <pasta> [--aplicar]"); process.exit(2); }
const md = fs.readFileSync(path.join(dir, "dados.md"), "utf8");
const { items, errors } = parsePacote(md);
const storeKey = Object.fromEntries(Object.entries(STORES).map(([k, v]) => [v.toLowerCase(), k]));
const platforms = await getPlatforms();
const problems = [...errors];
const plan = [];
for (const it of items) {
  const store = storeKey[it.loja.toLowerCase()];
  const label = `#${it.n} ${it.nome}`;
  if (!store) { problems.push(`${label}: loja desconhecida (${it.loja})`); continue; }
  if (!CATEGORIES.includes(it.categoria)) { problems.push(`${label}: categoria fora da lista (${it.categoria})`); continue; }
  const domains = platforms[store]?.link_domains || (store === "shein" ? "onelink.shein.com" : null);
  if (!validAffiliateUrl(it.link, domains)) { problems.push(`${label}: link fora dos domínios cadastrados da loja`); continue; }
  const files = {};
  for (const [role, name] of Object.entries(it.midia)) {
    const f = path.join(dir, "midia", name);
    if (!fs.existsSync(f)) { problems.push(`${label}: arquivo ausente (${name})`); continue; }
    const buf = fs.readFileSync(f);
    if (role === "video") { const i = mp4Info(buf); if (!i) { problems.push(`${label}: ${name} não é um MP4 válido`); continue; } files.video = { buf, ext: "mp4", warn: videoWarnings(i, buf.length) }; }
    else { const s = sniffAsset(buf); if (!s.ok || !s.mime.startsWith("image/")) { problems.push(`${label}: ${name} não é imagem aceita`); continue; } await sharp(buf).metadata(); files[role] = { buf, ext: s.ext }; }
  }
  plan.push({ it, store, files, domains });
}
for (const p of plan) console.log(`#${p.it.n} ${p.it.nome} | ${p.store} | ${p.it.categoria} | ${p.it.preco.from ? "a partir de " : ""}R$ ${p.it.preco.valor.toFixed(2)}${p.it.preco.note ? " " + p.it.preco.note : ""} | conferido ${p.it.preco.data} | ${Object.keys(p.files).join("+") || "sem mídia"}${p.files.video?.warn.length ? " | AVISO: " + p.files.video.warn.join(" ") : ""}`);
if (problems.length) { console.log("\nPROBLEMAS (nada foi gravado):"); problems.forEach((x) => console.log(" - " + x)); process.exit(1); }
if (!apply) { console.log(`\nPlano: ${plan.length} itens, todos inativos. Rode com --aplicar para gravar.`); process.exit(0); }

// domínio da SHEIN: só configuração (a loja continua PENDENTE, sem aprovação)
await run("UPDATE platforms SET link_domains = 'onelink.shein.com' WHERE store = 'shein' AND (link_domains IS NULL OR link_domains = '')");
let made = 0, skipped = 0;
for (const p of [...plan].reverse()) { // do último ao primeiro: a ordem da tabela vira a ordem "mais recentes"
  const [dup] = await query("SELECT id FROM products WHERE affiliate_url = ?", [p.it.link]);
  if (dup) { skipped++; console.log(`já existe, não mexi: #${p.it.n} ${p.it.nome}`); continue; }
  const put = async (f) => (f ? `/midia/${await mediaStore().put(f.buf, f.ext)}` : null);
  const video = await put(p.files.video), poster = await put(p.files.poster), image = await put(p.files.image);
  const own = !!video; // só o vídeo é mídia própria; foto de loja entra SEM autorização
  const nota = `Pacote inicial de ${new Date().toLocaleDateString("pt-BR")}: preço no valor datado do pacote, conferido em ${p.it.preco.data.split("-").reverse().join("/")}. ` +
    (image ? (fotosReg ? "Foto do produto: material de divulgação usado pela titular como afiliada, decisão dela; sem autorização de loja registrada; item inativo até ela ativar." : "Foto de loja ou de marca: autorização de uso NÃO registrada (decisão pendente da titular); o item fica inativo.") : "");
  await run(
    `INSERT INTO products (title, store, affiliate_url, price, price_verified, price_checked_at, price_from, price_note, active, featured, is_demo, i_category, i_notes,
       image_url, image_authorized, image_source, video_url, video_poster, video_authorized, video_source, video_owner, video_license, media_active)
     VALUES (?,?,?,?,1,?,?,?,0,0,0,?,?, ?,?,?, ?,?,?,?,?,?,1)`,
    [p.it.nome, p.store, p.it.link, p.it.preco.valor, new Date(`${p.it.preco.data}T00:00:00-03:00`).toISOString(), p.it.preco.from ? 1 : 0, p.it.preco.note || null, p.it.categoria, nota.trim(),
     image, image && fotosReg ? 1 : 0, image && fotosReg ? FOTO_FONTE : null, video, poster, own ? 1 : 0, own ? "Vídeo próprio da Analu (pacote inicial)" : null, own ? "Analu" : null, own ? "Mídia própria da titular, declarada por ela em 18/12/2026" : null]
  );
  made++;
}
console.log(`\nGravados: ${made} (inativos). Já existiam: ${skipped}.`);
