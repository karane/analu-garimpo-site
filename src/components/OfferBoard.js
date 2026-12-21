"use client";
import { useEffect, useState } from "react";
import OfferCard from "@/components/OfferCard";

const LIMIT = 8;
const slug = (s) => s.toLowerCase();

// Duas abas enxutas (destaques do dia e recentes) e filtro por categoria. Poucos cards, sem rolagem infinita.
export default function OfferBoard({ cards, categories, adLabel }) {
  // abre em "Destaques do dia" só se houver destaque aberto; senão em "Recentes" (nunca começa numa aba vazia)
  const [tab, setTab] = useState(() => (cards.some((c) => c.featured && !c.closed) ? "destaques" : "recentes"));
  const [cat, setCat] = useState("");
  useEffect(() => {
    const read = () => {
      const m = location.hash.match(/^#cat-([a-z]+)$/);
      const hit = m && categories.find((c) => slug(c) === m[1]);
      if (hit) { setCat(hit); document.getElementById("ofertas")?.scrollIntoView({ behavior: "smooth" }); }
    };
    read(); window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [categories]);

  const pool = cards.filter((c) => !cat || c.category === cat);
  const open = pool.filter((c) => !c.closed), closed = pool.filter((c) => c.closed);
  const lists = {
    destaques: open.filter((c) => c.featured).slice(0, LIMIT),
    recentes: [...open, ...closed].slice(0, LIMIT),
  };
  const list = lists[tab];
  const seals = new Set(open.filter((c) => c.featured).slice(0, 2).map((c) => c.id)); // selo escasso: no máximo 2

  return (
    <div>
      <div className="tabs" role="tablist" aria-label="Ofertas">
        {[["destaques", "Destaques do dia"], ["recentes", "Recentes"]].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      <div className="chips" aria-label="Categorias">
        {["", ...categories].map((c) => <button key={c || "todas"} type="button" aria-pressed={cat === c} className={cat === c ? "on" : ""} onClick={() => setCat(c)}>{c || "Tudo"}</button>)}
      </div>
      {list.length === 0 ? (
        <p className="empty">{tab === "destaques" ? "Hoje não tem destaque marcado aqui. Dá uma olhada nos recentes." : "Ainda não tem oferta nessa categoria. Volta já já."}</p>
      ) : (
        <div className="ogrid">{list.map((c) => <OfferCard key={c.id} c={c} adLabel={adLabel} seal={seals.has(c.id)} />)}</div>
      )}
    </div>
  );
}
