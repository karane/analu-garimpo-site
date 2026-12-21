import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { query, STORES } from "@/lib/db";
import { loadAdmin, platformRequirements, lastDays } from "@/lib/admin-data";
import { canPublish } from "@/lib/platforms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Plataformas · Painel Garimpo" };

export default async function Plataformas() {
  await requireAdmin();
  const { rows: all, platforms } = await loadAdmin();
  const rows = all.filter((r) => !r.raw.is_demo);
  const since = lastDays(30)[0];
  const clicks = await query(
    `SELECT p.store AS store, COUNT(c.id) AS n FROM clicks c JOIN products p ON p.id = c.product_id WHERE c.kind='product' AND date(c.created_at) >= ? AND p.is_demo = 0 GROUP BY p.store`, [since]);
  const cm = Object.fromEntries(clicks.map((r) => [r.store, Number(r.n)]));

  return (
    <>
      <div className="adm-head"><div><h1>Plataformas de afiliados</h1><p>Visão comercial de cada programa. Para aprovar, registrar documentos ou permissões, use a <Link href="/admin/conformidade">Conformidade</Link>.</p></div></div>
      <div className="card tw">
        <table className="tbl resp">
          <thead><tr><th>Plataforma</th><th>Situação</th><th className="num">Produtos</th><th className="num">Ativos</th><th className="num">Cliques (30 dias)</th><th>Pendências de conformidade</th><th></th></tr></thead>
          <tbody>
            {Object.keys(STORES).map((s) => {
              const pl = platforms[s] || {};
              const mine = rows.filter((r) => r.raw.store === s);
              const miss = platformRequirements(pl).filter((c) => !c.ok);
              return (
                <tr key={s}>
                  <td><b>{STORES[s]}</b></td>
                  <td><span className={`chip ${canPublish(pl) ? "ok" : "warn"}`}><span className="dot" />{canPublish(pl) ? "Aprovada" : "Pendente"}</span></td>
                  <td className="num">{mine.length}</td><td className="num">{mine.filter((r) => r.raw.active).length}</td><td className="num">{cm[s] || 0}</td>
                  <td className="mut">{miss.length === 0 ? "nenhuma" : `${miss.length} item(ns)`}</td>
                  <td><Link className="ab sm" href="/admin/conformidade">Conformidade</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="subt" style={{ marginTop: 14 }}>Cliques são cliques nos links; não são vendas nem comissão.</p>
    </>
  );
}
