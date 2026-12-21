# Runtime dos agentes: isolamento e canal com o painel (11/12/2026)

## O que existe e funciona hoje
**Runtime** (`runtime/`, iniciado por `npm run runtime`): processo Node separado do site, com fila persistente, memória, controle de execução e consumo, ferramentas e providers **de teste (mocks)**. Ele **não** é um agente de IA: não há modelo de linguagem, não há pesquisa real, não há criação de criativos. É a infraestrutura em que isso será encaixado.

### Isolamento (efetivo e testado)
Iniciado por `scripts/runtime-start.mjs` com o modelo de permissões do Node:
- só lê `runtime/`, só escreve `runtime/data/`; **não lê** `garimpo.db`, `.env*`, `src/`, `package.json`;
- sem processos filhos, workers, addons nem WASI;
- ambiente por **lista branca** (`scripts/runtime-env.mjs`): recebe só `AGENT_SERVICE_ID`, `AGENT_SECRET`, `PANEL_URL`. Nenhum `TURSO_*`, `AUTH_SECRET`, `ADMIN_*`;
- memória/fila/consumo em SQLite próprio (`node:sqlite`, embutido);
- o runtime só conversa com o painel por HTTP assinado e **pergunta ao painel** se cada ferramenta pode rodar (não tem como decidir sozinho);
- `publicar` e `agendar` não existem no runtime (definir ferramenta com essas operações é recusado).
Testes: `tests/runtime.mjs` roda uma sonda DENTRO do processo isolado e confirma que ler o banco/.env/código do site, escrever fora de `runtime/data`, abrir processo filho e abrir worker são negados.

### Limites honestos
- **Rede:** o Node não restringe rede. Sem regra de firewall, código malicioso dentro do runtime poderia falar com a internet. `runtime/firewall-windows.ps1` cria uma regra de bloqueio de saída para uma cópia do `node.exe` usada só pelo runtime (exige administrador; **não foi aplicado nem testado nesta máquina**; decisão sua). Enquanto não aplicado, a mitigação é: o runtime não contém código de rede além do cliente do painel (destino fixo local; `https` remoto só com `ALLOW_REMOTE_PANEL=1`) e nenhuma ferramenta real existe.
- Não é um sandbox de sistema operacional (sem contêiner/VM). Permissões do Node reduzem muito, mas uma vulnerabilidade do próprio Node poderia escapar. Docker/WSL2 ficam como evolução avaliada.
- As **declarações** de uso (IA, imagem, preço…) vêm do runtime; o servidor confere contra as permissões, mas não consegue provar que o agente declarou tudo. Por isso toda entrega vai para revisão humana.

### Conteúdo não confiável (prompt injection)
`runtime/lib/untrusted.mjs`: todo conteúdo externo é embrulhado e marcado; instruções suspeitas são **sinalizadas e nunca obedecidas**; tarefas só nascem de `humano`, `agendamento` ou `sistema`; conteúdo externo não escolhe ferramenta, caminho nem destino de envio; payload de tarefa não pode ser conteúdo externo; memória originada de conteúdo externo fica `nao_confiavel` e aprendizado nasce `proposta` (promoção só por pessoa no Brand DNA). Heurísticas ajudam, **não são garantia**; a garantia vem de a execução depender da Central + revisão humana, não de o modelo "entender".

## Canal runtime → painel (HMAC)
Rotas: `GET /api/agent/controle`, `POST /api/agent/permissao`, `POST /api/agent/entrega`.
Cabeçalhos: `X-Agent-Id` (serviço individual `svc-…`), `X-Timestamp` (ms), `X-Nonce` (16 bytes hex), `X-Idempotency-Key`, `X-Signature` = HMAC-SHA256 de `MÉTODO\nCAMINHO\nTIMESTAMP\nNONCE\nIDEM\nSHA256(corpo)`.
- Expiração ±5 min; nonce único por serviço (replay → 401); falhas repetidas por serviço → 429; limite por minuto por serviço.
- Idempotência: mesma chave+mesmo conteúdo devolve o original; conteúdo diferente → 409.
- Entrega: corpo ≤ 8 MB, arquivo ≤ 5 MB (por serviço), cota total por serviço; tipo conferido pelos bytes (PNG/JPG/WebP/PDF; SVG e HTML recusados); hash conferido; **revalidação da Central e do Brand DNA no recebimento**; arquivo em `agent-inbox/` (privado, nome = hash, nunca executado nem servido pelo site) com status `aguardando_revisao`. Baixar/aprovar/rejeitar: só administradora logada; aprovar pede senha recente e **não publica nada**.
- Credenciais: geradas no painel (Agentes), mostradas uma vez, guardadas no banco **cifradas** (AES-256-GCM, chave derivada de `AUTH_SECRET`; trocar `AUTH_SECRET` exige rotacionar os serviços). Rotação e revogação valem na hora. Pausa global (padrão: **pausado**) e por serviço; o runtime consulta e, sem resposta recente, se pausa sozinho.
- Auditoria: `security_log` (cadeia de hash) registra criação/rotação/revogação, falhas de autenticação, replay, entregas recebidas/recusadas/aprovadas; decisões de permissão em `permission_log`.
Testes: `tests/agentapi.mjs` (54 casos, servidor real + runtime real).

## Como usar
1. Painel → Agentes → "Criar serviço" (pede senha recente) → copiar as 3 linhas para `runtime/.env.agent` (fora do Git).
2. Painel → Agentes → "Liberar agentes" (a pausa global começa ligada).
3. `npm run runtime`.
