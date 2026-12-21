"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/admin/Icon";
import SubmitButton from "@/components/admin/SubmitButton";
import MediaUpload from "@/components/admin/MediaUpload";
import { saveProduct } from "@/app/admin/actions";

const Pub = () => <span className="chip pub" title="Aparece no site público (sujeito aos bloqueios de conformidade)">Público</span>;
const Int = () => <span className="chip int" title="Só aparece aqui no painel">Interno</span>;

export default function ProductForm({ p, isNew, stores, flags, categories, official, priority, error }) {
  const ref = useRef(null);
  const [dirty, setDirty] = useState(false);
  const [v, setV] = useState({
    title: p.title || "", description: p.description || "", store: p.store || "shopee",
    image: p.image_url || "", imageAuth: !!p.image_authorized, imageSrc: p.image_source || "", video: p.video_url || "", videoAuth: !!p.video_authorized, videoSrc: p.video_source || "", videoOwner: p.video_owner || "", videoLic: p.video_license || "", mediaOn: p.media_active == null ? true : !!p.media_active,
    active: isNew ? false : !!p.active, price: p.price ?? "", priceVerified: !!p.price_verified,
  });
  const read = () => {
    const d = new FormData(ref.current);
    setV({
      title: String(d.get("title") || ""), description: String(d.get("description") || ""), store: String(d.get("store") || "shopee"),
      image: String(d.get("image_url") || ""), imageAuth: !!d.get("image_authorized"), imageSrc: String(d.get("image_source") || ""), video: String(d.get("video_url") || ""), videoAuth: !!d.get("video_authorized"), videoSrc: String(d.get("video_source") || ""), videoOwner: String(d.get("video_owner") || ""), videoLic: String(d.get("video_license") || ""), mediaOn: !!d.get("media_active"),
      active: !!d.get("active"), price: String(d.get("price") || ""), priceVerified: !!d.get("price_verified"),
    });
    setDirty(true);
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    const link = (e) => {
      const a = e.target.closest?.("a[href]");
      if (!a || a.target === "_blank" || !a.getAttribute("href").startsWith("/")) return;
      if (!window.confirm("Há alterações não salvas. Sair mesmo assim?")) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", link, true);
    return () => { window.removeEventListener("beforeunload", warn); document.removeEventListener("click", link, true); };
  }, [dirty]);

  const fl = flags[v.store] || {};
  const showImg = fl.images && v.mediaOn && v.image && v.imageAuth && v.imageSrc;
  const showVid = fl.videos && v.mediaOn && v.video && v.videoAuth && v.videoSrc && v.videoOwner && v.videoLic;
  const showPrice = fl.prices && v.priceVerified && v.price !== "";
  const storeLabel = stores[v.store];
  const initial = (v.title || "?").trim().charAt(0).toUpperCase();

  return (
    <form ref={ref} action={saveProduct} onChange={read} onSubmit={() => setDirty(false)}>
      {!isNew && <input type="hidden" name="id" value={p.id} />}
      <div className="pform">
        <div>
          {error && <div className="callout bad" role="alert"><Icon name="alert" /><span>{error}</span></div>}

          <section className="card sec" id="identificacao">
            <header><div><h2>Identificação do produto</h2><p className="subt">Como o produto é reconhecido no site e na sua curadoria.</p></div></header>
            <div className="fgrid">
              <label className="fld full"><span className="t">Título <Pub /></span><input type="text" name="title" defaultValue={p.title || ""} required maxLength={200} /></label>
              <label className="fld"><span className="t">Categoria <Pub /></span>
                <select name="i_category" defaultValue={p.i_category || ""}><option value="">—</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
              <label className="fld"><span className="t">Nome do vendedor <Int /></span><input type="text" name="i_seller" maxLength={200} defaultValue={p.i_seller || ""} /></label>
              <label className="fld"><span className="t">Loja oficial <Int /></span>
                <select name="i_official" defaultValue={p.i_official || ""}><option value="">— (não informado)</option>{Object.entries(official).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            </div>
          </section>

          <section className="card sec" id="conteudo">
            <header><div><h2>Conteúdo comercial</h2><p className="subt">Texto que aparece no cartão do produto.</p></div></header>
            <div className="fgrid">
              <label className="fld full"><span className="t">Descrição curta (1–2 linhas) <Pub /></span><input type="text" name="description" defaultValue={p.description || ""} maxLength={300} /></label>
              <label className="chk full"><input type="checkbox" name="featured" defaultChecked={!!p.featured} /><span>Destaque <small style={{ color: "var(--a-mute)" }}>(aparece primeiro na seleção)</small></span></label>
            </div>
          </section>

          <section className="card sec" id="links">
            <header><div><h2>Links e plataforma</h2><p className="subt">O link de afiliada precisa estar nos domínios permitidos da plataforma.</p></div></header>
            <div className="fgrid">
              <label className="fld"><span className="t">Loja <Pub /></span>
                <select name="store" defaultValue={p.store || "shopee"}>{Object.entries(stores).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <div className="fld"><span className="t">Situação da plataforma</span>
                <div><span className={`chip ${fl.publishable ? "ok" : "warn"}`}><span className="dot" />{fl.publishable ? "Aprovada" : "Pendente"}</span> <Link href="/admin/conformidade" style={{ fontSize: ".82rem" }}>Conformidade</Link></div></div>
              <label className="fld full"><span className="t">Link de afiliada oficial <Pub /></span>
                <input type="url" name="affiliate_url" defaultValue={p.affiliate_url || ""} required />
                <small>Cole exatamente como a plataforma forneceu (https). Não é alterado nem encurtado.</small></label>
              <label className="fld full"><span className="t">URL original do anúncio <Int /></span><input type="url" name="i_orig_url" defaultValue={p.i_orig_url || ""} /><small>Só referência. Não é usada como link do site.</small></label>
            </div>
          </section>

          <section className="card sec" id="oferta">
            <header><div><h2>Detalhes da oferta</h2><p className="subt">Cupom, frete e encerramento. Só preencha o que for real.</p></div></header>
            <div className="fgrid">
              <label className="fld"><span className="t">Cupom (opcional) <Pub /></span><input type="text" name="coupon_code" maxLength={30} defaultValue={p.coupon_code || ""} placeholder="ex.: GARIMPO10" /><small>Só letras, números, _ e -.</small></label>
              <label className="chk"><input type="checkbox" name="free_shipping" defaultChecked={!!p.free_shipping} /><span>Tem frete grátis <Pub /></span></label>
              <label className="chk full"><input type="checkbox" name="closed" defaultChecked={!!p.closed_at} /><span><b>Oferta encerrada</b> <small>(continua no site em cinza, sem preço e sem botão de compra; nada é apagado)</small></span></label>
            </div>
          </section>

          <section className="card sec" id="midia">
            <header><div><h2>Imagens e mídia</h2><p className="sub">Só aparecem no site com autorização registrada, plataforma que permita mídia e a mídia ativa. Que um vídeo esteja público na internet não é autorização de reutilização.</p></div><Pub /></header>
            <label className="chk" style={{ marginBottom: 16 }}><input type="checkbox" name="media_active" defaultChecked={p.media_active == null ? true : !!p.media_active} /><span><b>Mídia ativa</b> <small style={{ color: "var(--a-mute)" }}>(desmarque para ocultar capa e vídeo deste produto sem apagar os dados)</small></span></label>
            <h3 style={{ fontSize: "1rem", marginBottom: 10 }}>Imagem de capa</h3>
            <div className="fgrid">
              <div className="fld full"><span className="t">Foto / capa</span><MediaUpload kind="image" /><input type="text" aria-label="Endereço da foto" inputMode="url" name="image_url" defaultValue={p.image_url || ""} placeholder="preenchido ao enviar, ou cole um endereço https" /><small>Aparece enquanto o vídeo carrega e quando não há vídeo autorizado.</small></div>
              <label className="chk"><input type="checkbox" name="image_authorized" defaultChecked={!!p.image_authorized} /><span>Tenho autorização para usar esta imagem</span></label>
              <label className="fld"><span className="t">Fonte/permissão da imagem</span><input type="text" name="image_source" maxLength={300} defaultValue={p.image_source || ""} /><small>Obrigatória com imagem. Não reutilize imagem de uma plataforma em outra.</small></label>
            </div>
            <hr style={{ border: 0, borderTop: "1px solid var(--a-line2)", margin: "20px 0" }} />
            <h3 style={{ fontSize: "1rem", marginBottom: 10 }}>Vídeo vertical (9:16)</h3>
            <div className="fgrid">
              <div className="fld full"><span className="t">Vídeo curto vertical (MP4, de 10 a 18 segundos)</span><MediaUpload kind="video" /><input type="hidden" name="video_poster" defaultValue={p.video_poster || ""} /><input type="text" aria-label="Endereço do vídeo" inputMode="url" name="video_url" defaultValue={p.video_url || ""} placeholder="preenchido ao enviar, ou cole um endereço https .mp4" /><small>Use só vídeo próprio, licenciado ou expressamente autorizado. Não use vídeos copiados de anúncios.</small></div>
              <label className="fld"><span className="t">Origem do vídeo</span><input type="text" name="video_source" maxLength={300} defaultValue={p.video_source || ""} placeholder="ex.: gravado por nós; banco de vídeos X" /></label>
              <label className="fld"><span className="t">Titular dos direitos</span><input type="text" name="video_owner" maxLength={200} defaultValue={p.video_owner || ""} /></label>
              <label className="chk full"><input type="checkbox" name="video_authorized" defaultChecked={!!p.video_authorized} /><span>Tenho autorização para usar este vídeo comercialmente neste site</span></label>
              <label className="fld full"><span className="t">Autorização de utilização (onde está registrada)</span><input type="text" name="video_license" maxLength={500} defaultValue={p.video_license || ""} placeholder="ex.: contrato de 10/12/2026 guardado na pasta X" /></label>
              <label className="fld"><span className="t">Condições da licença</span><input type="text" name="video_terms" maxLength={500} defaultValue={p.video_terms || ""} /></label>
              <label className="fld"><span className="t">Prazo da licença (vale até)</span><input type="date" name="video_expires" defaultValue={p.video_expires || ""} /><small>Depois dessa data o vídeo some do site automaticamente.</small></label>
            </div>
            {p.video_expires && Date.parse(p.video_expires + "T23:59:59-03:00") < Date.now() && <div className="callout warn" style={{ marginTop: 14, marginBottom: 0 }}><Icon name="alert" /><span>A licença deste vídeo venceu em {p.video_expires.split("-").reverse().join("/")}. Ele não aparece no site.</span></div>}
          </section>

          <section className="card sec" id="indicadores">
            <header><div><h2>Indicadores comerciais</h2><p className="subt">Dados de acompanhamento. Deixe vazio o que você não sabe; nada é preenchido por estimativa.</p></div><Int /></header>
            <div className="fgrid">
              <label className="fld"><span className="t">Avaliação (0 a 5)</span><input type="text" name="i_rating" inputMode="decimal" defaultValue={p.i_rating ?? ""} /></label>
              <label className="fld"><span className="t">Quantidade de avaliações</span><input type="text" name="i_rating_count" inputMode="numeric" defaultValue={p.i_rating_count ?? ""} /></label>
              <label className="fld"><span className="t">Vendas (como a loja informa)</span><input type="text" name="i_sales" maxLength={100} defaultValue={p.i_sales || ""} placeholder="ex.: mais de 1 mil" /></label>
              <label className="fld"><span className="t">Preço conferido (R$)</span><input type="text" name="i_price" inputMode="decimal" defaultValue={p.i_price ?? ""} /><small>Faixas de preço vão nas observações internas.</small></label>
              <label className="fld"><span className="t">Comissão (%)</span><input type="text" name="i_comm_pct" inputMode="decimal" defaultValue={p.i_comm_pct ?? ""} /></label>
              <label className="fld"><span className="t">Comissão estimada (R$)</span><input type="text" name="i_comm_est" inputMode="decimal" defaultValue={p.i_comm_est ?? ""} /><small>Estimativa, não é comissão recebida.</small></label>
              <label className="fld full"><span className="t">Data e horário da última conferência</span><input type="datetime-local" name="i_checked_at" defaultValue={p.i_checked_at || ""} /></label>
            </div>
            <hr style={{ border: 0, borderTop: "1px solid var(--a-line2)", margin: "20px 0" }} />
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}><b style={{ fontSize: ".92rem" }}>Preço público</b><Pub /><span className={`chip ${fl.prices ? "ok" : "warn"}`}>{fl.prices ? "plataforma permite" : "bloqueado"}</span></div>
            <p className="subt" style={{ marginBottom: 14 }}>Fica oculto no site até a plataforma ter permissão de preços e o preço estar conferido dentro da validade.</p>
            <div className="fgrid">
              <label className="fld"><span className="t">Preço</span><input type="text" name="price" inputMode="decimal" defaultValue={p.price ?? ""} /></label>
              <label className="fld"><span className="t">Preço original</span><input type="text" name="original_price" inputMode="decimal" defaultValue={p.original_price ?? ""} /></label>
              <label className="chk"><input type="checkbox" name="price_from" defaultChecked={!!p.price_from} /><span>Mostrar como &quot;a partir de&quot; <Pub /></span></label>
              <label className="fld"><span className="t">Observação do preço <Pub /></span><input type="text" name="price_note" maxLength={30} defaultValue={p.price_note || ""} placeholder="ex.: no Pix" /></label>
              <label className="chk"><input type="checkbox" name="price_verified" defaultChecked={!!p.price_verified} /><span>Preço conferido na loja</span></label>
              <label className="chk"><input type="checkbox" name="original_proven" defaultChecked={!!p.original_proven} /><span>Preço original comprovado</span></label>
              <label className="chk full"><input type="checkbox" name="price_checked_now" /><span>Conferi o preço AGORA <small style={{ color: "var(--a-mute)" }}>(carimba data e hora; expira conforme a validade da plataforma)</small></span></label>
              <p className="subt full" style={{ margin: 0 }}>Última conferência de preço: {p.checkedLabel || "nunca (o preço não aparece no site)"}. Mudar o preço apaga a conferência anterior.</p>
            </div>
          </section>

          <section className="card sec" id="curadoria">
            <header><div><h2>Curadoria interna</h2><p className="subt">Anotações para você e sua equipe.</p></div><Int /></header>
            <div className="fgrid">
              <label className="fld"><span className="t">Prioridade comercial</span>
                <select name="i_priority" defaultValue={p.i_priority || ""}><option value="">—</option>{Object.entries(priority).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <span />
              <label className="fld"><span className="t">Evidência de viralização</span><input type="text" name="i_viral" maxLength={500} defaultValue={p.i_viral || ""} /></label>
              <label className="fld"><span className="t">Fonte da evidência</span><input type="text" name="i_viral_source" maxLength={500} defaultValue={p.i_viral_source || ""} /></label>
              <label className="fld full"><span className="t">Observações internas</span><textarea name="i_notes" maxLength={1500} rows={4} defaultValue={p.i_notes || ""} /></label>
            </div>
          </section>

          <section className="card sec" id="publicacao">
            <header><div><h2>Conformidade e publicação</h2><p className="subt">A publicação depende da plataforma, não só desta caixa.</p></div></header>
            <label className="chk"><input type="checkbox" name="active" defaultChecked={isNew ? false : !!p.active} /><span>Ativo (publicar no site)</span></label>
            {!fl.publishable && (
              <div className="callout warn" style={{ marginTop: 14, marginBottom: 0 }}><Icon name="alert" /><span>{storeLabel} ainda não está aprovada em <Link href="/admin/conformidade">Conformidade</Link>. Mesmo marcado, o produto será salvo como <b>inativo</b> e não aparecerá no site.</span></div>
            )}
          </section>

          <div className="savebar">
            <span className={`st${dirty ? " dirty" : ""}`}>{dirty ? <><Icon name="alert" size={16} /> Alterações não salvas</> : <><Icon name="check" size={16} /> Tudo salvo</>}</span>
            <span style={{ display: "flex", gap: 8 }}>
              <Link className="ab" href="/admin/produtos">Cancelar</Link>
              <SubmitButton>{isNew ? "Criar produto" : "Salvar alterações"}</SubmitButton>
            </span>
          </div>
        </div>

        <aside className="stick" aria-label="Prévia e atalhos">
          <div className="card prev">
            <div className="lab"><span>Prévia do cartão público</span><span className={`chip ${v.active && fl.publishable ? "ok" : ""}`}>{v.active && fl.publishable ? "seria publicado" : "não publicado"}</span></div>
            <div className="vcard" style={{ maxWidth: 240, margin: "0 auto", flex: "none" }}>
              <div className="vmedia">
                {showVid ? <video src={v.video} poster={showImg ? v.image : undefined} muted loop playsInline autoPlay preload="metadata" /> : showImg ? <img src={v.image} alt="" referrerPolicy="no-referrer" /> : <div className="ph" aria-hidden="true"><span className="ph-initial">{initial}</span></div>}
                <span className="vbadge">Publicidade · Link de afiliada</span>
                <span className="vtag">{storeLabel}</span>
              </div>
              <div className="vbody">
                <h3>{v.title || "Título do produto"}</h3>
                {v.description && <p className="desc">{v.description}</p>}
                {showPrice && <p className="price">R$ {String(v.price)}<small className="pchk">conferido em …</small></p>}
                <span className="ad">Publicidade · Link de afiliada</span>
                <span className="go">Ver na {storeLabel} ›</span>
              </div>
            </div>
            <div className="note">
              <span><b>Identificação publicitária:</b> obrigatória em todo cartão e vídeo; não pode ser ocultada.</span>
              <span>{showVid ? "Vídeo visível no site." : showImg ? "Imagem de capa visível no site." : v.image || v.video ? `Mídia oculta: ${!v.mediaOn ? "mídia desativada" : !fl.images ? "plataforma sem permissão de mídia" : "faltam autorização, origem, titular ou registro da autorização"}.` : "Sem mídia: o cartão usa o fundo neutro."}</span>
              <span>{showPrice ? "Preço visível (se a conferência estiver dentro da validade)." : "Preço oculto no site."}</span>
            </div>
          </div>
          <nav className="card snav" aria-label="Seções do formulário">
            {[["identificacao", "Identificação"], ["conteudo", "Conteúdo comercial"], ["links", "Links e plataforma"], ["midia", "Imagens e mídia"], ["indicadores", "Indicadores comerciais"], ["curadoria", "Curadoria interna"], ["publicacao", "Conformidade e publicação"]].map(([id, l]) => <a key={id} href={`#${id}`}>{l}</a>)}
          </nav>
        </aside>
      </div>
    </form>
  );
}
