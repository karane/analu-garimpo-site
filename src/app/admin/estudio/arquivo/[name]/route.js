import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { studioFilePath } from "@/lib/studio";
import fs from "node:fs";
export const dynamic = "force-dynamic";
// Só admin logada; o arquivo precisa estar referenciado por uma versão (nunca caminho livre).
export async function GET(req, { params }) {
  await requireAdmin();
  const { name } = await params; const p = studioFilePath(name);
  const [hit] = p ? await query("SELECT 1 x FROM studio_versions WHERE files LIKE ?", [`%${name}%`]) : [];
  if (!p || !hit || !fs.existsSync(p)) return new Response("Não encontrado", { status: 404 });
  const dl = new URL(req.url).searchParams.get("baixar") === "1";
  return new Response(fs.readFileSync(p), { headers: { "Content-Type": name.endsWith(".png") ? "image/png" : "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store", "Content-Disposition": dl ? "attachment" : "inline", "Content-Security-Policy": "default-src 'none'; sandbox" } });
}
