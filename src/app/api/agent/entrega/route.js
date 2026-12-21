import { authenticateAgent, globalPaused, sha256hex } from "@/lib/agent-auth";
import { checkOperation } from "@/lib/governance";
import { requireBrandDna } from "@/lib/brand";
import { sniffAsset } from "@/lib/brand-defs";
import { STORE_KEYS } from "@/lib/perm-defs";
import { query, run } from "@/lib/db";
import { logSecurity } from "@/lib/security";
import { storeInbox } from "@/lib/agent-inbox";
export const dynamic = "force-dynamic";
const MAX_BODY = 8 * 1024 * 1024;
const TIPOS = ["criativo", "story_pack", "relatorio", "teste_infra"];
const FLAGS = ["usaIA", "usaImagem", "usaVideo", "usaPreco", "usaDesconto", "usaAvaliacoes"];
const CHANNELS = ["site", "instagram", "whatsapp", "telegram"];
const J = (b, status) => Response.json(b, { status });

// Recebe arquivo de um agente. Resultado SEMPRE em quarentena privada, aguardando revisão humana; nada é executado, publicado ou enviado.
export async function POST(req) {
  const cl = Number(req.headers.get("content-length") || 0);
  if (cl > MAX_BODY) return J({ error: "corpo_grande" }, 413);
  const raw = Buffer.from(await req.arrayBuffer());
  if (raw.length > MAX_BODY) return J({ error: "corpo_grande" }, 413);
  const a = await authenticateAgent(req, raw);
  if (!a.ok) return J({ error: a.code }, a.status);
  const svc = a.service;
  if ((await globalPaused()) || svc.paused) return J({ error: "pausado" }, 423);
  if (!a.idem) return J({ error: "idempotency_key_obrigatoria" }, 400);
  const reqHash = sha256hex(raw);
  // idempotência: mesma chave + mesmo conteúdo = devolve o resultado original; conteúdo diferente = conflito
  const [prev] = await query("SELECT id,status,request_hash FROM agent_deliveries WHERE service_id=? AND idem=?", [svc.id, a.idem]);
  if (prev) return prev.request_hash === reqHash ? J({ id: prev.id, status: prev.status, replay: true }, 200) : J({ error: "idempotency_conflito" }, 409);

  let b; try { b = JSON.parse(raw.toString("utf8")); } catch { return J({ error: "json_invalido" }, 400); }
  const m = b?.meta || {};
  if (!STORE_KEYS.includes(m.store) || m.op !== "exportar" || !TIPOS.includes(m.tipo) || typeof m.titulo !== "string" || !m.titulo.trim() || m.titulo.length > 200) return J({ error: "meta_invalida" }, 400);
  if (!m.declared || !FLAGS.every((k) => typeof m.declared[k] === "boolean")) return J({ error: "declaracao_incompleta", detail: "declare todos os usos (IA, imagem, vídeo, preço, desconto, avaliações)" }, 400);
  if (m.canal != null && !CHANNELS.includes(m.canal)) return J({ error: "canal_invalido" }, 400);
  if (typeof b.file_base64 !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(b.file_base64) || b.file_base64.length % 4 !== 0) return J({ error: "arquivo_invalido" }, 400);
  const buf = Buffer.from(b.file_base64, "base64");
  if (buf.length > svc.max_file_bytes) return J({ error: "arquivo_grande" }, 413);
  if (b.sha256 !== sha256hex(buf)) return J({ error: "hash_diferente" }, 400);
  const snf = sniffAsset(buf);
  if (!snf.ok) { await logSecurity("agente_entrega_recusada", svc.id, "tipo/conteúdo: " + snf.reason); return J({ error: "formato_nao_permitido", detail: snf.reason }, 415); }
  const [{ total }] = await query("SELECT COALESCE(SUM(bytes),0) total FROM agent_deliveries WHERE service_id=? AND status IN ('aguardando_revisao','aprovada')", [svc.id]);
  if (Number(total) + buf.length > svc.max_total_bytes) return J({ error: "cota_de_armazenamento" }, 507);

  const insert = (status, reason, file) => run("INSERT INTO agent_deliveries (service_id,idem,request_hash,store,tipo,titulo,declared,mime,bytes,sha256,file,status,reason) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [svc.id, a.idem, reqHash, m.store, m.tipo, m.titulo.trim(), JSON.stringify(m.declared), snf.mime, buf.length, b.sha256, file, status, reason]);
  // REVALIDAÇÃO no recebimento: o que valia quando a tarefa começou pode ter mudado
  let d = await checkOperation(m.store, "exportar", { ...m.declared, ...(m.canal ? { canal: m.canal } : {}) });
  let reason = d.reason;
  if (d.allowed && (m.tipo === "criativo" || m.tipo === "story_pack" || m.declared.usaImagem)) { try { await requireBrandDna(); } catch (e) { d = { allowed: false }; reason = e.message; } }
  if (!d.allowed) {
    const r = await insert("recusada", reason.slice(0, 400), null);
    await logSecurity("agente_entrega_recusada", svc.id, `conformidade: ${reason.slice(0, 200)}`);
    return J({ id: Number(r.lastInsertRowid), status: "recusada", reason }, 403);
  }
  const file = storeInbox(buf, b.sha256, snf.mime === "application/pdf" ? "pdf" : snf.mime === "image/png" ? "png" : snf.mime === "image/webp" ? "webp" : "jpg");
  const r = await insert("aguardando_revisao", null, file);
  await logSecurity("agente_entrega_recebida", svc.id, `entrega ${Number(r.lastInsertRowid)} ${m.tipo} ${buf.length}B`);
  return J({ id: Number(r.lastInsertRowid), status: "aguardando_revisao" }, 201);
}
