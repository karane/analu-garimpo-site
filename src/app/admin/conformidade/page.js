import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { STORES } from "@/lib/db";
import { getPlatforms, GROUPS_LOCKED, canPublish, parseLinkDomains } from "@/lib/platforms";
import { platformRequirements } from "@/lib/admin-data";
import ConformidadeTabs from "@/components/admin/ConformidadeTabs";
import { PERM_KEYS } from "@/lib/perm-defs";
import Icon from "@/components/admin/Icon";
import SubmitButton from "@/components/admin/SubmitButton";
import Toast from "@/components/admin/Toast";
import { savePlatform } from "../actions";
import { AD_LABEL } from "@/lib/texts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Conformidade · Painel Garimpo" };

export default async function Conformidade({ searchParams }) {
  await requireAdmin();
  const { ok, erro, loja } = await searchParams;
  const platforms = await getPlatforms();
  const name = STORES[loja];

  return (
    <>
      <Toast message={ok ? "Conformidade salva." : ""} />
      <div className="adm-head"><div><h1>Central de conformidade</h1>
        <p>Nada é publicado, nem exibe foto ou preço, sem autorização registrada aqui. <b>Campo vazio não é autorização.</b> Se não souber: &quot;Não sei, preciso do termo oficial&quot;.</p></div></div>
      <ConformidadeTabs active="/admin/conformidade" />
      {erro === "incompleto" && <div className="callout bad" role="alert"><Icon name="alert" /><span>{name}: para marcar como &quot;aprovado&quot; é preciso URL do documento oficial, data da verificação, protocolo/comprovação, mídia aprovada e pelo menos um domínio permitido. Ficou como pendente.</span></div>}
      {erro === "doc" && <div className="callout bad" role="alert"><Icon name="alert" /><span>{name}: a URL do documento precisa começar com https://.</span></div>}
      {erro === "dominios" && <div className="callout bad" role="alert"><Icon name="alert" /><span>{name}: domínios inválidos. Use só o nome do domínio (ex.: dominio.com.br), separados por vírgula: sem https://, sem caminho, sem porta, sem curinga (*), sem IP e sem caracteres especiais. Nada foi salvo.</span></div>}

      <section className="card pad" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div><h2>Regras permanentes de identificação publicitária</h2><p className="subt">Valem para todas as plataformas e para todo produto novo, automaticamente. Não há opção no painel para desligar.</p></div>
          <span className="chip ok"><span className="dot" />Sempre ativas</span>
        </div>
        <ul className="chkl" style={{ gridTemplateColumns: "1fr" }}>
          <li className="yes"><Icon name="check" size={15} />Todo cartão de produto exibe &quot;{AD_LABEL}&quot;, com ou sem preço, foto ou vídeo.</li>
          <li className="yes"><Icon name="check" size={15} />Todo vídeo exibe a mesma identificação, fixa durante toda a reprodução, inclusive em tela cheia (a tela cheia é do cartão, não só do vídeo).</li>
          <li className="yes"><Icon name="check" size={15} />A identificação tem contraste alto, fica sobre a mídia e não depende do aviso do rodapé. O aviso geral de afiliadas continua abaixo da vitrine e no rodapé.</li>
          <li className="yes"><Icon name="check" size={15} />Termo em português (&quot;Publicidade&quot;), como orienta a Shopee; evitamos termos em inglês como #ad.</li>
        </ul>
        <p className="subt" style={{ marginTop: 12 }}>Fonte informada pela administradora e lida em 10/12/2026: <a href="https://help.shopee.com.br/portal/10/article/196794" target="_blank" rel="noopener noreferrer">Identificação de Conteúdo Publicitário: Guia CONAR 2026 para Influenciadores e Afiliados (Central de Ajuda Shopee)</a>. A página pede o termo &quot;Publicidade&quot; bem visível, próximo ao anúncio e com contraste, sem esconder no fim do texto; em vídeo, no início ou no momento da publicidade. Nosso desenho mantém o rótulo o tempo todo. A página não informa data de atualização e remete ao guia completo no site do CONAR, que ainda não foi lido.</p>
      </section>

      <div className="pgrid">
        {Object.keys(STORES).map((s) => {
          const p = platforms[s] || {};
          const locked = GROUPS_LOCKED.includes(s);
          const list = platformRequirements(p);
          const permOk = PERM_KEYS.filter((k) => p.perm?.[k]?.allowed).length;
          const done = list.filter((c) => c.ok).length;
          const approved = canPublish(p);
          const domains = parseLinkDomains(p.link_domains) || [];
          return (
            <section key={s} className="card pcard" id={s}>
              <div className="top">
                <h2>{STORES[s]} <span className={`chip ${approved ? "ok" : p.status === "restrito" ? "bad" : "warn"}`}><span className="dot" />{approved ? "Aprovada" : p.status === "restrito" ? "Restrita" : "Pendente"}</span></h2>
                <span className="subt">{done} de {list.length} requisitos · {permOk} de {PERM_KEYS.length} permissões válidas</span>
              </div>
              <div className="prog" aria-hidden="true"><i style={{ width: `${(done / list.length) * 100}%` }} /></div>
              <ul className="chkl" aria-label={`Requisitos de ${STORES[s]}`}>
                {list.map((c) => <li key={c.k} className={c.ok ? "yes" : "no"}><Icon name={c.ok ? "check" : "x"} size={15} />{c.label}</li>)}
              </ul>
              {!approved && <div className="callout warn" style={{ margin: "14px 0 0" }}><Icon name="alert" /><span><b>O que falta para liberar ({list.filter((c) => !c.ok).length}):</b> {list.filter((c) => !c.ok).map((c) => c.label.toLowerCase()).join("; ")}.</span></div>}
              <div className="perms">
                <span className={`chip ${p.images_allowed ? "ok" : ""}`}>Imagens: {p.images_allowed ? "permitidas" : "bloqueadas"}</span>
                <span className={`chip ${p.prices_allowed ? "ok" : ""}`}>Preços: {p.prices_allowed ? "permitidos" : "bloqueados"}</span>
                <span className={`chip ${p.groups_allowed && !locked ? "ok" : ""}`}>Grupos: {p.groups_allowed && !locked ? "permitidos" : "bloqueados"}</span>
                <span className="chip">Validade do preço: {p.price_ttl_hours || 168} h</span>
                {domains.map((d) => <span className="chip" key={d}>{d}</span>)}
              </div>
              {p.doc_url && <p className="subt" style={{ marginTop: 12 }}>Documento informado: <a href={p.doc_url} target="_blank" rel="noopener noreferrer">{p.doc_url}</a></p>}
              {p.notes && <p className="subt" style={{ marginTop: 8, whiteSpace: "pre-line" }}><b>Observações e restrições:</b> {p.notes}</p>}
              {locked && <p className="subt" style={{ marginTop: 8 }}>{locked && "Mercado Livre: divulgação em grupos bloqueada até confirmarmos os termos da conta (não é regra confirmada)."}</p>}

              <details open={erro && loja === s ? true : undefined}>
                <summary><Icon name="edit" size={16} /> Editar ficha de {STORES[s]}</summary>
                <form action={savePlatform}>
                  <input type="hidden" name="store" value={s} />
                  <div className="fgrid">
                    <label className="fld"><span className="t">Status de conformidade</span>
                      <select name="status" defaultValue={p.status || "pendente"}>
                        <option value="pendente">Pendente (nada publicado)</option><option value="aprovado">Aprovado (com comprovação)</option><option value="restrito">Restrito</option>
                      </select></label>
                    <label className="fld"><span className="t">Domínio cadastrado no programa</span><input type="text" name="domain" defaultValue={p.domain || ""} /></label>
                    <label className="fld"><span className="t">Data da verificação</span><input type="text" name="verified_at" placeholder="AAAA-MM-DD" defaultValue={p.verified_at || ""} /></label>
                    <label className="fld"><span className="t">URL do documento oficial (https)</span><input type="url" name="doc_url" defaultValue={p.doc_url || ""} /></label>
                    <label className="fld full"><span className="t">Protocolo ou comprovação da autorização</span><input type="text" name="proof" maxLength={500} defaultValue={p.proof || ""} /></label>
                    <label className="fld full"><span className="t">Domínios permitidos para os links (obrigatório para aprovar)</span>
                      <input type="text" name="link_domains" placeholder="ex.: dominio-oficial.com.br" defaultValue={p.link_domains || ""} /><small>Separados por vírgula; só o domínio, conforme o programa.</small></label>
                    <label className="chk"><input type="checkbox" name="media_approved" defaultChecked={!!p.media_approved} /><span>Mídia (este site) aprovada pelo programa</span></label>
                    <label className="chk"><input type="checkbox" name="images_allowed" defaultChecked={!!p.images_allowed} /><span>Permissão de uso de imagens</span></label>
                    <label className="chk"><input type="checkbox" name="groups_allowed" defaultChecked={!!p.groups_allowed && !locked} disabled={locked} /><span>Permissão de divulgação em grupos {locked && "(BLOQUEADO até confirmarmos os termos)"}</span></label>
                    <label className="chk"><input type="checkbox" name="prices_allowed" defaultChecked={!!p.prices_allowed} /><span>Permissão de exibição de preços</span></label>
                    <label className="fld"><span className="t">Validade do preço conferido (horas, 1 a 168)</span><input type="number" name="price_ttl_hours" min="1" max="168" defaultValue={p.price_ttl_hours || 168} /></label>
                    <label className="fld full"><span className="t">Observações e restrições</span><textarea name="notes" rows={4} maxLength={1500} defaultValue={p.notes || ""} /></label>
                  </div>
                  <div style={{ marginTop: 16 }}><SubmitButton>Salvar {STORES[s]}</SubmitButton></div>
                </form>
              </details>
            </section>
          );
        })}
      </div>
    </>
  );
}
