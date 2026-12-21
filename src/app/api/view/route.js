import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { allowEvent, sameSiteRequest } from "@/lib/abuse";

export const dynamic = "force-dynamic";

// Conta uma visualização por produto exibido. Só guarda contagem diária agregada.
export async function POST(request) {
  if (!sameSiteRequest(request)) return new NextResponse(null, { status: 403 });
  if (!allowEvent(request, "views")) return new NextResponse(null, { status: 429 });
  let body;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const ids = [...new Set(Array.isArray(body?.ids) ? body.ids.map(Number) : [])]
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 60);
  if (ids.length === 0) return new NextResponse(null, { status: 204 });

  const db = await getDb();
  const day = new Date().toISOString().slice(0, 10);
  // só conta produtos que existem e estão ativos
  const ph = ids.map(() => "?").join(",");
  const ok = await db.execute({ sql: `SELECT id FROM products WHERE active = 1 AND id IN (${ph})`, args: ids });
  await db.batch(
    ok.rows.map((r) => ({
      sql: "INSERT INTO product_views (day, product_id, n) VALUES (?, ?, 1) ON CONFLICT(day, product_id) DO UPDATE SET n = n + 1",
      args: [day, Number(r.id)],
    })),
    "write"
  );
  return new NextResponse(null, { status: 204 });
}
