"use client";

// Link DIRETO para o destino oficial (sem redirecionamento intermediário). O clique é
// contado num evento separado (sendBeacon / fetch keepalive) que não atrasa nem altera a navegação.
function track(kind, id) {
  const data = JSON.stringify({ kind, id });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon("/api/click", new Blob([data], { type: "application/json" }))) return;
    fetch("/api/click", { method: "POST", headers: { "Content-Type": "application/json" }, body: data, keepalive: true }).catch(() => {});
  } catch {
    /* a contagem nunca pode atrapalhar a navegação */
  }
}

// PIXEL-EVENT (NÃO INSTALADO, ver docs/marketing/pixel-meta-preparo.md): aqui entrarão, só depois do aceite de cookies,
// o evento do botão do grupo (kind === "community") e o de clique em oferta (kind === "product", com categoria e loja).
export default function TrackedLink({ href, kind, id, className, children, pixel, ...rest }) {
  // Pixel (só existe depois do aceite de cookies, ver MetaPixel): clique é clique, nunca "conversão".
  const fire = () => { track(kind, id); try { window.fbq?.("trackCustom", kind === "community" ? "CliqueGrupo" : "CliqueOferta", pixel || {}); } catch {} };
  return (
    <a
      href={href}
      className={className}
      target="_blank"
      rel="sponsored nofollow noopener"
      onClick={fire}
      onAuxClick={(e) => e.button === 1 && fire()}
      {...rest}
    >
      {children}
    </a>
  );
}
