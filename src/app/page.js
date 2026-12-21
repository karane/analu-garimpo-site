import { query, STORES } from "@/lib/db";
import { getPlatforms, canPublish, canShowPrice, canShowDiscount, priceFresh, validAffiliateUrl } from "@/lib/platforms";
import { AD_LABEL } from "@/lib/texts";
import { mediaFor } from "@/lib/media";
import VideoCard from "@/components/VideoCard";
import OfferBoard from "@/components/OfferBoard";
import TrackedLink from "@/components/TrackedLink";
import ViewBeacon from "@/components/ViewBeacon";
import { DEFAULT_INTRO, instagramLink } from "@/lib/profile";
import { CATEGORIES } from "@/lib/internal";
import { INSTA_ICON } from "@/lib/icons";
import { existsSync } from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

function InstaIcon({ size = 16 }) {
  const { rx, circleR, dotCx, dotCy, dotR } = INSTA_ICON;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx={rx} />
      <circle cx="12" cy="12" r={circleR} />
      <circle cx={dotCx} cy={dotCy} r={dotR} fill="currentColor" stroke="none" />
    </svg>
  );
}

// "há 3 dias": a partir de created_at (UTC do banco).
function ago(createdAt, now = Date.now()) {
  const t = Date.parse(String(createdAt || "").replace(" ", "T") + "Z");
  if (!Number.isFinite(t)) return "publicado recentemente";
  const h = Math.max(0, Math.floor((now - t) / 3600e3)), d = Math.floor(h / 24);
  if (h < 1) return "publicado agora há pouco";
  if (h < 24) return `publicado há ${h} ${h === 1 ? "hora" : "horas"}`;
  if (d < 14) return `publicado há ${d} ${d === 1 ? "dia" : "dias"}`;
  const w = Math.floor(d / 7);
  return w < 9 ? `publicado há ${w} semanas` : "publicado há mais de 2 meses";
}

// Data da conferência. Conferência registrada só com o dia (00:00 de Brasília) mostra só a data, sem inventar horário.
function checkedLabel(iso) {
  const d = new Date(iso), o = { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" };
  const hm = d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false });
  return hm === "00:00" || hm === "24:00" ? d.toLocaleDateString("pt-BR", o) : d.toLocaleString("pt-BR", { ...o, hour: "2-digit", minute: "2-digit" });
}

