// Interface de modelos SUBSTITUÍVEIS. A Society Intelligence depende só deste contrato; trocar de fornecedor = trocar o adaptador.
// Contrato: { id, kind: "mock"|"local"|"api", local: boolean, costCentsPerCall, generate({system,user,maxTokens,signal}) -> { text, usage } }
// Regras que valem para QUALQUER adaptador (aplicadas por callModel, não pelo adaptador):
//  - o painel/Central decide antes (permissão "ia"; "serviços externos" se o modelo não for local);
//  - orçamento R$ 0: adaptador com custo > 0 é recusado;
//  - entrada externa só em bloco delimitado (untrusted.fence); saída do modelo é DADO NÃO CONFIÁVEL (nunca executada);
//  - saída pode ser validada por esquema; texto livre nunca vira nome de ferramenta, caminho ou URL.
import { isUntrusted, fence, wrapUntrusted } from "../untrusted.mjs";
import { createOllamaAdapter } from "./ollama.mjs";

export function createMockModel({ responder = (u) => `[RESPOSTA DE TESTE] ${String(u).slice(0, 60)}` } = {}) {
  return Object.freeze({ id: "mock", kind: "mock", local: true, costCentsPerCall: 0, async generate({ user }) { const text = responder(user); return { text, usage: { inputTokens: 0, outputTokens: 0 } }; } });
}
const FACTORIES = {
  mock: () => createMockModel(),
  // Adaptador local existe, mas fica DESLIGADO: exige MODEL_ENABLE_LOCAL=1 e decisão registrada (docs/ia/modelos.md).
  ollama: (cfg) => { if (cfg.env?.MODEL_ENABLE_LOCAL !== "1") throw Object.assign(new Error("modelo local desativado (exige MODEL_ENABLE_LOCAL=1 após aprovação)"), { code: "MODELO_DESATIVADO" }); return createOllamaAdapter(cfg); },
};
export function getModel(name, cfg = {}) {
  const f = FACTORIES[name];
  if (!f) throw Object.assign(new Error("modelo desconhecido (APIs externas não estão registradas nesta fase)"), { code: "MODELO_DESCONHECIDO" });
  return f(cfg);
}
export const listModelNames = () => Object.keys(FACTORIES);

/** Chamada única e governada ao modelo. `ask` = função que consulta o painel (ex.: tools.run). */
export async function callModel(model, { system = "", instruction, external = [], maxTokens = 512, schema = null, signal, budget }) {
  if (!model || typeof model.generate !== "function") throw new Error("modelo inválido");
  if (model.costCentsPerCall > 0) { if (budget) budget(model.costCentsPerCall); else throw Object.assign(new Error("orçamento R$ 0: modelo pago recusado"), { code: "ORCAMENTO" }); }
  const parts = external.map((e) => (isUntrusted(e) ? fence(e) : fence(wrapUntrusted(String(e), "externo"))));
  const user = [String(instruction), ...parts].join("\n\n");
  const r = await model.generate({ system: String(system), user, maxTokens, signal });
  const out = wrapUntrusted(r.text, `modelo:${model.id}`); // a saída também é dado externo
  if (schema) {
    let j; try { j = JSON.parse(out.text); } catch { throw Object.assign(new Error("saída do modelo não é JSON válido"), { code: "SAIDA_INVALIDA" }); }
    const err = schema(j); if (err) throw Object.assign(new Error("saída fora do esquema: " + err), { code: "SAIDA_INVALIDA" });
    return { json: j, text: out.text, flagged: out.flagged, usage: r.usage, model: model.id };
  }
  return { text: out.text, flagged: out.flagged, usage: r.usage, model: model.id };
}
