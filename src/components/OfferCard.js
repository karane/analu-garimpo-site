"use client";
import { useState } from "react";
import TrackedLink from "@/components/TrackedLink";

// Cartão de oferta: foto, loja, há quanto tempo foi publicada, título, frete/cupom, preço com a data da conferência.
// Oferta encerrada fica em cinza, sem preço, cupom nem botão de compra. A identificação de publicidade é sempre visível.
export default function OfferCard({ c, adLabel, seal }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(c.coupon); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  const initial = (c.title || "?").trim().charAt(0).toUpperCase();
  const pixel = { category: c.category || "sem categoria", store: c.store };
  const pic = (
    <>
      {c.cover ? <img src={c.cover} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <div className="ph" aria-hidden="true"><span className="ph-initial">{initial}</span></div>}
      <span className="vbadge" role="note">{adLabel}</span>
      {seal && !c.closed && <span className="oc-seal">Achado da Analu</span>}
    </>
  );
  return (
    <article className={`oc${c.closed ? " closed" : ""}`}>
      {c.closed ? <div className="oc-pic">{pic}</div> : (
        <TrackedLink className="oc-pic" href={c.href} kind="product" id={c.id} pixel={pixel} aria-label={`${c.title}. ${adLabel}. Abre na ${c.store}`}>{pic}</TrackedLink>
      )}
      <div className="oc-body">
        <p className="oc-meta"><b>{c.store}</b> · {c.ago}</p>
        <h3>{c.title}</h3>
        {c.freeShipping && <span className="vship">Frete grátis</span>}
        {c.closed ? <p className="oc-price soft">Oferta encerrada</p>
          : c.price ? <p className="oc-price">{c.priceFrom && <span className="pfrom">a partir de </span>}{c.price}{c.priceNote && <span className="pnote"> {c.priceNote}</span>}{c.oldPrice && <s>{c.oldPrice}</s>}<small className="pchk">preço conferido em {c.checked}</small></p>
          : <p className="oc-price soft">Ver o preço de hoje</p>}
        {c.coupon && <button type="button" className="vcoupon" onClick={copy} aria-label={`Copiar o cupom ${c.coupon}`}>{copied ? "Copiado" : `Cupom ${c.coupon}`}</button>}
        {!c.closed && <TrackedLink className="btn oc-cta" href={c.href} kind="product" id={c.id} pixel={pixel} aria-label={`Ver a oferta de ${c.title}. ${adLabel}`}>Ver a oferta</TrackedLink>}
      </div>
    </article>
  );
}
