// Fila de tarefas persistente. Só tipos registrados e origens confiáveis entram; conteúdo externo nunca cria tarefa.
import { TRUSTED_ORIGINS, isUntrusted } from "./untrusted.mjs";
const err = (code, m) => Object.assign(new Error(m), { code });
export function createQueue(db, { allowedTypes }) {
  return {
    enqueue({ type, payload = {}, origin, idem = null, priority = 5, runAfter = 0 }) {
      if (!allowedTypes.includes(type)) throw err("TIPO_NAO_PERMITIDO", "tipo de tarefa não registrado");
      if (!TRUSTED_ORIGINS.includes(origin)) throw err("ORIGEM_NAO_CONFIAVEL", "tarefas só podem ser criadas por humano, agendamento ou sistema");
      if (isUntrusted(payload)) throw err("ORIGEM_NAO_CONFIAVEL", "conteúdo externo não pode ser a tarefa");
      const p = JSON.stringify(payload);
      if (p.length > 10000) throw err("PAYLOAD_GRANDE", "payload acima de 10 KB");
      if (idem) { const ex = db.prepare("SELECT id FROM tasks WHERE idem = ?").get(idem); if (ex) return { id: ex.id, duplicate: true }; }
      const r = db.prepare("INSERT INTO tasks (type,origin,payload,idem,priority,run_after,created_at) VALUES (?,?,?,?,?,?,?)").run(type, origin, p, idem, Math.max(1, Math.min(9, priority | 0)), runAfter, Date.now());
      return { id: Number(r.lastInsertRowid), duplicate: false };
    },
    claim(now = Date.now()) {
      const t = db.prepare("SELECT * FROM tasks WHERE status='pendente' AND run_after<=? ORDER BY priority, id LIMIT 1").get(now);
      if (!t) return null;
      db.prepare("UPDATE tasks SET status='executando', attempts=attempts+1, started_at=? WHERE id=? AND status='pendente'").run(now, t.id);
      return { ...t, payload: JSON.parse(t.payload), attempts: t.attempts + 1 };
    },
    complete(id, result) { db.prepare("UPDATE tasks SET status='concluida', finished_at=?, result=? WHERE id=?").run(Date.now(), JSON.stringify(result ?? null).slice(0, 20000), id); },
    /** Bloqueio por governança/limite não faz retry automático: exige decisão humana. */
    block(id, reason) { db.prepare("UPDATE tasks SET status='bloqueada', finished_at=?, error=? WHERE id=?").run(Date.now(), String(reason).slice(0, 500), id); },
    fail(id, message, attempts, maxAttempts) {
      const retry = attempts < maxAttempts;
      db.prepare("UPDATE tasks SET status=?, error=?, run_after=?, finished_at=? WHERE id=?").run(retry ? "pendente" : "falhou", String(message).slice(0, 500), retry ? Date.now() + 2 ** attempts * 5000 : 0, retry ? null : Date.now(), id);
    },
    cancel(id) { return db.prepare("UPDATE tasks SET status='cancelada', finished_at=? WHERE id=? AND status IN ('pendente','bloqueada')").run(Date.now(), id).changes; },
    recoverStuck(olderThanMs = 10 * 60 * 1000) { return db.prepare("UPDATE tasks SET status='pendente' WHERE status='executando' AND started_at<?").run(Date.now() - olderThanMs).changes; },
    list(limit = 50) { return db.prepare("SELECT id,type,origin,status,attempts,error,created_at FROM tasks ORDER BY id DESC LIMIT ?").all(limit); },
    get(id) { return db.prepare("SELECT * FROM tasks WHERE id=?").get(id); },
  };
}
