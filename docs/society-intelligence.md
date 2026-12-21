# Society Intelligence — planejamento oficial
Orçamento adicional: R$ 0 (ver CLAUDE.md). Fase 1: Orquestrador, Conformidade, Curadoria, Conteúdo. Nenhum agente aprova a própria permissão, altera regras permanentes, aumenta orçamento ou desativa segurança. Pausa individual e global; log de decisões; aprovação humana para tudo que for crítico. Nada é publicado automaticamente.

## Departamento: Society Creative Studio (proposta — NÃO implementado)
Um único agente orquestrador com funções especializadas (pesquisa, conceito, redação, composição visual, vídeo, revisão de conformidade). Começa simples; só se divide se houver necessidade comprovada.

### Arquitetura proposta
1. **Entrada**: pedido na conversa do painel, ou rotina agendada (frequência e quantidade configuráveis; só gera *sugestões*).
2. **Contexto (somente leitura)**: catálogo (produtos, categorias, links, histórico de publicações), Central de Conformidade (consulta `checkPermission` no servidor), Biblioteca Criativa. O agente nunca recebe credenciais, acesso ao banco de produção, ao computador ou a ferramentas de publicação.
3. **Pesquisa**: só fontes autorizadas — links e métricas que a diretoria cola/importa manualmente, APIs oficiais quando houver permissão, páginas públicas permitidas pelos termos. Sem scraping, sem endpoints não oficiais. Todo conteúdo externo é dado não confiável (sem executar instruções contidas nele).
4. **Produção**: conceito → roteiro/legenda/CTA → composição visual → pré-visualização → revisão de conformidade (rótulo "Publicidade", direitos de imagem, preço/desconto só verificados) → fila de aprovação.
5. **Saída**: rascunhos versionados; exportação manual de PNG/MP4. Publicação é sempre manual.

### Tecnologias gratuitas e o que realmente entregam
| Necessidade | Opção | Situação / limitação |
|---|---|---|
| Carrosséis, posts, stories, capas | HTML/CSS ou SVG renderizados em PNG com Playwright (já no projeto) | Viável hoje; qualidade profissional depende de bons templates da marca. Custo R$ 0 |
| Redimensionar/otimizar imagens | Sharp (open source) | Viável; confirmar licença/dependências nativas antes de instalar |
| Vídeo curto (slideshow animado, legendas, trilha própria) | FFmpeg (open source) + quadros renderizados | Viável para montagem simples; instalação local e verificação de licença necessárias. Edição complexa não é realista |
| Texto/ideias/roteiros | Claude/modelos aos quais já temos acesso, via esta própria sessão | Assinatura do ChatGPT/Claude NÃO inclui API automaticamente. Rotina 100% autônoma sem API paga **não é garantida**: sem API gratuita comprovada, o modo recorrente fica como "preparado e desativado" (gera fila a partir de regras locais, texto revisado em sessão) |
| Geração de imagens por IA | Modelos locais open source (exigem GPU e checagem de licença) ou APIs oficiais | Não há opção gratuita, oficial e de qualidade confirmada. Fica **desativada**; imagens usam fotos próprias/autorizadas, ilustração vetorial e tipografia. Avaliar à parte |
| Pesquisa Instagram/TikTok/Pinterest | Importação manual de links e métricas verificadas; APIs oficiais se aprovadas | Raspagem automática é vedada. Não afirmar "viral" sem métrica verificada |
| Calendário/biblioteca/histórico | SQLite (libsql) já existente | R$ 0 |

### Memória persistente
Tabelas (futuras): `cs_assets` (identidade visual, referências com link e métrica verificada + data), `cs_creatives` e `cs_versions` (versões, status aprovado/rejeitado, motivo), `cs_learnings` (propostos pelo agente → só viram regra permanente com aprovação da diretoria), `cs_published_products` (impede repetir produto sem autorização), `cs_results` (resultados informados/verificados). O agente consulta a biblioteca antes de produzir; não escreve regras permanentes.

### Execução recorrente
Agendador local simples (script + tarefa agendada do Windows ou cron), com limites: nº de sugestões por execução, teto de uso, pausa global. Cada execução registra log. Sem serviço pago.

