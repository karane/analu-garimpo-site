// Adaptador do Ollama (modelo LOCAL: nada sai do computador). Só aceita endereço de loopback. Desligado por padrão.
export function createOllamaAdapter({ env = {}, fetchImpl = fetch } = {}) {
  const base = new URL(env.OLLAMA_URL || "http://127.0.0.1:11434");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(base.hostname)) throw Object.assign(new Error("Ollama só é aceito em endereço local"), { code: "MODELO_REMOTO" });
  const model = env.OLLAMA_MODEL;
  if (!model || !/^[a-z0-9._:-]{1,80}$/i.test(model)) throw Object.assign(new Error("defina OLLAMA_MODEL (nome de modelo válido)"), { code: "MODELO_NAO_DEFINIDO" });
  return Object.freeze({
    id: "ollama:" + model, kind: "local", local: true, costCentsPerCall: 0,
    async generate({ system, user, maxTokens, signal }) {
      const res = await fetchImpl(base.origin + "/api/chat", {
        method: "POST", redirect: "error", signal: signal || AbortSignal.timeout(120000), headers: { "content-type": "application/json" },
        body: JSON.stringify({ model, stream: false, think: false, options: { num_predict: maxTokens, temperature: 0.4 }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
      });
      if (!res.ok) throw new Error("Ollama respondeu " + res.status);
      const j = await res.json();
      return { text: String(j?.message?.content ?? ""), usage: { inputTokens: j.prompt_eval_count ?? 0, outputTokens: j.eval_count ?? 0 } };
    },
  });
}
