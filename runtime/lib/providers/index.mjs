// Providers das plataformas. FASE 1: SOMENTE mocks com fixtures fictícias. O modo real não existe aqui:
// pedir "real" lança erro. Ativar um provider real exige (fora do runtime) permissão válida na Central de
// Conformidade + documentação oficial lida + autorização humana, e uma nova versão deste módulo revisada.
// Nada é inventado: fixtures não trazem preço verificado, desconto comprovado, avaliação, vendas nem link de afiliada.
export const STORES = ["shopee", "mercado_livre", "tiktok_shop"];
const FIXTURES = {
  shopee: [{ ref: "fx-shp-1", title: "[FIXTURE] Item de teste Shopee A", category: "teste" }, { ref: "fx-shp-2", title: "[FIXTURE] Item de teste Shopee B", category: "teste" }],
  mercado_livre: [{ ref: "fx-ml-1", title: "[FIXTURE] Item de teste Mercado Livre A", category: "teste" }],
  tiktok_shop: [{ ref: "fx-tt-1", title: "[FIXTURE] Item de teste TikTok Shop A", category: "teste" }],
};
const strip = (f) => ({
  ref: f.ref, title: f.title, category: f.category,
  price: null, price_verified: false, original_price: null, original_proven: false, rating: null, sold: null, affiliate_url: null,
  fixture: true, source: "fixture",
});
export function createProvider(store, { mode = "mock", simulateOutage = false } = {}) {
  if (!STORES.includes(store)) throw Object.assign(new Error("plataforma desconhecida"), { code: "PLATAFORMA" });
  if (mode !== "mock") throw Object.assign(new Error("modo real DESATIVADO: exige permissão válida, documentação oficial e autorização humana"), { code: "REAL_DESATIVADO" });
  return Object.freeze({
    store, mode: "mock", real: false,
    async listOffers() {
      if (simulateOutage) return { ok: false, reason: "provedor indisponível (simulado)", items: [] }; // nunca inventa dados em falha
      return { ok: true, items: FIXTURES[store].map(strip), fixture: true };
    },
    async getProduct(ref) {
      if (simulateOutage) return { ok: false, reason: "provedor indisponível (simulado)" };
      const f = FIXTURES[store].find((x) => x.ref === ref);
      return f ? { ok: true, item: strip(f) } : { ok: false, reason: "não encontrado" };
    },
  });
}
