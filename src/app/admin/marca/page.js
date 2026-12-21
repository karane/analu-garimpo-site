import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { listItems, itemHistory, brandDnaStatus } from "@/lib/brand";
import { BRAND_KINDS, RULE_LEVELS, STATUSES, OFFICIAL_KINDS, REQUIRED_FOR_CREATIVES } from "@/lib/brand-defs";
import Icon from "@/components/admin/Icon";
import ConfirmButton from "@/components/admin/ConfirmButton";
import { criarItem, editarItem, aprovarItem, arquivarItem } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Brand DNA · Painel Garimpo" };
const lvChip = { obrigatoria: "ok", preferencia: "pub", hipotese: "warn" };

export default async function Marca({ searchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const [items, st] = await Promise.all([listItems(), brandDnaStatus()]);
  const hist = Object.fromEntries(await Promise.all(items.map(async (i) => [i.id, await itemHistory(i.id)])));
  return (
    <>
      <div className="adm-head"><div><h1>Brand DNA</h1><p>Identidade e inteligência criativa da Garimpo Society. Nada é pré-cadastrado: só vale o que uma pessoa cadastrou, confirmou e aprovou.</p></div></div>
      {sp.erro && <div className="callout warn" role="alert"><Icon name="alert" /><span>{sp.erro}</span></div>}
      {sp.ok && <div className="callout" role="status"><span>Salvo.</span></div>}
      <div className={`callout ${st.ready ? "" : "warn"}`}><Icon name={st.ready ? "check" : "alert"} /><span>
        {st.ready ? "Brand DNA completo: agentes podem produzir criativos." : <>Criativos <b>bloqueados</b>: falta aprovar como regra obrigatória — {st.missingLabels.join(", ")}.</>}
        <br /><span className="subt">Pesquisas autorizadas e tarefas administrativas não dependem do Brand DNA. Hipóteses e rascunhos nunca viram regra sozinhos; agentes só propõem.</span></span></div>

      <section className="card pad" style={{ marginBottom: 16 }}>
        <h2>Novo item</h2>
        <form action={criarItem} className="fgrid">
          <label>Tipo<select name="kind" required>{Object.entries(BRAND_KINDS).map(([k, v]) => <option key={k} value={k}>{v}{REQUIRED_FOR_CREATIVES.includes(k) ? " (exigido p/ criativos)" : ""}</option>)}</select></label>
          <label>Título<input name="title" required maxLength={200} /></label>
          <label>Nível<select name="rule_level">{Object.entries(RULE_LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Orientação / conteúdo<textarea name="body" rows={3} maxLength={8000} /></label>
          <label>Link (https)<input name="url" type="url" /></label>
          <label>Fonte da confirmação (obrigatória p/ itens oficiais)<input name="source" maxLength={500} placeholder="ex.: manual da marca, data, quem confirmou" /></label>
          <label>Arquivo (PNG, JPG, WebP ou PDF, até 5 MB)<input name="arquivo" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" /></label>
          <fieldset className="fld full" style={{ border: "1px dashed #c9b8a3", padding: 10 }}><legend className="subt">Para paleta e tipografia (necessário para o Creative Studio; só valores confirmados)</legend>
            <label>Cor de fundo<input name="c_fundo" placeholder="#RRGGBB" pattern="#[0-9a-fA-F]{6}" /></label><label>Cor do texto<input name="c_texto" placeholder="#RRGGBB" pattern="#[0-9a-fA-F]{6}" /></label><label>Cor de destaque<input name="c_destaque" placeholder="#RRGGBB" pattern="#[0-9a-fA-F]{6}" /></label><label>Cor de apoio (opcional)<input name="c_apoio" placeholder="#RRGGBB" pattern="#[0-9a-fA-F]{6}" /></label>
            <label>Fonte do título (nome instalado)<input name="f_titulo" maxLength={60} /></label><label>Fonte do corpo<input name="f_corpo" maxLength={60} /></label></fieldset>
          <button className="ab" type="submit">Salvar como rascunho</button>
        </form>
        <p className="subt">Itens oficiais ({OFFICIAL_KINDS.map((k) => BRAND_KINDS[k]).join(", ")}) só são aprovados com fonte confirmada. Entra como rascunho; a aprovação é separada.</p>
      </section>

      <section className="card pad">
        <h2>Biblioteca ({items.length})</h2>
        {items.length === 0 ? <div className="emp">Nenhum item cadastrado. Cadastre a paleta, a tipografia e os logotipos oficiais para liberar a produção de criativos.</div> : (
          <ul className="list">{items.map((i) => (
            <li key={i.id} style={{ display: "block" }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <b>{i.title}</b><span className="subt">{BRAND_KINDS[i.kind]} · v{i.version}</span>
                <span className={`chip ${lvChip[i.rule_level]}`}>{RULE_LEVELS[i.rule_level]}</span>
                <span className={`chip ${i.status === "aprovado" ? "ok" : i.status === "arquivado" ? "bad" : "warn"}`}>{STATUSES[i.status]}</span>
              </div>
              {i.body && <p className="subt" style={{ whiteSpace: "pre-wrap" }}>{i.body}</p>}
              <p className="subt">
                {i.url && <>Link: <a href={i.url} target="_blank" rel="noopener noreferrer">{i.url}</a> · </>}
                {i.asset_file && <><a href={`/admin/marca/arquivo/${i.id}`} target="_blank" rel="noopener noreferrer">Ver arquivo</a> · </>}
                {i.source ? <>Fonte: {i.source}</> : "Sem fonte"} · Criado por {i.created_by}{i.approved_by && <> · Aprovado por {i.approved_by}</>}
              </p>
              {i.status !== "arquivado" && (
                <details><summary className="subt">Editar / aprovar / histórico</summary>
                  <form action={editarItem.bind(null, i.id)} className="fgrid">
                    <label>Título<input name="title" defaultValue={i.title} maxLength={200} /></label>
                    <label>Conteúdo<textarea name="body" rows={3} defaultValue={i.body || ""} /></label>
                    <label>Link<input name="url" type="url" defaultValue={i.url || ""} /></label>
                    <label>Fonte<input name="source" defaultValue={i.source || ""} /></label>
                    {(i.kind === "paleta" || i.kind === "tipografia") && <>{i.kind === "paleta" && ["fundo", "texto", "destaque", "apoio"].map((k) => <label key={k}>Cor {k}<input name={"c_" + k} defaultValue={(i.meta ? JSON.parse(i.meta).colors?.[k] : "") || ""} placeholder="#RRGGBB" /></label>)}{i.kind === "tipografia" && ["titulo", "corpo"].map((k) => <label key={k}>Fonte {k}<input name={"f_" + k} defaultValue={(i.meta ? JSON.parse(i.meta)[k] : "") || ""} /></label>)}</>}
                    <label>Novo arquivo<input name="arquivo" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" /></label>
                    <button className="ab" type="submit">Salvar nova versão (volta a rascunho)</button>
                  </form>
                  {i.status === "rascunho" && (
                    <form action={aprovarItem.bind(null, i.id)} className="fgrid">
                      <label>Aprovar como<select name="rule_level" defaultValue={i.rule_level}>{Object.entries(RULE_LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                      <button className="ab" type="submit">Aprovar (pede senha recente)</button>
                    </form>)}
                  <form><ConfirmButton formAction={arquivarItem.bind(null, i.id)} title="Arquivar item?" message="O item deixa de valer; o histórico permanece." confirmLabel="Arquivar">Arquivar</ConfirmButton></form>
                  <ul className="subt">{hist[i.id].map((h) => <li key={h.id}>v{h.version} · {h.at} · {h.actor} · {h.action}</li>)}</ul>
                </details>)}
            </li>))}</ul>)}
      </section>
    </>
  );
}
