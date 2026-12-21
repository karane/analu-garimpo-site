// Uso: node scripts/backup.mjs [backup | verify <arquivo> | restore-test <arquivo> | restore <arquivo> <destino.db> <pasta-brand-assets> <pasta-agent-inbox> <pasta-studio-out> <pasta-media-store>]
import { tmpdir } from "node:os";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { config, runBackup, verifyBackup, restoreTest, restoreTo } from "./backup-lib.mjs";
const [cmd = "backup", a, b] = process.argv.slice(2);
const cfg = config();
const latest = () => { const f = readdirSync(cfg.dir).filter((x) => /^garimpo-\d{8}-\d{6}\.db$/.test(x)).sort().pop(); return f && join(cfg.dir, f); };
if (cmd === "backup") { const r = await runBackup(cfg); console.log(r.ok ? `OK ${r.name}` : `FALHA ${r.error}`); process.exit(r.ok ? 0 : 1); }
else if (cmd === "verify") { const r = await verifyBackup(a || latest()); console.log(r.ok ? "OK íntegro" : "FALHA " + r.reason); process.exit(r.ok ? 0 : 1); }
else if (cmd === "restore-test") { const r = await restoreTest(a || latest(), tmpdir()); console.log(r.ok ? "OK restauração testada em pasta isolada" : "FALHA " + r.reason); process.exit(r.ok ? 0 : 1); }
else if (cmd === "restore") { try { await restoreTo(a, b, { assets: process.argv[5], inbox: process.argv[6], studio: process.argv[7], media: process.argv[8] }); console.log("OK restaurado em " + b + ". Pare o servidor, troque o arquivo do banco e reinicie."); } catch (e) { console.log("FALHA " + e.message); process.exit(1); } }
else { console.log("comando desconhecido"); process.exit(2); }
