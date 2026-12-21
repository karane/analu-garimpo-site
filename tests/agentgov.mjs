// Integração de checkOperation + agent-tools com banco ISOLADO (nunca o garimpo.db).
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gov-"));
process.env.TURSO_DATABASE_URL = "file:" + path.join(dir, "t.db").replace(/\\/g, "/");
const { query, run, getDb } = await import("@/lib/db");
const { checkOperation } = await import("@/lib/governance");
const { defineAgentTool, runAgentTool, listAgentTools } = await import("@/lib/agent-tools");
const { verifyChain } = await import("@/lib/auditlog");
let ok = 0, bad = 0;
const t = (n, c) => { if (c) ok++; else { bad++; console.log("FAIL", n); } };
await getDb();
const set = (store, key, f) => run("UPDATE permissions SET status=?,valid_until=?,approved_by=?,approved_at=?,doc_url=?,clause=?,protocol=?,evidence=?,conditions=? WHERE store=? AND perm_key=?",
  [f.status ?? "permitida", f.valid_until ?? null, "approved_by" in f ? f.approved_by : "Diretoria", f.approved_at ?? "2026-12-01", f.doc_url ?? null, f.clause ?? null, f.protocol ?? null, "evidence" in f ? f.evidence : "comprovante fictício", f.conditions ?? null, store, key]);
const S = "shopee";
// estado inicial: tudo bloqueado
t("padrão: tudo bloqueado (não verificada)", !(await checkOperation(S, "armazenar")).allowed);
await set(S, "armazenar_dados", {});
t("permitida + aprovação + evidência autoriza", (await checkOperation(S, "armazenar")).allowed);
await set(S, "armazenar_dados", { valid_until: "2020-01-01" });
t("vencida bloqueia", !(await checkOperation(S, "armazenar")).allowed);
await set(S, "armazenar_dados", { status: "proibida" });
t("revogada/proibida bloqueia", !(await checkOperation(S, "armazenar")).allowed);
await set(S, "armazenar_dados", { status: "permitida_condicoes" });
t("condicional sem condições bloqueia", !(await checkOperation(S, "armazenar")).allowed);
await set(S, "armazenar_dados", { status: "permitida_condicoes", conditions: "só dados públicos" });
t("condicional com condições só em texto: NÃO autoriza automação", !(await checkOperation(S, "armazenar")).allowed);
await set(S, "armazenar_dados", { evidence: null });
t("sem evidência bloqueia", !(await checkOperation(S, "armazenar")).allowed);
await set(S, "armazenar_dados", { approved_by: null });
t("sem aprovação humana bloqueia", !(await checkOperation(S, "armazenar")).allowed);
t("plataforma desconhecida", !(await checkOperation("amazon", "armazenar")).allowed && !(await checkOperation("x'; DROP TABLE permissions;--", "armazenar")).allowed);
t("operação desconhecida", !(await checkOperation(S, "apagar_tudo")).allowed && !(await checkOperation(S, undefined)).allowed);
t("canal desconhecido", !(await checkOperation(S, "gerar", { canal: "tiktok_live" })).allowed);
// contorno: opções maliciosas/protótipo
t("opts null não lança erro", await checkOperation(S, "gerar", null).then(() => true, () => false));
t("gerar usando IA/imagem exige as permissões respectivas", !(await checkOperation(S, "gerar", { usaIA: true, usaImagem: true })).allowed);
t("op __proto__/constructor negada", !(await checkOperation(S, "__proto__")).allowed && !(await checkOperation(S, "constructor")).allowed);
// publicar/agendar: permanente
for (const k of ["publicar_site", "instagram", "whatsapp", "telegram", "automacao_publicacoes"]) await set(S, k, {});
t("publicar bloqueado mesmo com TODAS as permissões", !(await checkOperation(S, "publicar", { canal: "instagram" })).allowed && !(await checkOperation(S, "publicar", { canal: "site" })).allowed);
t("agendar bloqueado mesmo com TODAS as permissões", !(await checkOperation(S, "agendar", { canal: "instagram" })).allowed);
// ferramentas
let calls = 0;
t("ferramenta sem operação válida não registra", (() => { try { defineAgentTool({ name: "x", op: "publicar_tudo", handler() {} }); return false; } catch { return true; } })());
t("ferramenta sem handler não registra", (() => { try { defineAgentTool({ name: "y", op: "armazenar" }); return false; } catch { return true; } })());
defineAgentTool({ name: "guarda", op: "armazenar", handler: async (_i, ctx) => { calls++; await ctx.guard(); calls++; await ctx.guard(); return "fim"; } });
defineAgentTool({ name: "pub", op: "publicar", opts: { canal: "instagram" }, handler: async () => { calls += 100; } });
t("registro duplicado recusado", (() => { try { defineAgentTool({ name: "guarda", op: "armazenar", handler() {} }); return false; } catch { return true; } })());
t("ferramenta inexistente recusada", await runAgentTool("fantasma", { store: S }).then(() => false, (e) => e.code === "FERRAMENTA_DESCONHECIDA"));
await set(S, "armazenar_dados", {});
t("ferramenta roda quando autorizada", (await runAgentTool("guarda", { store: S })) === "fim" && calls === 2);
t("ferramenta de publicar nunca executa", await runAgentTool("pub", { store: S }).then(() => false, (e) => e.code === "GOVERNANCA_BLOQUEADO") && calls === 2);
// revogação durante a tarefa
defineAgentTool({ name: "longa", op: "armazenar", handler: async (_i, ctx) => { await ctx.guard(); await run("UPDATE permissions SET status='proibida' WHERE store='shopee' AND perm_key='armazenar_dados'"); await ctx.guard(); return "nao deveria chegar"; } });
t("revogação no meio da tarefa interrompe", await runAgentTool("longa", { store: S }).then(() => false, (e) => e.code === "GOVERNANCA_BLOQUEADO"));
t("tarefa sem plataforma/loja é bloqueada", await runAgentTool("guarda", {}).then(() => false, (e) => e.code === "GOVERNANCA_BLOQUEADO"));
const log = await query("SELECT action FROM permission_log WHERE actor LIKE 'agente:%'");
t("decisões dos agentes ficam na auditoria", log.some((r) => r.action === "agente_autorizado") && log.some((r) => r.action === "agente_bloqueado"));
t("cadeia de auditoria íntegra", (await verifyChain("permission_log")).ok === true);
t("todas as ferramentas registradas têm operação", listAgentTools().every((x) => x.op));

