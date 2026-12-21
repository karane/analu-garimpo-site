// Registra a decisão da titular de 18/12/2026: cards do pacote usam a foto do produto.
// Só grava o que ela decidiu; não apaga nada; deixa todos os itens do pacote INATIVOS.
// Uso: node --import ./tests/lib/alias.mjs scripts/liberar-fotos-pacote.mjs [--aplicar]
import { query, run } from "@/lib/db";
import { appendAudit } from "@/lib/auditlog";
const apply = process.argv.includes("--aplicar");
const items = await query("SELECT id, title, store, image_url, video_url, active FROM products WHERE i_notes LIKE 'Pacote inicial de%' ORDER BY id");
console.log(`${items.length} itens do pacote.`);
for (const p of items) console.log(`#${p.id} ${p.store} | foto ${p.image_url ? "sim" : "NÃO"} | vídeo ${p.video_url ? "sim" : "não"} | ativo ${p.active}`);
if (!apply) { console.log("\nDry-run. Use --aplicar."); process.exit(0); }
const ator = "Assistente, por ordem expressa da titular (Analu) em 18/12/2026";
const cond = "Somente as fotos do pacote inicial da titular, em itens que ela mesma ativar um a um. Nenhuma imagem copiada de Pinterest ou de terceiros. Vídeo só se for dela, feito por ela.";
const [old] = await query("SELECT status FROM permissions WHERE store='shopee' AND perm_key='imagens'");
await run(`UPDATE permissions SET status='permitida_condicoes', basis='interna', doc_name='Programa de Afiliados Shopee: Termos e Condições', doc_url='https://help.shopee.com.br/portal/10/article/124094',
  verified_at='2026-12-18', conditions=?, evidence=?, notes=?, approved_by=?, approved_at=?, updated_at=? WHERE store='shopee' AND perm_key='imagens'`,
  [cond, "Decisão da titular em 18/12/2026 (conversa de trabalho): as fotos do pacote entram nos cards. Base: decisão interna da titular; direito de uso das fotos de loja/marca é responsabilidade dela e o texto integral dos termos segue em revisão.", "Revisar quando o texto integral dos termos for lido.", ator, new Date().toISOString(), new Date().toISOString()]);
await appendAudit("permission_log", { store: "shopee", perm_key: "imagens", actor: ator, action: "aprovar", old_status: old?.status || null, new_status: "permitida_condicoes", detail: "Fotos do pacote nos cards, itens inativos até a titular ativar um a um" });
let n = 0;
for (const p of items) {
  if (!p.image_url) continue;
  await run("UPDATE products SET image_authorized=1, image_source=?, active=0 WHERE id=?", ["Foto do pacote inicial da titular; uso decidido por ela em 18/12/2026 (foto de loja/marca ou capa do vídeo próprio)", p.id]);
  n++;
}
await run("UPDATE products SET active=0 WHERE i_notes LIKE 'Pacote inicial de%'");
console.log(`Fotos liberadas em ${n} itens; todos os itens do pacote inativos.`);
