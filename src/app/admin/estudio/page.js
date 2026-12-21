import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { brandTheme } from "@/lib/brand";
import { repetitionReport, KINDS } from "@/lib/studio";
import { LAYOUTS, HOOK_STYLES } from "@/lib/studio-templates";
import Icon from "@/components/admin/Icon";
import { novaPeca } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Creative Studio · Painel Garimpo" };
const ST = { rascunho: ["warn", "Rascunho"], em_revisao: ["warn", "Em revisão"], alteracao_solicitada: ["warn", "Alteração solicitada"], aprovada: ["ok", "Aprovada"], rejeitada: ["bad", "Rejeitada"] };

export default async function Estudio({ searchParams }) {
  await requireAdmin(); const sp = await searchParams;
  const [theme, products, pieces, rep] = await Promise.all([brandTheme(), query("SELECT id,title,store FROM products ORDER BY id DESC"), query("SELECT p.*, (SELECT files FROM studio_versions v WHERE v.piece_id=p.id AND v.version=p.current_version) files FROM studio_pieces p ORDER BY p.id DESC LIMIT 60"), repetitionReport()]);
  return (
    <>
      <div className="adm-head"><div><h1>Creative Studio</h1><p>Monta Stories e carrosséis por <b>layouts (HTML/CSS)</b> a partir dos produtos cadastrados e do Brand DNA aprovado. <b>Não usa IA de imagem nem de texto</b>: legendas e roteiros são modelos fixos com dados do cadastro. Nada é publicado.</p></div></div>
      {sp.erro && <div className="callout warn" role="alert"><Icon name="alert" /><span>{sp.erro}</span></div>}
      {!theme.ready && <div className="callout warn"><Icon name="alert" /><span><b>Brand DNA incompleto — criação bloqueada.</b> Falta: {theme.missing.join("; ")}. <Link href="/admin/marca">Abrir Brand DNA</Link></span></div>}
      {rep.warning && <div className="callout"><span className="subt">{rep.warning}</span></div>}
      <section className="card pad" style={{ marginBottom: 16 }}>
        <h2>Nova peça</h2>
        <form action={novaPeca} className="fgrid">
          <label>Produto<select name="product" required>{products.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.store})</option>)}</select></label>
          <label>Formato<select name="kind">{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Layout<select name="layout"><option value="">automático (varia o uso)</option>{Object.entries(LAYOUTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Estilo de abertura<select name="hook"><option value="">automático</option>{Object.entries(HOOK_STYLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <button className="ab" type="submit" disabled={!theme.ready || products.length === 0}>Gerar peça (v1)</button>
        </form>
        <p className="subt">Uso nos últimos 30 dias — layouts: {rep.layouts.map((l) => `${LAYOUTS[l.k] || l.k}: ${l.n}`).join(" · ") || "nenhum"}.</p>
      </section>
      <section className="card pad">
        <h2>Peças ({pieces.length})</h2>
        {pieces.length === 0 ? <div className="emp">Nenhuma peça ainda.</div> : <ul className="list">{pieces.map((p) => { const f = p.files ? JSON.parse(p.files) : []; return (
          <li key={p.id}><span style={{ display: "flex", gap: 12, alignItems: "center" }}>{f[0] && <img src={`/admin/estudio/arquivo/${f[0].thumb}`} alt="" width="54" style={{ borderRadius: 6 }} />}<span><Link href={`/admin/estudio/${p.id}`}><b>{p.title}</b></Link><br /><span className="subt">{KINDS[p.kind]} · v{p.current_version} · {p.planned_date ? `planejada ${p.planned_date} ${p.planned_time}` : "sem data"}</span></span></span><span className={`chip ${ST[p.status][0]}`}>{ST[p.status][1]}</span></li>); })}</ul>}
      </section>
    </>
  );
}
