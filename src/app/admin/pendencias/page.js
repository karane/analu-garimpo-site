import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { STORES } from "@/lib/db";
import { loadAdmin, platformRequirements, fmtDateTime } from "@/lib/admin-data";
import Icon from "@/components/admin/Icon";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pendências · Painel Garimpo" };

function Block({ title, hint, items, children }) {
  return (
    <section className="card pad" style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div><h2>{title}</h2><p className="subt">{hint}</p></div>
        <span className={`chip ${items.length ? "warn" : "ok"}`}>{items.length ? `${items.length} item(ns)` : "em dia"}</span>
      </div>
      {items.length === 0 ? <div style={{ marginTop: 14 }} className="emp"><b>Nada pendente aqui</b></div> : (
        <ul className="list">{items.slice(0, 50).map((i) => <li key={i.key}><span>{i.node}</span><Link className="ab sm" href={i.href}>{i.cta || "Abrir"}</Link></li>)}</ul>
      )}
      {children}
    </section>
  );
}

export default async function Pendencias() {
  await requireAdmin();
  const { rows: all, platforms } = await loadAdmin();
  const rows = all.filter((r) => !r.raw.is_demo);
  const prod = (r) => ({ key: r.raw.id, href: `/admin/produtos/${r.raw.id}`, node: <><b>{r.raw.title}</b> <span className="subt">{STORES[r.raw.store]}</span></> });
  const semImg = rows.filter((r) => r.issues.semImagem).map(prod);
  const semCom = rows.filter((r) => r.issues.semComissao).map(prod);
  const inc = rows.filter((r) => r.issues.incompleto).map((r) => ({ ...prod(r), node: <><b>{r.raw.title}</b> <span className="subt">faltam: {r.issues.missing.join(", ")}</span></> }));
  const rec = rows.filter((r) => r.issues.reconferir).map((r) => ({ ...prod(r), node: <><b>{r.raw.title}</b> <span className="subt">{r.lastCheck ? `última conferência ${fmtDateTime(r.lastCheck)}` : "nunca conferido"}</span></>, cta: "Reconferir" }));
  const preco = rows.filter((r) => r.issues.precoVencido).map(prod);
  const pend = Object.entries(platforms).filter(([, v]) => v.status !== "aprovado" || !v.media_approved).map(([k, v]) => ({ key: k, href: "/admin/conformidade", cta: "Conformidade", node: <><b>{STORES[k]}</b> <span className="subt">{v.status}</span></> }));
  const docs = Object.entries(platforms).map(([k, v]) => ({ k, miss: platformRequirements(v).filter((c) => !c.ok) })).filter((x) => x.miss.length)
    .map((x) => ({ key: x.k, href: "/admin/conformidade", cta: "Completar", node: <><b>{STORES[x.k]}</b> <span className="subt">faltam: {x.miss.map((m) => m.label.toLowerCase()).join("; ")}</span></> }));

  return (
    <>
      <div className="adm-head"><div><h1>Pendências</h1><p>O que precisa de atenção, com acesso direto ao cadastro. Exemplos de desenvolvimento não são considerados.</p></div></div>
      <Block title="Plataformas pendentes" hint="Sem aprovação registrada, nada da plataforma é publicado." items={pend} />
      <Block title="Documentação de conformidade incompleta" hint="Itens que ainda faltam para liberar cada plataforma." items={docs} />
      <Block title="Produtos sem imagem autorizada" hint="Sem imagem, o cartão usa o fundo neutro (isso é o correto enquanto não houver autorização)." items={semImg} />
      <Block title="Produtos sem comissão" hint="Nem percentual nem valor estimado informados." items={semCom} />
      <Block title="Produtos com informações incompletas" hint="Descrição, categoria, vendedor, URL original ou prioridade." items={inc} />
      <Block title="Conferência vencida" hint="Última conferência (interna ou de preço) mais antiga que a validade da plataforma, ou inexistente." items={rec} />
      <Block title="Preços com conferência vencida" hint="Preço cadastrado e marcado como conferido, mas fora da validade. Ele não aparece no site." items={preco} />
    </>
  );
}
