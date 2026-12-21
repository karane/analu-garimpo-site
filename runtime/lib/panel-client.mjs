// Único canal do runtime com o painel: HTTP assinado com HMAC-SHA256. Destino fixo (PANEL_URL), nunca vindo de conteúdo.
import crypto from "node:crypto";
export const sha256hex = (b) => crypto.createHash("sha256").update(b).digest("hex");
export function canonical({ method, path, ts, nonce, idem, bodyHash }) { return [method.toUpperCase(), path, String(ts), nonce, idem || "", bodyHash].join("\n"); }
export function sign(secret, parts) { return crypto.createHmac("sha256", secret).update(canonical(parts)).digest("hex"); }
export function createPanelClient({ baseUrl, serviceId, secret, allowRemote = false, fetchImpl = fetch }) {
  const u = new URL(baseUrl);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (!local && !(allowRemote && u.protocol === "https:")) throw new Error("PANEL_URL deve ser local (ou https com ALLOW_REMOTE_PANEL=1)");
  if (!serviceId || !secret) throw new Error("credenciais do serviço ausentes");
  return {
    async call(method, path, body, { idem = "", now = Date.now } = {}) {
      const raw = body == null ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body));
      const parts = { method, path, ts: now(), nonce: crypto.randomBytes(16).toString("hex"), idem, bodyHash: sha256hex(raw) };
      const res = await fetchImpl(u.origin + path, {
        method, body: raw.length ? raw : undefined, redirect: "error", signal: AbortSignal.timeout(20000),
        headers: { "content-type": "application/json", "x-agent-id": serviceId, "x-timestamp": String(parts.ts), "x-nonce": parts.nonce, "x-idempotency-key": idem, "x-signature": sign(secret, parts) },
      });
      let json = null; try { json = await res.json(); } catch {}
      return { status: res.status, body: json };
    },
  };
}
