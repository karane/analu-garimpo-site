# PRD — Garimpo Society
Clube gratuito de curadoria de ofertas de afiliadas (não é loja). Requisitos centrais: vitrine em vídeo com rótulo de publicidade obrigatório; painel admin; Central de Conformidade com permissões por plataforma; preços/descontos só verificados.
## Restrição financeira prioritária
Orçamento de ferramentas/serviços/infra: R$ 0. Priorizar gratuito, open source, consolidado, com uso comercial permitido; sem cartão nem cobrança automática; sem reduzir segurança. Qualquer investimento é proposto à parte, em R$, com alternativas gratuitas avaliadas.
## Backlog de melhorias (classificação)
Já implementada: governança de permissões, vitrine de vídeo, rótulo de publicidade. Implementar agora: segurança digital (MFA, revogação de sessão, limites), healthcheck interno, docs. Preparar: variantes visuais A/B/C (worktrees), Sentry opcional, ambientes dev/homologação/produção, checklist de produção. Aguardando autorização: publicação, integrações comerciais, qualquer custo. A avaliar: UI UX Pro Max, shadcn/ui MCP, Spec Kit (só se agregarem sem burocracia/custo).

## Society Creative Studio (departamento da Society Intelligence)
Agente criativo orquestrador (pesquisa de referências autorizadas, conceitos originais, carrosséis/posts/stories/reels/criativos, biblioteca e memória criativa, calendário, aprovação humana, nada publicado automaticamente). Planejamento completo: docs/society-intelligence.md. Status: **preparar para o futuro** (etapa 1 sem IA é a primeira entrega). Recursos pagos (API de modelo, geração de imagem por IA): **aguardando autorização** e proposta de custo separada.
## Plataformas
Shopee, Mercado Livre e TikTok Shop (3 plataformas × 20 permissões = 60). Amazon removida do escopo em 10/12/2026; novas plataformas entram via STORE_KEYS/STORES.

## Decisão: Society Intelligence desacoplada do site
Os agentes rodam em ambiente independente (inicialmente processo local, sem custo), com memória, fila, ferramentas e armazenamento próprios; sem acesso ao banco de produção nem a credenciais administrativas. O painel (Creative Studio) só recebe, exibe, revisa, aprova e permite baixar artefatos validados. Pausar/desligar os agentes não afeta o site. Nenhum agente publica. Detalhes: docs/society-intelligence.md.

## Camadas obrigatórias dos agentes + Society Stories
Brand DNA (governança de marca) e consulta obrigatória à Central de Conformidade (fonte única de regras, verificada no servidor) antes de qualquer operação comercial; fluxo de 10 passos; Society Stories com publicação automática desativada. Link clicável em Story: indícios de que só existe pela interface do Business Suite, não pela API (a confirmar na conta). Status: preparar para o futuro / aguardando verificação da conta. Ver docs/society-intelligence.md e docs/society-stories-meta.md.

## Integrações (providers)
Arquitetura aprovada em 11/12/2026 com ressalvas obrigatórias (mocks/fixtures, reais desativadas, credenciais ≠ autorização, schema GraphQL = chamada real, sem assinatura baseada em terceiros, retenção, modo assistido sem bypass). Ver docs/integracoes.md. Dossiê: docs/compliance/dossie-regularizacao.md.
