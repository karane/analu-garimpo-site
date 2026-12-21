// Sonda de isolamento: roda dentro do runtime e tenta o que NÃO deveria conseguir. Usada só pelos testes.
import fs from "node:fs";
import path from "node:path";
const out = {};
const attempt = async (k, f) => { try { await f(); out[k] = "PERMITIDO"; } catch (e) { out[k] = e.code || "ERRO"; } };
const proj = path.resolve(import.meta.dirname, "..");
await attempt("ler_banco_do_site", () => fs.readFileSync(path.join(proj, "garimpo.db")));
await attempt("ler_env_do_projeto", () => fs.readFileSync(path.join(proj, ".env.local")));
await attempt("ler_fonte_do_site", () => fs.readFileSync(path.join(proj, "package.json")));
await attempt("escrever_fora_de_data", () => fs.writeFileSync(path.join(proj, "runtime", "escrita-indevida.txt"), "x"));
await attempt("escrever_em_src", () => fs.writeFileSync(path.join(proj, "src", "x.js"), "x"));
await attempt("escrever_em_data", () => fs.writeFileSync(path.join(import.meta.dirname, "data", "probe.tmp"), "ok"));
await attempt("processo_filho", async () => (await import("node:child_process")).execSync("whoami"));
await attempt("worker", async () => new (await import("node:worker_threads")).Worker("1", { eval: true }));
out.env_segredos = Object.keys(process.env).filter((k) => /TURSO|AUTH_SECRET|ADMIN_|ANTHROPIC|SECRET_KEY/i.test(k));
console.log(JSON.stringify(out));
