// Trilhas de auditoria com cadeia de hash (SHA-256 encadeado): cada linha inclui o hash da anterior.
// Alterar, remover ou inserir uma linha no meio quebra a cadeia e é detectado por verifyChain().
// Complementa os gatilhos do banco (que já recusam UPDATE/DELETE pelo aplicativo): protege também contra
// edição direta do arquivo do banco. Não protege contra quem tenha o segredo e reescreva TODA a cadeia
// (para isso, guarde o "hash da ponta" fora deste computador — exibido na Central de Segurança).
import crypto from "node:crypto";
import { query, run } from "@/lib/db";

const FIELDS = {
  security_log: ["at", "event", "actor", "detail"],
  permission_log: ["at", "store", "perm_key", "actor", "action", "old_status", "new_status", "detail"],
};
const GENESIS = "GENESIS";
let queue = Promise.resolve(); // serializa as gravações no mesmo processo

const hashRow = (prev, fields, row) =>
  crypto.createHash("sha256").update(prev + "\n" + JSON.stringify(fields.map((f) => row[f] ?? null))).digest("hex");

const nowUtc = () => new Date().toISOString().slice(0, 19).replace("T", " ");

export function appendAudit(table, values) {
  const fields = FIELDS[table];
  if (!fields) throw new Error("tabela de auditoria desconhecida");
  const job = queue.then(async () => {
    const row = { ...values, at: nowUtc() };
    const [last] = await query(`SELECT hash FROM ${table} WHERE hash IS NOT NULL ORDER BY id DESC LIMIT 1`);
    const prev = last?.hash || GENESIS;
    const hash = hashRow(prev, fields, row);
    await run(`INSERT INTO ${table} (${fields.join(",")},prev_hash,hash) VALUES (${fields.map(() => "?").join(",")},?,?)`, [...fields.map((f) => row[f] ?? null), prev, hash]);
  });
  queue = job.catch(() => {});
  return job;
}

/** { ok, checked, legacy, brokenAt, tip } — linhas antigas (sem hash) são contadas como "legacy". */
export async function verifyChain(table) {
  const fields = FIELDS[table];
  const rows = await query(`SELECT * FROM ${table} ORDER BY id ASC`);
  let prev = GENESIS, checked = 0, legacy = 0;
  for (const r of rows) {
    if (!r.hash) { if (checked) return { ok: false, checked, legacy, brokenAt: r.id, tip: prev }; legacy++; continue; }
    if (r.prev_hash !== prev || hashRow(prev, fields, r) !== r.hash) return { ok: false, checked, legacy, brokenAt: r.id, tip: prev };
    prev = r.hash; checked++;
  }
  return { ok: true, checked, legacy, brokenAt: null, tip: prev === GENESIS ? null : prev };
}
