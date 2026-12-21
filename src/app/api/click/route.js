import { NextResponse } from "next/server";
import { query, run } from "@/lib/db";
import { allowEvent, sameSiteRequest } from "@/lib/abuse";

export const dynamic = "force-dynamic";

const empty = (status) => new NextResponse(null, { status });

// Registra um CLIQUE (evento independente). Não participa da navegação: o visitante
// vai direto ao link oficial; esta rota só incrementa a estatística. Não é conversão.
// Guarda apenas: tipo, item e data. Nenhum IP, cookie ou identificador.
export async function POST(request) {
  if (!sameSiteRequest(request)) return empty(403);

  let body;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return empty(400);
  }

  if (body?.kind === "product") {
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) return empty(400);
    if (!allowEvent(request, `p${id}`)) return empty(429);
    const [p] = await query("SELECT id FROM products WHERE id = ? AND active = 1", [id]);
    if (p) await run("INSERT INTO clicks (kind, product_id) VALUES ('product', ?)", [id]);
  } else if (body?.kind === "community") {
    const slug = String(body.id || "");
    if (!/^[a-z0-9-]{1,40}$/.test(slug)) return empty(400);
    if (!allowEvent(request, `c${slug}`)) return empty(429);
    const [c] = await query("SELECT slug FROM communities WHERE slug = ? AND active = 1", [slug]);
    if (c) await run("INSERT INTO clicks (kind, community_slug) VALUES ('community', ?)", [slug]);
  } else {
    return empty(400);
  }
  return empty(204);
}
