import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import Icon from "@/components/admin/Icon";
import SubmitButton from "@/components/admin/SubmitButton";
import Toast from "@/components/admin/Toast";
import { saveStats } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Números e indicadores · Painel Garimpo" };

export default async function Indicadores({ searchParams }) {
  await requireAdmin();
  const { ok } = await searchParams;
  const s = Object.fromEntries((await query("SELECT key, value FROM settings")).map((r) => [r.key, r.value]));
  const visible = !!(s.stats_source && s.stats_method && (s.members || s.saved_reais));
  return (
    <>
      <Toast message={ok ? "Números salvos." : ""} />
      <div className="adm-head"><div><h1>Números e indicadores</h1><p>Preencha <b>somente com dados reais que você consiga comprovar</b>. Campo vazio = não aparece no site.</p></div>
        <span className={`chip ${visible ? "ok" : ""}`}><span className="dot" />{visible ? "Visível no site" : "Oculto no site"}</span></div>
      <section className="card sec">
        <form action={saveStats}>
          <div className="fgrid">
            <label className="fld"><span className="t">Membros no grupo</span><input type="text" name="members" inputMode="numeric" defaultValue={s.members || ""} /></label>
            <label className="fld"><span className="t">Reais economizados (total, em R$)</span><input type="text" name="saved_reais" inputMode="numeric" defaultValue={s.saved_reais || ""} /><small>Só economia efetivamente comprovada. Nunca economia potencial, estimada ou duplicada.</small></label>
            <label className="fld full"><span className="t">Observação exibida no site</span><input type="text" name="note" maxLength={120} defaultValue={s.stats_note || ""} placeholder="ex.: Atualizado em dez/2026" /></label>
            <label className="fld full"><span className="t">Fonte dos números (obrigatória)</span><input type="text" name="source" maxLength={200} defaultValue={s.stats_source || ""} /><small>Sem fonte e metodologia, os números não aparecem.</small></label>
            <label className="fld full"><span className="t">Metodologia (como foi calculado; obrigatória)</span><input type="text" name="method" maxLength={400} defaultValue={s.stats_method || ""} /></label>
          </div>
          <div style={{ marginTop: 16 }}><SubmitButton>Salvar números</SubmitButton></div>
        </form>
      </section>
    </>
  );
}
