import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { query, STORES } from "@/lib/db";
import { loadAdmin, lastDays, fmtDateTime } from "@/lib/admin-data";
import { CATEGORIES } from "@/lib/internal";
import { canPublish } from "@/lib/platforms";
import { BarSeries, Bars, Empty } from "@/components/admin/Charts";
import Icon from "@/components/admin/Icon";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard · Painel Garimpo" };

export default async function Dashboard() {
  await requireAdmin();
  const { rows: all, platforms } = await loadAdmin();
  const rows = all.filter((r) => !r.raw.is_demo); // exemplos de desenvolvimento não entram nos indicadores
  const demo = all.length - rows.length;
  const days = lastDays(30), since = days[0];

  const clickDays = await query("SELECT date(created_at) AS day, COUNT(*) AS n FROM clicks WHERE kind='product' AND date(created_at) >= ? GROUP BY day", [since]);
  const viewDays = await query("SELECT v.day AS day, SUM(v.n) AS n FROM product_views v JOIN products p ON p.id = v.product_id WHERE v.day >= ? AND p.is_demo = 0 GROUP BY v.day", [since]);
  const [grp] = await query("SELECT COUNT(*) AS n FROM clicks WHERE kind='community' AND date(created_at) >= ?", [since]);
  const top = await query(
    `SELECT p.id, p.title, COUNT(c.id) AS n FROM clicks c JOIN products p ON p.id = c.product_id
     WHERE c.kind='product' AND date(c.created_at) >= ? AND p.is_demo = 0 GROUP BY p.id ORDER BY n DESC LIMIT 5`, [since]);

  const series = (rowsDb) => { const m = Object.fromEntries(rowsDb.map((r) => [r.day, Number(r.n)])); return days.map((day) => ({ day, n: m[day] || 0 })); };
  const cs = series(clickDays), vs = series(viewDays);
  const clicks = cs.reduce((a, d) => a + d.n, 0), views = vs.reduce((a, d) => a + d.n, 0);

  const total = rows.length, active = rows.filter((r) => r.raw.active).length;
  const byCat = [...CATEGORIES, null].map((c) => ({ label: c || "Sem categoria", n: rows.filter((r) => (r.raw.i_category || null) === c).length })).filter((x) => x.n > 0 || x.label !== "Sem categoria");
  const semImg = rows.filter((r) => r.issues.semImagem).length;
  const semCom = rows.filter((r) => r.issues.semComissao).length;
  const recheck = rows.filter((r) => r.issues.reconferir).length;
  const plats = Object.entries(platforms);
  const aprov = plats.filter(([, v]) => canPublish(v)).length;

  return (
    <>
      <div className="adm-head">
        <div><h1>Visão geral</h1><p>Indicadores reais do seu banco de dados. Cliques são cliques nos links, não vendas, e comissão estimada não é comissão recebida.</p></div>
        <div className="acts"><Link className="ab primary" href="/admin/produtos/novo"><Icon name="plus" size={16} /> Novo produto</Link></div>
      </div>

      <div className="kpis">
        <Link className="card kpi" href="/admin/produtos"><div className="k"><Icon name="box" size={15} />Produtos</div><div className="v">{total}</div><div className="d">{active} ativo(s) · {total - active} inativo(s)</div></Link>
        <Link className="card kpi" href="/admin/plataformas"><div className="k"><Icon name="store" size={15} />Plataformas</div><div className="v">{aprov}<span style={{ fontSize: "1rem", color: "var(--a-mute)" }}> / {plats.length}</span></div><div className="d">{aprov} aprovada(s) · {plats.length - aprov} pendente(s)</div></Link>
        <Link className="card kpi" href="/admin/cliques"><div className="k"><Icon name="chart" size={15} />Cliques em ofertas</div><div className="v">{clicks}</div><div className="d">últimos 30 dias</div></Link>
        <Link className="card kpi" href="/admin/cliques"><div className="k"><Icon name="pulse" size={15} />Visualizações de produtos</div><div className="v">{views}</div><div className="d">últimos 30 dias</div></Link>
        <Link className="card kpi" href="/admin/grupos"><div className="k"><Icon name="users" size={15} />Cliques nos grupos</div><div className="v">{Number(grp.n)}</div><div className="d">últimos 30 dias</div></Link>
      </div>

      <div className="kpis">
        <Link className="card kpi" href="/admin/produtos?pendencia=sem_imagem"><div className="k">Sem imagem autorizada</div><div className="v">{semImg}</div><div className="d">de {total} produto(s)</div></Link>
        <Link className="card kpi" href="/admin/produtos?comissao=sem"><div className="k">Sem comissão informada</div><div className="v">{semCom}</div><div className="d">de {total} produto(s)</div></Link>
        <Link className="card kpi" href="/admin/produtos?pendencia=reconferir"><div className="k">Precisam de reconferência</div><div className="v">{recheck}</div><div className="d">conferência vencida ou inexistente</div></Link>
        <Link className="card kpi" href="/admin/pendencias"><div className="k">Central de pendências</div><div className="v" style={{ fontSize: "1.2rem", paddingTop: 8 }}>Abrir</div><div className="d">tudo o que precisa de atenção</div></Link>
      </div>

      <div className="grid2">
        <section className="card pad"><h2>Cliques por dia</h2><p className="subt">Cliques em links de produtos, últimos 30 dias (horário UTC).</p>
          {clicks > 0 ? <BarSeries series={cs} label="Cliques por dia nos últimos 30 dias" /> : <div style={{ marginTop: 14 }}><Empty title="Ainda sem cliques no período">Quando alguém clicar em uma oferta publicada, o gráfico aparece aqui. Nenhum dado é simulado.</Empty></div>}
        </section>
        <section className="card pad"><h2>Visualizações por dia</h2><p className="subt">Produtos exibidos na página inicial.</p>
          {views > 0 ? <BarSeries series={vs} color="#7a6558" label="Visualizações por dia nos últimos 30 dias" /> : <div style={{ marginTop: 14 }}><Empty title="Ainda sem visualizações">Só produtos ativos e publicados geram visualizações.</Empty></div>}
        </section>
      </div>

      <div className="grid2">
        <section className="card pad"><h2>Produtos por categoria</h2><p className="subt">A categoria organiza as prateleiras do site.</p>
          {total > 0 ? <Bars items={byCat} /> : <div style={{ marginTop: 14 }}><Empty title="Nenhum produto cadastrado" /></div>}
        </section>
        <section className="card pad"><h2>Produtos mais clicados</h2><p className="subt">Últimos 30 dias.</p>
          {top.length > 0 ? <ul className="list">{top.map((t) => <li key={t.id}><Link href={`/admin/produtos/${t.id}`}>{t.title}</Link><span className="chip">{Number(t.n)} clique(s)</span></li>)}</ul>
            : <div style={{ marginTop: 14 }}><Empty title="Sem cliques ainda">O ranking aparece quando houver cliques reais.</Empty></div>}
        </section>
      </div>

      <section className="card pad" style={{ marginBottom: 20 }}>
        <h2>Plataformas</h2><p className="subt">Nada é publicado de plataforma pendente.</p>
        <ul className="list">{plats.map(([k, v]) => (
          <li key={k}><span><b>{STORES[k]}</b> <span className="subt">{rows.filter((r) => r.raw.store === k).length} produto(s)</span></span>
            <span><span className={`chip ${canPublish(v) ? "ok" : "warn"}`}><span className="dot" />{canPublish(v) ? "Aprovada" : "Pendente"}</span> <Link href="/admin/conformidade" style={{ fontSize: ".82rem" }}>ver</Link></span></li>))}
        </ul>
      </section>
      {demo > 0 && <p className="subt">{demo} produto(s) de exemplo do ambiente de desenvolvimento não entram nestes números.</p>}
    </>
  );
}
