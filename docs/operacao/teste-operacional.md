# Teste operacional (somente dados fictícios) — passo a passo

Nada aqui usa dados reais, APIs de plataformas, IA real ou publicação. A **pausa global** dos agentes começa ATIVA e deve voltar a ficar ativa ao terminar.

**Teste automático equivalente:** `npm run test:operacional` (26 verificações, banco e porta isolados).

## A. Configurar o serviço (sem enviar nada no chat)
1. Painel → **Agentes**. Confirme "Pausa global ATIVA".
2. Digite um nome (ex.: "runtime local") → **Criar serviço** (pede senha recente).
3. Aparecem 3 linhas (`AGENT_SERVICE_ID`, `AGENT_SECRET`, `PANEL_URL`). **Copie direto para o arquivo `runtime/.env.agent`** (crie o arquivo; ele está no `.gitignore`). Elas só aparecem uma vez. **Não cole no chat.**

## B. Iniciar o runtime
Em outro terminal: `npm run runtime`. Ele inicia isolado (só lê `runtime/`, só escreve `runtime/data/`).
Controle por: `npm run runtime:ctl -- status | list | memory teste | enqueue <tipo> '<json>' | pause | resume`.

## C. Roteiro
| # | Ação | Resultado esperado |
|---|---|---|
| 1 | `npm run runtime:ctl -- enqueue entrega_exemplo '{"store":"shopee","titulo":"Arquivo de teste A"}'` | Tarefa fica **pendente** (pausa global ativa) |
| 2 | Painel → Agentes → **Liberar agentes** (confirmar) | Em até ~10 s a tarefa conclui; a entrega aparece em "Entregas" **aguardando revisão** |
| 3 | `... enqueue memoria_nota '{"scope":"teste","text":"nota fictícia"}'` e `... memory teste` | Nota guardada como **proposta** (nunca regra) |
| 4 | `... enqueue provedor_listar '{"store":"shopee"}'` | Tarefa **bloqueada**: a Central nega (permissão "descoberta" não verificada). Correto. |
| 5 | (opcional) Conformidade → Permissões → Shopee → marque "Descoberta automática de ofertas" como permitida **apenas para o teste**, com evidência fictícia; repita o passo 4 | Concluída com itens `[FIXTURE]` sem preço/link. **Depois volte a permissão para "Não verificada".** |
| 6 | Em Entregas: **Baixar para conferir**, depois **Aprovar** (senha recente) e, na outra entrega, **Rejeitar** | Registra quem e quando; **nada é publicado** |
| 7 | **Pausar** o serviço; enfileire uma tarefa; aguarde ~15 s | Continua pendente. **Retomar** → executa |
| 8 | `... pause` / `... resume` | Pausa local também segura a fila |
| 9 | **Pausar todos** (pausa global) | Nada executa. **Deixe assim ao terminar.** |
| 10 | (opcional) **Revogar** o serviço | Credencial deixa de valer na hora |

## Observações honestas
- A pausa vale na próxima consulta do runtime (até ~10 s) e a tarefa em curso termina.
- Se o painel ficar mudo por 60 s, o runtime se pausa sozinho.
- O `provedor_listar` devolve **fixtures fictícias**; nenhuma plataforma é consultada.
