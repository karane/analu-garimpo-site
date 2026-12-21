// Condições estruturadas de permissões "com condições". Módulo PURO.
// Regra: operação AUTOMATIZADA só é autorizada se TODAS as condições forem verificadas.
//  - auto: o servidor confere contra o contexto declarado pela operação (ausente = falha, nunca presumido);
//  - humana: exige evidência de cumprimento registrada por pessoa (quem, quando, evidência, validade opcional);
//  - texto livre sem condição estruturada NÃO é verificável: bloqueia automação.
export const COND_TYPES = {
  canais: { mode: "auto", label: "Só nestes canais", hint: 'params: {"allowed":["instagram","site"]}' },
  max_retencao_dias: { mode: "auto", label: "Retenção máxima de dados (dias)", hint: 'params: {"days":30}' },
  sem_ia_externa: { mode: "auto", label: "Sem serviços de IA externos", hint: "sem params" },
  exige_aprovacao_humana: { mode: "auto", label: "Exige aprovação humana do resultado", hint: "sem params" },
  categorias_excluidas: { mode: "auto", label: "Categorias excluídas", hint: 'params: {"categories":["saude"]}' },
  humana: { mode: "human", label: "Condição que exige avaliação humana", hint: 'text: descrição; depois registre a evidência de cumprimento' },
};
const CHANNELS = ["site", "instagram", "whatsapp", "telegram"];

export function parseConditions(raw) {
  if (raw == null || String(raw).trim() === "") return { ok: true, list: [] };
  let arr;
  try { arr = JSON.parse(raw); } catch { return { ok: false, error: "JSON inválido" }; }
  if (!Array.isArray(arr) || arr.length > 20) return { ok: false, error: "Deve ser uma lista com até 20 condições" };
  const ids = new Set(); const list = [];
  for (const c of arr) {
    if (!c || typeof c !== "object" || !COND_TYPES[c.type]) return { ok: false, error: "Tipo de condição desconhecido" };
    const id = String(c.id || "").slice(0, 40);
    if (!/^[a-z0-9_-]{1,40}$/i.test(id) || ids.has(id)) return { ok: false, error: "Cada condição precisa de um id único (letras, números, - e _)" };
    ids.add(id);
    const p = c.params || {};
    if (c.type === "canais" && !(Array.isArray(p.allowed) && p.allowed.length && p.allowed.every((x) => CHANNELS.includes(x)))) return { ok: false, error: "canais: informe allowed com canais válidos" };
    if (c.type === "max_retencao_dias" && !(Number.isInteger(p.days) && p.days >= 0 && p.days <= 3650)) return { ok: false, error: "max_retencao_dias: informe days (inteiro)" };
    if (c.type === "categorias_excluidas" && !(Array.isArray(p.categories) && p.categories.length && p.categories.every((x) => typeof x === "string"))) return { ok: false, error: "categorias_excluidas: informe categories" };
    if (c.type === "humana" && !String(c.text || "").trim()) return { ok: false, error: "humana: descreva a condição em text" };
    const item = { id, type: c.type, params: p, text: c.type === "humana" ? String(c.text).slice(0, 500) : undefined };
    for (const k of ["fulfilled_by", "fulfilled_at", "fulfilled_evidence", "fulfilled_until"]) if (c[k]) item[k] = String(c[k]).slice(0, 500);
    list.push(item);
  }
  return { ok: true, list };
}

const same = (a, b) => a.type === b.type && JSON.stringify(a.params) === JSON.stringify(b.params) && (a.text || "") === (b.text || "");
/** Ao salvar: preserva o cumprimento já registrado só das condições idênticas (mudou a condição = precisa de nova evidência). */
export function mergeFulfilment(newList, oldList = []) {
  return newList.map((n) => {
    const o = oldList.find((x) => x.id === n.id);
    const base = { id: n.id, type: n.type, params: n.params, text: n.text };
    if (o && same(o, n)) for (const k of ["fulfilled_by", "fulfilled_at", "fulfilled_evidence", "fulfilled_until"]) if (o[k]) base[k] = o[k];
    return base;
  });
}

/** Avalia as condições contra o contexto declarado pela operação. Falha fechada. */
export function evalConditions(list, ctx = {}, today = new Date().toISOString().slice(0, 10)) {
  if (!list || list.length === 0) return { ok: false, reasons: ["condições só em texto livre: não verificáveis automaticamente — estruture as condições ou use operação manual"] };
  const reasons = [];
  for (const c of list) {
    const p = c.params || {};
    if (c.type === "canais") { if (!ctx.canal || !p.allowed.includes(ctx.canal)) reasons.push(`condição ${c.id}: canal ${ctx.canal ?? "(não declarado)"} fora de ${p.allowed.join("/")}`); }
    else if (c.type === "max_retencao_dias") { if (!Number.isFinite(ctx.retencaoDias) || ctx.retencaoDias > p.days) reasons.push(`condição ${c.id}: retenção ${ctx.retencaoDias ?? "(não declarada)"} dias excede ${p.days}`); }
    else if (c.type === "sem_ia_externa") { if (ctx.usaIAExterna !== false) reasons.push(`condição ${c.id}: operação não declarou ausência de IA externa`); }
    else if (c.type === "exige_aprovacao_humana") { if (!ctx.aprovadoPor || String(ctx.aprovadoPor).startsWith("agente:")) reasons.push(`condição ${c.id}: falta aprovação humana`); }
    else if (c.type === "categorias_excluidas") { if (!ctx.categoria || p.categories.includes(ctx.categoria)) reasons.push(`condição ${c.id}: categoria ${ctx.categoria ?? "(não declarada)"} não permitida`); }
    else if (c.type === "humana") {
      if (!c.fulfilled_by || !c.fulfilled_at || !c.fulfilled_evidence) reasons.push(`condição ${c.id}: sem evidência humana de cumprimento ("${c.text}")`);
      else if (c.fulfilled_until && c.fulfilled_until < today) reasons.push(`condição ${c.id}: evidência de cumprimento vencida`);
    } else reasons.push(`condição ${c.id}: tipo não avaliável`);
  }
  return { ok: reasons.length === 0, reasons };
}