### Segurança
Prompt injection: conteúdo externo marcado e isolado; saída do agente validada contra schema; ferramentas em lista fechada (ler catálogo, gravar rascunho). Sem execução de comandos arbitrários. Direitos autorais: só mídia própria/licenciada, com origem registrada. LGPD: sem dados pessoais de terceiros na biblioteca.

### Plano por etapas
1. Biblioteca Criativa + identidade visual + checklist/regras (sem IA).
2. Templates HTML/SVG → PNG (carrossel, post, story, capa) com revisão de conformidade e versões.
3. Conversa assistida no painel + banco de ideias + calendário editorial.
4. Exportação de vídeo simples com FFmpeg.
5. Recorrência configurável (somente se houver acesso oficial viável a um modelo) .
6. Geração de imagem por IA (somente após avaliação separada de licença/custo/permissão).

### Custos adicionais previstos
R$ 0. Itens que exigiriam gasto (API de modelo, geração de imagem por IA) ficam desativados e serão propostos à parte em R$.

## DECISÃO DE ARQUITETURA (10/12/2026): execução desacoplada
Os agentes **não rodam dentro do servidor do site nem do painel**. Orçamento adicional: R$ 0.

### Visão
```
[Painel / Creative Studio]  <--API interna autenticada-->  [Society Intelligence Runtime]
  recebe, mostra, revisa,                                    processo independente, local
  aprova, baixa                                              fila · memória · ferramentas · biblioteca
        |                                                     · armazenamento de trabalho próprios
   banco do site (produção)  ✗ sem acesso do runtime          |
        └── "caixa de entrada" (tabela/arquivos validados) <--┘  só entrega artefatos
```
### Componentes
1. **Runtime independente** (projeto/pasta/processo separados, banco SQLite próprio `intelligence.db`, pasta de trabalho própria). Pode ser pausado, reiniciado ou desligado sem afetar o site.
2. **Fila de tarefas** no banco do runtime (estados: pendente, em execução, aguardando revisão, falha, cancelada), com limite de tentativas e de custo por tarefa.
3. **Ferramentas em lista fechada**: ler catálogo (via API de leitura), consultar permissões (via API), gerar peças (HTML/SVG → PNG com Playwright), montar vídeo simples (FFmpeg), gravar rascunho. Sem shell livre, sem rede aberta (somente fontes aprovadas), sem acesso a credenciais.
4. **Comunicação** (somente entre runtime e painel):
   - Runtime → painel: `POST /api/intel/entrega` com token de serviço próprio (segredo curto, só dessa função), assinatura HMAC do corpo + carimbo de tempo + nonce (anti-replay), validação de esquema, limite de tamanho e de taxa, log de auditoria.
   - Painel → runtime: leitura de status/fila e comandos permitidos (pausar, retomar, cancelar, solicitar alteração) por API local autenticada em porta apenas de loopback.
   - O runtime **nunca** recebe cookie/sessão de administradora nem credenciais do banco de produção; o painel nunca executa conteúdo vindo do runtime.
5. **Arquivos produzidos**: o runtime grava em pasta de saída; ao entregar, o painel valida tipo real do arquivo (assinatura de bytes, não só extensão), tamanho, dimensões, ausência de conteúdo ativo (SVG sanitizado/rasterizado), e só então expõe para visualização/download. Nada é publicado: publicação continua manual.
6. **Memória persistente** no runtime: biblioteca criativa, preferências, aprovados/rejeitados com motivo, aprendizados *propostos* (viram regra permanente só com aprovação da diretoria no painel).
7. **Execução recorrente**: agendador do próprio sistema (Agendador de Tarefas do Windows) inicia o runtime em horários configuráveis; trava de instância única, teto de tarefas por execução, pausa global (arquivo/flag lida a cada passo).
8. **Recuperação**: tarefas retomáveis (idempotentes), backup diário local do `intelligence.db` e da biblioteca, reinício seguro após falha, tarefas "presas" expiram.
9. **Controle de custos**: R$ 0 por padrão; qualquer chamada a API paga fica desativada; contadores de uso por tarefa e teto mensal configurável (padrão 0).
10. **Isolamento do projeto**: usuário/pasta/portas/segredos exclusivos da Garimpo Society; nenhum dado ou credencial de outros negócios.

