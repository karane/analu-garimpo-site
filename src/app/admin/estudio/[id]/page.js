import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { liveCompliance, suggestSlot, KINDS } from "@/lib/studio";
import { LAYOUTS, HOOK_STYLES } from "@/lib/studio-templates";
import Icon from "@/components/admin/Icon";
import ConfirmButton from "@/components/admin/ConfirmButton";
import Copiar from "../Copiar";
import { novaVersao, pedirAlteracao, decidir, planejar } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Peça · Creative Studio · Painel Garimpo" };
const STL = { rascunho: "rascunho", em_revisao: "em revisão", alteracao_solicitada: "alteração solicitada", aprovada: "aprovada", rejeitada: "rejeitada" };
const BR = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");

export default async function Peca({ params, searchParams }) {
  await requireAdmin(); const { id } = await params; const sp = await searchParams;
  const [piece] = await query("SELECT * FROM studio_pieces WHERE id = ?", [Number(id)]); if (!piece) notFound();
  const [versions, events] = await Promise.all([query("SELECT * FROM studio_versions WHERE piece_id = ? ORDER BY version DESC", [piece.id]), query("SELECT * FROM studio_events WHERE piece_id = ? ORDER BY id DESC LIMIT 30", [piece.id])]);
  const cur = versions[0];
  const live = cur ? await liveCompliance(piece.id) : null;
  const files = cur ? JSON.parse(cur.files) : [];
  const slot = await suggestSlot(piece.planned_date || new Date().toISOString().slice(0, 10));
  return (
    <>
      <div className="adm-head"><div><h1>{piece.title}</h1><p><Link href="/admin/estudio">← Creative Studio</Link> · {KINDS[piece.kind]} · status: <b>{STL[piece.status]}</b></p></div></div>
      {sp.erro && <div className="callout warn" role="alert"><Icon name="alert" /><span>{sp.erro}</span></div>}
      {sp.ok && <div className="callout" role="status"><span>Feito.</span></div>}
      {cur && live && <div className={`callout ${live.status === "apto" ? "" : "warn"}`}><Icon name={live.status === "apto" ? "check" : "alert"} /><span><b>Conformidade agora: {live.status === "apto" ? "APTO" : "BLOQUEADO"}</b>{live.reasons.map((r, i) => <span key={i} className="subt" style={{ display: "block" }}>• {r}</span>)}<span className="subt">Aprovar e exportar só funcionam com “apto”. Pré-visualizar é sempre permitido.</span></span></div>}
      {cur && (
        <section className="card pad" style={{ marginBottom: 16 }}>
          <h2>Versão {cur.version} <span className="subt">· layout {LAYOUTS[cur.layout]} · abertura {HOOK_STYLES[cur.hook_style]} · {BR(cur.created_at)} · por {cur.created_by}</span></h2>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>{files.map((f) => <div key={f.file}><img src={`/admin/estudio/arquivo/${f.file}`} alt={f.name} style={{ maxWidth: piece.kind === "story" ? 220 : 280, borderRadius: 10, border: "1px solid #d8c9b6" }} /><br /><a className="ab sm" href={`/admin/estudio/arquivo/${f.file}?baixar=1`}>Baixar {f.name}</a></div>)}</div>
          <p className="subt">Arte criada por <b>layout HTML/CSS</b> (renderização), {JSON.parse(cur.spec).imageNote}. Não é imagem gerada por IA. Rótulo “Publicidade · Link de afiliada” incluído na arte.</p>
          <h3>Pacote Story / informações</h3>
          <ul className="list">
            <li style={{ flexWrap: "wrap", gap: 8 }}><span style={{ minWidth: 0, flex: "1 1 240px" }}><b>Link exato da afiliada</b><br /><input readOnly value={cur.link_url} style={{ width: "100%", maxWidth: 560 }} aria-label="link de afiliada" /></span><Copiar texto={cur.link_url} rotulo="Copiar link" /></li>
            <li><span><b>Data de verificação do preço:</b> {cur.verified_at ? BR(cur.verified_at) : "preço não exibido na arte (sem verificação vigente)"}<br /><b>Validade da oferta:</b> {cur.valid_until ? BR(cur.valid_until) : "não se aplica (sem preço na arte)"}<br /><b>Produto:</b> {piece.title}<br /><b>Identificação publicitária:</b> Publicidade · Link de afiliada<br /><b>Sugestão de horário:</b> {piece.planned_time || slot} <span className="subt">(rodízio interno; não se baseia em dados de audiência)</span></span></li>
            <li style={{ display: "block" }}><b>Legenda / texto complementar</b> <Copiar texto={cur.caption} /><pre style={{ whiteSpace: "pre-wrap" }}>{cur.caption}</pre></li>
            <li style={{ display: "block" }}><b>Roteiro</b> <Copiar texto={cur.script} /><pre style={{ whiteSpace: "pre-wrap" }}>{cur.script}</pre></li>
          </ul>
          <form className="fgrid" style={{ marginTop: 12 }}>
            <input name="nota" maxLength={300} placeholder="observação da decisão (opcional)" aria-label="observação" />
            <button className="ab" formAction={decidir.bind(null, piece.id, "aprovada")} disabled={live?.status !== "apto"}>Aprovar (pede senha recente)</button>
            <button className="ab" formAction={decidir.bind(null, piece.id, "rejeitada")}>Rejeitar</button>
            {piece.status === "aprovada" && <a className="ab" href={`/admin/estudio/pacote/${piece.id}`}>Exportar pacote completo (.zip)</a>}
          </form>
          <p className="subt">{piece.reviewed_by ? `Última decisão: ${piece.reviewed_by} em ${piece.reviewed_at}.` : "Sem decisão ainda."} O pacote é para uso <b>manual</b>: nada é publicado nem agendado em rede social.</p>
        </section>)}
      <section className="card pad" style={{ marginBottom: 16 }}>
        <h2>Solicitar alteração / nova versão</h2>
        <form action={pedirAlteracao.bind(null, piece.id)} className="fgrid"><label>O que precisa mudar?<input name="texto" required maxLength={500} /></label><button className="ab" type="submit">Registrar solicitação</button></form>
        <form action={novaVersao.bind(null, piece.id)} className="fgrid">
          <label>Layout<select name="layout"><option value="">automático</option>{Object.entries(LAYOUTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Abertura<select name="hook"><option value="">automático</option>{Object.entries(HOOK_STYLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Título (opcional)<input name="title" maxLength={120} /></label><label>Texto de apoio (opcional)<input name="body" maxLength={300} /></label><label>Nota da versão<input name="note" maxLength={300} /></label>
          <button className="ab" type="submit">Gerar nova versão</button>
        </form>
        <p className="subt">Preço, data de verificação, validade e link não são editáveis: vêm sempre do cadastro verificado.</p>
      </section>
      <section className="card pad" style={{ marginBottom: 16 }}>
        <h2>Calendário editorial</h2>
        <form action={planejar.bind(null, piece.id)} className="fgrid"><label>Data<input type="date" name="data" required defaultValue={piece.planned_date || ""} /></label><label>Horário<input type="time" name="hora" required defaultValue={piece.planned_time || slot} /></label><button className="ab" type="submit">Planejar (interno)</button></form>
        <p className="subt">Planejamento interno. Nada é agendado em rede social.</p>
      </section>
      <section className="card pad">
        <h2>Versões e histórico</h2>
        <ul className="list">{versions.map((v) => <li key={v.id}><span>v{v.version} · {LAYOUTS[v.layout]} · {BR(v.created_at)} · {v.created_by}{v.note ? ` — ${v.note}` : ""}</span><span className={`chip ${JSON.parse(v.compliance).status === "apto" ? "ok" : "warn"}`}>{JSON.parse(v.compliance).status}</span></li>)}</ul>
        <ul className="subt">{events.map((e) => <li key={e.id}>{e.at} · {e.actor} · {e.action}{e.detail ? ` — ${e.detail}` : ""}</li>)}</ul>
      </section>
    </>
  );
}
