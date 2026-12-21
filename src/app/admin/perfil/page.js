import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import Icon from "@/components/admin/Icon";
import SubmitButton from "@/components/admin/SubmitButton";
import Toast from "@/components/admin/Toast";
import { DEFAULT_INTRO, DEFAULT_INSTAGRAM } from "@/lib/profile";
import { saveProfile } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Meu perfil · Painel Garimpo" };

export default async function Perfil({ searchParams }) {
  await requireAdmin();
  const { ok, erro } = await searchParams;
  const s = Object.fromEntries((await query("SELECT key, value FROM settings")).map((r) => [r.key, r.value]));
  return (
    <>
      <Toast message={ok ? "Perfil salvo." : ""} />
      <div className="adm-head"><div><h1>Meu perfil</h1><p>Sua apresentação e o Instagram da página inicial. O link do WhatsApp fica em Grupos. O site divulga só esses dois destinos.</p></div></div>
      {erro && <div className="callout bad" role="alert"><Icon name="alert" /><span>Não salvei: confira o @ do Instagram.</span></div>}
      <section className="card sec">
        <form action={saveProfile}>
          <div className="fgrid">
            <label className="fld full"><span className="t">Apresentação</span><textarea name="intro" rows={4} maxLength={600} defaultValue={s.profile_intro || DEFAULT_INTRO} /></label>
            <label className="fld"><span className="t">Instagram (@)</span><input type="text" name="instagram" defaultValue={s.profile_instagram || DEFAULT_INSTAGRAM} /></label>
          </div>
          <div style={{ marginTop: 16 }}><SubmitButton>Salvar perfil</SubmitButton></div>
        </form>
      </section>
    </>
  );
}
