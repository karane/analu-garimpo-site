// Operações de agentes → permissões exigidas. Módulo PURO (sem banco): a Central de Conformidade
// continua sendo a única fonte das regras (tabela permissions); aqui só se diz QUAIS permissões cada
// operação exige. Falha fechada: operação/canal desconhecido = negado. Agentes não alteram permissões.
export const AGENT_OPS = ["pesquisar", "coletar", "armazenar", "gerar", "editar", "exportar", "agendar", "publicar"];
export const CHANNEL_PERM = { site: "publicar_site", instagram: "instagram", whatsapp: "whatsapp", telegram: "telegram" };

/**
 * Lista as permissões exigidas por uma operação.
 * opts: { canal, usaIA, usaImagem, usaVideo, usaPreco, usaDesconto, usaAvaliacoes, viaAPI }
 * Retorna { ok:false, reason } se a operação for inválida ou bloqueada por regra fixa.
 */
export function requiredPerms(op, opts = {}) {
  if (!AGENT_OPS.includes(op)) return { ok: false, reason: "Operação desconhecida" };
  // Regra fixa da fase 1: agentes nunca publicam nem agendam publicação automaticamente.
  if (op === "publicar" || op === "agendar") {
    return { ok: false, reason: "Publicação/agendamento automático por agentes está desativado (exige integração oficial validada + autorização humana)" };
  }
  const need = new Set();
  if (op === "pesquisar") need.add("descoberta");
  if (op === "coletar") { need.add("api_oficial"); need.add("consultas_api"); need.add("armazenar_dados"); }
  if (op === "armazenar") need.add("armazenar_dados");
  if (op === "gerar" || op === "editar" || op === "exportar") {
    if (opts.usaIA) need.add("ia");
    if (opts.usaImagem) need.add("imagens");
    if (opts.usaVideo) need.add("videos");
    if (opts.usaPreco) need.add("precos");
    if (opts.usaDesconto) need.add("descontos");
    if (opts.usaAvaliacoes) need.add("avaliacoes_vendas");
  }
  if (opts.viaAPI) { need.add("api_oficial"); need.add("consultas_api"); }
  if (opts.canal != null) {
    const p = CHANNEL_PERM[opts.canal];
    if (!p) return { ok: false, reason: "Canal desconhecido" };
    need.add(p);
  }
  return { ok: true, perms: [...need] };
}

/** Combina avaliações já feitas ({chave:{allowed,reason}}). Qualquer ausência/dúvida nega. */
export function decide(op, opts, evals) {
  const r = requiredPerms(op, opts);
  if (!r.ok) return { allowed: false, missing: [], reason: r.reason };
  const missing = r.perms.filter((k) => !evals?.[k]?.allowed);
  return missing.length
    ? { allowed: false, missing, reason: "Bloqueado pela Central de Conformidade: " + missing.map((k) => `${k} (${evals?.[k]?.reason || "sem avaliação"})`).join("; ") }
    : { allowed: true, missing: [], reason: "Autorizado", perms: r.perms };
}
