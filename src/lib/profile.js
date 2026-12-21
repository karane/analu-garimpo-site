// Perfil pessoal exibido no site (Analu). Os ÚNICOS destinos públicos são o Instagram e o grupo do WhatsApp
// (decisão da titular, 17/12/2026): nenhum outro perfil ou rede entra aqui.
export const DEFAULT_INTRO =
  "Criadora do Garimpo Society. No meu grupo de achados no WhatsApp eu mando o link das promoções boas que encontro. " +
  "No Instagram tem oferta nos stories e no feed, além de dicas de achados.";

export const DEFAULT_INSTAGRAM = "anapetriz";

// Aceita "@nome", "nome" ou o link do perfil; devolve só o nome ("" se inválido).
export function instagramHandle(value) {
  const v = String(value || "").trim().replace(/^(https:\/\/)?(www\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "").replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v : "";
}

export function instagramLink(settings = {}) {
  const handle = instagramHandle(settings.profile_instagram) || DEFAULT_INSTAGRAM;
  return { handle, url: `https://www.instagram.com/${handle}/` };
}
