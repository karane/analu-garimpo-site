import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { STORES } from "@/lib/db";
import { loadPermissionRows, evaluate, todayBR } from "@/lib/governance";
import { PERMS, PERM_GROUPS, STATUS, BASIS, STORE_KEYS } from "@/lib/perm-defs";
import ConformidadeTabs from "@/components/admin/ConformidadeTabs";
import SubmitButton from "@/components/admin/SubmitButton";
import Toast from "@/components/admin/Toast";
import Icon from "@/components/admin/Icon";
import { savePermission, registrarCumprimento } from "../../actions";
import { parseConditions, COND_TYPES } from "@/lib/conditions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Permissões · Conformidade · Painel Garimpo" };

const STATE_LABEL = {
  permitida: ["ok", "Permitida"], permitida_condicoes: ["ok", "Permitida com condições"], proibida: ["bad", "Proibida"],
  aguardando: ["warn", "Aguardando resposta oficial"], nao_verificada: ["", "Não verificada"], vencida: ["bad", "Vencida"],
  sem_aprovacao: ["warn", "Sem aprovação"], sem_evidencia: ["warn", "Sem evidência"], sem_condicoes: ["warn", "Sem condições"],
};

export default async function Permissoes({ searchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const store = STORE_KEYS.includes(sp.loja) ? sp.loja : "shopee";
  const filtro = sp.status || "";
  const rows = (await loadPermissionRows())[store] || {};
  const today = todayBR();
  const items = PERMS.map((p) => ({ ...p, row: rows[p.key] || {}, ev: evaluate(rows[p.key]) }));
  const count = (f) => items.filter(f).length;
  const shown = items.filter((i) => !filtro || (filtro === "validas" ? i.ev.allowed : filtro === "bloqueadas" ? !i.ev.allowed : i.row.status === filtro));
  const msg = sp.ok ? "Permissão salva." : "";

  return (
    <>
      <Toast message={msg} />
      <div className="adm-head"><div><h1>Permissões por plataforma</h1>
        <p>Cada permissão é independente e só vale se estiver <b>permitida, com aprovação, evidência e dentro da validade</b>. Não verificada não é proibição oficial, mas fica bloqueada até ser validada. Vale no servidor para site, ações em massa, duplicação, importações, integrações e agentes.</p></div></div>
      <ConformidadeTabs active="/admin/conformidade/permissoes" />
      <nav className="tabs" aria-label="Plataforma">
        {STORE_KEYS.map((s) => <Link key={s} className="tab" aria-current={s === store ? "page" : undefined} href={`/admin/conformidade/permissoes?loja=${s}`}>{STORES[s]}</Link>)}
      </nav>
      {sp.erro === "incompleta" && <div className="callout bad" role="alert"><Icon name="alert" /><span>Não foi possível marcar como permitida: faltam <b>{sp.falta}</b>. A permissão ficou como &quot;Não verificada&quot;.</span></div>}
      {sp.erro === "url" && <div className="callout bad" role="alert"><Icon name="alert" /><span>A URL do documento precisa começar com https://.</span></div>}

      <div className="kpis">
        <div className="card kpi"><div className="k">Válidas (autorizam)</div><div className="v">{count((i) => i.ev.allowed)}<span style={{ fontSize: "1rem", color: "var(--a-mute)" }}> / {items.length}</span></div></div>
        <div className="card kpi"><div className="k">Bloqueadas</div><div className="v">{count((i) => !i.ev.allowed)}</div><div className="d">não verificadas, pendentes, vencidas ou proibidas</div></div>
        <div className="card kpi"><div className="k">Aguardando resposta</div><div className="v">{count((i) => i.row.status === "aguardando")}</div></div>
        <div className="card kpi"><div className="k">Proibidas</div><div className="v">{count((i) => i.row.status === "proibida")}</div></div>
      </div>
      <div className="pills" aria-label="Filtrar por situação">
        {[["", "Todas"], ["validas", "Válidas"], ["bloqueadas", "Bloqueadas"], ["aguardando", "Aguardando resposta"], ["nao_verificada", "Não verificadas"], ["permitida_condicoes", "Com condições"], ["proibida", "Proibidas"]].map(([v, l]) => (
          <Link key={v} href={`/admin/conformidade/permissoes?loja=${store}${v ? `&status=${v}` : ""}`} aria-current={filtro === v}>{l}</Link>))}
      </div>

      <div className="card" style={{ overflow: "hidden" }}>
        {shown.length === 0 && <div style={{ padding: 18 }}><div className="emp"><b>Nenhuma permissão neste filtro</b></div></div>}
        {PERM_GROUPS.map((g) => {
          const list = shown.filter((i) => i.group === g);
          if (!list.length) return null;
          return (
            <section key={g}>
              <div className="grouph">{g}</div>
              {list.map(({ key, label, row, ev }) => {
                const [cls, text] = STATE_LABEL[ev.state] || ["", ev.state];
                const review = row.next_review && row.next_review <= today;
                return (
                  <details key={key} className="perm" open={sp.perm === key ? true : undefined} id={key}>
                    <summary>
                      <span className="l">{label}</span>
                      <span className="m">
                        <span className={`chip ${cls}`}><span className="dot" />{text}</span>
                        {row.basis && row.basis !== "nao_confirmada" && <span className="chip">{BASIS[row.basis]}</span>}
                        {row.valid_until && <span>validade {row.valid_until.split("-").reverse().join("/")}</span>}
                        {review && <span className="chip warn">revisão vencida</span>}
                        {row.approved_by && ev.allowed && <span>aprovada por {row.approved_by}</span>}
                        <Icon name="chev" size={14} />
                      </span>
                    </summary>
                    <form action={savePermission}>
                      <input type="hidden" name="store" value={store} /><input type="hidden" name="perm_key" value={key} />
                      {!ev.allowed && row.status && (row.status === "permitida" || row.status === "permitida_condicoes") && <div className="callout warn"><Icon name="alert" /><span>Marcada como permitida, mas <b>bloqueada</b>: {ev.reason}.</span></div>}
                      <div className="fgrid">
                        <label className="fld"><span className="t">Situação</span>
                          <select name="status" defaultValue={row.status || "nao_verificada"}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                          <small>&quot;Permitida&quot; exige evidência, data da verificação e validade em dia.</small></label>
                        <label className="fld"><span className="t">Natureza da regra</span>
                          <select name="basis" defaultValue={row.basis || "nao_confirmada"}>{Object.entries(BASIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                          <small>Diferencia o que é oficial do que é prevenção nossa.</small></label>
                        <label className="fld"><span className="t">Documento oficial</span><input type="text" name="doc_name" maxLength={200} defaultValue={row.doc_name || ""} /></label>
                        <label className="fld"><span className="t">URL do documento (https)</span><input type="url" name="doc_url" defaultValue={row.doc_url || ""} /></label>
                        <label className="fld"><span className="t">Cláusula aplicável</span><input type="text" name="clause" maxLength={200} defaultValue={row.clause || ""} /></label>
                        <label className="fld"><span className="t">Data de publicação do documento</span><input type="date" name="doc_date" defaultValue={row.doc_date || ""} /></label>
                        <label className="fld full"><span className="t">Trecho relevante</span><textarea name="excerpt" rows={2} maxLength={600} defaultValue={row.excerpt || ""} /></label>
                        <label className="fld"><span className="t">Data da última verificação</span><input type="date" name="verified_at" defaultValue={row.verified_at || ""} /></label>
                        <label className="fld"><span className="t">Validade da autorização (vale até)</span><input type="date" name="valid_until" defaultValue={row.valid_until || ""} /></label>
                        <label className="fld"><span className="t">Próxima revisão</span><input type="date" name="next_review" defaultValue={row.next_review || ""} /></label>
                        <label className="fld"><span className="t">Protocolo de atendimento</span><input type="text" name="protocol" maxLength={200} defaultValue={row.protocol || ""} /><small>Só necessário quando não houver documento oficial que esclareça, ou quando a conta/mídia exigir aprovação individual.</small></label>
                        <label className="fld full"><span className="t">Comprovante ou evidência</span><input type="text" name="evidence" maxLength={500} defaultValue={row.evidence || ""} placeholder="onde está guardado (arquivo, e-mail, captura)" /></label>
                        <label className="fld full"><span className="t">Condições e restrições (texto)</span><textarea name="conditions" rows={2} maxLength={800} defaultValue={row.conditions || ""} /><small>Texto livre não é verificável: sozinho, <b>bloqueia automação</b> (agentes). Estruture abaixo o que o servidor puder conferir.</small></label>
                        <label className="fld full"><span className="t">Condições estruturadas (JSON)</span><textarea name="conditions_json" rows={4} maxLength={3000} defaultValue={row.conditions_json ? JSON.stringify(parseConditions(row.conditions_json).list || [], null, 1) : ""} placeholder='[{"id":"c1","type":"canais","params":{"allowed":["instagram"]}}]' />
                          <small>Tipos: {Object.entries(COND_TYPES).map(([k, v]) => k + " (" + (v.mode === "auto" ? "automática" : "humana") + ")").join(", ")}. Condição &quot;humana&quot; só libera automação depois de registrar a evidência de cumprimento.</small></label>
                        <label className="fld full"><span className="t">Observações</span><textarea name="notes" rows={2} maxLength={800} defaultValue={row.notes || ""} /></label>
                      </div>
                      <div style={{ marginTop: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                        <SubmitButton>Salvar permissão</SubmitButton>
                        {row.updated_at && <span className="subt">Última alteração: {new Date(row.updated_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>}
                      </div>
                    </form>
                    {(parseConditions(row.conditions_json).list || []).filter((c) => c.type === "humana").map((c) => (
                      <form key={c.id} action={registrarCumprimento.bind(null, store, key, c.id)} className="grid-form" style={{ marginTop: 10 }}>
                        <b>Condição humana {c.id}:</b> {c.text} {c.fulfilled_by ? <span className="chip ok">cumprida por {c.fulfilled_by}</span> : <span className="chip warn">sem evidência</span>}
                        <input type="text" name="evidence" maxLength={500} placeholder="evidência de cumprimento" defaultValue={c.fulfilled_evidence || ""} />
                        <input type="date" name="until" defaultValue={c.fulfilled_until || ""} aria-label="válida até" />
                        <SubmitButton>Registrar cumprimento</SubmitButton>
                      </form>))}
                  </details>
                );
              })}
            </section>
          );
        })}
      </div>
    </>
  );
}
