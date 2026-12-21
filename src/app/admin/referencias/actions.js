"use server";
import { redirect } from "next/navigation";
import { requireAdmin, requireFreshAuth, adminName } from "@/lib/auth";
import { createItem, approveItem } from "@/lib/brand";
import { logSecurity } from "@/lib/security";

const back = (q = "") => redirect("/admin/referencias" + q);
const g = (fd, k) => String(fd.get(k) || "").trim();
const msg = (e) => encodeURIComponent(e?.code === "BRAND_INVALIDO" ? e.message : "Não foi possível salvar");
export async function criarReferencia(fd) {
  await requireAdmin(); const who = await adminName();
  const metrics = g(fd, "m_name") || g(fd, "m_value") || g(fd, "m_source") || g(fd, "m_date") ? [{ name: g(fd, "m_name"), value: g(fd, "m_value"), source: g(fd, "m_source"), verified_at: g(fd, "m_date") }] : [];
  try {
    await createItem({ kind: g(fd, "kind") === "ref_instagram" ? "ref_instagram" : "ref_externa", title: g(fd, "title"), url: g(fd, "url"), rule_level: "hipotese", source: g(fd, "authorization_note"),
      meta: { niche: g(fd, "niche"), format: g(fd, "format"), analysis_authorized: fd.get("analysis_authorized") === "on", authorization_note: g(fd, "authorization_note"), hook: g(fd, "hook"), composition: g(fd, "composition"), strategy: g(fd, "strategy"), metrics } }, who);
  } catch (e) { back("?erro=" + msg(e)); }
  await logSecurity("brand_referencia_criada", who, g(fd, "title").slice(0, 60)); back("?ok=1");
}
export async function criarAprendizado(fd) {
  await requireAdmin(); const who = await adminName();
  const refs = g(fd, "refs").split(",").map((x) => Number(x.trim())).filter(Boolean);
  try { await createItem({ kind: "aprendizado", title: g(fd, "title"), body: g(fd, "body"), rule_level: "hipotese", meta: { refs, scope: g(fd, "scope") } }, who); } catch (e) { back("?erro=" + msg(e)); }
  back("?ok=1");
}
export async function aprovarAprendizado(id, fd) {
  await requireAdmin(); await requireFreshAuth("/admin/referencias"); const who = await adminName();
  try { await approveItem(Number(id), who, { level: g(fd, "level") }); } catch (e) { back("?erro=" + msg(e)); }
  await logSecurity("brand_aprendizado_decidido", who, `item ${id} ${g(fd, "level")}`); back("?ok=1");
}
