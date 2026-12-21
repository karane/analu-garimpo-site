import { STORES } from "@/lib/db";
import LoopVideo from "@/components/LoopVideo";
import TrackedLink from "@/components/TrackedLink";

const brl = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// showPrice / showImage vêm da conformidade da plataforma (padrão: desligado).
// showPrice já considera permissão da plataforma E validade da conferência (feito na página).
export default function ProductCard({ p, showPrice = false, showImage = false }) {
  const priceOk = showPrice && p.price_verified && p.price != null && !!p.price_checked_at;
  const checked = priceOk
    ? new Date(p.price_checked_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : null;
  const oldOk = priceOk && p.original_proven && p.original_price != null && p.original_price > p.price;
  const store = STORES[p.store] || p.store;
  const initial = (p.title || "?").trim().charAt(0).toUpperCase();
  const video = showImage && p.video_url && p.video_authorized;
  const photo = showImage && p.image_url && p.image_authorized;

  return (
    <TrackedLink
      className="item"
      href={p.affiliate_url}
      kind="product"
      id={Number(p.id)}
      aria-label={`${p.title}. Publicidade, link de afiliada, abre na ${store}`}
    >
      <div className="pic">
        {video ? (
          <LoopVideo src={p.video_url} poster={photo ? p.image_url : undefined} label={p.title} />
        ) : photo ? (
          <img src={p.image_url} alt={p.title} loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <div className="ph" aria-hidden="true">
            <span className="ph-initial">{initial}</span>
          </div>
        )}
        <span className="tag">{store}</span>
      </div>
      <div className="cap">
        <h3>{p.title}</h3>
        {p.description && <p className="desc">{p.description}</p>}
        {priceOk && (
          <p className="price">
            {brl(p.price)}
            {oldOk && <s>{brl(p.original_price)}</s>}
            <small className="pchk">conferido em {checked}</small>
          </p>
        )}
        <span className="ad">Publicidade · Link de afiliada</span>
        <span className="go">Ver na {store} ›</span>
      </div>
    </TrackedLink>
  );
}
