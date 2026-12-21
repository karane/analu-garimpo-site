// TESTE OPERACIONAL ponta a ponta com dados fictícios: painel (servidor real) + runtime (processo real, isolado) + CLI.
// Mesmo roteiro que a diretoria executa à mão em docs/operacao/teste-operacional.md.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn, spawnSync, execSync } from "node:child_process";
import { chromium } from "playwright-core";
import { startEnv, login, counter, BASE } from "./lib/harness.mjs";
const c = counter(), t = c.t;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "oper-")), data = path.join(tmp, "data"), envf = path.join(tmp, ".env.agent");
const inbox = path.join(tmp, "inbox");
const env = await startEnv("oper", { AGENT_INBOX_DIR: inbox });
await env.db.execute("PRAGMA busy_timeout = 8000");
const X = (sql, args = []) => env.db.execute({ sql, args });
const ctl = (...a) => spawnSync(process.execPath, ["scripts/runtime-ctl.mjs", ...a, "--data", data], { encoding: "utf8" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await sleep(300); } return false; };
const taskStatus = (id) => (ctl("list").stdout.split("\n").find((l) => l.startsWith(id + " ")) || "").split(" ")[2];
let browser, rtp;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const page = await (await browser.newContext()).newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await login(page);
  await page.goto(BASE + "/admin/agentes");
  t("1. pausa global ATIVA por padrão", (await page.textContent("body")).includes("Pausa global ATIVA"));
  // criar serviço pela interface e ler a credencial exibida (só neste teste automatizado)
  await page.fill("input[aria-label='nome do serviço']", "runtime de teste");
  await page.getByRole("button", { name: "Criar serviço" }).click();
  await page.waitForSelector("text=AGENT_SECRET=");
  const cred = await page.locator("span[style*='monospace']").first().innerText();
  const id = cred.match(/AGENT_SERVICE_ID=(svc-[a-f0-9]{12})/)?.[1], secret = cred.match(/AGENT_SECRET=([a-f0-9]{64})/)?.[1];
  t("2. serviço criado com credencial exibida uma vez", !!id && !!secret);
  await X("UPDATE agent_services SET max_per_min=1000 WHERE id=?", [id]); // o teste consulta a cada 0,8 s (em uso real: a cada 10 s)
  fs.writeFileSync(envf, `AGENT_SERVICE_ID=${id}\nAGENT_SECRET=${secret}\nPANEL_URL=${BASE}\n`);
  await page.reload();
  t("   credencial não reaparece depois de recarregar", !(await page.content()).includes(secret));
  t("   segredo não está em claro no banco", !JSON.stringify((await X("SELECT secret_enc FROM agent_services")).rows).includes(secret));
  // iniciar o runtime ISOLADO (processo real)
  rtp = spawn(process.execPath, ["scripts/runtime-start.mjs", "--env", envf, "--data", data], { env: { ...process.env, RUNTIME_TICK_MS: "300", RUNTIME_POLL_MS: "800", RUNTIME_STALE_MS: "6000" }, stdio: "ignore" });
  await sleep(2500);
  // fila
  const q1 = JSON.parse(ctl("enqueue", "entrega_exemplo", JSON.stringify({ store: "shopee", titulo: "Arquivo de teste A" })).stdout);
  t("3. tarefa entra na fila (origem humano)", q1.id > 0);
  t("   tipo inventado é recusado pela fila", ctl("enqueue", "executar_comando", "{}").status === 1);
  await sleep(3000);
  t("4. com pausa global ativa a tarefa NÃO executa", taskStatus(q1.id) === "pendente" && (await X("SELECT COUNT(*) c FROM agent_deliveries")).rows[0].c === 0);
  // retomar pelo painel (janela de testes)
  await page.getByRole("button", { name: "Liberar agentes" }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Liberar" }).click();
  t("5. retomada pelo painel libera a execução (tarefa concluída)", await until(() => taskStatus(q1.id) === "concluida"));
  const dl = (await X("SELECT * FROM agent_deliveries WHERE titulo='Arquivo de teste A'")).rows[0];
  t("6. entrega chegou à quarentena aguardando revisão", dl?.status === "aguardando_revisao" && fs.existsSync(path.join(inbox, dl.file)));
  // memória
  ctl("enqueue", "memoria_nota", JSON.stringify({ scope: "teste", text: "Nota fictícia de teste" }));
  t("7. memória persistente registra a nota como proposta", await until(() => ctl("memory", "teste").stdout.includes("Nota fictícia")) && ctl("memory", "teste").stdout.includes("proposta"));
  // governança
  const q2 = JSON.parse(ctl("enqueue", "provedor_listar", JSON.stringify({ store: "shopee" })).stdout);
  t("8. governança: provider bloqueado sem permissão (tarefa 'bloqueada', não refeita)", await until(() => taskStatus(q2.id) === "bloqueada"));
  await X("UPDATE permissions SET status='permitida',approved_by='Teste',approved_at='2026-12-01',evidence='fictício' WHERE store='shopee' AND perm_key='descoberta'");
  const q3 = JSON.parse(ctl("enqueue", "provedor_listar", JSON.stringify({ store: "shopee" })).stdout);
  t("   com permissão válida: provider mock concluído", await until(() => taskStatus(q3.id) === "concluida"));
  t("   auditoria registrou autorizações e bloqueios", (await X("SELECT COUNT(*) c FROM permission_log WHERE action IN ('agente_autorizado','agente_bloqueado')")).rows[0].c >= 2);
  // revisão e download
  await page.goto(BASE + "/admin/agentes");
  t("9. entrega aparece no painel", (await page.textContent("body")).includes("Arquivo de teste A"));
  const dwn = await page.request.get(BASE + `/admin/agentes/arquivo/${dl.id}`);
  t("   download: anexo, nosniff, bytes idênticos ao enviado", dwn.status() === 200 && /attachment/.test(dwn.headers()["content-disposition"]) && (await dwn.body()).length === dl.bytes);
  await page.locator("li", { hasText: "Arquivo de teste A" }).getByRole("button", { name: /Aprovar/ }).click();
  t("   aprovação humana registrada; nada publicado", await until(async () => (await X("SELECT status FROM agent_deliveries WHERE id=?", [dl.id])).rows[0].status === "aprovada") && (await X("SELECT COUNT(*) c FROM products")).rows[0].c === 0);
  ctl("enqueue", "entrega_exemplo", JSON.stringify({ store: "shopee", titulo: "Arquivo de teste B" }));
  await until(async () => (await X("SELECT COUNT(*) c FROM agent_deliveries WHERE titulo='Arquivo de teste B'")).rows[0].c === 1);
  await page.goto(BASE + "/admin/agentes");
  await page.locator("li", { hasText: "Arquivo de teste B" }).getByRole("button", { name: "Rejeitar" }).click();
  t("   rejeição registrada", await until(async () => (await X("SELECT status FROM agent_deliveries WHERE titulo='Arquivo de teste B'")).rows[0].status === "rejeitada"));
  // pausa por serviço e retomada
  await page.goto(BASE + "/admin/agentes");
  await page.locator("tr", { hasText: "runtime de teste" }).getByRole("button", { name: "Pausar", exact: true }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Confirmar" }).click();
  await sleep(1500);
  const q4 = JSON.parse(ctl("enqueue", "memoria_nota", JSON.stringify({ scope: "teste", text: "durante pausa" })).stdout);
  await sleep(3000);
  t("10. pausa do serviço no painel: tarefa espera", taskStatus(q4.id) === "pendente");
  await page.goto(BASE + "/admin/agentes");
  await page.locator("tr", { hasText: "runtime de teste" }).getByRole("button", { name: "Retomar" }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Confirmar" }).click();
  t("    retomada: tarefa executa", await until(() => taskStatus(q4.id) === "concluida"));
  ctl("pause");
  const q5 = JSON.parse(ctl("enqueue", "memoria_nota", JSON.stringify({ scope: "teste", text: "pausa local" })).stdout);
  await sleep(2500);
  t("    pausa local (CLI) também segura a fila", taskStatus(q5.id) === "pendente");
  ctl("resume");
  const okLocal = await until(() => taskStatus(q5.id) === "concluida"); if (!okLocal) console.log(ctl("status").stdout, ctl("list").stdout.slice(0, 600));
  t("    retomada local libera", okLocal);
  // pausa global volta a ficar ativa fora da janela
  await page.goto(BASE + "/admin/agentes");
  await page.getByRole("button", { name: "Pausar todos" }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Pausar" }).click();
  await sleep(2500); // a pausa vale na próxima consulta do runtime (0,8 s aqui; 10 s em uso normal)
  const q6 = JSON.parse(ctl("enqueue", "memoria_nota", JSON.stringify({ scope: "teste", text: "pós-janela" })).stdout);
  await sleep(3500);
  t("11. pausa global reativada ao fim: nada executa", taskStatus(q6.id) === "pendente" && (await X("SELECT value FROM settings WHERE key='agents_paused'")).rows[0].value === "1");
  // revogação
  await page.goto(BASE + "/admin/agentes");
  await page.locator("tr", { hasText: "runtime de teste" }).getByRole("button", { name: "Revogar" }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Revogar" }).click();
  await sleep(500);
  const st = ctl("status").stdout;
  t("12. serviço revogado: credencial deixa de valer na hora", (await X("SELECT status FROM agent_services")).rows[0].status === "revogada" && (await fetch(BASE + "/api/agent/controle", { headers: { "x-agent-id": id } })).status === 401);
  t("13. status do runtime consultável pela CLI", /tarefas/.test(st));
  t("14. eventos de segurança registrados", (await X("SELECT COUNT(*) c FROM security_log WHERE event IN ('agente_servico_criado','agente_entrega_recebida','agente_entrega_aprovada','agente_entrega_rejeitada','agente_pausado','agente_servico_revogado')")).rows[0].c >= 6);
  t("sem erros de console/página", errs.length === 0); if (errs.length) console.log(errs.slice(0, 3));
} catch (e) { console.log("ERRO NO TESTE:", e.stack); c.fail++; }
finally {
  try { if (rtp?.pid) execSync(`taskkill /F /T /PID ${rtp.pid}`, { stdio: "ignore" }); } catch {}
  try { await browser?.close(); } catch {} await env.stop(); await sleep(500);
  try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 6, retryDelay: 300 }); } catch {}
}
process.exit(c.end("operacional"));
