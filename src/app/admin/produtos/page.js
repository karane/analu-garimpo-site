import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { STORES } from "@/lib/db";
import { loadAdmin, fmtDateTime, pct, brl } from "@/lib/admin-data";
import { CATEGORIES } from "@/lib/internal";
import ProductLibrary from "@/components/admin/ProductLibrary";
import Toast from "@/components/admin/Toast";
import Icon from "@/components/admin/Icon";

export const dynamic = "force-dynamic";
export const metadata = { title: "Produtos · Painel Garimpo" };

export default async function Produtos({ searchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const { rows: data, platforms } = await loadAdmin();
  const pendentes = Object.entries(platforms).filter(([, v]) => v.status !== "aprovado").map(([k]) => STORES[k]);

  const rows = data.map(({ raw: p, issues, lastCheck, publishable }) => ({
    id: Number(p.id), title: p.title, store: p.store, storeLabel: STORES[p.store] || p.store,
    category: p.i_category || "", seller: p.i_seller || "", official: p.i_official || "",
    rating: p.i_rating, ratingLabel: p.i_rating != null ? Number(p.i_rating).toLocaleString("pt-BR", { minimumFractionDigits: 1 }) : "",
    sales: p.i_sales || "", commPct: p.i_comm_pct, commEst: p.i_comm_est,
    commPctLabel: pct(p.i_comm_pct), commEstLabel: brl(p.i_comm_est),
    priority: p.i_priority || "", active: !!p.active, featured: !!p.featured, demo: !!p.is_demo,
    thumb: p.image_url && p.image_authorized ? p.image_url : null,
    lastCheck, checkedLabel: fmtDateTime(lastCheck), issues, publishable,
  }));
  const initial = {};
  if (sp.categoria) initial.cat = sp.categoria;
  if (sp.plataforma) initial.store = sp.plataforma;
  if (sp.status) initial.status = sp.status;
  if (sp.pendencia) initial.issue = sp.pendencia;
  if (sp.comissao) initial.comm = sp.comissao;

  const msg = sp.salvo ? "Produto salvo." : sp.excluido ? "Produto excluído." : sp.ok ? `${Number(sp.ok)} produto(s) atualizado(s).` : "";

  return (
    <>
      <Toast message={msg} />
      <div className="adm-head">
        <div><h1>Produtos</h1><p>Biblioteca de curadoria: busque, filtre e edite. Produtos de plataformas pendentes ficam inativos e não aparecem no site.</p></div>
        <div className="acts"><Link className="ab primary" href="/admin/produtos/novo"><Icon name="plus" size={16} /> Novo produto</Link></div>
      </div>
      {sp.erro === "lote" && <div className="callout warn" role="alert"><Icon name="alert" />Marque pelo menos um produto.</div>}
      {sp.erro === "plataforma" && <div className="callout warn" role="alert"><Icon name="alert" /><span>Alguns produtos não foram ativados: a plataforma deles ainda não está aprovada em <Link href="/admin/conformidade">Conformidade</Link>.</span></div>}
      {pendentes.length > 0 && <div className="callout"><Icon name="info" /><span>Plataformas sem aprovação registrada (nada delas é publicado): <b>{pendentes.join(", ")}</b>. <Link href="/admin/conformidade">Ver conformidade</Link></span></div>}
      <ProductLibrary rows={rows} categories={CATEGORIES} stores={STORES} initial={initial} />
    </>
  );
}
