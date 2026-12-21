// Troca só a mídia de vídeo de um card, pelo número do item (arquivos "NN-qualquer-nome.mp4", capa opcional "NN-qualquer-nome.jpg").
// Uso: node --import ./tests/lib/alias.mjs scripts/trocar-video.mjs <pasta-dos-videos> <pasta-do-pacote> [--aplicar]
// Só vídeo próprio da titular (feito por ela com IA). Não mexe em preço, link, foto nem no estado ativo/inativo do card.
import fs from "node:fs"; import path from "node:path";
import { query, run } from "@/lib/db";
import { mediaStore } from "@/lib/media-store";
import { mp4Info, videoWarnings } from "@/lib/mp4-info";
import { sniffAsset } from "@/lib/brand-defs";
import { parsePacote } from "@/lib/pacote";
const [vdir, pdir] = process.argv.slice(2).filter((a) => !a.startsWith("--")), apply = process.argv.includes("--aplicar");
if (!vdir || !pdir) { console.log("Uso: trocar-video.mjs <pasta-dos-videos> <pasta-do-pacote> [--aplicar]"); process.exit(2); }
const { items } = parsePacote(fs.readFileSync(path.join(pdir, "dados.md"), "utf8"));
const files = fs.readdirSync(vdir);
const vids = files.filter((f) => /^\d{1,2}[-_ ].*\.mp4$/i.test(f));
if (!vids.length) { console.log("Nenhum arquivo NN-nome.mp4 na pasta."); process.exit(1); }
let bad = 0;
for (const f of vids) {
  const n = Number(f.match(/^\d+/)[0]), it = items.find((x) => x.n === n);
  if (!it) { console.log(`AVISO ${f}: não existe item ${n} na tabela. Nada feito.`); bad++; continue; }
  const [p] = await query("SELECT id, title, active FROM products WHERE affiliate_url = ?", [it.link]);
  if (!p) { console.log(`AVISO ${f}: item ${n} (${it.nome}) não está no banco. Nada feito.`); bad++; continue; }
  const buf = fs.readFileSync(path.join(vdir, f)), info = mp4Info(buf);
  if (!info) { console.log(`AVISO ${f}: não é MP4 válido. Nada feito.`); bad++; continue; }
  const warn = videoWarnings(info, buf.length);
  const base = f.replace(/\.mp4$/i, ""), capaNome = files.find((x) => /\.jpe?g$/i.test(x) && x.match(/^\d+/)?.[0] === String(f.match(/^\d+/)[0]) && (x.toLowerCase() === base.toLowerCase() + ".jpg" || /capa/i.test(x)));
  console.log(`#${n} ${it.nome} (id ${p.id}, ${p.active ? "ativo" : "inativo"}): ${f}${capaNome ? " + capa" : " (sem capa: mantém a atual)"}${warn.length ? " | AVISO: " + warn.join(" ") : ""}`);
  if (!apply) continue;
  const video = `/midia/${await mediaStore().put(buf, "mp4")}`;
  let poster = null;
  if (capaNome) { const cb = fs.readFileSync(path.join(vdir, capaNome)), s = sniffAsset(cb); if (s.ok && s.mime.startsWith("image/")) poster = `/midia/${await mediaStore().put(cb, s.ext)}`; else console.log(`AVISO ${capaNome}: imagem inválida, capa ignorada.`); }
  await run(`UPDATE products SET video_url=?, video_poster=COALESCE(?, video_poster), video_authorized=1, video_source='Vídeo próprio da Analu, feito por ela com IA', video_owner='Analu',
    video_license='Mídia própria da titular, feita por ela com IA e declarada em 18/12/2026', media_active=1 WHERE id=?`, [video, poster, p.id]);
}
console.log(apply ? "\nTrocado." : "\nDry-run. Use --aplicar.");
process.exit(bad && !apply ? 1 : 0);
