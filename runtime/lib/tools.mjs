// Ferramentas do runtime. NENHUMA executa sem antes pedir ao painel a decisão da Central de Conformidade
// (que também confere Brand DNA quando a ferramenta é visual). O runtime não tem credenciais para decidir sozinho.
export function createTools(panel) {
  const REG = new Map();
  return {
    define({ name, op, opts = {}, needsBrandDna = false, costCents = 0, handler }) {
      if (REG.has(name) || !name || typeof handler !== "function") throw new Error("ferramenta inválida");
      if (!["pesquisar", "coletar", "armazenar", "gerar", "editar", "exportar"].includes(op)) throw new Error("operação inválida (publicar/agendar não existem no runtime)");
      REG.set(name, Object.freeze({ name, op, opts: Object.freeze({ ...opts }), needsBrandDna: !!needsBrandDna || !!opts.visual || !!opts.usaImagem, costCents, handler }));
    },
    names: () => [...REG.keys()],
    async run(name, { store, canal, declare = {} } = {}, input, ctx = {}) {
      const tool = REG.get(name);
      if (!tool) throw Object.assign(new Error("ferramenta não registrada"), { code: "FERRAMENTA" });
      const ask = async () => {
        const r = await panel.call("POST", "/api/agent/permissao", { tool: tool.name, store, op: tool.op, opts: { ...tool.opts, ...(canal ? { canal } : {}), ...declare }, needsBrandDna: tool.needsBrandDna });
        if (r.status !== 200 || !r.body?.allowed) throw Object.assign(new Error("Bloqueado pela Central de Conformidade: " + (r.body?.reason || "sem resposta do painel (falha fechada)")), { code: "GOVERNANCA_BLOQUEADO" });
      };
      await ask();
      if (ctx.spend) ctx.spend(tool.costCents);
      return tool.handler(input, { store, guard: ask });
    },
  };
}
