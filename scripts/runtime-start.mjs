// Inicia o runtime isolado. O Node recebe SÓ: leitura de runtime/, escrita em runtime/data/, e um ambiente mínimo
// (nenhum TURSO_*, AUTH_SECRET, ADMIN_*, nem .env do projeto). Sem processos filhos, workers ou addons.
// Credenciais do serviço: AGENT_SERVICE_ID e AGENT_SECRET (geradas no painel → Agentes), lidas de runtime/.env.agent (fora do Git).
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { buildRuntimeEnv } from "./runtime-env.mjs";
const root = path.resolve(import.meta.dirname, "..");
const rt = path.join(root, "runtime");
const envFile = process.argv.includes("--env") ? path.resolve(process.argv[process.argv.indexOf("--env") + 1]) : path.join(rt, ".env.agent");
const env = buildRuntimeEnv(process.env, fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : "", path.dirname(process.execPath));
if (!env.AGENT_SERVICE_ID || !env.AGENT_SECRET) { console.error("Faltam AGENT_SERVICE_ID e AGENT_SECRET em runtime/.env.agent (crie o serviço no painel → Agentes)."); process.exit(1); }
const dataArg = process.argv.includes("--data") ? path.resolve(process.argv[process.argv.indexOf("--data") + 1]) : path.join(rt, "data");
env.RUNTIME_DATA = dataArg; env.RUNTIME_TICK_MS = process.env.RUNTIME_TICK_MS || "2000"; env.SystemDrive = process.env.SystemDrive; for (const k of ["RUNTIME_POLL_MS", "RUNTIME_STALE_MS"]) if (process.env[k]) env[k] = process.env[k];
const envDir = fs.existsSync(envFile) ? [] : [];
const args = ["--permission", `--allow-fs-read=${rt}`, `--allow-fs-read=${dataArg}`, `--allow-fs-write=${dataArg}`, path.join(rt, "main.mjs")];
const p = spawn(process.env.RUNTIME_NODE || (fs.existsSync(path.join(rt, "bin", "node-agente.exe")) ? path.join(rt, "bin", "node-agente.exe") : process.execPath), args, { env, stdio: "inherit", cwd: rt });
p.on("exit", (c) => process.exit(c ?? 0));
