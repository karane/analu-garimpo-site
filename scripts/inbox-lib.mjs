// Retenção da quarentena dos agentes (agent-inbox/): arquivos de entregas REJEITADAS ou RECUSADAS são apagados após N dias
// (padrão 30); entregas aprovadas/aguardando ficam. O registro no banco permanece (auditoria), com file = NULL.
// Arquivos órfãos (sem registro) com mais de 1 dia também são removidos. Nome = hash: um mesmo arquivo pode servir a
// várias entregas, então só se apaga quando NENHUMA entrega que precise dele continua viva.
import { createRequire } from "node:module";
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
const { createClient } = createRequire(import.meta.url)("@libsql/client");
export async function purgeInbox({ dbFile, inboxDir, days = 30, now = Date.now() }) {
  const db = createClient({ url: "file:" + dbFile });
  const out = { deleted: [], orphans: [], kept: 0 };
  try {
    await db.execute("PRAGMA busy_timeout = 5000");
    const cutoff = new Date(now - days * 86400000).toISOString().slice(0, 19).replace("T", " ");
    const old = (await db.execute({ sql: "SELECT id,file FROM agent_deliveries WHERE file IS NOT NULL AND status IN ('rejeitada','recusada') AND COALESCE(reviewed_at, received_at) < ?", args: [cutoff] })).rows;
    for (const r of old) {
      const live = (await db.execute({ sql: "SELECT COUNT(*) c FROM agent_deliveries WHERE file = ? AND id != ? AND status IN ('aguardando_revisao','aprovada')", args: [r.file, r.id] })).rows[0].c;
      if (!live) { const p = join(inboxDir, r.file); if (existsSync(p)) rmSync(p, { force: true }); out.deleted.push(r.file); } else out.kept++;
      await db.execute({ sql: "UPDATE agent_deliveries SET file = NULL WHERE id = ?", args: [r.id] });
    }
    if (existsSync(inboxDir)) {
      const known = new Set((await db.execute("SELECT file FROM agent_deliveries WHERE file IS NOT NULL")).rows.map((r) => r.file));
      for (const n of readdirSync(inboxDir)) { const p = join(inboxDir, n); if (!known.has(n) && now - statSync(p).mtimeMs > 86400000) { rmSync(p, { force: true }); out.orphans.push(n); } }
    }
  } finally { db.close(); }
  return out;
}
