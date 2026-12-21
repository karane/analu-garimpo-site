# Garimpo Society — clube de curadoria de ofertas de afiliada (NÃO é loja)
Leia também AGENTS.md (Next.js 16 tem mudanças; consulte node_modules/next/dist/docs/). Detalhes em docs/.

## Comandos
- `npm run dev` (porta 3000) · `npm run build` · `npm start`
- `npm run verify` antes de cada commit relevante (build + testes em tests/); `npm run backup`
- Banco local: `garimpo.db` (libsql); testes usam `TURSO_DATABASE_URL=file:<isolado>.db`. Login dev: ver .env.example.
- Testes E2E (Playwright-core + Chrome) ficam no scratchpad da sessão; sempre em banco isolado e porta ≠ 3000.

## Restrições permanentes
- Nunca inventar preço, desconto, avaliação, depoimento, nº de membros ou produto. Preço só com price_verified=1 e dentro de price_ttl_hours (padrão 7 dias, decisão da titular em 17/12/2026; o preço sempre aparece com a data da conferência e, vencido o prazo, o card fica com "Ver o preço de hoje"; criativos do Studio seguem em 24h); desconto só com original_proven=1.
- Rótulo "Publicidade · Link de afiliada" é obrigatório e não desligável. Cliques são só cliques.
- Tudo passa pela Central de Conformidade no servidor (src/lib/governance.js): ausência de informação ≠ autorização.
- Sem scraping, sem chamadas a APIs de afiliados, sem IA externa com dados de plataformas, sem Clarity/GTM/pixels, até permissão válida registrada.
- Segredos só em .env* (fora do Git); nunca em código, logs, chat ou capturas. Nunca exibir valores.
- Não publicar, não criar repositório remoto, não contratar nada sem autorização expressa.
- Não apagar produtos/dados existentes. Preservar o commit c876b22 como referência.
- Classes CSS do admin: usar snv, sfoot, subt, emp, sbrand (evitar colisão com globals.css).

## Diretriz financeira (prioritária): orçamento = R$ 0
Só ferramentas gratuitas/open source, que permitam uso comercial; sem cartão, sem cobrança automática, sem teste que exija pagamento. Reaproveitar o que já existe antes de adicionar dependência; não migrar o que funciona; sem complexidade desnecessária. Se o gratuito não bastar: alternativa gratuita → solução interna segura → documentar a limitação e deixar preparado. Nunca reduzir segurança/conformidade para economizar. Investimento: propor à parte, com justificativa, alternativas gratuitas e custo em R$, sem contratar. Sentry é opcional, só sem custo e com privacidade aprovada; antes, logs/healthchecks internos.

## Commits
Rodapé: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Identidade git local genérica (Garimpo Dev (local)).

## Agentes, Brand DNA e Creative Studio (resumo; detalhes em docs/society-intelligence.md)
- Agentes só no runtime isolado (`runtime/`), nunca no servidor do site; falam com o painel por HMAC; toda ferramenta passa por `checkOperation` (Central). `publicar`/`agendar` por agentes são bloqueados por regra fixa.
- Brand DNA é a única biblioteca de identidade/referências; criativos exigem paleta+tipografia+logotipo aprovados. Agente só propõe; aprovar é humano.
- Creative Studio = layouts HTML/CSS (não IA de imagem). Preço só verificado/permitido; sem desconto; rótulo de publicidade obrigatório; nada é publicado.
- Antes de commit: `npm run verify` (porta 3002 livre; feche servidores de teste antigos).
