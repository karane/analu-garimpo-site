"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Icon from "@/components/admin/Icon";

const NAV = [
  { group: "Visão geral", items: [
    { href: "/admin", label: "Dashboard", icon: "dash", exact: true },
    { href: "/admin/pendencias", label: "Pendências", icon: "alert" },
  ] },
  { group: "Gestão comercial", items: [
    { href: "/admin/produtos", label: "Produtos", icon: "box" },
    { href: "/admin/categorias", label: "Categorias", icon: "tag" },
    { href: "/admin/plataformas", label: "Plataformas", icon: "store" },
    { href: "/admin/cliques", label: "Desempenho", icon: "chart" },
    { href: "/admin/monitoramento", label: "Monitoramento", icon: "radar" },
  ] },
  { group: "Gestão da comunidade", items: [
    { href: "/admin/perfil", label: "Meu perfil", icon: "users" },
    { href: "/admin/grupos", label: "Grupos", icon: "users" },
    { href: "/admin/indicadores", label: "Números e indicadores", icon: "hash" },
    { href: "/admin/depoimentos", label: "Depoimentos", icon: "quote" },
  ] },
  { group: "Configurações", items: [
    { href: "/admin/conformidade", label: "Conformidade", icon: "shield" },
    { href: "/admin/marca", label: "Brand DNA", icon: "shield" },
    { href: "/admin/referencias", label: "Referências", icon: "shield" },
    { href: "/admin/estudio", label: "Creative Studio", icon: "shield" },
    { href: "/admin/calendario", label: "Calendário", icon: "shield" },
    { href: "/admin/agentes", label: "Agentes", icon: "shield" },
    { href: "/admin/seguranca", label: "Segurança", icon: "shield" },
    { href: "/admin/privacidade", label: "Privacidade", icon: "lock" },
  ] },
];

const FLAT = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })));

function crumbs(path) {
  const clean = path.replace(/\/$/, "");
  if (clean === "/admin") return [{ label: "Dashboard" }];
  const m = clean.match(/^\/admin\/produtos\/(.+)$/);
  if (m) return [{ label: "Produtos", href: "/admin/produtos" }, { label: m[1] === "novo" ? "Novo produto" : `Editar produto #${m[1]}` }];
  // escolhe o item de rota mais específica (o /admin do Dashboard não pode "engolir" as outras páginas)
  const item = FLAT.filter((i) => clean === i.href || (i.href !== "/admin" && clean.startsWith(i.href + "/"))).sort((x, y) => y.href.length - x.href.length)[0];
  return item ? [{ label: item.group }, { label: item.label }] : [{ label: "Painel" }];
}

export default function AdminShell({ children, logout }) {
  const path = usePathname() || "/admin";
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem("adm-collapsed") === "1");
  }, []);
  useEffect(() => setOpen(false), [path]);

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("adm-collapsed", c ? "0" : "1");
      return !c;
    });
  };
  const cr = crumbs(path);

  return (
    <div className={`adm${collapsed ? " collapsed" : ""}${open ? " open" : ""}`}>
      <aside className="adm-side" aria-label="Menu do painel">
        <Link href="/admin" className="sbrand">
          <span className="mark">G</span>
          <div><b>Garimpo Society</b><small>Painel</small></div>
        </Link>
        <nav>
          {NAV.map((g) => (
            <div key={g.group}>
              <div className="grp">{g.group}</div>
              {g.items.map((i) => {
                const active = i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/");
                return (
                  <Link key={i.href} href={i.href} className="snv" aria-current={active ? "page" : undefined} title={i.label}>
                    <Icon name={i.icon} /><span className="lbl">{i.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sfoot">
          <a className="snv" href="/" target="_blank" rel="noopener" title="Ver site público"><Icon name="ext" /><span className="lbl">Ver site público</span></a>
          <button type="button" className="snv collapse-btn" onClick={toggle} title={collapsed ? "Expandir menu" : "Recolher menu"} aria-pressed={collapsed}>
            <Icon name="panel" /><span className="lbl">{collapsed ? "Expandir menu" : "Recolher menu"}</span>
          </button>
          <form action={logout}>
            <button className="snv" title="Sair"><Icon name="logout" /><span className="lbl">Sair</span></button>
          </form>
        </div>
      </aside>
      <div className="adm-scrim" onClick={() => setOpen(false)} />
      <div className="adm-main">
        <header className="adm-top">
          <button type="button" className="ab icon menu-btn" onClick={() => setOpen(true)} aria-label="Abrir menu"><Icon name="menu" /></button>
          <nav className="crumbs" aria-label="Você está em">
            <Link href="/admin">Painel</Link>
            {cr.map((c, i) => (
              <span key={i} style={{ display: "contents" }}>
                <span className="sep" aria-hidden="true">/</span>
                {c.href ? <Link href={c.href}>{c.label}</Link> : <span aria-current={i === cr.length - 1 ? "page" : undefined}>{c.label}</span>}
              </span>
            ))}
          </nav>
          <a className="ab sm" href="/" target="_blank" rel="noopener"><Icon name="ext" size={15} /> Site</a>
        </header>
        <div className="adm-page">{children}</div>
      </div>
    </div>
  );
}
