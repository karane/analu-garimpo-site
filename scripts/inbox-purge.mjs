// Uso: node scripts/inbox-purge.mjs [dias]   (padrão 30). Apaga arquivos de entregas rejeitadas/recusadas antigas e órfãos.
import { purgeInbox } from "./inbox-lib.mjs";
import { resolve } from "node:path";
const url = process.env.TURSO_DATABASE_URL || "file:garimpo.db";
if (!url.startsWith("file:")) { console.log("só funciona com banco local"); process.exit(1); }
const r = await purgeInbox({ dbFile: resolve(url.slice(5)), inboxDir: resolve(process.env.AGENT_INBOX_DIR || "agent-inbox"), days: Number(process.argv[2]) || 30 });
console.log(`removidos ${r.deleted.length} arquivo(s) de entregas rejeitadas; ${r.orphans.length} órfão(s); ${r.kept} mantido(s) por uso em entrega viva`);
console.log("Atenção: backups antigos continuam contendo cópias até saírem da retenção (BACKUP_KEEP).");
