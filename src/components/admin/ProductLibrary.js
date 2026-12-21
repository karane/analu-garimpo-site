"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Icon from "@/components/admin/Icon";
import { batchProducts, duplicateProduct } from "@/app/admin/actions";

const PER = 25;
const PRIO = { alta: 0, media: 1, baixa: 2 };
const PRIO_LABEL = { alta: "Alta", media: "Média", baixa: "Baixa" };
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function ProductLibrary({ rows, categories, stores, initial }) {
  const [view, setView] = useState("table");
  const [f, setF] = useState({ q: "", cat: "", store: "", status: "", prio: "", off: "", comm: "", issue: "", ...initial });
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(1);
  useEffect(() => setView(localStorage.getItem("adm-view") === "cards" ? "cards" : "table"), []);
  const setV = (v) => { setView(v); localStorage.setItem("adm-view", v); };
  const set = (k) => (e) => { setF((o) => ({ ...o, [k]: e.target.value })); setPage(1); };

  const list = useMemo(() => {
    const q = norm(f.q);
    let r = rows.filter((x) => {
      if (q && !norm(`${x.title} ${x.seller} ${x.category}`).includes(q)) return false;
      if (f.cat && (f.cat === "_none" ? x.category : x.category !== f.cat)) return false;
      if (f.store && x.store !== f.store) return false;
      if (f.status === "ativo" && !x.active) return false;
      if (f.status === "inativo" && x.active) return false;
      if (f.status === "destaque" && !x.featured) return false;
      if (f.status === "bloqueado" && x.publishable) return false;
      if (f.prio && (f.prio === "_none" ? x.priority : x.priority !== f.prio)) return false;
      if (f.off && (f.off === "_none" ? x.official : x.official !== f.off)) return false;
      if (f.comm === "com" && x.commPct == null && x.commEst == null) return false;
      if (f.comm === "sem" && (x.commPct != null || x.commEst != null)) return false;
      if (f.issue === "sem_imagem" && !x.issues.semImagem) return false;
      if (f.issue === "incompleto" && !x.issues.incompleto) return false;
      if (f.issue === "reconferir" && !x.issues.reconferir) return false;
      return true;
    });
    const by = {
      recent: (a, b) => b.id - a.id,
      title: (a, b) => a.title.localeCompare(b.title, "pt-BR"),
      prio: (a, b) => (PRIO[a.priority] ?? 9) - (PRIO[b.priority] ?? 9),
      rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1),
      comm: (a, b) => (b.commPct ?? -1) - (a.commPct ?? -1),
      check: (a, b) => (a.lastCheck ?? 0) - (b.lastCheck ?? 0),
    }[sort];
    return [...r].sort(by);
  }, [rows, f, sort]);

  const pages = Math.max(1, Math.ceil(list.length / PER));
  const cur = Math.min(page, pages);
  const shown = list.slice((cur - 1) * PER, cur * PER);
  const filtered = Object.entries(f).some(([k, v]) => v && k !== "q") || f.q;
  const toggleAll = (e) => e.target.form?.querySelectorAll('input[name="ids"]').forEach((c) => (c.checked = e.target.checked));

  const chips = (x) => (
    <>
      <span className={`chip ${x.active ? "ok" : ""}`}><span className="dot" />{x.active ? "Ativo" : "Inativo"}</span>
      {!x.publishable && <span className="chip warn" title="A plataforma ainda não foi aprovada em Conformidade">Plataforma pendente</span>}
      {x.issues.incompleto && <span className="chip" title={`Faltam: ${x.issues.missing.join(", ")}`}>Incompleto</span>}
      {x.demo && <span className="chip">Exemplo</span>}
      {x.featured && <span className="chip pub">Destaque</span>}
    </>
  );
  const comm = (x) => (x.commPct == null && x.commEst == null ? <span className="mut">não informada</span> : <>{x.commPct != null && x.commPctLabel}{x.commPct != null && x.commEst != null && " · "}{x.commEst != null && x.commEstLabel}</>);
  const thumb = (x) => <span className="thumb">{x.thumb ? <img src={x.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" /> : x.title.charAt(0).toUpperCase()}</span>;

  return (
    <form className="card" onKeyDown={(e) => { if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.type !== "checkbox") e.preventDefault(); }}>
      <div className="toolbar">
        <label className="search"><span className="sr">Buscar produtos</span><Icon name="search" size={16} />
          <input type="search" placeholder="Buscar por nome, vendedor ou categoria" value={f.q} onChange={set("q")} />
        </label>
        <select aria-label="Categoria" value={f.cat} onChange={set("cat")}><option value="">Categoria</option>{categories.map((c) => <option key={c}>{c}</option>)}<option value="_none">Sem categoria</option></select>
        <select aria-label="Plataforma" value={f.store} onChange={set("store")}><option value="">Plataforma</option>{Object.entries(stores).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select aria-label="Status" value={f.status} onChange={set("status")}><option value="">Status</option><option value="ativo">Ativos</option><option value="inativo">Inativos</option><option value="destaque">Em destaque</option><option value="bloqueado">Plataforma pendente</option></select>
        <select aria-label="Prioridade" value={f.prio} onChange={set("prio")}><option value="">Prioridade</option><option value="alta">Alta</option><option value="media">Média</option><option value="baixa">Baixa</option><option value="_none">Sem prioridade</option></select>
        <select aria-label="Loja oficial" value={f.off} onChange={set("off")}><option value="">Loja oficial</option><option value="sim">Sim</option><option value="nao">Não</option><option value="nao_verificado">Não verificado</option><option value="_none">Não informado</option></select>
        <select aria-label="Comissão" value={f.comm} onChange={set("comm")}><option value="">Comissão</option><option value="com">Com comissão</option><option value="sem">Sem comissão</option></select>
        <select aria-label="Pendência" value={f.issue} onChange={set("issue")}><option value="">Pendência</option><option value="sem_imagem">Sem imagem autorizada</option><option value="incompleto">Incompletos</option><option value="reconferir">Reconferir</option></select>
        <select aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="recent">Mais recentes</option><option value="title">Nome (A–Z)</option><option value="prio">Prioridade</option><option value="rating">Avaliação</option><option value="comm">Comissão</option><option value="check">Conferência mais antiga</option>
        </select>
        <span className="seg" role="group" aria-label="Visualização">
          <button type="button" aria-pressed={view === "table"} onClick={() => setV("table")} title="Tabela"><Icon name="list" size={16} /><span className="sr">Tabela</span></button>
          <button type="button" aria-pressed={view === "cards"} onClick={() => setV("cards")} title="Cartões"><Icon name="grid" size={16} /><span className="sr">Cartões</span></button>
        </span>
        {filtered && <button type="button" className="ab sm" onClick={() => { setF({ q: "", cat: "", store: "", status: "", prio: "", off: "", comm: "", issue: "" }); setPage(1); }}>Limpar filtros</button>}
      </div>
      <div className="bulk">
        <span>Nos marcados:</span>
        <button className="ab sm" formAction={batchProducts.bind(null, "activate")}>Ativar</button>
        <button className="ab sm" formAction={batchProducts.bind(null, "deactivate")}>Desativar</button>
        <button className="ab sm" formAction={batchProducts.bind(null, "feature")}>Destacar</button>
        <button className="ab sm" formAction={batchProducts.bind(null, "unfeature")}>Tirar destaque</button>
        <span style={{ marginLeft: "auto" }} aria-live="polite">{list.length} de {rows.length} produto(s)</span>
      </div>

      {list.length === 0 ? (
        <div style={{ padding: 18 }}><div className="emp"><b>{rows.length === 0 ? "Nenhum produto cadastrado" : "Nenhum produto com esses filtros"}</b>{rows.length === 0 ? "Cadastre o primeiro produto para começar." : "Ajuste a busca ou limpe os filtros."}</div></div>
      ) : view === "table" ? (
        <div className="tw">
          <table className="tbl resp">
            <thead><tr>
              <th><input type="checkbox" aria-label="Selecionar todos desta página" onChange={toggleAll} /></th>
              <th>Produto</th><th>Plataforma</th><th>Avaliação · vendas</th><th>Comissão</th><th>Prioridade</th><th>Status</th><th>Conferência</th><th></th>
            </tr></thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x.id}>
                  <td><input type="checkbox" name="ids" value={x.id} aria-label={`Selecionar ${x.title}`} /></td>
                  <td className="ttl"><div className="cell">{thumb(x)}<div><Link href={`/admin/produtos/${x.id}`}>{x.title}</Link><div className="mut">{x.category || "sem categoria"} · {x.seller || "vendedor não informado"}{x.official === "sim" && " · loja oficial"}</div></div></div></td>
                  <td data-label="Plataforma">{x.storeLabel}</td>
                  <td data-label="Avaliação">{x.rating != null ? x.ratingLabel : <span className="mut">—</span>}<div className="mut">{x.sales || ""}</div></td>
                  <td data-label="Comissão">{comm(x)}</td>
                  <td data-label="Prioridade">{x.priority ? <span className={`chip ${x.priority === "alta" ? "bad" : ""}`}>{PRIO_LABEL[x.priority]}</span> : <span className="mut">—</span>}</td>
                  <td data-label="Status"><div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{chips(x)}</div></td>
                  <td className="mut" data-label="Conferência">{x.checkedLabel || "nunca"}{x.issues.reconferir && x.lastCheck && <div><span className="chip warn">vencida</span></div>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <Link className="ab sm icon" href={`/admin/produtos/${x.id}`} title="Editar" aria-label={`Editar ${x.title}`}><Icon name="edit" size={15} /></Link>{" "}
                    <button className="ab sm icon" formAction={duplicateProduct.bind(null, x.id)} title="Duplicar" aria-label={`Duplicar ${x.title}`}><Icon name="copy" size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="cards">
          {shown.map((x) => (
            <article className="pc" key={x.id}>
              <div className="pic">{x.thumb ? <img src={x.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" /> : x.title.charAt(0).toUpperCase()}
                <label className="cardsel"><input type="checkbox" name="ids" value={x.id} aria-label={`Selecionar ${x.title}`} /></label></div>
              <div className="body">
                <h3><Link href={`/admin/produtos/${x.id}`} style={{ textDecoration: "none" }}>{x.title}</Link></h3>
                <div className="meta">{chips(x)}</div>
                <div className="row"><span>{x.storeLabel} · {x.category || "sem categoria"}</span><span>{x.priority ? PRIO_LABEL[x.priority] : ""}</span></div>
                <div className="row"><span>{x.rating != null ? `★ ${x.ratingLabel}` : "sem avaliação"}{x.sales ? ` · ${x.sales}` : ""}</span><span>{comm(x)}</span></div>
                <div className="row"><span>Conferido: {x.checkedLabel || "nunca"}</span></div>
              </div>
              <div className="acts">
                <Link className="ab sm" href={`/admin/produtos/${x.id}`}><Icon name="edit" size={14} /> Editar</Link>
                <button className="ab sm" formAction={duplicateProduct.bind(null, x.id)}><Icon name="copy" size={14} /> Duplicar</button>
              </div>
            </article>
          ))}
        </div>
      )}
      {pages > 1 && (
        <div className="pager">
          <span>Página {cur} de {pages}</span>
          <span style={{ display: "flex", gap: 8 }}>
            <button type="button" className="ab sm" disabled={cur <= 1} onClick={() => setPage(cur - 1)}>Anterior</button>
            <button type="button" className="ab sm" disabled={cur >= pages} onClick={() => setPage(cur + 1)}>Próxima</button>
          </span>
        </div>
      )}
    </form>
  );
}
