// Verificação padrão antes de cada commit relevante: npm run verify
// 1) build  2) governança (banco isolado, porta 3002)  3) regressões do painel (precisam do `npm run dev` na 3000)
import { spawnSync } from "node:child_process";
const run = (label, cmd, args) => { console.log(`\n=== ${label} ===`); const r = spawnSync(cmd, args, { stdio: "inherit", shell: true }); return r.status === 0; };
const results = [];
results.push(["build", run("Build de produção", "npm", ["run", "build"])]);
results.push(["governança", run("Governança (isolado)", "node", ["tests/governance.mjs"])]);
 results.push(["segurança", run("Segurança (isolado)", "node", ["tests/security.mjs"])]);
 results.push(["backup", run("Backup e restauração (isolado)", "node", ["tests/backup.mjs"])]);
results.push(["agentops", run("Operações de agentes → permissões", "node", ["tests/agentops.mjs"])]);
results.push(["agentgov", run("Governança dos agentes (integração, banco isolado)", "node", ["--import", "./tests/lib/alias.mjs", "tests/agentgov.mjs"])]);
results.push(["backupbrand", run("Backup/restauração do Brand DNA", "node", ["--import", "./tests/lib/alias.mjs", "tests/backupbrand.mjs"])]);
results.push(["runtime", run("Runtime dos agentes (isolado)", "node", ["tests/runtime.mjs"])]);
results.push(["agentapi", run("Canal runtime-painel (HMAC, entrega, runtime real)", "node", ["tests/agentapi.mjs"])]);
results.push(["models", run("Interface de modelos de IA (mock/local stub)", "node", ["tests/models.mjs"])]);
results.push(["operacional", run("Teste operacional ponta a ponta", "node", ["tests/operacional.mjs"])]);
results.push(["estatico", run("Site estático (regras de build, prazo de 7 dias, mídia)", "node", ["tests/estatico.mjs"])]);
results.push(["oferta", run("Cadastro de oferta, mídia e regra de preço", "node", ["tests/oferta.mjs"])]);
results.push(["pacote", run("Semeadura da grade a partir de pacote", "node", ["tests/pacote.mjs"])]);
results.push(["pagina", run("Página da Analu e Pixel desligado", "node", ["tests/pagina.mjs"])]);
results.push(["perfil", run("Perfil público (links e vídeos)", "node", ["tests/profile.mjs"])]);
results.push(["studio", run("Creative Studio (render real)", "node", ["--import", "./tests/lib/alias.mjs", "tests/studio.mjs"])]);
results.push(["studioui", run("Creative Studio, referências e calendário no navegador", "node", ["tests/studioui.mjs"])]);
results.push(["brand", run("Brand DNA (lib + painel)", "node", ["--import", "./tests/lib/alias.mjs", "tests/brand.mjs"])]);
results.push(["brandui", run("Brand DNA no navegador", "node", ["tests/brandui.mjs"])]);
let dev = true; try { await fetch("http://localhost:3000/admin/login"); } catch { dev = false; }
if (dev) { results.push(["painel", run("Painel (dev server)", "node", ["tests/e2e/painel.mjs"])]); results.push(["breadcrumbs", run("Breadcrumbs e contraste", "node", ["tests/e2e/crumbs.mjs"])]); }
else console.log("\n(painel/breadcrumbs NÃO executados: suba `npm run dev` na porta 3000)");
console.log("\nResumo:"); for (const [n, ok] of results) console.log(" ", ok ? "OK   " : "FALHA", n);
process.exit(results.every(([, ok]) => ok) ? 0 : 1);
