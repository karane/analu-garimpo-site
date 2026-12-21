"use server";
import { redirect } from "next/navigation";
import { requireAdmin, requireFreshAuth, adminName } from "@/lib/auth";
import { createService, rotateService, revokeService, setPaused, setGlobalPaused } from "@/lib/agent-auth";
import { run } from "@/lib/db";
import { logSecurity } from "@/lib/security";

// Credenciais aparecem UMA vez, só na memória da tela (como os códigos de recuperação). Exigem senha recente.
export async function novoServico(name) { await requireAdmin(); await requireFreshAuth("/admin/agentes"); return createService(name, await adminName()); }
export async function rotacionar(id) { await requireAdmin(); await requireFreshAuth("/admin/agentes"); return rotateService(String(id), await adminName()); }
export async function revogar(id) { await requireAdmin(); await requireFreshAuth("/admin/agentes"); await revokeService(String(id), await adminName()); redirect("/admin/agentes?ok=1"); }
export async function pausar(id, on) { await requireAdmin(); await setPaused(String(id), on, await adminName()); redirect("/admin/agentes?ok=1"); }
export async function pausaGlobal(on) { await requireAdmin(); await setGlobalPaused(on, await adminName()); redirect("/admin/agentes?ok=1"); }
// Revisão humana. Aprovar NÃO publica nada: só marca o arquivo como aprovado para uso manual.
export async function revisarEntrega(id, decisao, fd) {
  await requireAdmin();
  if (decisao === "aprovada") await requireFreshAuth("/admin/agentes");
  const who = await adminName();
  const note = String(fd.get("note") || "").slice(0, 500);
  if (!["aprovada", "rejeitada"].includes(decisao)) redirect("/admin/agentes");
  await run("UPDATE agent_deliveries SET status=?, reviewed_by=?, reviewed_at=datetime('now'), review_note=? WHERE id=? AND status='aguardando_revisao'", [decisao, who, note || null, Number(id)]);
  await logSecurity("agente_entrega_" + decisao, who, `entrega ${Number(id)}`);
  redirect("/admin/agentes?ok=1");
}
