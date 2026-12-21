"use client";
import { useEffect, useRef } from "react";

// Vídeo mudo em loop. Só toca quando está na tela e se a pessoa não pediu menos movimento.
export default function LoopVideo({ src, poster, label }) {
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.4 });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return (
    <video ref={ref} src={src} poster={poster} muted loop playsInline preload="metadata"
      referrerPolicy="no-referrer" aria-label={`Vídeo: ${label}`} />
  );
}
