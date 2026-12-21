// Controle LOCAL do runtime (operado por pessoa). Uso:
//   node scripts/runtime-ctl.mjs status | list | memory [escopo] | enqueue <tipo> '<json>' | pause | resume | cancel <id>   [--data pasta]
// Só mexe na fila/memória do runtime; não fala com o painel nem com o banco do site. Tarefas criadas aqui têm origem "humano".
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";
const args = process.argv.slice(2);
const di = args.indexOf("--data"); const dataDir = path.resolve(di >= 0 ? args.splice(di, 2)[1] : path.join(import.meta.dirname, "..", "runtime", "data"));
const [cmd, a, b] = args;
fs.mkdirSync(dataDir, { recursive: true });
const { openRuntimeDb } = await import("../runtime/lib/db.mjs");
const { createQueue } = await import("../runtime/lib/queue.mjs");
const { TASK_TYPES } = await import("../runtime/main.mjs");
const db = openRuntimeDb(dataDir), queue = createQueue(db, { allowedTypes: TASK_TYPES });
const out = (x) => console.log(typeof x === "string" ? x : JSON.stringify(x, null, 1));
if (cmd === "enqueue") { let payload = {}; try { payload = b ? JSON.parse(b) : {}; } catch { out("JSON inválido"); process.exit(1); } try { out(queue.enqueue({ type: a, payload, origin: "humano", idem: null })); } catch (e) { out("RECUSADO: " + e.message); process.exit(1); } }
else if (cmd === "list") out(queue.list(30).map((t) => `${t.id} ${t.type} ${t.status} ${t.error || ""}`).join("\n") || "fila vazia");
else if (cmd === "memory") out(db.prepare("SELECT scope,kind,status,trust,substr(text,1,80) text FROM memory WHERE scope=? OR ?='' ORDER BY id DESC LIMIT 30").all(a || "", a || ""));
else if (cmd === "pause" || cmd === "resume") { db.prepare("INSERT INTO kv(key,value) VALUES('local_pause',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(cmd === "pause" ? "1" : "0"); out(cmd === "pause" ? "pausado localmente" : "retomado localmente (o painel também precisa estar liberado)"); }
else if (cmd === "cancel") out({ canceladas: queue.cancel(Number(a)) });
else if (cmd === "status") { const u = db.prepare("SELECT * FROM usage ORDER BY day DESC LIMIT 1").get() || {}; out({ tarefas: db.prepare("SELECT status, COUNT(*) n FROM tasks GROUP BY status").all(), hoje: u, pausaLocal: db.prepare("SELECT value FROM kv WHERE key='local_pause'").get()?.value === "1", memoria: db.prepare("SELECT COUNT(*) n FROM memory").get().n, eventos: db.prepare("SELECT level,msg FROM events ORDER BY id DESC LIMIT 5").all() }); }
else out("Comandos: status | list | memory [escopo] | enqueue <tipo> '<json>' | pause | resume | cancel <id>   (--data pasta)");
