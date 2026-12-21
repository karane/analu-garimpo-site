// Controle de execução e consumo: pausa (local e remota), limite de tarefas por dia, teto de custo (R$ 0 por padrão).
const day = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export function createControl(db, cfg) {
  const limits = { maxTasksPerDay: 100, maxCostCentsPerDay: 0, taskTimeoutMs: 60000, controlStaleMs: 60000, ...cfg };
  let remote = { paused: true, reason: "sem resposta do painel ainda", at: 0 }; // começa pausado: falha fechada
  const isLocal = () => db.prepare("SELECT value FROM kv WHERE key='local_pause'").get()?.value === "1";
  const row = (now) => db.prepare("SELECT * FROM usage WHERE day=?").get(day(now)) || { tasks: 0, cost_cents: 0 };
  return {
    limits,
    setRemote(r, now = Date.now()) { remote = { paused: !!r.paused, reason: r.reason || "", at: now }; },
    pauseLocal(on) { db.prepare("INSERT INTO kv(key,value) VALUES('local_pause',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(on ? "1" : "0"); },
    /** Pode iniciar uma tarefa agora? */
    canStart(now = Date.now()) {
      if (isLocal()) return { ok: false, why: "pausado localmente" };
      if (now - remote.at > limits.controlStaleMs) return { ok: false, why: "sem confirmação recente do painel (falha fechada)" };
      if (remote.paused) return { ok: false, why: "pausado pelo painel: " + remote.reason };
      if (row(now).tasks >= limits.maxTasksPerDay) return { ok: false, why: "limite diário de tarefas atingido" };
      return { ok: true };
    },
    countTask(now = Date.now()) { db.prepare("INSERT INTO usage (day,tasks) VALUES (?,1) ON CONFLICT(day) DO UPDATE SET tasks=tasks+1").run(day(now)); },
    /** Custo em centavos de R$. Com teto 0 (orçamento R$ 0), qualquer custo > 0 é recusado. */
    spend(cents, now = Date.now()) {
      if (!Number.isInteger(cents) || cents < 0) throw Object.assign(new Error("custo inválido"), { code: "CUSTO" });
      if (row(now).cost_cents + cents > limits.maxCostCentsPerDay) { db.prepare("INSERT INTO usage (day,blocked) VALUES (?,1) ON CONFLICT(day) DO UPDATE SET blocked=blocked+1").run(day(now)); throw Object.assign(new Error("orçamento diário excedido (teto R$ " + (limits.maxCostCentsPerDay / 100).toFixed(2) + ")"), { code: "ORCAMENTO" }); }
      if (cents) db.prepare("INSERT INTO usage (day,cost_cents) VALUES (?,?) ON CONFLICT(day) DO UPDATE SET cost_cents=cost_cents+?").run(day(now), cents, cents);
    },
    usage(now = Date.now()) { return row(now); },
    withTimeout(p, ms = limits.taskTimeoutMs) { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(Object.assign(new Error("tempo máximo da tarefa excedido"), { code: "TIMEOUT" })), ms); })]).finally(() => clearTimeout(t)); },
  };
}
