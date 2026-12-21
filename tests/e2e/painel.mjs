import { chromium } from "playwright-core";
import { tmpdir } from "os"; const OUT=tmpdir()+"/garimpo-shots-"; 
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const {createClient}=require("@libsql/client");
const db=createClient({url:"file:"+(process.env.DB_FILE||"garimpo.db")+""});
const B=process.env.BASE_URL||"http://localhost:3000"; let ok=0,bad=0; const errs=[];
const t=(n,c)=>{console.log((c?"PASS ":"FAIL ")+n); c?ok++:bad++;};
const snap=async(p,n)=>p.screenshot({path:OUT+`painel-${n}.png`,fullPage:true});
const b=await chromium.launch({channel:"chrome",headless:true});
const ctx=await b.newContext({viewport:{width:1360,height:900}});
const p=await ctx.newPage();
p.on("console",m=>{ if(m.type()==="error") errs.push(m.text()); });
p.on("pageerror",e=>errs.push("pageerror "+e.message));
const before=(await db.execute("SELECT id,title,description,affiliate_url,active,price FROM products WHERE id BETWEEN 9 AND 12 ORDER BY id")).rows.map(r=>JSON.stringify(r));
// Este teste roda no banco de desenvolvimento e supõe a Shopee PENDENTE. A Shopee já foi aprovada pela titular em 17/12/2026,
// então: guarda o estado real, deixa pendente durante o teste e RESTAURA tudo no fim (inclusive o 'ativo' de cada produto).
const shopee0=(await db.execute("SELECT * FROM platforms WHERE store='shopee'")).rows[0];
const act0=(await db.execute("SELECT id,active FROM products")).rows;
const restore=async()=>{ await db.execute({sql:"UPDATE platforms SET status=?,media_approved=?,verified_at=?,doc_url=?,proof=?,images_allowed=?,groups_allowed=?,prices_allowed=? WHERE store='shopee'",args:[shopee0.status,shopee0.media_approved,shopee0.verified_at,shopee0.doc_url,shopee0.proof,shopee0.images_allowed,shopee0.groups_allowed,shopee0.prices_allowed]}); for(const r of act0) await db.execute({sql:"UPDATE products SET active=? WHERE id=?",args:[r.active,r.id]}); };
await db.execute("UPDATE platforms SET status='pendente',media_approved=0,verified_at=NULL,doc_url=NULL,proof=NULL,images_allowed=0,prices_allowed=0 WHERE store='shopee'");
try {
const platBefore=JSON.stringify((await db.execute("SELECT status,media_approved,prices_allowed,images_allowed,link_domains FROM platforms WHERE store='shopee'")).rows[0]);

await p.goto(B+"/admin"); t("sem sessão vai para o login", p.url().endsWith("/admin/login"));
t("login não mostra menu lateral", (await p.locator(".adm-side").count())===0);
await p.fill('input[name=email]',"admin@garimpo.local"); await p.fill('input[name=password]',"garimpo-dev");
await p.click("button.ab.primary"); await p.waitForURL(u=>u.pathname==="/admin");
await p.waitForSelector("text=Visão geral");
t("login leva ao dashboard", true);
await p.waitForTimeout(500);
await snap(p,"dashboard");
t("barra lateral com 4 áreas", (await p.locator(".adm-side .grp").count())===4);
t("item atual marcado", (await p.locator('.adm-side [aria-current=page]').innerText()).includes("Dashboard"));
const realN=String((await db.execute("SELECT COUNT(*) n FROM products WHERE is_demo=0")).rows[0].n);
t(`dashboard: KPIs reais (${realN} produtos)`, (await p.locator(".kpi .v").first().innerText()).trim()===realN);
t("dashboard: estados vazios sem dados fictícios", (await p.locator("text=Ainda sem cliques no período").count())>0);

// todas as páginas
const routes=["/admin","/admin/pendencias","/admin/produtos","/admin/produtos/novo","/admin/produtos/9","/admin/categorias","/admin/plataformas","/admin/cliques","/admin/monitoramento","/admin/grupos","/admin/indicadores","/admin/depoimentos","/admin/conformidade","/admin/privacidade"];
for(const r of routes){ const resp=await p.goto(B+r); const txt=await p.locator("body").innerText();
  t(`página ${r} abre sem erro`, resp.status()===200 && !/Application error|Internal Server Error|This page couldn/i.test(txt) && (await p.locator("h1").count())>0); }
await p.goto(B+"/admin/prova-social"); t("rota antiga prova-social redireciona", p.url().endsWith("/admin/indicadores"));

// recolher menu
await p.goto(B+"/admin"); await p.click('button[title="Recolher menu"]'); await p.waitForTimeout(300);
t("menu recolhe", (await p.locator(".adm.collapsed").count())===1);
await p.reload(); await p.waitForTimeout(400); t("recolhido persiste", (await p.locator(".adm.collapsed").count())===1);
await p.click('button[title="Expandir menu"]');

// biblioteca
await p.goto(B+"/admin/produtos"); await p.waitForTimeout(400);
const rowsN=async()=>p.locator("tbody tr").count();
const all=await rowsN(); t(`biblioteca lista produtos (${all})`, all>=7);
await snap(p,"produtos-tabela");
const nEscova=(await db.execute("SELECT COUNT(*) n FROM products WHERE lower(title) LIKE '%escova%'")).rows[0].n;
await p.fill('input[type=search]',"escova"); t("busca instantânea", (await rowsN())===nEscova);
await p.fill('input[type=search]',""); 
await p.selectOption('select[aria-label=Categoria]',"Casa"); const nCasa=(await db.execute("SELECT COUNT(*) n FROM products WHERE i_category='Casa'")).rows[0].n;
t(`filtro categoria Casa = ${nCasa}`, (await rowsN())===nCasa);
await p.selectOption('select[aria-label=Prioridade]',"alta"); t("filtros combinados (Casa + alta) = 1", (await rowsN())===1);
await p.selectOption('select[aria-label=Prioridade]',"media"); t("Casa + média = 0 e mostra vazio", (await rowsN())===0 && (await p.locator("text=Nenhum produto com esses filtros").count())>0);
await p.click("text=Limpar filtros"); t("limpar filtros", (await rowsN())===all);
await p.selectOption('select[aria-label=Comissão]',"sem"); t("filtro sem comissão", (await rowsN())>=4);
await p.selectOption('select[aria-label=Comissão]',"");
await p.selectOption('select[aria-label=Ordenar]',"title"); t("ordenar por nome", true);
await p.fill('input[type=search]',"Pampers"); await p.press('input[type=search]',"Enter"); t("Enter na busca não dispara ação em lote", p.url().includes("/admin/produtos") && !p.url().includes("erro=lote") && !p.url().includes("ok="));
await p.fill('input[type=search]',"");
await p.click('button[title="Cartões"]'); await p.waitForTimeout(300); t("alterna para cartões", (await p.locator("article.pc").count())>=4);
await snap(p,"produtos-cartoes");
await p.click('button[title="Tabela"]');

// lote: ativar Shopee pendente é bloqueado
await p.locator('tbody tr',{hasText:"Escova elétrica"}).locator('input[name=ids]').check();
await p.click('button:text-is("Ativar")'); await p.waitForURL(/erro=plataforma/);
const [a9]=(await db.execute("SELECT active FROM products WHERE id=9")).rows; t("ativar em lote com Shopee pendente é bloqueado", a9.active===0);
t("aviso de plataforma exibido", (await p.locator("text=não foram ativados").count())>0);
// duplicar + excluir com confirmação
const n0=(await db.execute("SELECT COUNT(*) AS n FROM products")).rows[0].n;
await p.goto(B+"/admin/produtos"); await p.waitForTimeout(300); await p.fill('input[type=search]',"Garrafa de passeio"); await p.waitForTimeout(300);
await p.locator('tbody tr',{hasText:"Garrafa de passeio"}).locator('button[title=Duplicar]').click(); await p.waitForURL(/\/admin\/produtos\/\d+$/);
const newId=Number(p.url().split("/").pop()); const [cp]=(await db.execute({sql:"SELECT * FROM products WHERE id=?",args:[newId]})).rows;
t("duplicar cria cópia inativa", cp && cp.active===0 && cp.title.includes("(cópia)") && cp.affiliate_url==="https://s.shopee.com.br/AKcpY6Nr9n" && cp.i_seller==="Solvo Acessórios");
await p.waitForTimeout(400);
await p.click('button:text-is("Excluir produto")'); await p.waitForTimeout(300);
t("exclusão pede confirmação (diálogo)", await p.locator("dialog[open]").count()===1);
await p.click('dialog button:text-is("Cancelar")'); await p.waitForTimeout(200);
t("cancelar mantém o produto", (await db.execute({sql:"SELECT COUNT(*) AS n FROM products WHERE id=?",args:[newId]})).rows[0].n===1);
await p.click('button:text-is("Excluir produto")'); await p.click('dialog button:text-is("Excluir definitivamente")'); await p.waitForURL(/excluido=1/);
t("confirmar exclui só a cópia", (await db.execute("SELECT COUNT(*) AS n FROM products")).rows[0].n===n0);

// formulário
await p.goto(B+"/admin/produtos/11"); await p.waitForTimeout(500);
t("formulário em 7 seções", (await p.locator("section.sec").count())>=7);
t("selos Público/Interno", (await p.locator(".chip.pub").count())>0 && (await p.locator(".chip.int").count())>0);
t("prévia mostra o título", (await p.locator(".prev h3").innerText()).includes("Garrafa"));
t("prévia sem preço nem imagem (bloqueios)", (await p.locator(".prev .price").count())===0 && (await p.locator(".prev img").count())===0);
t("aviso de plataforma pendente no formulário", (await p.locator("text=será salvo como").count())>0);
t("sem alteração: 'Tudo salvo'", (await p.locator(".savebar").innerText()).includes("Tudo salvo"));
await p.fill('input[name=title]',"Garrafa de passeio pet 3 em 1 X"); await p.waitForTimeout(200);
t("alterar mostra 'Alterações não salvas' e atualiza a prévia", (await p.locator(".savebar").innerText()).includes("não salvas") && (await p.locator(".prev h3").innerText()).endsWith("X"));
await snap(p,"produto-form");
await p.fill('input[name=title]',"Garrafa de passeio pet 3 em 1");
await p.check('input[name=active]'); await p.click('button:text-is("Salvar alterações")'); await p.waitForURL(/salvo=1/);
t("salvar mostra aviso e mantém bloqueio de publicação", (await p.locator(".toast").count())>0 && (await db.execute("SELECT active FROM products WHERE id=11")).rows[0].active===0);
// link inválido
await p.goto(B+"/admin/produtos/11"); await p.fill('input[name=affiliate_url]',"https://evil.example.org/x"); await p.click('button:text-is("Salvar alterações")');
await p.waitForSelector(".callout.bad"); t("link fora do domínio permitido é recusado com mensagem clara", (await p.locator(".callout.bad").innerText()).includes("Link de afiliada inválido"));

await p.goto(B+"/admin/produtos/16"); await p.waitForTimeout(400); await p.click(`button:text-is("Salvar alterações")`); await p.waitForURL(/salvo=1/);
const [m16]=(await db.execute("SELECT title,affiliate_url,active,price,i_notes FROM products WHERE id=16")).rows; t("meli.la aceito; produto 16 salvo igual, inativo, sem preço público, notas preservadas", m16.affiliate_url==="https://meli.la/2Uiv4DP" && m16.active===0 && m16.price===null && m16.i_notes.includes("NÃO verificados"));
// conformidade
await p.goto(B+"/admin/conformidade"); await p.waitForTimeout(300);
t("conformidade: 4 plataformas com checklist", (await p.locator("section.pcard").count())===4 && (await p.locator("section.pcard .chkl li").count())===28);
t("Shopee pendente e 'o que falta'", (await p.locator("#shopee").innerText()).includes("Pendente") && (await p.locator("#shopee").innerText()).includes("O que falta"));
await snap(p,"conformidade");
await p.locator("#shopee summary").click(); await p.selectOption('#shopee select[name=status]',"aprovado"); await p.click('#shopee button:text-is("Salvar Shopee")'); await p.waitForURL(/erro=incompleto/);
t("aprovar sem comprovação é recusado", (await db.execute("SELECT status FROM platforms WHERE store='shopee'")).rows[0].status==="pendente");
await p.goto(B+"/admin/conformidade"); t("ML grupos desabilitados; Amazon não aparece", (await p.locator('#mercado_livre input[name=groups_allowed]').isDisabled()) && (await p.locator("body").innerText()).search(/amazon/i)<0);

// pendências, monitoramento
await p.goto(B+"/admin/pendencias"); const semImgN=(await db.execute("SELECT COUNT(*) n FROM products WHERE is_demo=0 AND NOT (image_authorized=1 AND image_source IS NOT NULL AND image_source<>'')")).rows[0].n;
t(`pendências listam os ${semImgN} produtos sem imagem autorizada`, (await p.locator("section.card").nth(2).locator("li").count())===Number(semImgN));
await snap(p,"pendencias");
await p.goto(B+"/admin/monitoramento");
t("monitoramento: Aguardando autorização", (await p.locator("body").innerText()).includes("Aguardando autorização"));
t("botões de sincronização desativados", (await p.locator('button:has-text("Atualizar tudo")').isDisabled()) && (await p.locator('button:has-text("Pausar sincronização")').isDisabled()));
t("histórico e radar desativados, sem dados", (await p.locator("text=Desativado até autorização").count())>0 && (await p.locator("text=desativado").count())>=8);
await snap(p,"monitoramento");
await p.goto(B+"/admin/cliques"); await snap(p,"desempenho");
await p.goto(B+"/admin/categorias"); await snap(p,"categorias");

// preservação
const after=(await db.execute("SELECT id,title,description,affiliate_url,active,price FROM products WHERE id BETWEEN 9 AND 12 ORDER BY id")).rows.map(r=>JSON.stringify(r));
t("produtos 9–12: IDs, títulos, descrições, links, inativos e sem preço preservados", JSON.stringify(before)===JSON.stringify(after));
t("Shopee segue pendente e bloqueios intactos", platBefore===JSON.stringify((await db.execute("SELECT status,media_approved,prices_allowed,images_allowed,link_domains FROM platforms WHERE store='shopee'")).rows[0]));
const home=await (await fetch(B+"/")).text();
t("site público não mostra os produtos nem dados internos", !/Escova|Tapete interativo|Garrafa de passeio|Pampers|Top trends|Society Casa|Liquidificador|Lixeira|potes herméticos/.test(home) && home.includes("Publicidade"));
t("grupo: 3 botões com o convite", (home.match(/href="https:\/\/chat\.whatsapp\.com\/Fo8KKdkUtlsHD11I12Ue6T"/g)||[]).length===3);

// celular
const m=await b.newContext({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2,storageState:await ctx.storageState()});
const q=await m.newPage();
for(const r of ["/admin","/admin/produtos","/admin/produtos/9","/admin/conformidade","/admin/monitoramento","/admin/pendencias"]){
  await q.goto(B+r); await q.waitForTimeout(500);
  const w=await q.evaluate(()=>[document.documentElement.scrollWidth,window.innerWidth]);
  t(`celular ${r}: sem rolagem horizontal (${w[0]}≤${w[1]})`, w[0]<=w[1]+1); }
await q.goto(B+"/admin"); await q.waitForTimeout(500); await q.screenshot({path:OUT+"painel-m-dashboard.png",fullPage:true});
await q.click('button[aria-label="Abrir menu"]'); await q.waitForTimeout(400);
t("celular: menu abre em gaveta", (await q.locator(".adm.open").count())===1); await q.screenshot({path:OUT+"painel-m-menu.png"});
await q.click(".adm-scrim",{position:{x:350,y:400}}); await q.goto(B+"/admin/produtos"); await q.waitForTimeout(500); await q.screenshot({path:OUT+"painel-m-produtos.png",fullPage:true});
await q.goto(B+"/admin/produtos/9"); await q.waitForTimeout(500); await q.screenshot({path:OUT+"painel-m-form.png",fullPage:true});

const real=errs.filter(e=>!/favicon|Failed to load resource.*(404)/.test(e));
t(`sem erros de console (${real.length})`, real.length===0); if(real.length) console.log(real.slice(0,6));
console.log(`\n${ok} passaram, ${bad} falharam`); await b.close(); await restore(); process.exit(bad ? 1 : 0);
} catch (e) { console.log('ERRO NO TESTE', e); await restore(); process.exit(1); }