// ===== condições estruturadas =====
const { parseConditions, mergeFulfilment } = await import("@/lib/conditions");
const setCond = (key, list, txt = "texto livre") => run("UPDATE permissions SET status='permitida_condicoes',conditions=?,conditions_json=?,valid_until=NULL,approved_by='Diretoria',approved_at='2026-12-01',evidence='fict' WHERE store='shopee' AND perm_key=?", [txt, list == null ? null : JSON.stringify(list), key]);
await setCond("armazenar_dados", null);
t("condicional só com texto livre: automação BLOQUEADA", !(await checkOperation(S, "armazenar")).allowed);
await setCond("armazenar_dados", [{ id: "r", type: "max_retencao_dias", params: { days: 30 } }]);
t("retenção não declarada: bloqueia (nunca presume)", !(await checkOperation(S, "armazenar")).allowed);
t("retenção acima do limite: bloqueia", !(await checkOperation(S, "armazenar", { retencaoDias: 90 })).allowed);
t("retenção dentro do limite: autoriza", (await checkOperation(S, "armazenar", { retencaoDias: 30 })).allowed);
await setCond("instagram", [{ id: "c", type: "canais", params: { allowed: ["instagram"] } }]);
await run("UPDATE permissions SET status='permitida' WHERE store='shopee' AND perm_key IN ('ia','imagens')");
await run("UPDATE permissions SET approved_by='D',approved_at='2026-12-01',evidence='f' WHERE store='shopee' AND perm_key IN ('ia','imagens')");
t("canal permitido pela condição: autoriza", (await checkOperation(S, "exportar", { canal: "instagram" })).allowed);
await setCond("ia", [{ id: "n", type: "sem_ia_externa" }, { id: "a", type: "exige_aprovacao_humana" }]);
t("IA: sem declarações bloqueia", !(await checkOperation(S, "gerar", { usaIA: true })).allowed);
t("IA: só uma das duas condições bloqueia", !(await checkOperation(S, "gerar", { usaIA: true, usaIAExterna: false })).allowed);
t("IA: aprovação 'por agente' não vale", !(await checkOperation(S, "gerar", { usaIA: true, usaIAExterna: false, aprovadoPor: "agente:x" })).allowed);
t("IA: todas satisfeitas autoriza", (await checkOperation(S, "gerar", { usaIA: true, usaIAExterna: false, aprovadoPor: "Luiza" })).allowed);
await setCond("imagens", [{ id: "h", type: "humana", text: "Titular autorizou o uso" }]);
t("condição humana sem evidência bloqueia", !(await checkOperation(S, "gerar", { usaImagem: true })).allowed);
const L = parseConditions(JSON.stringify([{ id: "h", type: "humana", text: "Titular autorizou o uso", fulfilled_by: "Luiza", fulfilled_at: "2026-12-10", fulfilled_evidence: "e-mail arquivado" }])).list;
await setCond("imagens", L);
t("condição humana com evidência autoriza", (await checkOperation(S, "gerar", { usaImagem: true })).allowed);
await setCond("imagens", [{ ...L[0], fulfilled_until: "2020-01-01" }]);
t("evidência vencida bloqueia", !(await checkOperation(S, "gerar", { usaImagem: true })).allowed);
const m = mergeFulfilment([{ id: "h", type: "humana", params: {}, text: "Texto ALTERADO" }], L);
t("condição alterada perde o cumprimento registrado", !m[0].fulfilled_by);
t("condição idêntica mantém o cumprimento", mergeFulfilment([{ id: "h", type: "humana", params: {}, text: "Titular autorizou o uso" }], L)[0].fulfilled_by === "Luiza");
t("JSON inválido recusado", !parseConditions("{x").ok && !parseConditions('[{"id":"a","type":"inventada"}]').ok && !parseConditions('[{"id":"a","type":"canais","params":{"allowed":["tiktok_live"]}}]').ok);
await run("UPDATE permissions SET conditions_json='{quebrado' WHERE store='shopee' AND perm_key='imagens'");
t("JSON corrompido no banco bloqueia", !(await checkOperation(S, "gerar", { usaImagem: true })).allowed);
await setCond("armazenar_dados", [{ id: "r", type: "max_retencao_dias", params: { days: 30 } }]);
defineAgentTool({ name: "retem", op: "armazenar", handler: async () => "ok" });
t("ferramenta: declaração honesta é conferida pelo servidor", await runAgentTool("retem", { store: S, declare: { retencaoDias: 90 } }).then(() => false, (e) => e.code === "GOVERNANCA_BLOQUEADO") && (await runAgentTool("retem", { store: S, declare: { retencaoDias: 7 } })) === "ok");
// permissão "permitida" simples continua sem exigir condições
await run("UPDATE permissions SET status='permitida' WHERE store='shopee' AND perm_key='armazenar_dados'");
t("permitida (sem condições) segue autorizando", (await checkOperation(S, "armazenar")).allowed);
// falha do banco
await run("ALTER TABLE permissions RENAME TO permissions_off");
t("falha do banco = bloqueado (fail closed)", !(await checkOperation(S, "armazenar")).allowed);
await run("ALTER TABLE permissions_off RENAME TO permissions");
// varredura estática: nenhum arquivo de agentes pode importar db/fetch/fs direto
const root = path.resolve(import.meta.dirname, "../src/agents");
let viol = [];
if (fs.existsSync(root)) for (const f of fs.readdirSync(root, { recursive: true }).filter((x) => /\.(js|mjs)$/.test(x))) {
  const src = fs.readFileSync(path.join(root, f), "utf8");
  if (/@\/lib\/db|node:fs|child_process|\bfetch\(|libsql/.test(src)) viol.push(f);
}
t("código de agentes não acessa banco/rede/arquivos direto: " + viol.join(","), viol.length === 0);
console.log(`agentgov: ${ok}/${ok + bad}`);
setTimeout(() => process.exit(bad ? 1 : 0), 200);
