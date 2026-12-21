import { requireAdmin } from "@/lib/auth";
import { listServices, globalPaused } from "@/lib/agent-auth";
import { query } from "@/lib/db";
import { brandDnaStatus } from "@/lib/brand";
import Icon from "@/components/admin/Icon";
import ConfirmButton from "@/components/admin/ConfirmButton";
import Credencial from "./Credencial";
import { revogar, pausar, pausaGlobal, revisarEntrega } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agentes · Painel Garimpo" };
const ST = { aguardando_revisao: ["warn", "Aguardando revisão"], aprovada: ["ok", "Aprovada"], rejeitada: ["bad", "Rejeitada"], recusada: ["bad", "Recusada pela conformidade"] };
const MB = (n) => (Number(n) / 1048576).toFixed(1) + " MB";

export default async function Agentes({ searchParams }) {
  await requireAdmin();
  await searchParams;
  const [services, paused, deliveries, brand] = await Promise.all([listServices(), globalPaused(), query("SELECT id,service_id,store,tipo,titulo,mime,bytes,status,reason,received_at,reviewed_by,review_note FROM agent_deliveries ORDER BY id DESC LIMIT 50"), brandDnaStatus()]);
  return (
    <>
      <div className="adm-head"><div><h1>Agentes</h1><p>Runtime separado do site. Nesta fase: infraestrutura e providers de teste (mocks). Nenhum agente publica, agenda ou chama APIs comerciais.</p></div></div>
      <div className={`callout ${paused ? "warn" : ""}`}><Icon name={paused ? "alert" : "check"} /><span>
        {paused ? <b>Pausa global ATIVA: nenhum agente executa nada.</b> : <b>Agentes liberados (pausa global desligada).</b>}
        <form style={{ display: "inline", marginLeft: 12 }}><ConfirmButton formAction={pausaGlobal.bind(null, !paused)} title={paused ? "Liberar agentes?" : "Pausar todos os agentes?"} message={paused ? "Os serviços ativos poderão executar tarefas permitidas pela Central de Conformidade." : "Todos os serviços param de executar na próxima consulta."} confirmLabel={paused ? "Liberar" : "Pausar"}>{paused ? "Liberar agentes" : "Pausar todos"}</ConfirmButton></form></span></div>
      {!brand.ready && <div className="callout"><span className="subt">Brand DNA incompleto (falta: {brand.missingLabels.join(", ")}): entregas de criativos serão recusadas. Pesquisas e relatórios não dependem dele.</span></div>}

      <section className="card pad" style={{ marginBottom: 16 }}>
        <h2>Serviços ({services.length})</h2>
        <p className="subt">Cada serviço tem credencial própria (HMAC), limites e pode ser pausado, rotacionado ou revogado na hora. As credenciais ficam só em <code>runtime/.env.agent</code>; o runtime nunca recebe acesso ao banco nem aos segredos do site.</p>
        <Credencial />
        {services.length > 0 && <div className="tw"><table className="tbl"><thead><tr><th>Serviço</th><th>Situação</th><th>Credencial</th><th>Limites</th><th>Visto por último</th><th></th></tr></thead>
          <tbody>{services.map((s) => (
            <tr key={s.id}><td><b>{s.name}</b><br /><span className="subt">{s.id}</span></td>
              <td>{s.status === "revogada" ? <span className="chip bad">Revogado</span> : s.paused ? <span className="chip warn">Pausado</span> : <span className="chip ok">Ativo</span>}</td>
              <td>v{s.key_version}{s.rotated_at && <><br /><span className="subt">rotacionada {s.rotated_at}</span></>}</td>
              <td className="subt">{s.max_per_min}/min · arquivo ≤ {MB(s.max_file_bytes)} · total ≤ {MB(s.max_total_bytes)}</td>
              <td className="subt">{s.last_seen_at || "nunca"}</td>
              <td>{s.status === "ativa" && <><form style={{ display: "inline" }}><ConfirmButton formAction={pausar.bind(null, s.id, !s.paused)} title={s.paused ? "Retomar serviço?" : "Pausar serviço?"} message="O serviço obedece na próxima consulta ao painel." confirmLabel="Confirmar">{s.paused ? "Retomar" : "Pausar"}</ConfirmButton></form>
                <Credencial rotateId={s.id} />
                <form><ConfirmButton formAction={revogar.bind(null, s.id)} title="Revogar serviço?" message="A credencial deixa de valer imediatamente e não pode ser reativada (crie outro serviço)." confirmLabel="Revogar">Revogar</ConfirmButton></form></>}</td></tr>))}</tbody></table></div>}
      </section>

      <section className="card pad">
        <h2>Entregas dos agentes ({deliveries.length})</h2>
        <p className="subt">Arquivos ficam em quarentena privada até uma pessoa revisar. <b>Aprovar não publica nem agenda nada</b>: só libera o arquivo para uso manual. Nada recebido é executado.</p>
        {deliveries.length === 0 ? <div className="emp">Nenhuma entrega recebida.</div> : (
          <ul className="list">{deliveries.map((d) => (
            <li key={d.id} style={{ display: "block" }}>
              <b>{d.titulo}</b> <span className="subt">{d.tipo} · {d.store} · {d.mime || "—"} · {MB(d.bytes)} · {d.received_at} · {d.service_id}</span> <span className={`chip ${ST[d.status][0]}`}>{ST[d.status][1]}</span>
              {d.reason && <p className="subt">Motivo: {d.reason}</p>}
              {d.reviewed_by && <p className="subt">Revisado por {d.reviewed_by}{d.review_note ? ` — ${d.review_note}` : ""}</p>}
              {d.status === "aguardando_revisao" && (
                <form className="fgrid">
                  <a href={`/admin/agentes/arquivo/${d.id}`} className="ab sm">Baixar para conferir</a>
                  <input name="note" maxLength={500} placeholder="observação da revisão (opcional)" aria-label="observação" />
                  <button className="ab" formAction={revisarEntrega.bind(null, d.id, "aprovada")}>Aprovar (pede senha recente)</button>
                  <button className="ab" formAction={revisarEntrega.bind(null, d.id, "rejeitada")}>Rejeitar</button>
                </form>)}
            </li>))}</ul>)}
      </section>
    </>
  );
}
