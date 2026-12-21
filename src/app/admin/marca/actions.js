"use server";
import { redirect } from "next/navigation";
import { requireAdmin, requireFreshAuth, adminName } from "@/lib/auth";
import { createItem, editItem, approveItem, archiveItem } from "@/lib/brand";
import { logSecurity } from "@/lib/security";
import { query } from "@/lib/db";

const back = (q = "") => redirect("/admin/marca" + q);
async function fileOf(fd) {
  const f = fd.get("arquivo");
  if (!f || typeof f === "string" || f.size === 0) return null;
  return Buffer.from(await f.arrayBuffer());
}
function metaOf(kind, fd) {
  const g = (k) => String(fd.get(k) || "").trim();
  if (kind === "paleta") return { colors: { fundo: g("c_fundo"), texto: g("c_texto"), destaque: g("c_destaque"), apoio: g("c_apoio") } };
  if (kind === "tipografia") return { titulo: g("f_titulo"), corpo: g("f_corpo") };
  return undefined;
}
const msg = (e) => encodeURIComponent(e?.code === "BRAND_INVALIDO" ? e.message : "Não foi possível salvar");

export async function criarItem(fd) {
  await requireAdmin();
  const who = await adminName();
  let id;
  try {
    id = await createItem({ kind: String(fd.get("kind") || ""), title: String(fd.get("title") || ""), body: String(fd.get("body") || ""), url: String(fd.get("url") || ""), source: String(fd.get("source") || ""), rule_level: String(fd.get("rule_level") || ""), file: await fileOf(fd), meta: metaOf(String(fd.get("kind") || ""), fd) }, who);
  } catch (e) { back("?erro=" + msg(e)); }
  await logSecurity("brand_item_criado", who, `item ${id}`);
  back("?ok=1");
}
export async function editarItem(id, fd) {
  await requireAdmin();
  const who = await adminName();
  try {
    const [it] = await query("SELECT kind FROM brand_items WHERE id = ?", [Number(id)]);
    await editItem(Number(id), { meta: metaOf(it?.kind, fd), title: String(fd.get("title") || ""), body: String(fd.get("body") || ""), url: String(fd.get("url") || ""), source: String(fd.get("source") || ""), file: await fileOf(fd) }, who);
  } catch (e) { back("?erro=" + msg(e)); }
  await logSecurity("brand_item_editado", who, `item ${id}`);
  back("?ok=1");
}
// Aprovar/promover é decisão da diretoria: exige senha recente.
export async function aprovarItem(id, fd) {
  await requireAdmin();
  await requireFreshAuth("/admin/marca");
  const who = await adminName();
  try { await approveItem(Number(id), who, { level: String(fd.get("rule_level") || "") }); } catch (e) { back("?erro=" + msg(e)); }
  await logSecurity("brand_item_aprovado", who, `item ${id}`);
  back("?ok=1");
}
export async function arquivarItem(id) {
  await requireAdmin();
  const who = await adminName();
  await archiveItem(Number(id), who);
  await logSecurity("brand_item_arquivado", who, `item ${id}`);
  back("?ok=1");
}
