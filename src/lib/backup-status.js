import { readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

/** Lê o status gravado pelo script de backup (sem expor caminhos nem conteúdo do banco). */
export async function backupStatus() {
  try {
    const f = join(resolve(process.env.BACKUP_DIR || "backups"), "status.json");
    if (!existsSync(f)) return { ok: false, msg: "Nenhum backup automático registrado ainda. Rode `npm run backup` e agende (docs/security/backup-recovery.md)." };
    const s = JSON.parse(readFileSync(f, "utf8"));
    const age = s.lastOk ? Date.now() - Date.parse(s.lastOk) : Infinity;
    if (!s.ok) return { ok: false, msg: s.message };
    if (age > 36 * 3600 * 1000) return { ok: false, msg: "Último backup verificado tem mais de 36 h. Confira o agendamento." };
    return { ok: true, msg: `${s.message} (${new Date(s.lastOk).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}). Backup no mesmo computador não protege contra perda física.` };
  } catch { return { ok: false, msg: "Não foi possível ler o status do backup." }; }
}
