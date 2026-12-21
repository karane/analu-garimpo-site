import "./admin.css";
import { isAdmin } from "@/lib/auth";
import AdminShell from "@/components/admin/AdminShell";
import { logout } from "./actions";

export const metadata = { title: "Painel · Garimpo Society", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }) {
  // Sem sessão (ex.: tela de login): não monta o menu e não envia nenhum dado do painel.
  if (!(await isAdmin())) return <div className="adm">{children}</div>;
  return <AdminShell logout={logout}>{children}</AdminShell>;
}
