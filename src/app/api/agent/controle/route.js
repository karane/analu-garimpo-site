import { authenticateAgent, globalPaused } from "@/lib/agent-auth";
export const dynamic = "force-dynamic";
// O runtime consulta periodicamente. Sem resposta válida, ele próprio se pausa (falha fechada).
export async function GET(req) {
  const a = await authenticateAgent(req, Buffer.alloc(0));
  if (!a.ok) return Response.json({ error: a.code }, { status: a.status });
  const g = await globalPaused();
  if (g) return Response.json({ paused: true, reason: "pausa global do painel" });
  if (a.service.paused) return Response.json({ paused: true, reason: "serviço pausado no painel" });
  return Response.json({ paused: false, reason: "" });
}
