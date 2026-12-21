import { chromium } from "playwright-core";
const B=process.env.BASE_URL||"http://localhost:3000"; let ok=0,bad=0; const t=(n,c)=>{console.log((c?"PASS ":"FAIL ")+n); c?ok++:bad++;};
const b=await chromium.launch({channel:"chrome",headless:true}); const p=await b.newPage({viewport:{width:1360,height:900}});
await p.goto(B+"/admin/login"); await p.fill('input[name=email]',"admin@garimpo.local"); await p.fill('input[name=password]',"garimpo-dev"); await p.click("button.ab.primary"); await p.waitForURL(u=>u.pathname==="/admin");
const want={"/admin":"Painel / Dashboard","/admin/produtos":"Painel / Gestão comercial / Produtos","/admin/produtos/9":"Painel / Produtos / Editar produto #9","/admin/produtos/novo":"Painel / Produtos / Novo produto","/admin/conformidade":"Painel / Configurações / Conformidade","/admin/monitoramento":"Painel / Gestão comercial / Monitoramento","/admin/depoimentos":"Painel / Gestão da comunidade / Depoimentos","/admin/pendencias":"Painel / Visão geral / Pendências","/admin/cliques":"Painel / Gestão comercial / Desempenho"};
for(const [r,w] of Object.entries(want)){ await p.goto(B+r); await p.waitForTimeout(400); const got=(await p.locator(".crumbs").innerText()).replace(/\s*\n\s*/g," ").replace(/\s+/g," ").trim(); t(`breadcrumb ${r}: "${got}"`, got===w); const cur=await p.locator(".adm-side [aria-current=page]").count(); t(`  um único item de menu ativo em ${r}`, cur===1); }
// contraste do menu lateral (WCAG): texto do item inativo e do ativo contra o fundo
const lum=c=>{const [r,g,bb]=c.match(/\d+(\.\d+)?/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*bb};
const ratio=(a,bk)=>{const[l1,l2]=[lum(a),lum(bk)].sort((x,y)=>y-x);return (l1+.05)/(l2+.05)};
await p.goto(B+"/admin/produtos");
const cs=await p.evaluate(()=>{const side=getComputedStyle(document.querySelector(".adm-side")).backgroundColor; const q=s=>getComputedStyle(document.querySelector(s)); return {side, off:q(".adm-side .snv:not([aria-current])").color, on:q('.adm-side .snv[aria-current=page]').color, onbg:q('.adm-side .snv[aria-current=page]').backgroundColor, grp:q(".adm-side .grp").color}});
console.log(cs);
t(`contraste item inativo ≥ 4.5 (${ratio(cs.off,cs.side).toFixed(1)}:1)`, ratio(cs.off,cs.side)>=4.5);
t(`contraste rótulo de grupo ≥ 4.5 (${ratio(cs.grp,cs.side).toFixed(1)}:1)`, ratio(cs.grp,cs.side)>=4.5);
t(`contraste item ativo ≥ 4.5 (${ratio(cs.on,"rgb(90,52,33)").toFixed(1)}:1 sobre o fundo destacado)`, ratio(cs.on,"rgb(90,52,33)")>=4.5);
console.log(`\n${ok} passaram, ${bad} falharam`); await b.close(); process.exit(bad ? 1 : 0);
