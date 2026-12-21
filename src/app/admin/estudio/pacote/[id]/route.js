import { requireAdmin, adminName } from "@/lib/auth";
import { exportPackage } from "@/lib/studio";
export const dynamic = "force-dynamic";
// Exporta o pacote só se a peça estiver APROVADA e conforme AGORA. Não publica nada.
export async function GET(_req, { params }) {
  await requireAdmin(); const { id } = await params;
  try { const r = await exportPackage(Number(id), await adminName()); return new Response(r.zip, { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${r.name}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } }); }
  catch (e) { return new Response("Exportação recusada: " + e.message, { status: 409 }); }
}
