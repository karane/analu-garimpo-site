import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { inboxPath } from "@/lib/agent-inbox";
import fs from "node:fs";
export const dynamic = "force-dynamic";
// Só a administradora logada abre arquivos em quarentena. Tipo vem do banco (validado no recebimento); nunca é executado.
export async function GET(_req, { params }) {
  await requireAdmin();
  const { id } = await params;
  const [d] = await query("SELECT file, mime FROM agent_deliveries WHERE id = ?", [Number(id)]);
  const p = d && inboxPath(d.file);
  if (!p || !fs.existsSync(p)) return new Response("Não encontrado", { status: 404 });
  return new Response(fs.readFileSync(p), { headers: { "Content-Type": d.mime, "X-Content-Type-Options": "nosniff", "Content-Disposition": "attachment", "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'; sandbox" } });
}
