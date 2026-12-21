import { authenticateAgent, globalPaused } from "@/lib/agent-auth";
import { checkOperation } from "@/lib/governance";
import { requireBrandDna } from "@/lib/brand";
import { AGENT_OPS } from "@/lib/agent-ops";
import { appendAudit } from "@/lib/auditlog";
export const dynamic = "force-dynamic";
// Só estes campos podem ser DECLARADOS pelo runtime (são afirmações dele, não fatos verificados). "aprovadoPor" nunca vem do agente.
const DECLARABLE = ["canal", "usaIA", "usaImagem", "usaVideo", "usaPreco", "usaDesconto", "usaAvaliacoes", "viaAPI", "visual", "retencaoDias", "usaIAExterna", "categoria"];
export async function POST(req) {
  const raw = Buffer.from(await req.arrayBuffer());
  if (raw.length > 20000) return Response.json({ error: "grande" }, { status: 413 });
  const a = await authenticateAgent(req, raw);
  if (!a.ok) return Response.json({ error: a.code }, { status: a.status });
  let b; try { b = JSON.parse(raw.toString("utf8")); } catch { return Response.json({ allowed: false, reason: "corpo inválido" }, { status: 400 }); }
  const deny = (reason) => Response.json({ allowed: false, reason });
  if ((await globalPaused()) || a.service.paused) return deny("agentes pausados no painel");
  if (!AGENT_OPS.includes(b?.op)) return deny("operação desconhecida");
  const opts = {}; for (const k of DECLARABLE) if (b.opts && k in b.opts) opts[k] = b.opts[k];
  const d = await checkOperation(String(b.store), b.op, opts);
  let allowed = d.allowed, reason = d.reason;
  if (allowed && b.needsBrandDna) { try { await requireBrandDna(); } catch (e) { allowed = false; reason = e.message; } }
  await appendAudit("permission_log", { store: String(b.store).slice(0, 30), perm_key: b.op, actor: `agente:${a.service.id}:${String(b.tool || "").slice(0, 40)}`, action: allowed ? "agente_autorizado" : "agente_bloqueado", old_status: null, new_status: null, detail: reason.slice(0, 300) });
  return Response.json({ allowed, reason });
}
