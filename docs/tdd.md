# TDD — Garimpo Society
Testes automatizados E2E (Playwright-core) em banco isolado e porta ≠ 3000, com dados fictícios. Suítes: painel (70), breadcrumbs (21), vídeo (31), governança (10: permissão pendente/vencida/proibida/sem evidência bloqueiam publicação e preço). Ferramentas de teste: apenas gratuitas.
Diretriz: R$ 0 — ver CLAUDE.md. Testes devem provar sanitização de eventos antes de qualquer monitoramento externo.

## Verificação padrão antes de cada commit relevante
`npm run verify` = build + governança isolada (tests/governance.mjs, 48 testes) + painel e breadcrumbs (exigem `npm run dev`). Testes ficam versionados em tests/. Creative Studio: testes de sanitização de conteúdo externo e de bloqueio de publicação automática serão pré-requisito da etapa 1.

## Testes exigidos para a Society Intelligence (antes de implementar)
Autenticação e anti-replay da API de entrega (HMAC, carimbo, nonce); rejeição de arquivos com tipo/tamanho/conteúdo inválido (SVG com script, executável renomeado); runtime sem acesso ao banco de produção (teste de permissão de arquivo/rede); pausa global interrompe tarefas; falha do runtime não afeta o site; prompt injection em conteúdo externo não altera ferramentas nem regras; teto de custo R$ 0 bloqueia chamadas pagas.
## Segurança (suíte tests/security.mjs, 41 testes)
Cabeçalhos; MFA TOTP com anti-replay; sessões revogáveis; bloqueio progressivo com chaves em hash; trilhas somente de inserção; reautenticação para ações críticas; auditoria de link de afiliada; XSS, SQL injection, CSRF/origem em cliques; limite de abuso; arquivos sensíveis não servidos.

## Testes das camadas dos agentes (pré-requisito)
Criação recusada sem Brand DNA válido; operação bloqueada com permissão ausente/vencida/proibida/não verificada, por plataforma, produto, canal e operação; agente sem caminho para alterar permissões; link de afiliada do Story idêntico ao cadastro e revalidado na exportação; Story sem rótulo de publicidade rejeitado; preço/oferta vencidos bloqueiam exportação; flag de publicação automática fixa em desligado.
