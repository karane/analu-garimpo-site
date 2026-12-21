// Memória persistente do runtime. Aprendizado NUNCA vira regra aqui: nasce "proposta"; só uma pessoa, no Brand DNA do painel, promove.
import { isUntrusted } from "./untrusted.mjs";
const KINDS = ["fato", "aprendizado", "preferencia_observada", "resumo_tarefa"];
export function createMemory(db) {
  return {
    remember({ scope, kind, text, origin, untrusted = false }) {
      if (!KINDS.includes(kind)) throw new Error("tipo de memória inválido");
      const t = isUntrusted(text) ? text.text : String(text);
      db.prepare("INSERT INTO memory (scope,kind,text,origin,trust,status,created_at) VALUES (?,?,?,?,?,'proposta',?)")
        .run(String(scope).slice(0, 60), kind, t.slice(0, 4000), String(origin).slice(0, 60), untrusted || isUntrusted(text) ? "nao_confiavel" : "confiavel", Date.now());
    },
    recall(scope, limit = 20) { return db.prepare("SELECT id,kind,text,origin,trust,status,created_at FROM memory WHERE scope=? ORDER BY id DESC LIMIT ?").all(scope, limit); },
    count() { return db.prepare("SELECT COUNT(*) c FROM memory").get().c; },
  };
}
