import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { query, STORES } from "@/lib/db";
import { getPlatforms } from "@/lib/platforms";
import Icon from "@/components/admin/Icon";
import SubmitButton from "@/components/admin/SubmitButton";
import Toast from "@/components/admin/Toast";
import { saveCommunity } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Grupos · Painel Garimpo" };

export default async function Grupos({ searchParams }) {
  await requireAdmin();
  const { ok, erro } = await searchParams;
  const groups = await query("SELECT * FROM communities ORDER BY slug");
  const platforms = await getPlatforms();
  const clicks = await query("SELECT community_slug AS slug, COUNT(*) AS n FROM clicks WHERE kind='community' GROUP BY community_slug");
  const cm = Object.fromEntries(clicks.map((r) => [r.slug, Number(r.n)]));
  const sem = Object.entries(platforms).filter(([, v]) => !v.groups_allowed).map(([k]) => STORES[k]);
  return (
    <>
      <Toast message={ok ? "Grupo salvo." : ""} />
      <div className="adm-head"><div><h1>Grupos</h1><p>O link de convite usado por todos os botões &quot;Entrar no grupo&quot; do site. Cliques são cliques, não entradas confirmadas.</p></div></div>
      {erro === "grupo" && <div className="callout bad" role="alert"><Icon name="alert" /><span>Link de convite inválido: use https://.</span></div>}
      <div className="callout warn"><Icon name="alert" /><span>Não divulgue no grupo links de plataformas sem &quot;permissão de divulgação em grupos&quot; em <Link href="/admin/conformidade">Conformidade</Link>. Hoje sem permissão: <b>{sem.join(", ") || "nenhuma"}</b>. Mercado Livre: bloqueado até confirmarmos os termos da conta.</span></div>
      {groups.map((g) => (
        <section className="card sec" key={g.slug}>
          <header><div><h2>{g.name}</h2><p className="subt">{cm[g.slug] || 0} clique(s) no convite desde o início</p></div><span className={`chip ${g.active && g.url ? "ok" : ""}`}><span className="dot" />{g.active && g.url ? "Ativo no site" : "Inativo"}</span></header>
          <form action={saveCommunity}>
            <input type="hidden" name="slug" value={g.slug} />
            <div className="fgrid">
              <label className="fld full"><span className="t">Link de convite (https)</span><input type="url" name="url" defaultValue={g.url || ""} /></label>
              <label className="chk"><input type="checkbox" name="active" defaultChecked={!!g.active} /><span>Ativo (os botões do site levam para este link)</span></label>
            </div>
            <div style={{ marginTop: 16 }}><SubmitButton>Salvar grupo</SubmitButton></div>
          </form>
        </section>
      ))}
    </>
  );
}
