// Backup local: cópia verificada, manifesto, adulteração detectada, retenção, log, restauração isolada.
import { createRequire } from "node:module";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { counter } from "./lib/harness.mjs";
import { runBackup, verifyBackup, restoreTest, restoreTo, config } from "../scripts/backup-lib.mjs";
const require = createRequire(import.meta.url);
const { createClient } = require("@libsql/client");
const c = counter(), t = c.t;
const root = mkdtempSync(join(tmpdir(), "garimpo-bk-"));
const dbFile = join(root, "origem.db").replace(/\\/g, "/");
const cfg = { dbFile, dir: join(root, "bk"), keep: 2 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const db = createClient({ url: "file:" + dbFile });
  await db.execute("CREATE TABLE products (id INTEGER PRIMARY KEY, title TEXT)"); await db.execute("CREATE TABLE permissions (k TEXT)");
  for (let i = 1; i <= 5; i++) await db.execute({ sql: "INSERT INTO products(title) VALUES (?)", args: ["Fictício " + i] });
  await db.execute("INSERT INTO permissions VALUES ('a')");
  const r1 = await runBackup(cfg);
  t("backup cria cópia verificada", r1.ok && existsSync(join(cfg.dir, r1.name)));
  t("manifesto com SHA-256, bytes e contagens", r1.manifest.sha256.length === 64 && r1.manifest.tables.products === 5 && r1.manifest.tables.permissions === 1);
  t("verificação de integridade do backup passa", (await verifyBackup(join(cfg.dir, r1.name))).ok);
  const st = JSON.parse(readFileSync(join(cfg.dir, "status.json"), "utf8"));
  t("status e log registram o sucesso", st.ok === true && /OK garimpo-/.test(readFileSync(join(cfg.dir, "backup.log"), "utf8")));
  // origem continua utilizável (backup não bloqueia nem altera o banco)
  await db.execute("INSERT INTO products(title) VALUES ('Novo depois do backup')");
  t("banco de origem segue gravável e inalterado pelo backup", (await db.execute("SELECT COUNT(*) c FROM products")).rows[0].c === 6);
  const rt = await restoreTest(join(cfg.dir, r1.name), root);
  t("teste de restauração em pasta isolada", rt.ok && rt.tables.products === 5);
  t("restauração isolada não deixou resíduos", readdirSync(root).filter((f) => f.startsWith("restore-")).length === 0);
  // adulteração
  const copyName = join(cfg.dir, r1.name); const orig = readFileSync(copyName); const tampered = Buffer.from(orig); tampered[tampered.length - 5] ^= 0xff;
  writeFileSync(copyName, tampered);
  const vt = await verifyBackup(copyName);
  t("arquivo de backup adulterado é detectado", !vt.ok);
  writeFileSync(copyName, orig);
  // restauração real em novo caminho + recusa de sobrescrever
  const dest = join(root, "restaurado.db").replace(/\\/g, "/");
  await restoreTo(copyName, dest);
  const rdb = createClient({ url: "file:" + dest }); const rc = (await rdb.execute("SELECT COUNT(*) c FROM products")).rows[0].c; rdb.close();
  t("restauração para novo arquivo devolve os dados do backup (5, não 6)", rc === 5);
  let refused = false; try { await restoreTo(copyName, dest); } catch { refused = true; }
  t("restauração recusa sobrescrever arquivo existente", refused);
  // retenção
  for (let i = 0; i < 3; i++) { await sleep(1100); await runBackup(cfg); }
  const kept = readdirSync(cfg.dir).filter((f) => /^garimpo-\d{8}-\d{6}\.db$/.test(f));
  t(`retenção limita a ${cfg.keep} backups (restam ${kept.length}) e remove os manifestos antigos`, kept.length === 2 && readdirSync(cfg.dir).filter((f) => f.endsWith(".db.json")).length === 2);
  // falha registrada e retenção preservada
  const bad = await runBackup({ ...cfg, dbFile: join(root, "nao-existe.db") });
  const st2 = JSON.parse(readFileSync(join(cfg.dir, "status.json"), "utf8"));
  t("falha é registrada (status e log) sem apagar backups bons", !bad.ok && st2.ok === false && /FALHA/.test(readFileSync(join(cfg.dir, "backup.log"), "utf8")) && readdirSync(cfg.dir).filter((f) => /\.db$/.test(f)).length === 2);
  t("banco remoto é recusado (backup local só com file:)", (() => { try { config({ TURSO_DATABASE_URL: "libsql://x.turso.io" }); return false; } catch { return true; } })());
  // permissões da pasta (Windows): sem acesso para "Todos"/"Users"
  if (process.platform === "win32") {
    const acl = execFileSync("icacls", [cfg.dir], { encoding: "utf8" });
    t("pasta de backup sem acesso para Everyone/Users", !/Everyone|BUILTIN\\Users|Todos/i.test(acl));
  }
  db.close();
} catch (e) { console.log("ERRO NO TESTE:", e.message); c.fail++; }
finally { await sleep(400); try { rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch {} }
process.exit(c.end("backup"));
