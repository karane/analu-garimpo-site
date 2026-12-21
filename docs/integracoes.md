# Arquitetura de integrações (providers) — aprovada com ressalvas (11/12/2026)
Providers (Shopee, Mercado Livre, TikTok Shop, e outros no futuro) alimentam catálogo, radar de ofertas, Society Intelligence, Creative Studio, Society Stories e painel de desempenho **por uma interface única**, com a Central de Conformidade como fonte única de permissões.
## Regras obrigatórias
1. Desenvolver providers com **mocks e fixtures sintéticas**; integrações reais **desativadas** até a permissão correspondente estar válida (consulta no servidor).
2. Posse de credenciais (ex.: Shopee) **não** é autorização para armazenar, automatizar, processar por IA ou divulgar dados.
3. **Introspecção do schema GraphQL é chamada real** à API: aguarda autorização.
4. **Não implementar assinatura de requisições com base só em documentação de terceiros** (apenas na documentação oficial).
5. Histórico de preços, comissões e demais dados respeitam as permissões de armazenamento e retenção (campo de retenção por permissão).
6. "Modo assistido" não contorna a Central de Conformidade.
7. Provider indisponível ⇒ estado "indisponível"; nunca inventar dados.
8. Links de afiliada fornecidos pela diretoria nunca são alterados por provider.
9. Não capturar sessões autenticadas do Mercado Livre.
10. TikTok Shop: provider preparado (interface + mock), **sem ativação**.
11. Agentes ficam separados do ambiente de produção; orçamento adicional R$ 0.
## Interface sugerida
`Provider { id, store, requiredPermissions: [...], health(), fetchOffer(ref), fetchOffers(query) }` → resultados normalizados `{ source, fetched_at, fields: {valor, origem}, retention_until }`; `runProvider()` verifica `checkPermission` (servidor) antes de qualquer chamada e grava auditoria; fixtures em `tests/fixtures/providers/`. Skeleton atual: `src/lib/connectors/shopee.js` (lança "não implementado").
