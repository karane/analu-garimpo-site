// Canal runtime↔painel (HMAC, replay, expiração, idempotência, limites, revogação, rotação, revalidação) + runtime real contra o servidor.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto";
import { chromium } from "playwright-core";
import { startEnv, login, counter, BASE } from "./lib/harness.mjs";
import { encryptSecret, sign, sha256hex } from "../src/lib/agent-crypto.js";
import { createRuntime } from "../runtime/main.mjs";
import { createPanelClient, sign as rtSign } from "../runtime/lib/panel-client.mjs";
const c = counter(), t = c.t;
const AUTH = "segredo-de-teste-apenas-local-0123456789abcdef";
const inbox = fs.mkdtempSync(path.join(os.tmpdir(), "inbox-")), assets = fs.mkdtempSync(path.join(os.tmpdir(), "bassets-"));
const env = await startEnv("agentapi", { AGENT_INBOX_DIR: inbox, BRAND_ASSET_DIR: assets });
const X = (sql, args = []) => env.db.execute({ sql, args });
const mkSvc = async (id, secret, extra = "") => { await X("INSERT INTO agent_services (id,name,secret_enc) VALUES (?,?,?)", [id, "teste " + id, encryptSecret(secret, AUTH)]); if (extra) await X(extra, [id]); };
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), crypto.randomBytes(30)]);
const DECL = { usaIA: false, usaImagem: false, usaVideo: false, usaPreco: false, usaDesconto: false, usaAvaliacoes: false };
const entregaBody = (o = {}, buf = png) => ({ meta: { store: "shopee", op: "exportar", titulo: "Arquivo", tipo: "teste_infra", declared: DECL, ...o }, file_base64: buf.toString("base64"), sha256: sha256hex(buf) });
async function call(id, secret, method, p, body, o = {}) {
  const raw = body == null ? Buffer.alloc(0) : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  const h = { ts: o.ts ?? Date.now(), nonce: o.nonce ?? crypto.randomBytes(16).toString("hex"), idem: o.idem ?? "" };
  const parts = { method, path: p, ts: h.ts, nonce: h.nonce, idem: h.idem, bodyHash: sha256hex(raw) };
  const headers = { "content-type": "application/json", "x-agent-id": id, "x-timestamp": String(h.ts), "x-nonce": h.nonce, "x-idempotency-key": h.idem, "x-signature": o.sig ?? sign(secret, parts) };
  const r = await fetch(BASE + p, { method, body: raw.length ? raw : undefined, headers });
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, body: j, h };
}
const S1 = "svc-aaaaaaaaaaaa", K1 = crypto.randomBytes(32).toString("hex");
let browser;
try {
  await fetch(BASE + "/");
  await mkSvc(S1, K1);
  t("assinatura do runtime == assinatura do painel (mesmo algoritmo)", rtSign(K1, { method: "POST", path: "/a", ts: 5, nonce: "n", idem: "i", bodyHash: "h" }) === sign(K1, { method: "POST", path: "/a", ts: 5, nonce: "n", idem: "i", bodyHash: "h" }));
  // --- autenticação
  t("sem credenciais: 401", (await fetch(BASE + "/api/agent/controle")).status === 401);
  t("id desconhecido: 401", (await call("svc-bbbbbbbbbbbb", K1, "GET", "/api/agent/controle")).status === 401);
  t("assinatura errada: 401", (await call(S1, K1, "GET", "/api/agent/controle", null, { sig: "0".repeat(64) })).status === 401);
  t("segredo errado: 401", (await call(S1, "outro", "GET", "/api/agent/controle")).status === 401);
  t("requisição expirada (10 min atrás): 401", (await call(S1, K1, "GET", "/api/agent/controle", null, { ts: Date.now() - 10 * 60000 })).status === 401);
  t("requisição do futuro: 401", (await call(S1, K1, "GET", "/api/agent/controle", null, { ts: Date.now() + 10 * 60000 })).status === 401);
  const ok1 = await call(S1, K1, "GET", "/api/agent/controle");
  t("pedido válido: 200 e PAUSADO por padrão", ok1.status === 200 && ok1.body.paused === true);
  const rep = await fetch(BASE + "/api/agent/controle", { headers: { "x-agent-id": S1, "x-timestamp": String(ok1.h.ts), "x-nonce": ok1.h.nonce, "x-idempotency-key": "", "x-signature": sign(K1, { method: "GET", path: "/api/agent/controle", ts: ok1.h.ts, nonce: ok1.h.nonce, idem: "", bodyHash: sha256hex(Buffer.alloc(0)) }) } });
  t("replay (mesmo nonce): 401", rep.status === 401);
  const p2 = await call(S1, K1, "POST", "/api/agent/entrega", entregaBody(), { idem: "k0" });
  t("entrega com agentes pausados: 423", p2.status === 423);
  await X("INSERT INTO settings(key,value) VALUES('agents_paused','0') ON CONFLICT(key) DO UPDATE SET value='0'");
  t("controle libera após retomar no painel", (await call(S1, K1, "GET", "/api/agent/controle")).body.paused === false);
  // --- validações da entrega
  t("sem Idempotency-Key: 400", (await call(S1, K1, "POST", "/api/agent/entrega", entregaBody())).status === 400);
  t("HTML disfarçado de PNG: 415", (await call(S1, K1, "POST", "/api/agent/entrega", entregaBody({}, Buffer.from("<script>alert(1)</script>")), { idem: "k1" })).status === 415);
  t("SVG recusado: 415", (await call(S1, K1, "POST", "/api/agent/entrega", entregaBody({}, Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")), { idem: "k2" })).status === 415);
  const badHash = entregaBody(); badHash.sha256 = "0".repeat(64);
  t("hash declarado diferente: 400", (await call(S1, K1, "POST", "/api/agent/entrega", badHash, { idem: "k3" })).status === 400);
  t("base64 inválido: 400", (await call(S1, K1, "POST", "/api/agent/entrega", { ...entregaBody(), file_base64: "%%%%" }, { idem: "k4" })).status === 400);
  t("declaração de usos incompleta: 400", (await call(S1, K1, "POST", "/api/agent/entrega", entregaBody({ declared: { usaIA: false } }), { idem: "k5" })).status === 400);
  t("operação diferente de 'exportar': 400 (nada de publicar)", (await call(S1, K1, "POST", "/api/agent/entrega", entregaBody({ op: "publicar" }), { idem: "k6" })).status === 400);
  t("plataforma amazon: 400", (await call(S1, K1, "POST", "/api/agent/entrega", entregaBody({ store: "amazon" }), { idem: "k7" })).status === 400);
  const big = Buffer.concat([png, Buffer.alloc(6 * 1024 * 1024)]);
  t("arquivo > 5 MB: 413", (await call(S1, K1, "POST", "/api/agent/entrega", entregaBody({}, big), { idem: "k8" })).status === 413);
  t("corpo > 8 MB: 413", (await call(S1, K1, "POST", "/api/agent/entrega", entregaBody({}, Buffer.alloc(9 * 1024 * 1024, 1)), { idem: "k9" })).status === 413);
  // --- sucesso + idempotência
  const e1 = await call(S1, K1, "POST", "/api/agent/entrega", entregaBody(), { idem: "ok-1" });
  t("entrega válida: 201 e aguarda revisão humana", e1.status === 201 && e1.body.status === "aguardando_revisao");
  const row = (await X("SELECT * FROM agent_deliveries WHERE id=?", [e1.body.id])).rows[0];
  t("arquivo em quarentena com nome do hash, na pasta privada", fs.existsSync(path.join(inbox, row.file)) && /^[a-f0-9]{64}\.png$/.test(row.file));
  t("pasta de quarentena não é servida pelo site", (await fetch(BASE + "/agent-inbox/" + row.file)).status === 404 && (await fetch(BASE + "/" + row.file)).status === 404);
  const e1b = await call(S1, K1, "POST", "/api/agent/entrega", entregaBody(), { idem: "ok-1" });
  t("mesma chave + mesmo conteúdo: devolve o original (replay lógico)", e1b.status === 200 && e1b.body.id === e1.body.id && e1b.body.replay);
  t("mesma chave + conteúdo diferente: 409", (await call(S1, K1, "POST", "/api/agent/entrega", entregaBody({ titulo: "Outro" }), { idem: "ok-1" })).status === 409);
  t("sem duplicar registro nem arquivo", (await X("SELECT COUNT(*) c FROM agent_deliveries WHERE idem='ok-1'")).rows[0].c === 1);
  // --- revalidação de conformidade no recebimento
  const imgBody = (o = {}) => entregaBody({ tipo: "criativo", declared: { ...DECL, usaImagem: true }, ...o });
  const r403 = await call(S1, K1, "POST", "/api/agent/entrega", imgBody(), { idem: "c-1" });
  t("criativo com imagem sem permissão 'imagens': 403 e registrado como recusado", r403.status === 403 && (await X("SELECT status FROM agent_deliveries WHERE idem='c-1'")).rows[0].status === "recusada" && (await X("SELECT COUNT(*) c FROM agent_deliveries WHERE idem='c-1' AND file IS NOT NULL")).rows[0].c === 0);
  await X("UPDATE permissions SET status='permitida',approved_by='T',approved_at='2026-12-01',evidence='fict' WHERE store='shopee' AND perm_key='imagens'");
  const r403b = await call(S1, K1, "POST", "/api/agent/entrega", imgBody(), { idem: "c-2" });
  t("com permissão mas SEM Brand DNA: 403", r403b.status === 403 && /Brand DNA/.test(r403b.body.reason));
  for (const [k, lv] of [["paleta", "obrigatoria"], ["tipografia", "obrigatoria"], ["logotipo", "obrigatoria"]]) await X("INSERT INTO brand_items (kind,title,body,source,rule_level,status,created_by,approved_by,approved_at) VALUES (?,?,?,?,?,'aprovado','t','T',datetime('now'))", [k, k + " fict", "x", "fict", lv]);
  const r201 = await call(S1, K1, "POST", "/api/agent/entrega", imgBody(), { idem: "c-3" });
  t("permissão + Brand DNA: 201", r201.status === 201);
  await X("UPDATE permissions SET status='proibida' WHERE store='shopee' AND perm_key='imagens'");
  t("permissão revogada depois: nova entrega recusada (revalidação)", (await call(S1, K1, "POST", "/api/agent/entrega", imgBody(), { idem: "c-4" })).status === 403);
  // --- permissão: apenas declarações permitidas; aprovadoPor do agente é ignorado
  await X("UPDATE permissions SET status='permitida_condicoes',conditions='x',conditions_json=?,approved_by='T',approved_at='2026-12-01',evidence='f' WHERE store='shopee' AND perm_key='imagens'", [JSON.stringify([{ id: "a", type: "exige_aprovacao_humana", params: {} }])]);
  const pm = await call(S1, K1, "POST", "/api/agent/permissao", { tool: "t", store: "shopee", op: "gerar", opts: { usaImagem: true, aprovadoPor: "Luiza" } });
  t("agente não consegue declarar 'aprovadoPor' para satisfazer condição humana", pm.status === 200 && pm.body.allowed === false);
  t("permissão com operação 'publicar': negada", (await call(S1, K1, "POST", "/api/agent/permissao", { tool: "t", store: "shopee", op: "publicar", opts: {} })).body.allowed === false);
  // --- cotas e limites
  await mkSvc("svc-cccccccccccc", "k2", "UPDATE agent_services SET max_total_bytes=100 WHERE id=?");
  t("cota de armazenamento: 507", (await call("svc-cccccccccccc", "k2", "POST", "/api/agent/entrega", entregaBody({}, Buffer.concat([png, Buffer.alloc(200)])), { idem: "q1" })).status === 507);
  await mkSvc("svc-dddddddddddd", "k3", "UPDATE agent_services SET max_per_min=3 WHERE id=?");
  const codes = []; for (let i = 0; i < 6; i++) codes.push((await call("svc-dddddddddddd", "k3", "GET", "/api/agent/controle")).status);
  t("limite de requisições por minuto: 429", codes.includes(429) && codes[0] === 200);
  const fl = []; for (let i = 0; i < 12; i++) fl.push((await call(S1, "errado", "GET", "/api/agent/controle")).status);
  t("força bruta de assinatura vira 429", fl.includes(429));
  // --- rotação e revogação (valem na hora). S1 está sob freio de força bruta por 1 min: use serviços novos
  await mkSvc("svc-eeeeeeeeeeee", "ke");
  t("antes da rotação funciona", (await call("svc-eeeeeeeeeeee", "ke", "GET", "/api/agent/controle")).status === 200);
  await X("UPDATE agent_services SET secret_enc=?, key_version=2 WHERE id='svc-eeeeeeeeeeee'", [encryptSecret("ke2", AUTH)]);
  t("rotação: credencial antiga deixa de valer", (await call("svc-eeeeeeeeeeee", "ke", "GET", "/api/agent/controle")).status === 401);
  t("rotação: nova credencial vale", (await call("svc-eeeeeeeeeeee", "ke2", "GET", "/api/agent/controle")).status === 200);
  await X("UPDATE agent_services SET status='revogada' WHERE id='svc-eeeeeeeeeeee'");
  t("revogação vale imediatamente", (await call("svc-eeeeeeeeeeee", "ke2", "GET", "/api/agent/controle")).status === 401);
  t("falhas e entregas ficam na auditoria", (await X("SELECT COUNT(*) c FROM security_log WHERE event IN ('agente_auth_falhou','agente_replay','agente_entrega_recebida','agente_entrega_recusada')")).rows[0].c >= 8);
  t("segredo do serviço não está em claro no banco", !(await X("SELECT secret_enc FROM agent_services")).rows.some((r) => r.secret_enc.includes(K1)));
  t("logs não contêm segredos", !JSON.stringify((await X("SELECT detail FROM security_log")).rows).includes(K1));
  // --- RUNTIME REAL contra o servidor (fila → ferramenta → painel → entrega)
  await mkSvc("svc-ffffffffffff", "kf");
  const panel = createPanelClient({ baseUrl: BASE, serviceId: "svc-ffffffffffff", secret: "kf" });
  const rt = createRuntime({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), "rtint-")), panel });
  await rt.pollControl();
  rt.queue.enqueue({ type: "entrega_exemplo", origin: "humano", payload: { store: "shopee", titulo: "Teste do runtime" } });
  const ra = await rt.tick();
  const dl = (await X("SELECT * FROM agent_deliveries WHERE titulo='Teste do runtime'")).rows[0];
  t("runtime real entrega arquivo ao painel (quarentena, aguardando revisão)", ra.status === "concluida" && ra.out.status === 201 && dl?.status === "aguardando_revisao" && dl.service_id === "svc-ffffffffffff");
  rt.queue.enqueue({ type: "provedor_listar", origin: "humano", payload: { store: "shopee" } });
  const rb = await rt.tick();
  t("runtime: provider mock bloqueado pela Central (permissão 'descoberta' não concedida)", rb.status === "bloqueada" && /Central de Conformidade/.test(rb.error));
  await X("UPDATE permissions SET status='permitida',approved_by='T',approved_at='2026-12-01',evidence='fict' WHERE store='shopee' AND perm_key='descoberta'");
  rt.queue.enqueue({ type: "provedor_listar", origin: "humano", payload: { store: "shopee" }, idem: "again" });
  const rc = await rt.tick();
  t("runtime: com permissão válida, lista fixtures (nenhum dado real)", rc.status === "concluida" && rc.out.fixture === true && rc.out.items.every((i) => i.affiliate_url === null && i.price === null));
  await X("INSERT INTO settings(key,value) VALUES('agents_paused','1') ON CONFLICT(key) DO UPDATE SET value='1'");
  await rt.pollControl();
  rt.queue.enqueue({ type: "memoria_nota", origin: "humano", payload: { text: "x" }, idem: "m1" });
  t("pausa global no painel para o runtime na próxima consulta", (await rt.tick()).ran === false);
  await X("INSERT INTO settings(key,value) VALUES('agents_paused','0') ON CONFLICT(key) DO UPDATE SET value='0'");
  // --- painel no navegador
  browser = await chromium.launch({ channel: "chrome" });
  const page = await (await browser.newContext()).newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  t("sem login: /admin/agentes redireciona", (await fetch(BASE + "/admin/agentes", { redirect: "manual" })).status >= 300);
  t("sem login: arquivo da quarentena não é entregue", (await fetch(BASE + `/admin/agentes/arquivo/${dl.id}`, { redirect: "manual" })).status >= 300);
  await login(page);
  await page.goto(BASE + "/admin/agentes");
  t("painel lista a entrega aguardando revisão", (await page.textContent("body")).includes("Teste do runtime"));
  const dwn = await page.request.get(BASE + `/admin/agentes/arquivo/${dl.id}`);
  t("admin baixa arquivo como anexo, sandbox e nosniff", dwn.status() === 200 && /attachment/.test(dwn.headers()["content-disposition"]) && dwn.headers()["x-content-type-options"] === "nosniff");
  await page.locator("li", { hasText: "Teste do runtime" }).getByRole("button", { name: /Aprovar/ }).click();
  for (let i = 0; i < 40; i++) { if ((await X("SELECT status FROM agent_deliveries WHERE id=?", [dl.id])).rows[0].status === "aprovada") break; await new Promise((r) => setTimeout(r, 250)); }
  const ap = (await X("SELECT * FROM agent_deliveries WHERE id=?", [dl.id])).rows[0];
  t("aprovação humana registrada (quem/quando) e nada foi publicado", ap.status === "aprovada" && ap.reviewed_by && ap.reviewed_at && (await X("SELECT COUNT(*) c FROM products")).rows[0].c === 0);
  const mob = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  await login(mob); await mob.goto(BASE + "/admin/agentes");
  t("celular: sem rolagem horizontal da página", (await mob.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 1);
  t("sem erros de console/página", errs.length === 0); if (errs.length) console.log(errs.slice(0, 3));
} catch (e) { console.log("ERRO NO TESTE:", e.stack); c.fail++; }
finally { try { await browser?.close(); } catch {} await env.stop(); for (const d of [inbox, assets]) try { fs.rmSync(d, { recursive: true, force: true }); } catch {} }
process.exit(c.end("agentapi"));