export default async function Home() {
  const dev = process.env.NODE_ENV !== "production";
  const platforms = await getPlatforms();

  // Só aparecem produtos de plataformas APROVADAS (com mídia autorizada).
  // Itens de demonstração (is_demo) só existem e só aparecem em desenvolvimento.
  const rows = await query(
    `SELECT p.* FROM products p JOIN platforms pl ON pl.store = p.store
     WHERE p.active = 1 AND ((pl.status = 'aprovado' AND pl.media_approved = 1) OR (p.is_demo = 1 AND ? = 1))
     ORDER BY p.featured DESC, p.id DESC`,
    [dev ? 1 : 0]
  );
  // Defesa extra: o domínio do link precisa continuar dentro dos domínios cadastrados da plataforma
  // (itens de demonstração em desenvolvimento ficam de fora desta checagem).
  const products = rows.filter(
    (p) => (dev && p.is_demo) || (canPublish(platforms[p.store]) && validAffiliateUrl(p.affiliate_url, platforms[p.store]?.link_domains))
  );
  const [group] = await query("SELECT * FROM communities WHERE slug = 'grupo' AND active = 1 AND url IS NOT NULL AND url <> ''");
  const settings = Object.fromEntries((await query("SELECT key, value FROM settings")).map((r) => [r.key, r.value]));
  const insta = instagramLink(settings);
  const photo = existsSync(path.join(process.cwd(), "public", "analu.jpg"));

  // Cartões (dados já filtrados pelas regras de conformidade).
  const brl = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const cards = products.map((p) => {
    const plat = platforms[p.store];
    const media = mediaFor(p, plat);
    const priceOk = canShowPrice(p.store, plat) && priceFresh(p, plat);
    const oldOk = priceOk && canShowDiscount(p.store, plat) && p.original_proven && p.original_price != null && p.original_price > p.price;
    const closed = !!p.closed_at;
    const info = !closed && canShowPrice(p.store, plat);
    return {
      id: Number(p.id), href: p.affiliate_url, title: p.title, description: p.description || "", store: STORES[p.store] || p.store,
      category: CATEGORIES.includes(p.i_category) ? p.i_category : "", cover: media.image || media.poster, video: media.video,
      featured: !!p.featured, closed, ago: ago(p.published_at || p.created_at),
      priceFrom: !!p.price_from, priceNote: p.price_note || null,
      price: priceOk && !closed ? brl(p.price) : null, oldPrice: oldOk && !closed ? brl(p.original_price) : null,
      coupon: info && p.coupon_code ? p.coupon_code : null, freeShipping: info && !!p.free_shipping,
      checked: priceOk ? checkedLabel(p.price_checked_at) : null,
    };
  });
  const videoCards = cards.filter((c) => c.video && !c.closed);

  // Em produção o botão só aparece com o link do grupo configurado. Em desenvolvimento aparece sempre (aponta ao painel).
  const Join = ({ className = "", children = "Entrar no grupo do WhatsApp" }) =>
    group ? (
      <TrackedLink className={`btn ${className}`} href={group.url} kind="community" id="grupo" pixel={{ local: "site" }} rel="nofollow noopener">{children}</TrackedLink>
    ) : dev ? (
      <a className={`btn ${className}`} href="/admin/grupos">{children}</a>
    ) : null;
  const showJoin = !!group || dev;

  return (
    <>
      <ViewBeacon ids={products.map((p) => Number(p.id))} />
      <header className="nav" id="top">
        <div className="nav-in">
          <a className="brand" href="#top">Analu <em>Garimpo Society</em></a>
          <Join className="small nav-join">Entrar no grupo</Join>
          <nav className="cats" aria-label="Categorias">
            {CATEGORIES.map((c) => <a key={c} href={`#cat-${c.toLowerCase()}`}>{c}</a>)}
          </nav>
        </div>
      </header>

      <main>
        <section className="hero me">
          <div className="avatar rise">{photo ? <img src="/analu.jpg" alt="Analu" /> : <span aria-hidden="true">A</span>}</div>
          <h1 className="rise d1">Oi amiga, eu sou a <em>Analu.</em></h1>
          <p className="lead rise d2">
            Eu garimpo casa, beleza e skincare pra ninguém pagar caro. Sou afiliada: eu não vendo nada, só mostro o que tá valendo a pena.
          </p>
          <div className="socials rise d3">
            <Join className="big">Entrar no grupo gratuito</Join>
            <a className="btn ghost insta-link" href={insta.url} target="_blank" rel="noopener"><InstaIcon /> Me segue no Instagram</a>
          </div>
          <p className="fine">Grupo só de ofertas, sem bate-papo e sem corrente.</p>
          {settings.profile_intro && settings.profile_intro !== DEFAULT_INTRO && <p className="fine">{settings.profile_intro}</p>}
        </section>

        <section className="stores" aria-label="Onde eu garimpo">
          <p className="kicker">Onde eu garimpo</p>
          <ul>{["Shopee", "TikTok Shop", "Mercado Livre", "SHEIN"].map((s) => <li key={s}>{s}</li>)}</ul>
        </section>

        {videoCards.length > 0 && (
          <section className="vids" id="videos">
            <p className="kicker">Olha isso</p>
            <h2>Meus <em>vídeos</em></h2>
            <div className="vrow">{videoCards.map((c) => <VideoCard key={c.id} {...c} adLabel={AD_LABEL} />)}</div>
          </section>
        )}

        <section className="shelf" id="ofertas">
          <p className="kicker">Garimpei</p>
          <h2>Mais <em>achados</em></h2>
          <p className="adhint">Os links são meus: eu ganho comissão se você comprar, sem pagar nada a mais por isso.</p>
          {cards.length === 0 ? (
            <p className="empty">Em breve, os primeiros achados por aqui.</p>
          ) : (
            <OfferBoard cards={cards.map(({ video, ...c }) => c)} categories={CATEGORIES} adLabel={AD_LABEL} />
          )}
          <p className="adnotice" role="note">
            <strong>Publicidade.</strong> Eu ganho comissão quando você compra pelo meu link, e você não paga nada a mais por isso. A compra
            acontece direto na plataforma indicada em cada item.
          </p>
        </section>

        <section className="criterio" id="como-escolho">
          <p className="kicker">Meu critério</p>
          <h2>Como eu <em>escolho</em></h2>
          <p>Eu só mostro o que eu garimpei de verdade, com preço conferido e a data do lado. Produto esgotado, loja estranha ou preço bom demais pra ser verdade não entra. Eu ganho comissão pelo link e você não paga nada a mais por isso.</p>
        </section>

        {showJoin && (
          <section className="panel">
            <h2>Vem pro meu grupo<br />de achados.</h2>
            <p>As ofertas que eu garimpo chegam no seu WhatsApp. Só ofertas, sem bate-papo e sem corrente.</p>
            <Join className="light big">Entrar no grupo gratuito</Join>
          </section>
        )}
      </main>

      <footer className="foot">
        <span className="brand">Analu <em>Garimpo Society</em></span>
        <p>Oi, eu sou a Analu. Eu garimpo casa, beleza e skincare e mostro aqui o que encontrei, com o preço e a data em que conferi.</p>
        <p><a className="foot-insta" href={insta.url} target="_blank" rel="noopener"><InstaIcon size={14} /> @{insta.handle}</a></p>
        <p>
          <strong>Aviso de afiliada:</strong> eu ganho comissão quando você compra pelo meu link, você não paga nada a mais por isso, e preço e
          estoque são da loja e podem mudar.
        </p>
        <p>
          O Garimpo Society é uma curadoria independente. Não é loja e não representa, nem é parceiro oficial ou endossado por nenhuma das
          plataformas citadas.
        </p>
        <p><a href="/privacidade">Privacidade e links de afiliados</a></p>
      </footer>
    </>
  );
}
