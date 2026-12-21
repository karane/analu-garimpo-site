import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { query, STORES } from "@/lib/db";
import { loadPermissionRows, evaluate, todayBR } from "@/lib/governance";
import { PERMS, STORE_KEYS, STATUS } from "@/lib/perm-defs";
import { loadAdmin } from "@/lib/admin-data";
import { licenseValid } from "@/lib/media";
import ConformidadeTabs from "@/components/admin/ConformidadeTabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Acompanhamento · Conformidade · Painel Garimpo" };

const label = Object.fromEntries(PERMS.map((p) => [p.key, p.label]));
const plus = (d, days) => new Date(Date.parse(d + "T12:00:00Z") + days * 86400000).toISOString().slice(0, 10);

function Box({ title, hint, items, empty = "Nada pendente." }) {
  return (
    <section className="card pad">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><div><h2>{title}</h2><p className="subt">{hint}</p></div><span className={`chip ${items.length ? "warn" : "ok"}`}>{items.length}</span></div>
      {items.length === 0 ? <div className="emp" style={{ marginTop: 12 }}>{empty}</div> : <ul className="list">{items.slice(0, 12).map((i, n) => <li key={n}><span>{i.text}</span>{i.href && <Link className="ab sm" href={i.href}>Abrir</Link>}</li>)}</ul>}
      {items.length > 12 && <p className="subt" style={{ marginTop: 8 }}>… e mais {items.length - 12}.</p>}
    </section>
  );
}

export default async function Acompanhamento() {
  await requireAdmin();
  const today = todayBR(), soon = plus(today, 30);
  const perms = await loadPermissionRows();
  const flat = STORE_KEYS.flatMap((s) => PERMS.map((p) => ({ store: s, ...p, row: perms[s]?.[p.key] || {}, ev: evaluate(perms[s]?.[p.key]) })));
  const href = (i) => `/admin/conformidade/permissoes?loja=${i.store}&perm=${i.key}#${i.key}`;
  const txt = (i, extra = "") => `${STORES[i.store]} · ${label[i.key]}${extra}`;
  const aguardando = flat.filter((i) => i.row.status === "aguardando").map((i) => ({ text: txt(i), href: href(i) }));
  const revisar = flat.filter((i) => i.row.next_review && i.row.next_review <= soon).map((i) => ({ text: txt(i, ` — revisão ${i.row.next_review.split("-").reverse().join("/")}${i.row.next_review < today ? " (vencida)" : ""}`), href: href(i) }));
  const vencendo = flat.filter((i) => i.row.valid_until && (i.row.status === "permitida" || i.row.status === "permitida_condicoes") && i.row.valid_until <= soon).map((i) => ({ text: txt(i, ` — vale até ${i.row.valid_until.split("-").reverse().join("/")}${i.row.valid_until < today ? " (VENCIDA)" : ""}`), href: href(i) }));
  const apiKeys = ["api_oficial", "consultas_api", "armazenar_dados", "historico_precos", "ia", "servicos_externos", "descoberta", "automacao_publicacoes"];
  const bloqueadas = flat.filter((i) => apiKeys.includes(i.key) && !i.ev.allowed).map((i) => ({ text: txt(i, ` — ${i.ev.reason}`), href: href(i) }));

  const { rows } = await loadAdmin();
  const real = rows.filter((r) => !r.raw.is_demo);
  const prods = real.filter((r) => r.issues.plataforma || r.issues.semImagem || r.issues.precoVencido).map((r) => ({ text: `${r.raw.title} — ${[r.issues.plataforma && "plataforma não liberada", r.issues.semImagem && "sem imagem autorizada", r.issues.precoVencido && "preço vencido"].filter(Boolean).join(", ")}`, href: `/admin/produtos/${r.raw.id}` }));
  const media = real.filter((r) => { const p = r.raw; return (p.image_url && !(p.image_authorized && p.image_source)) || (p.video_url && !(p.video_authorized && p.video_source && p.video_owner && p.video_license && licenseValid(p))); })
    .map((r) => ({ text: `${r.raw.title} — mídia cadastrada sem autorização completa ou com licença vencida (não aparece no site)`, href: `/admin/produtos/${r.raw.id}` }));
  const log = await query("SELECT * FROM permission_log ORDER BY id DESC LIMIT 30");

  return (
    <>
      <div className="adm-head"><div><h1>Acompanhamento</h1><p>Pendências de conformidade calculadas agora, a partir dos registros. Nenhuma coleta externa é feita.</p></div></div>
      <ConformidadeTabs active="/admin/conformidade/acompanhamento" />
      <div className="grid2">
        <Box title="Aguardando esclarecimento" hint="Permissões em &quot;Aguardando resposta oficial&quot;." items={aguardando} />
        <Box title="Documentos a revisar" hint="Revisão vencida ou nos próximos 30 dias." items={revisar} />
        <Box title="Autorizações perto de vencer" hint="Vencidas ou vencendo em até 30 dias." items={vencendo} />
        <Box title="Integrações e automações bloqueadas" hint="API, dados, IA, serviços externos, descoberta e automação sem permissão válida." items={bloqueadas} />
        <Box title="Produtos com pendências" hint="Plataforma não liberada, sem imagem autorizada ou preço vencido." items={prods} />
        <Box title="Mídias sem autorização completa" hint="Imagem ou vídeo cadastrados que ainda não podem aparecer." items={media} />
      </div>
      <section className="card" style={{ marginTop: 16 }}>
        <div style={{ padding: "18px 20px 0" }}><h2>Histórico de alterações</h2><p className="subt">Quem alterou cada permissão, quando e o quê. Os agentes não têm acesso para alterar permissões.</p></div>
        {log.length === 0 ? <div style={{ padding: 18 }}><div className="emp"><b>Nenhuma alteração registrada</b></div></div> : (
          <div className="tw"><table className="tbl"><thead><tr><th>Quando</th><th>Plataforma</th><th>Permissão</th><th>Ação</th><th>Situação</th><th>Responsável</th><th>Campos</th></tr></thead>
            <tbody>{log.map((l) => <tr key={l.id}><td className="mut">{new Date(l.at.replace(" ", "T") + "Z").toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</td><td>{STORES[l.store]}</td><td>{label[l.perm_key] || l.perm_key}</td><td>{l.action}</td><td className="mut">{STATUS[l.old_status] || "—"} → {STATUS[l.new_status] || "—"}</td><td>{l.actor}</td><td className="mut" style={{ whiteSpace: "normal" }}>{l.detail}</td></tr>)}</tbody></table></div>)}
      </section>
    </>
  );
}
