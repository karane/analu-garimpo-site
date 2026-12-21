// ÚNICO caminho para agentes executarem ferramentas. Toda ferramenta é registrada com defineAgentTool e
// só roda via runAgentTool, que consulta a Central de Conformidade (checkOperation) a CADA execução e
// registra a decisão na trilha de auditoria. Ferramentas sem operação declarada não podem ser registradas.
// Tarefas longas devem chamar ctx.guard() antes de cada etapa: permissão revogada no meio = interrompe.
import { checkOperation } from "@/lib/governance";
import { AGENT_OPS } from "@/lib/agent-ops";
import { appendAudit } from "@/lib/auditlog";
import { requireBrandDna } from "@/lib/brand";

const REG = new Map();

// needsBrandDna: ferramentas de criação visual só rodam com Brand DNA aprovado. Pesquisa e tarefas administrativas não dependem dele.
export function defineAgentTool({ name, op, opts = {}, needsBrandDna = false, handler }) {
  if (!name || typeof handler !== "function") throw new Error("Ferramenta inválida");
  if (!AGENT_OPS.includes(op)) throw new Error(`Ferramenta "${name}" sem operação de governança válida`);
  if (REG.has(name)) throw new Error(`Ferramenta "${name}" já registrada`);
  REG.set(name, Object.freeze({ name, op, needsBrandDna: !!needsBrandDna || !!opts.visual || !!opts.usaImagem, opts: Object.freeze({ ...opts }), handler }));
}
export const listAgentTools = () => [...REG.values()].map((t) => ({ name: t.name, op: t.op }));

async function audit(store, tool, action, detail) {
  try { await appendAudit("permission_log", { store, perm_key: tool.op, actor: "agente:" + tool.name, action, old_status: null, new_status: null, detail }); } catch {}
}

/** Verifica agora; lança se bloqueado. Usada antes da ferramenta e entre as etapas de uma tarefa. */
async function guardFor(store, tool, extraOpts) {
  const d = await checkOperation(store, tool.op, { ...tool.opts, ...extraOpts });
  if (!d.allowed) {
    await audit(store, tool, "agente_bloqueado", d.reason);
    const e = new Error("Bloqueado pela Central de Conformidade: " + d.reason);
    e.code = "GOVERNANCA_BLOQUEADO";
    throw e;
  }
  return d;
}

// declare: fatos que a operação declara (retencaoDias, usaIAExterna, aprovadoPor, categoria) para o servidor conferir as condições das permissões.
export async function runAgentTool(name, { store, canal, declare = {} } = {}, input) {
  const tool = REG.get(name);
  if (!tool) throw Object.assign(new Error("Ferramenta não registrada"), { code: "FERRAMENTA_DESCONHECIDA" });
  const extra = { ...(canal != null ? { canal } : {}), ...declare };
  await guardFor(store, tool, extra);
  if (tool.needsBrandDna) {
    try { await requireBrandDna(); } catch (e) { await audit(store, tool, "agente_bloqueado", e.message); throw e; }
  }
  await audit(store, tool, "agente_autorizado", "execução autorizada");
  return tool.handler(input, { store, guard: () => guardFor(store, tool, extra) });
}
