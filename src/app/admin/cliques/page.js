import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { query, STORES } from "@/lib/db";
import { lastDays } from "@/lib/admin-data";
import { BarSeries, Empty } from "@/components/admin/Charts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Desempenho · Painel Garimpo" };

export default async function Desempenho() {
  await requireAdmin();
  const days = lastDays(30), since = days[0];
  const perDay = await query("SELECT date(created_at) AS day, COUNT(*) AS n FROM clicks WHERE kind='product' AND date(created_at) >= ? GROUP BY day", [since]);
  const map = Object.fromEntries(perDay.map((r) => [r.day, Number(r.n)]));
  const series = days.map((day) => ({ day, n: map[day] || 0 }));
  const total = series.reduce((a, d) => a + d.n, 0);
  const byProduct = await query(
    `SELECT p.id, p.title, p.store,
       (SELECT COUNT(*) FROM clicks c WHERE c.product_id = p.id AND date(c.created_at) >= ?1) AS clicks,
       (SELECT COALESCE(SUM(v.n), 0) FROM product_views v WHERE v.product_id = p.id AND v.day >= ?1) AS views
     FROM products p WHERE p.is_demo = 0 ORDER BY clicks DESC, p.id DESC`, [since]);
  const views = byProduct.reduce((a, r) => a + Number(r.views), 0);
  const byGroup = await query("SELECT community_slug AS slug, COUNT(*) AS n FROM clicks WHERE kind='community' AND date(created_at) >= ? GROUP BY community_slug", [since]);

  return (
    <>
      <div className="adm-head"><div><h1>Desempenho</h1><p>Últimos 30 dias. São <b>cliques nos links</b>, não vendas nem entradas confirmadas. Horário UTC.</p></div></div>
      <div className="kpis">
        <div className="card kpi"><div className="k">Cliques em ofertas</div><div className="v">{total}</div></div>
        <div className="card kpi"><div className="k">Visualizações de produtos</div><div className="v">{views}</div></div>
        <div className="card kpi"><div className="k">Taxa de clique geral</div><div className="v">{views > 0 ? `${((total / views) * 100).toFixed(1).replace(".", ",")}%` : "—"}</div><div className="d">cliques ÷ visualizações</div></div>
        <div className="card kpi"><div className="k">Cliques nos grupos</div><div className="v">{byGroup.reduce((a, r) => a + Number(r.n), 0)}</div></div>
      </div>
      <section className="card pad" style={{ marginBottom: 20 }}><h2>Cliques por dia</h2>
        <div style={{ marginTop: 12 }}>{total > 0 ? <BarSeries series={series} label="Cliques por dia nos últimos 30 dias" /> : <Empty title="Ainda sem cliques no período">O gráfico aparece quando houver cliques reais em produtos publicados.</Empty>}</div></section>
      <section className="card" style={{ marginBottom: 20 }}>
        <div style={{ padding: "18px 20px 0" }}><h2>Por produto</h2>
          <p className="subt">Visualizações só contam desde que o contador foi ativado e podem incluir robôs que executam JavaScript. Use para comparar produtos, não como número exato.</p></div>
        {byProduct.length === 0 ? <div style={{ padding: 18 }}><Empty title="Nenhum produto cadastrado" /></div> : (
          <div className="tw"><table className="tbl">
            <thead><tr><th>Produto</th><th>Plataforma</th><th className="num">Visualizações</th><th className="num">Cliques</th><th className="num">Taxa de clique</th></tr></thead>
            <tbody>{byProduct.map((r) => { const v = Number(r.views), c = Number(r.clicks); return (
              <tr key={r.id}><td className="ttl"><Link href={`/admin/produtos/${r.id}`}>{r.title}</Link></td><td>{STORES[r.store] || r.store}</td><td className="num">{v}</td><td className="num">{c}</td><td className="num">{v > 0 ? `${((c / v) * 100).toFixed(1).replace(".", ",")}%` : "—"}</td></tr>); })}</tbody>
          </table></div>)}
      </section>
      <section className="card pad"><h2>Convites de grupo</h2>
        {byGroup.length === 0 ? <div style={{ marginTop: 12 }}><Empty title="Nenhum clique no período" /></div> : <ul className="list">{byGroup.map((r) => <li key={r.slug}><span>{r.slug}</span><span className="chip">{Number(r.n)} clique(s)</span></li>)}</ul>}
      </section>
    </>
  );
}
