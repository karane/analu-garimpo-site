"use client";
import { useEffect, useState } from "react";
import { PIXEL_EVENTS } from "@/lib/pixel";

// Só existe na página quando META_PIXEL_ID e META_PIXEL_APPROVED=1 estão definidos (ver src/lib/pixel.js).
// O script da Meta só é carregado DEPOIS do "Aceitar". Sem aceite, nada da Meta é pedido pelo navegador.
const KEY = "gs-cookies";
function load(id) {
  if (window.fbq) return;
  const f = (window.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); });
  f.push = f; f.loaded = true; f.version = "2.0"; f.queue = [];
  window._fbq = f;
  const s = document.createElement("script");
  s.async = true; s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);
  f("init", id);
  f("track", "PageView");
}

export default function MetaPixel({ id }) {
  const [choice, setChoice] = useState(null); // null = ainda lendo; "ask" = perguntar
  useEffect(() => {
    const v = localStorage.getItem(KEY);
    if (v === "sim") load(id);
    setChoice(v === "sim" || v === "nao" ? v : "ask");
  }, [id]);
  const decide = (v) => { localStorage.setItem(KEY, v); if (v === "sim") load(id); setChoice(v); };
  if (choice !== "ask") return null;
  return (
    <div className="cookie" role="dialog" aria-label="Aviso de privacidade">
      <p>
        <b>Seu aviso de privacidade.</b> Uso cookies para medir se meus anúncios estão chegando às pessoas certas. Se você aceitar, a Meta
        (dona do Facebook e do Instagram) recebe o aviso de que você tocou no grupo ou em uma oferta. Nenhum nome, e-mail ou telefone é
        enviado. Se recusar, o site funciona igual. <a href="/privacidade">Saiba mais</a>
      </p>
      <div>
        <button type="button" className="btn small" onClick={() => decide("sim")}>Aceitar</button>
        <button type="button" className="btn small ghost" onClick={() => decide("nao")}>Recusar</button>
      </div>
    </div>
  );
}
export { PIXEL_EVENTS };
