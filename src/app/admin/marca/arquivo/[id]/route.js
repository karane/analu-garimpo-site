import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { assetPath } from "@/lib/brand";
import fs from "node:fs";

export const dynamic = "force-dynamic";
// Entrega arquivo do Brand DNA só para a administradora logada; tipo vem do banco (validado no upload), nunca do pedido.
export async function GET(_req, { params }) {
  await requireAdmin();
  const { id } = await params;
  const [it] = await query("SELECT asset_file, asset_mime FROM brand_items WHERE id = ?", [Number(id)]);
  const p = it && assetPath(it.asset_file);
  if (!p || !fs.existsSync(p)) return new Response("Não encontrado", { status: 404 });
  return new Response(fs.readFileSync(p), { headers: { "Content-Type": it.asset_mime, "X-Content-Type-Options": "nosniff", "Content-Disposition": it.asset_mime === "application/pdf" ? "attachment" : "inline", "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'; sandbox" } });
}
