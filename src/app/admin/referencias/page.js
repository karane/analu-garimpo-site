import { requireAdmin } from "@/lib/auth";
import { listReferences, pendingLearnings, permanentLearnings } from "@/lib/brand";
import { NICHES, FORMATS } from "@/lib/brand-meta";
import { RULE_LEVELS } from "@/lib/brand-defs";
import Icon from "@/components/admin/Icon";
import { criarReferencia, criarAprendizado, aprovarAprendizado } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Referências · Painel Garimpo" };

export default async function Referencias({ searchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const [refs, pend, perm] = await Promise.all([listReferences({ niche: sp.nicho, format: sp.formato }), pendingLearnings(), permanentLearnings()]);
  return (
    <>
      <div className="adm-head"><div><h1>Referências e aprendizados</h1><p>Parte do Brand DNA (não é outra biblioteca). Sem coleta automática: você cadastra links e informa o que foi analisado e como a análise foi autorizada.</p></div></div>
      {sp.erro && <div className="callout warn" role="alert"><Icon name="alert" /><span>{sp.erro}</span></div>}
      {sp.ok && <div className="callout" role="status"><span>Salvo.</span></div>}
      <section className="card pad" style={{ marginBottom: 16 }}>
        <h2>Nova referência</h2>
        <form action={criarReferencia} className="fgrid">
          <label>Título<input name="title" required maxLength={200} /></label>
          <label>Origem<select name="kind"><option value="ref_instagram">Nosso Instagram</option><option value="ref_externa">Referência externa</option></select></label>
          <label>Link (https)<input name="url" type="url" /></label>
          <label>Nicho<select name="niche"><option value="">—</option>{NICHES.map((n) => <option key={n}>{n}</option>)}</select></label>
          <label>Formato<select name="format"><option value="">—</option>{FORMATS.map((n) => <option key={n}>{n}</option>)}</select></label>
          <label><input type="checkbox" name="analysis_authorized" /> A análise desta referência está autorizada</label>
          <label>Como foi autorizada (obrigatório se analisar)<input name="authorization_note" maxLength={300} placeholder="ex.: post do nosso perfil; link enviado manualmente; API oficial" /></label>
          <label>Gancho<input name="hook" maxLength={300} /></label>
          <label>Composição<input name="composition" maxLength={300} /></label>
          <label>Estratégia<input name="strategy" maxLength={500} /></label>
          <label>Métrica verificada (nome)<input name="m_name" maxLength={60} placeholder="ex.: salvamentos" /></label>
          <label>Valor<input name="m_value" maxLength={60} /></label>
          <label>Fonte da métrica<input name="m_source" maxLength={200} placeholder="ex.: Insights do perfil" /></label>
          <label>Verificada em<input name="m_date" type="date" /></label>
          <button className="ab" type="submit">Salvar referência (rascunho)</button>
        </form>
        <p className="subt">Métricas só valem com fonte e data. Não cole números sem origem. Nada é copiado de plataformas automaticamente.</p>
      </section>
      <section className="card pad" style={{ marginBottom: 16 }}>
        <h2>Biblioteca ({refs.length})</h2>
        <form method="get" className="fgrid"><label>Nicho<select name="nicho" defaultValue={sp.nicho || ""}><option value="">todos</option>{NICHES.map((n) => <option key={n}>{n}</option>)}</select></label><label>Formato<select name="formato" defaultValue={sp.formato || ""}><option value="">todos</option>{FORMATS.map((n) => <option key={n}>{n}</option>)}</select></label><button className="ab" type="submit">Filtrar</button></form>
        {refs.length === 0 ? <div className="emp">Nenhuma referência cadastrada.</div> : <ul className="list">{refs.map((r) => (
          <li key={r.id} style={{ display: "block" }}><b>{r.title}</b> <span className="subt">#{r.id} · {r.meta.niche || "sem nicho"} · {r.meta.format || "sem formato"} · v{r.version}</span>
            {r.url && <> · <a href={r.url} target="_blank" rel="noopener noreferrer">link</a></>}
            {r.meta.analysis_authorized ? <p className="subt">Análise autorizada ({r.meta.authorization_note}). Gancho: {r.meta.hook || "—"} · Composição: {r.meta.composition || "—"} · Estratégia: {r.meta.strategy || "—"}</p> : <p className="subt">Sem análise registrada.</p>}
            {r.meta.metrics?.map((m) => <p key={m.name} className="subt">Métrica verificada: {m.name} = {m.value} ({m.source}, {m.verified_at})</p>)}</li>))}</ul>}
      </section>
      <section className="card pad">
        <h2>Aprendizados</h2>
        <p className="subt">Agentes só <b>propõem</b>. Um aprendizado só vale como regra permanente depois de aprovado por uma pessoa como &quot;obrigatória&quot; ou &quot;preferência&quot;. &quot;Hipótese&quot; continua sendo teste.</p>
        <form action={criarAprendizado} className="fgrid">
          <label>Aprendizado<input name="title" required maxLength={200} /></label><label>Evidência / detalhe<input name="body" maxLength={1000} /></label>
          <label>Âmbito<select name="scope"><option>gancho</option><option>composicao</option><option>estrategia</option><option>formato</option><option>tom</option></select></label>
          <label>Referências (números separados por vírgula)<input name="refs" placeholder={refs.slice(0, 2).map((r) => r.id).join(",")} /></label>
          <button className="ab" type="submit">Propor aprendizado</button>
        </form>
        <h3>Aguardando decisão ({pend.length})</h3>
        {pend.length === 0 ? <div className="emp">Nada pendente.</div> : <ul className="list">{pend.map((l) => (
          <li key={l.id} style={{ display: "block" }}><b>{l.title}</b> <span className="subt">por {l.created_by} · {l.meta.scope || "—"} · refs {l.meta.refs?.join(",") || "—"}</span><p className="subt">{l.body}</p>
            <form className="fgrid"><select name="level" aria-label="decisão">{["hipotese", "preferencia", "obrigatoria"].map((k) => <option key={k} value={k}>{RULE_LEVELS[k]}</option>)}</select><button className="ab" formAction={aprovarAprendizado.bind(null, l.id)}>Aprovar como… (pede senha recente)</button></form></li>))}</ul>}
        <h3>Permanentes ({perm.length})</h3>
        {perm.length === 0 ? <div className="emp">Nenhum aprendizado permanente.</div> : <ul className="list">{perm.map((l) => <li key={l.id}><span><b>{l.title}</b> <span className="subt">{RULE_LEVELS[l.rule_level]} · aprovado por {l.approved_by}</span></span></li>)}</ul>}
      </section>
    </>
  );
}
