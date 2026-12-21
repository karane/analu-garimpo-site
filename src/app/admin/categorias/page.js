import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { loadAdmin } from "@/lib/admin-data";
import { CATEGORIES } from "@/lib/internal";

export const dynamic = "force-dynamic";
export const metadata = { title: "Categorias · Painel Garimpo" };

export default async function Categorias() {
  await requireAdmin();
  const { rows } = await loadAdmin();
  const real = rows.filter((r) => !r.raw.is_demo);
  const cats = [...CATEGORIES, null].map((c) => {
    const list = real.filter((r) => (r.raw.i_category || null) === c);
    return { name: c, total: list.length, active: list.filter((r) => r.raw.active).length };
  });
  return (
    <>
      <div className="adm-head"><div><h1>Categorias</h1><p>Organização interna da curadoria. As categorias são fixas (Casa, Skincare, Maquiagem, Cabelo e Moda) e organizam as prateleiras da vitrine do site: só o nome da categoria é público.</p></div></div>
      <div className="kpis" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
        {cats.map((c) => (
          <Link key={c.name || "none"} className="card kpi" href={`/admin/produtos?categoria=${encodeURIComponent(c.name || "_none")}`}>
            <div className="k">{c.name || "Sem categoria"}</div><div className="v">{c.total}</div><div className="d">{c.active} ativo(s) · {c.total - c.active} inativo(s)</div>
          </Link>
        ))}
      </div>
      <p className="subt">Para mudar a categoria de um produto, abra o cadastro dele em &quot;Identificação do produto&quot;.</p>
    </>
  );
}
