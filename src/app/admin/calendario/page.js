import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { KINDS } from "@/lib/studio";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calendário editorial · Painel Garimpo" };
const ST = { rascunho: "rascunho", em_revisao: "em revisão", alteracao_solicitada: "alteração solicitada", aprovada: "aprovada", rejeitada: "rejeitada" };
const dayName = (d) => new Date(d + "T12:00:00-03:00").toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", timeZone: "America/Sao_Paulo" });

export default async function Calendario() {
  await requireAdmin();
  const [planned, loose] = await Promise.all([query("SELECT id,title,kind,status,planned_date,planned_time FROM studio_pieces WHERE planned_date IS NOT NULL AND status != 'rejeitada' ORDER BY planned_date, planned_time"), query("SELECT id,title,kind,status FROM studio_pieces WHERE planned_date IS NULL AND status != 'rejeitada' ORDER BY id DESC LIMIT 30")]);
  const byDay = planned.reduce((a, p) => ((a[p.planned_date] ||= []).push(p), a), {});
  return (
    <>
      <div className="adm-head"><div><h1>Calendário editorial</h1><p>Planejamento <b>interno</b>. Nenhuma publicação ou agendamento externo é feito por este sistema; o horário é uma sugestão de rodízio, não baseada em dados de audiência.</p></div></div>
      <section className="card pad" style={{ marginBottom: 16 }}>
        <h2>Planejadas ({planned.length})</h2>
        {planned.length === 0 ? <div className="emp">Nada planejado. Defina data e horário dentro de cada peça.</div> : Object.entries(byDay).map(([d, ps]) => <div key={d}><h3 style={{ textTransform: "capitalize" }}>{dayName(d)}</h3><ul className="list">{ps.map((p) => <li key={p.id}><span>{p.planned_time} · <Link href={`/admin/estudio/${p.id}`}>{p.title}</Link> <span className="subt">({KINDS[p.kind]})</span></span><span className={`chip ${p.status === "aprovada" ? "ok" : "warn"}`}>{ST[p.status]}</span></li>)}</ul></div>)}
      </section>
      <section className="card pad"><h2>Sem data ({loose.length})</h2>
        {loose.length === 0 ? <div className="emp">Nenhuma peça aguardando data.</div> : <ul className="list">{loose.map((p) => <li key={p.id}><span><Link href={`/admin/estudio/${p.id}`}>{p.title}</Link> <span className="subt">({KINDS[p.kind]})</span></span><span className="chip warn">{ST[p.status]}</span></li>)}</ul>}</section>
    </>
  );
}
