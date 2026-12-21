// Governança de permissões: regra única, verificada NO SERVIDOR, usada por páginas, ações do painel,
// operações em massa, duplicação, importações futuras e agentes. Ausência de informação nunca autoriza.
import { query } from "@/lib/db";
import { STORE_KEYS, PERM_KEYS } from "@/lib/perm-defs";

// Data de hoje em Brasília (AAAA-MM-DD), para comparar com validade e revisão.
export function todayBR(now = Date.now()) {
  return new Date(now).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
}

/**
 * Avalia UMA permissão. Só "allowed: true" autoriza alguma coisa. Exige, ao mesmo tempo:
 * status permitida/permitida com condições, aprovação registrada (quem e quando), evidência
 * (documento oficial com cláusula, OU protocolo de atendimento, OU comprovante), condições descritas quando "com condições"
 * e validade não vencida. Pendente, vencida, revogada (proibida) ou sem evidência = bloqueada.
 */
export function evaluate(row, now = Date.now()) {
  if (!row) return { allowed: false, state: "nao_verificada", reason: "Sem registro" };
  const st = row.status;
  if (st === "proibida") return { allowed: false, state: "proibida", reason: "Proibida" };
  if (st === "aguardando") return { allowed: false, state: "aguardando", reason: "Aguardando resposta oficial" };
  if (st !== "permitida" && st !== "permitida_condicoes") return { allowed: false, state: "nao_verificada", reason: "Não verificada" };
  if (row.valid_until && row.valid_until < todayBR(now)) return { allowed: false, state: "vencida", reason: `Validade vencida em ${row.valid_until}` };
  if (!row.approved_by || !row.approved_at) return { allowed: false, state: "sem_aprovacao", reason: "Sem responsável pela aprovação" };
  const evidence = (row.doc_url && row.clause) || row.protocol || row.evidence;
  if (!evidence) return { allowed: false, state: "sem_evidencia", reason: "Sem evidência (documento com cláusula, protocolo ou comprovante)" };
  if (st === "permitida_condicoes" && !row.conditions) return { allowed: false, state: "sem_condicoes", reason: "Faltam as condições" };
  return { allowed: true, state: st, reason: st === "permitida" ? "Permitida" : "Permitida com condições" };
}

/** Todas as permissões: { loja: { chave: linha } }. */
export async function loadPermissionRows() {
  const rows = await query("SELECT * FROM permissions");
  const out = {};
  // lojas fora de STORE_KEYS (ex.: removidas do projeto) ficam arquivadas no banco, mas inertes
  for (const r of rows.filter((x) => STORE_KEYS.includes(x.store))) (out[r.store] ||= {})[r.perm_key] = r;
  return out;
}

/** { chave: {allowed,state,reason} } de uma loja, já avaliado agora. */
export function evaluateStore(rowsOfStore = {}, now = Date.now()) {
  return Object.fromEntries(PERM_KEYS.map((k) => [k, evaluate(rowsOfStore[k], now)]));
}

/**
 * Verificação para qualquer código do servidor (agentes, importações, automações futuras).
 * Sempre consulta o banco. Falha fechada: qualquer dúvida = não autorizado.
 */
export async function checkPermission(store, key) {
  if (!PERM_KEYS.includes(key)) return { allowed: false, state: "desconhecida", reason: "Permissão desconhecida" };
  const [row] = await query("SELECT * FROM permissions WHERE store = ? AND perm_key = ?", [String(store), key]);
  return evaluate(row);
}

export async function requirePermission(store, key) {
  const r = await checkPermission(store, key);
  if (!r.allowed) throw new Error(`Operação bloqueada pela Central de Conformidade (${store}/${key}): ${r.reason}`);
  return r;
}

/**
 * API de verificação para agentes: checkOperation(plataforma, operação, opções).
 * Consulta sempre o banco, exige TODAS as permissões da operação e falha fechada.
 * Publicar/agendar por agentes é bloqueado por regra fixa (ver agent-ops.js).
 */
export async function checkOperation(store, op, opts = {}) {
  try {
    const { requiredPerms, decide } = await import("@/lib/agent-ops");
    if (!STORE_KEYS.includes(String(store))) return { allowed: false, missing: [], reason: "Plataforma desconhecida" };
    const r = requiredPerms(op, opts);
    if (!r.ok) return decide(op, opts, {});
    const evals = {};
    for (const k of r.perms) {
      const [row] = await query("SELECT * FROM permissions WHERE store = ? AND perm_key = ?", [String(store), k]);
      const ev = evaluate(row);
      // "com condições": automação só passa se cada condição for verificada (auto) ou tiver evidência humana válida
      if (ev.allowed && row.status === "permitida_condicoes") {
        const { parseConditions, evalConditions } = await import("@/lib/conditions");
        const pc = parseConditions(row.conditions_json);
        const cr = pc.ok ? evalConditions(pc.list, opts || {}, todayBR()) : { ok: false, reasons: ["condições estruturadas inválidas"] };
        evals[k] = cr.ok ? ev : { allowed: false, state: "condicao_nao_verificada", reason: "Condições não verificadas: " + cr.reasons.join("; ") };
      } else evals[k] = ev;
    }
    return decide(op, opts, evals);
  } catch {
    // falha de comunicação com o banco (ou qualquer erro): nunca autoriza
    return { allowed: false, missing: [], reason: "Falha ao consultar a Central de Conformidade (bloqueado por segurança)" };
  }
}
