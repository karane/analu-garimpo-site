"use client";
import { useEffect, useRef, useState } from "react";
import TrackedLink from "@/components/TrackedLink";

// No máximo 3 vídeos tocando ao mesmo tempo (economia de dados e de bateria).
const live = [];
const MAX_LIVE = 3;
const slowConnection = () => {
  const c = typeof navigator !== "undefined" ? navigator.connection : null;
  return !!c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ""));
};

const Ico = ({ d }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const I = {
  play: "M7 4l13 8-13 8z",
  pause: "M8 5v14M16 5v14",
  off: "M11 5L6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6",
  on: "M11 5L6 9H3v6h3l5 4zM15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13",
  full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  exit: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
};

export default function VideoCard({ id, href, title, description, store, cover, video, price, oldPrice, checked, adLabel, closed = false, coupon = null, freeShipping = false, priceFrom = false, priceNote = null }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(coupon); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  const box = useRef(null), vid = useRef(null), userPaused = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [fs, setFs] = useState(false);
  const [canFs, setCanFs] = useState(false);
  const [auto, setAuto] = useState(false);
  const initial = (title || "?").trim().charAt(0).toUpperCase();

  useEffect(() => {
    setCanFs(!!document.fullscreenEnabled);
    // respeita "reduzir movimento" e economia de dados: nesses casos nada toca sozinho
    setAuto(!window.matchMedia("(prefers-reduced-motion: reduce)").matches && !slowConnection());
  }, []);

  const load = () => {
    const v = vid.current;
    if (v && !v.getAttribute("src")) { v.setAttribute("src", video); v.load(); }
  };

  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    v.muted = true; // sempre começa sem áudio
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting && auto) load(); }, { rootMargin: "300px" });
    const seen = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { if (auto && !userPaused.current) { load(); v.play().catch(() => {}); } }
      else v.pause();
    }, { threshold: 0.55 });
    near.observe(v); seen.observe(v);
    const onUnmute = (ev) => { if (ev.detail !== id) { v.muted = true; setMuted(true); } };
    const onFs = () => setFs(document.fullscreenElement === box.current);
    window.addEventListener("gv-unmute", onUnmute);
    document.addEventListener("fullscreenchange", onFs);
    return () => { near.disconnect(); seen.disconnect(); window.removeEventListener("gv-unmute", onUnmute); document.removeEventListener("fullscreenchange", onFs); };
  }, [auto, video, id]);

  const onPlay = () => {
    setPlaying(true);
    const v = vid.current;
    live.push(v);
    while (live.length > MAX_LIVE) live.shift().pause();
  };
  const onPause = () => { setPlaying(false); const i = live.indexOf(vid.current); if (i >= 0) live.splice(i, 1); };

  const togglePlay = () => {
    const v = vid.current;
    if (!v) return;
    if (v.paused) { userPaused.current = false; load(); v.play().catch(() => {}); }
    else { userPaused.current = true; v.pause(); }
  };
  const toggleMute = () => {
    const v = vid.current;
    v.muted = !v.muted; setMuted(v.muted);
    if (!v.muted) window.dispatchEvent(new CustomEvent("gv-unmute", { detail: id }));
  };
  // Tela cheia do CONTAINER (e não do <video>): a identificação publicitária continua visível.
  const toggleFs = () => { if (document.fullscreenElement) document.exitFullscreen(); else box.current?.requestFullscreen?.(); };

  return (
    <article className={`vcard${closed ? " closed" : ""}`}>
      <div className="vmedia" ref={box}>
        {video ? (
          <video ref={vid} poster={cover || undefined} muted loop playsInline preload="none" disablePictureInPicture
            controlsList="nodownload nofullscreen noremoteplayback" onPlay={onPlay} onPause={onPause}
            aria-label={`Vídeo do produto: ${title}`} />
        ) : cover ? (
          <img src={cover} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <div className="ph" aria-hidden="true"><span className="ph-initial">{initial}</span></div>
        )}
        {!closed && <TrackedLink className="vhit" href={href} kind="product" id={id} aria-label={`${title}. ${adLabel}. Abre na ${store}`} />}
        <span className="vbadge" role="note">{adLabel}</span>
        <span className="vtag">{store}</span>
        {video && (
          <div className="vctl">
            <button type="button" onClick={togglePlay} aria-label={playing ? "Pausar vídeo" : "Reproduzir vídeo"}><Ico d={playing ? I.pause : I.play} /></button>
            <button type="button" onClick={toggleMute} aria-label={muted ? "Ativar som" : "Desativar som"} aria-pressed={!muted}><Ico d={muted ? I.off : I.on} /></button>
            {canFs && <button type="button" onClick={toggleFs} aria-label={fs ? "Sair da tela cheia" : "Tela cheia"}><Ico d={fs ? I.exit : I.full} /></button>}
          </div>
        )}
        {video && !closed && <TrackedLink className="vfscta" href={href} kind="product" id={id}>Ver na {store} ›</TrackedLink>}
      </div>
      {closed ? (
        <div className="vbody">
          <h3>{title}</h3>
          <p className="price soft">Oferta encerrada</p>
          <span className="ad">{adLabel}</span>
        </div>
      ) : (
      <TrackedLink className="vbody" href={href} kind="product" id={id} aria-label={`${title}. ${adLabel}, abre na ${store}`}>
        <h3>{title}</h3>
        {description && <p className="desc">{description}</p>}
        {price ? (
          <p className="price">{priceFrom && "a partir de "}{price}{priceNote && ` ${priceNote}`}{oldPrice && <s>{oldPrice}</s>}<small className="pchk">conferido em {checked}</small></p>
        ) : (
          <p className="price soft">Ver o preço de hoje</p>
        )}
        <span className="ad">{adLabel}</span>
        <span className="go">Ver na {store} ›</span>
      </TrackedLink>
      )}
      {(coupon || freeShipping) && (
        <div className="voffer">
          {freeShipping && <span className="vship">Frete grátis</span>}
          {coupon && <button type="button" className="vcoupon" onClick={copy} aria-label={`Copiar o cupom ${coupon}`}>{copied ? "Copiado" : `Cupom ${coupon}`}</button>}
        </div>
      )}
    </article>
  );
}