### Alternativas de ambiente avaliadas (todas gratuitas)
| Opção | Isolamento | Complexidade | Veredito |
|---|---|---|---|
| Processo Node separado, pasta própria, usuário comum | Médio (isolamento por processo e permissões do SO) | Baixa | **Escolha inicial** |
| WSL2 (Linux no Windows) | Bom (sistema de arquivos próprio) | Média | Boa evolução para quando houver FFmpeg/ferramentas Linux |
| Docker Desktop | Muito bom (container, rede restrita) | Média/alta; **verificar se o uso comercial do Docker Desktop é permitido para o porte da empresa antes de instalar** | Opcional; só após verificação de licença |
| Hospedagem em nuvem | Alto | Cobrança | Fora do escopo (R$ 0) |
Máquina sempre ligada não é garantida: execução recorrente depende do computador estar ligado (limitação documentada).

### Segurança dos agentes
Conteúdo externo = dado não confiável (nunca instruções); saída validada por esquema; sem publicação; sem alteração de permissões, regras ou orçamento; pausa individual/global; log de decisões; toda entrega passa pela Central de Conformidade no servidor.

## CAMADAS OBRIGATÓRIAS E TRANSVERSAIS (todos os agentes)
### Camada 1 — Governança de marca: Brand DNA
Biblioteca central (no painel, versionada, com histórico de alterações e aprovações): paleta oficial com códigos, tipografias autorizadas, logotipos e assinaturas, referências visuais aprovadas, publicações existentes do Instagram (importadas/coladas pela diretoria), padrões de composição, linguagem e tom de voz, exemplos aprovados/rejeitados com motivo, preferências da diretoria, regras para Stories, carrosséis, Reels e anúncios. **Consulta obrigatória antes de qualquer criação** (a ferramenta de criação recusa executar sem uma versão válida do Brand DNA). Criatividade dentro da identidade: vários padrões de composição aprovados, rodízio para evitar aparência repetitiva; aprendizados novos só viram regra com aprovação humana.
### Camada 2 — Governança de conformidade
A **Central de Conformidade é a única fonte de regras**: não existe segunda biblioteca. Antes de pesquisar, coletar, armazenar, gerar, editar, exportar, agendar ou publicar, o runtime chama a API de verificação do painel (`checkPermission(plataforma, operação, produto, canal)`), executada **no servidor/camada confiável**, não nas instruções do modelo. Ausente, vencida, proibida ou não verificada ⇒ operação bloqueada. Agentes não alteram, aprovam nem flexibilizam permissões (sem credencial de escrita nessa tabela).
### Fluxo de produção
1 Brand DNA e regras vigentes → 2 pesquisa autorizada → 3 produtos elegíveis → 4 validação de informações comerciais → 5 criação → 6 revisão visual → 7 revisão de conformidade → 8 aprovação humana → 9 revalidação antes de qualquer publicação → 10 registro de evidências e resultados.
### Society Stories
Cada Story: identidade visual, mídia autorizada, informações verificadas, rótulo de publicidade legível, link de afiliada do próprio produto (nunca substituído), origem das informações, data de criação e validade, status de conformidade e de aprovação. Publicação automática **desativada** até haver integração oficial, testada e autorizada. Investigação Meta: docs/society-stories-meta.md.

## Fase 1 — andamento (11/12/2026)
- **Feito:** API de verificação para agentes `checkOperation(plataforma, operação, opções)` (src/lib/governance.js) + tabela operação→permissões (src/lib/agent-ops.js, módulo puro, 14 testes em tests/agentops.mjs). Exige TODAS as permissões da operação, consulta o banco, falha fechada; `publicar` e `agendar` por agentes são bloqueados por regra fixa. A Central de Conformidade segue como única fonte de regras.
- **Próximo:** biblioteca Brand DNA (recusa criar sem DNA válido), entrega autenticada HMAC+nonce com validação de arquivos, providers com mocks, runtime separado (fila/memória próprias).

