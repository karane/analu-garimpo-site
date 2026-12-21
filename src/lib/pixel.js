// Pixel da Meta: DESLIGADO por padrão. Só liga quando as DUAS variáveis de ambiente existirem:
//   META_PIXEL_ID=<número do Pixel, só dígitos>   e   META_PIXEL_APPROVED=1  (a titular aprovou aviso e texto de privacidade)
// Sem elas, nenhum script, banner ou conexão da Meta existe na página.
export function pixelConfig(env = process.env) {
  const id = String(env.META_PIXEL_ID || "").trim();
  if (!/^\d{8,20}$/.test(id)) return null;
  if (String(env.META_PIXEL_APPROVED || "") !== "1") return null;
  return { id };
}

// Eventos (cliques são cliques: o nome nunca fala em compra, conversão ou entrada confirmada).
export const PIXEL_EVENTS = { community: "CliqueGrupo", product: "CliqueOferta" };
