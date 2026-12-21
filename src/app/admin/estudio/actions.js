"use server";
import { redirect } from "next/navigation";
import { requireAdmin, requireFreshAuth, adminName } from "@/lib/auth";
import { createPiece, renderVersion, requestChanges, reviewPiece, planPiece } from "@/lib/studio";
import { logSecurity } from "@/lib/security";

const g = (fd, k) => String(fd.get(k) || "").trim();
const msg = (e) => encodeURIComponent(["BRAND_DNA_AUSENTE", "CONFORMIDADE", "PRODUTO", "TIPO", "VAZIO", "DATA", "NAO_APROVADA"].includes(e?.code) ? e.message : "Não foi possível concluir: " + String(e?.message || "erro").slice(0, 120));
export async function novaPeca(fd) {
  await requireAdmin(); const who = await adminName();
  let id;
  try { id = await createPiece({ kind: g(fd, "kind"), productId: Number(g(fd, "product")), layout: g(fd, "layout") || undefined, hook: g(fd, "hook") || undefined }, who); }
  catch (e) { redirect("/admin/estudio?erro=" + msg(e)); }
  redirect(`/admin/estudio/${id}?ok=1`);
}
export async function novaVersao(id, fd) {
  await requireAdmin(); const who = await adminName();
  const edits = {}; if (g(fd, "title")) edits.title = g(fd, "title").slice(0, 120); if (g(fd, "body")) edits.body = g(fd, "body").slice(0, 300);
  try { await renderVersion(Number(id), { layout: g(fd, "layout") || undefined, hook: g(fd, "hook") || undefined, edits, note: g(fd, "note").slice(0, 300) || null }, who); }
  catch (e) { redirect(`/admin/estudio/${id}?erro=` + msg(e)); }
  redirect(`/admin/estudio/${id}?ok=1`);
}
export async function pedirAlteracao(id, fd) {
  await requireAdmin(); const who = await adminName();
  try { await requestChanges(Number(id), g(fd, "texto"), who); } catch (e) { redirect(`/admin/estudio/${id}?erro=` + msg(e)); }
  redirect(`/admin/estudio/${id}?ok=1`);
}
export async function decidir(id, decisao, fd) {
  await requireAdmin(); if (decisao === "aprovada") await requireFreshAuth(`/admin/estudio/${id}`);
  const who = await adminName();
  try { await reviewPiece(Number(id), decisao, who, g(fd, "nota").slice(0, 300) || null); } catch (e) { redirect(`/admin/estudio/${id}?erro=` + msg(e)); }
  await logSecurity("studio_peca_" + decisao, who, `peça ${Number(id)}`);
  redirect(`/admin/estudio/${id}?ok=1`);
}
export async function planejar(id, fd) {
  await requireAdmin(); const who = await adminName();
  try { await planPiece(Number(id), g(fd, "data"), g(fd, "hora"), who); } catch (e) { redirect(`/admin/estudio/${id}?erro=` + msg(e)); }
  redirect(`/admin/estudio/${id}?ok=1`);
}
