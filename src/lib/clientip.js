// IP do visitante. Cabeçalhos X-Forwarded-For / X-Real-IP são falsificáveis por qualquer cliente
// quando o servidor está exposto diretamente; só são usados se TRUST_PROXY=1 (servidor atrás de proxy
// confiável que SOBRESCREVE esses cabeçalhos). Sem isso, retorna "" e os limites usam outras chaves.
export function clientIp(get) {
  if (process.env.TRUST_PROXY !== "1") return "";
  const xff = String(get("x-forwarded-for") || "");
  const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
  // o ÚLTIMO item é o que o nosso proxy confiável acrescentou; os anteriores vêm do cliente
  return (parts[parts.length - 1] || String(get("x-real-ip") || "")).slice(0, 64);
}
