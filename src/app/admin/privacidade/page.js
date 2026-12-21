import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import SubmitButton from "@/components/admin/SubmitButton";
import Toast from "@/components/admin/Toast";
import { savePrivacy } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacidade · Painel Garimpo" };

export default async function PrivacidadeAdmin({ searchParams }) {
  await requireAdmin();
  const { ok } = await searchParams;
  const s = Object.fromEntries((await query("SELECT key, value FROM settings")).map((r) => [r.key, r.value]));
  return (
    <>
      <Toast message={ok ? "Dados de privacidade salvos." : ""} />
      <div className="adm-head"><div><h1>Dados da política de privacidade</h1><p>Informe só o que você <b>realmente sabe e decidiu</b>. Campo vazio aparece na página pública como &quot;ainda não definido&quot;. Bases legais, prazos e transferências internacionais merecem revisão de um profissional de proteção de dados antes de divulgar o site.</p></div></div>
      <section className="card sec">
        <form action={savePrivacy}>
          <div className="fgrid">
            <label className="fld"><span className="t">Responsável pelo site (nome ou razão social)</span><input type="text" name="controller" maxLength={200} defaultValue={s.priv_controller || ""} /></label>
            <label className="fld"><span className="t">CPF/CNPJ (opcional; só se quiser exibir)</span><input type="text" name="controller_doc" maxLength={40} defaultValue={s.priv_controller_doc || ""} /></label>
            <label className="fld"><span className="t">E-mail de contato para privacidade</span><input type="text" name="contact" maxLength={120} defaultValue={s.contact || ""} /></label>
            <label className="fld"><span className="t">Encarregado (DPO), se houver</span><input type="text" name="dpo" maxLength={200} defaultValue={s.priv_dpo || ""} /></label>
            <label className="fld full"><span className="t">Bases legais adotadas (por tratamento)</span><textarea name="legal_basis" rows={4} maxLength={800} defaultValue={s.priv_legal_basis || ""} /></label>
            <label className="fld full"><span className="t">Prazo de retenção</span><textarea name="retention" rows={3} maxLength={600} defaultValue={s.priv_retention || ""} /></label>
            <label className="fld full"><span className="t">Fornecedores/operadores, conforme contratados de fato</span><textarea name="suppliers" rows={3} maxLength={600} defaultValue={s.priv_suppliers || ""} /></label>
            <label className="fld full"><span className="t">Transferência internacional</span><textarea name="transfer" rows={3} maxLength={600} defaultValue={s.priv_transfer || ""} /></label>
          </div>
          <div style={{ marginTop: 16 }}><SubmitButton>Salvar</SubmitButton></div>
        </form>
      </section>
    </>
  );
}