### Governança dos agentes (finalizada) e Brand DNA (11/12/2026)
- **Todas as ferramentas passam pela governança:** `src/lib/agent-tools.js` é o único caminho. `defineAgentTool` recusa ferramenta sem operação válida; `runAgentTool` consulta `checkOperation` a CADA execução, grava a decisão na trilha `permission_log` (cadeia de hash) e entrega `ctx.guard()` para reverificar entre etapas (revogação no meio da tarefa interrompe). Falha do banco = bloqueio. Teste estático proíbe código em `src/agents/` de importar banco/rede/arquivos direto. Limite honesto: em JavaScript não há como impedir tecnicamente um desenvolvedor de ignorar o wrapper; a proteção é o runtime separado (sem credenciais de produção) + o teste estático + revisão.
- **Brand DNA** (`src/lib/brand.js`, painel `/admin/marca`): 19 tipos (identidade, paleta, tipografia, logotipos, referências, criativos aprovados/rejeitados, checklist, estratégias, padrões, tom de voz, preferências, histórico de produtos, aprendizados). Níveis: regra obrigatória / preferência flexível / hipótese. Nada pré-cadastrado. Agentes só propõem (rascunho + hipótese); aprovar e promover é humano e pede senha recente; itens oficiais exigem "fonte da confirmação". Edição gera nova versão e volta a rascunho. Histórico imutável (gatilhos). Arquivos: PNG/JPG/WebP/PDF até 5 MB, tipo validado pelos bytes, SVG recusado, nome = hash. Criação visual exige paleta+tipografia+logotipo aprovados como regra obrigatória; pesquisa e tarefas administrativas não dependem do Brand DNA.
- **Não existe ainda nenhum agente real operacional.** Há a infraestrutura de governança e o cadastro; o runtime, a fila, a memória e as ferramentas reais ainda não foram construídos.

### Rodada de 11/12/2026 (parte 2): condições, backup, isolamento, canal e runtime
- **Condições estruturadas** (`src/lib/conditions.js`): tipos verificáveis pelo servidor (canais, retenção máxima, sem IA externa, exige aprovação humana, categorias excluídas) e tipo `humana` (exige evidência registrada por pessoa). Operação automatizada em permissão "com condições" só passa se todas forem verificadas; texto livre sozinho **bloqueia automação**. Fatos declarados pela operação nunca incluem "aprovado por" (vem de pessoa).
- **Backup** inclui `brand-assets/` (todos os arquivos citados por itens e versões, hash a hash); backup com arquivo ausente/alterado é marcado INCONSISTENTE; restauração completa testada.
- **Isolamento e canal:** ver `docs/security/agentes-runtime.md`. Providers de Shopee, Mercado Livre e TikTok Shop existem **só como mocks** (`runtime/lib/providers`), sem preço/desconto/avaliação/link inventados; modo real é recusado no código.
- **Brand DNA para materiais reais:** importação em lote como rascunho (`docs/design/brand-dna-importacao.md`).
- **Ainda não existe:** agente com IA, pesquisa real, Creative Studio e Society Stories (a infraestrutura para recebê-los existe).

### Rodada de 11/12/2026 (parte 3): funcionalidades para a diretoria
- **Teste operacional** (`npm run test:operacional`, guia em `docs/operacao/teste-operacional.md`): painel + runtime real isolado + CLI (`runtime:ctl`), 26 verificações com dados fictícios.
- **Modelos de IA:** interface substituível + avaliação e recomendação (`docs/ia/modelos.md`). **Nenhum modelo real conectado.**
- **Referências e aprendizados** integrados ao Brand DNA (campos estruturados; análise só se autorizada; métricas só com fonte e data; aprendizado permanente só por aprovação humana).
- **Creative Studio v1 + Society Stories + calendário** (`docs/operacao/creative-studio.md`): layouts HTML/CSS → PNG (não é IA de imagem), pacote ZIP, revalidação na aprovação e na exportação.
- **Segurança:** firewall do runtime revisado (`docs/security/firewall-runtime.md`, **não aplicado**), backup de entregas/estúdio com retenção, cifragem local de backups (`docs/security/criptografia-e-chaves.md`).
