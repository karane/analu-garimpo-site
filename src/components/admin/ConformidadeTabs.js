import Link from "next/link";

const TABS = [
  ["/admin/conformidade", "Plataformas"],
  ["/admin/conformidade/permissoes", "Permissões"],
  ["/admin/conformidade/regras", "Regras permanentes"],
  ["/admin/conformidade/acompanhamento", "Acompanhamento"],
];

export default function ConformidadeTabs({ active }) {
  return (
    <nav className="tabs" aria-label="Seções da Central de Conformidade">
      {TABS.map(([href, label]) => (
        <Link key={href} href={href} className="tab" aria-current={active === href ? "page" : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
