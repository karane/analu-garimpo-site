// Runtime independente dos agentes: fila + memória + controle + ferramentas. Sem banco de produção, sem credenciais do site.
import path from "node:path";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";
import { openRuntimeDb } from "./lib/db.mjs";
import { createQueue } from "./lib/queue.mjs";
import { createMemory } from "./lib/memory.mjs";
import { createControl } from "./lib/control.mjs";
import { createTools } from "./lib/tools.mjs";
import { createPanelClient, sha256hex } from "./lib/panel-client.mjs";
import { createProvider } from "./lib/providers/index.mjs";
import { wrapUntrusted } from "./lib/untrusted.mjs";
import { getModel, callModel } from "./lib/models/index.mjs";

export const TASK_TYPES = ["provedor_listar", "memoria_nota", "entrega_exemplo", "texto_modelo"];

// PNG mínimo gerado em código (1 pixel), só para testar a entrega. NÃO é criativo.
function tinyPng() {
  const crc = (b) => { let c, n, t = []; for (n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xffffffff; for (const x of b) r = t[(r ^ x) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(Buffer.from([0, 200, 180, 160]))), chunk("IEND", Buffer.alloc(0))]);
}
export { tinyPng };

export function createRuntime({ dataDir, panel, config = {}, providerMode = "mock", simulateOutage = false, model = getModel("mock") }) {
  const db = openRuntimeDb(dataDir);
  const queue = createQueue(db, { allowedTypes: TASK_TYPES });
  const memory = createMemory(db);
  const control = createControl(db, config);
  const tools = createTools(panel);
  const log = (level, msg) => db.prepare("INSERT INTO events (at,level,msg) VALUES (?,?,?)").run(Date.now(), level, String(msg).slice(0, 500));

  tools.define({ name: "listar_ofertas", op: "pesquisar", handler: async ({ store }) => {
    const p = createProvider(store, { mode: providerMode, simulateOutage });
    const r = await p.listOffers();
    // conteúdo do provedor é dado externo: embrulhado, nunca instrução
    return { ok: r.ok, reason: r.reason, items: (r.items || []).map((i) => ({ ...i, title: wrapUntrusted(i.title, `provider:${store}`).text })), fixture: !!r.fixture };
  } });
  // Geração de texto por modelo (substituível). Exige a permissão "ia" (e "serviços externos" se o modelo não for local) na Central.
  tools.define({ name: "gerar_texto", op: "gerar", opts: { usaIA: true }, handler: async ({ instruction, external }) => callModel(model, { instruction, external: (external || []).map((e) => wrapUntrusted(e, "tarefa")), maxTokens: 400 }) });
  tools.define({ name: "entregar_arquivo_teste", op: "exportar", opts: { usaIA: false, usaImagem: false, usaVideo: false, usaPreco: false, usaDesconto: false, usaAvaliacoes: false }, handler: async ({ store, titulo }) => {
    const buf = tinyPng();
    const meta = { store, op: "exportar", titulo, tipo: "teste_infra", declared: { usaIA: false, usaImagem: false, usaVideo: false, usaPreco: false, usaDesconto: false, usaAvaliacoes: false } };
    const r = await panel.call("POST", "/api/agent/entrega", { meta, file_base64: buf.toString("base64"), sha256: sha256hex(buf) }, { idem: "teste-" + sha256hex(Buffer.from(store + titulo)).slice(0, 24) });
    return { status: r.status, body: r.body };
  } });

  const HANDLERS = {
    provedor_listar: (p, spend) => tools.run("listar_ofertas", { store: p.store }, { store: p.store }, { spend }),
    memoria_nota: async (p) => { memory.remember({ scope: p.scope || "geral", kind: "fato", text: String(p.text || ""), origin: "tarefa" }); return { ok: true }; },
    texto_modelo: (p, spend) => tools.run("gerar_texto", { store: p.store, declare: { usaIAExterna: !model.local } }, { instruction: String(p.instruction || "").slice(0, 2000), external: p.external }, { spend }),
    entrega_exemplo: (p, spend) => tools.run("entregar_arquivo_teste", { store: p.store }, { store: p.store, titulo: p.titulo || "Arquivo de teste da infraestrutura" }, { spend }),
  };

  async function pollControl(now = Date.now()) {
    try { const r = await panel.call("GET", "/api/agent/controle"); control.setRemote(r.status === 200 ? r.body : { paused: true, reason: "painel recusou (" + r.status + ")" }, now); }
    catch { /* sem resposta: mantém o último estado; expira por controlStaleMs (falha fechada) */ }
  }

  /** Executa no máximo UMA tarefa. Retorna o que aconteceu. */
  async function tick(now = Date.now()) {
    const can = control.canStart(now);
    if (!can.ok) return { ran: false, why: can.why };
    const t = queue.claim(now);
    if (!t) return { ran: false, why: "fila vazia" };
    control.countTask(now);
    try {
      const out = await control.withTimeout(HANDLERS[t.type](t.payload, (c) => control.spend(c, now)));
      queue.complete(t.id, out); log("info", `tarefa ${t.id} ${t.type} concluída`);
      return { ran: true, id: t.id, status: "concluida", out };
    } catch (e) {
      if (e.code === "GOVERNANCA_BLOQUEADO" || e.code === "ORCAMENTO") { queue.block(t.id, e.message); log("aviso", `tarefa ${t.id} bloqueada: ${e.message}`); return { ran: true, id: t.id, status: "bloqueada", error: e.message }; }
      queue.fail(t.id, e.message, t.attempts, t.max_attempts); log("erro", `tarefa ${t.id}: ${e.message}`);
      return { ran: true, id: t.id, status: "falhou", error: e.message };
    }
  }
  return { db, queue, memory, control, tools, tick, pollControl, log };
}

// Execução direta (processo do runtime)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { AGENT_SERVICE_ID, AGENT_SECRET, PANEL_URL = "http://localhost:3000" } = process.env;
  const dataDir = path.resolve(process.env.RUNTIME_DATA || path.join(import.meta.dirname, "data"));
  const panel = createPanelClient({ baseUrl: PANEL_URL, serviceId: AGENT_SERVICE_ID, secret: AGENT_SECRET });
  const rt = createRuntime({ dataDir, panel, config: process.env.RUNTIME_STALE_MS ? { controlStaleMs: Number(process.env.RUNTIME_STALE_MS) } : {} });
  console.log("runtime iniciado (modo mock; sem publicação). Ctrl+C para parar.");
  const TICK_MS = Number(process.env.RUNTIME_TICK_MS) || 2000;
  rt.queue.recoverStuck();
  setInterval(() => rt.pollControl(), Number(process.env.RUNTIME_POLL_MS) || 10000); rt.pollControl();
  setInterval(() => rt.tick().catch((e) => rt.log("erro", e.message)), TICK_MS);
}
