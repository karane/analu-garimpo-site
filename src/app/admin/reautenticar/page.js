import { requireAdmin } from "@/lib/auth";
import { mfaEnabled } from "@/lib/totp";
import ReauthForm from "./ReauthForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Confirmar identidade · Painel Garimpo" };

export default async function Reautenticar({ searchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const next = /^\/admin(\/[A-Za-z0-9_\-/\[\]]*)?$/.test(String(sp.next || "")) ? String(sp.next) : "/admin";
  return (
    <>
      <div className="adm-head"><div><h1>Confirme sua identidade</h1>
        <p>Esta ação é crítica (links de afiliada, permissões, grupos, exclusões ou alterações em massa). Por segurança, confirme a senha{mfaEnabled() ? " e o código do autenticador" : ""}. Depois, refaça a alteração: o formulário não é guardado.</p></div></div>
      <div className="card pad"><ReauthForm next={next} mfa={mfaEnabled()} /></div>
    </>
  );
}
