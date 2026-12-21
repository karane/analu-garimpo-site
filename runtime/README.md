# Runtime dos agentes (independente do site)

Processo separado, **sem acesso ao banco de produção, sem credenciais do site, sem `.env` do projeto**.
Fala com o painel só por HTTP assinado (HMAC) e recebe apenas as variáveis `AGENT_SERVICE_ID`, `AGENT_SECRET`, `PANEL_URL`.
Memória, fila e consumo ficam em `runtime/data/` (SQLite próprio, `node:sqlite`).

Iniciar (com isolamento do Node: só lê `runtime/`, só escreve `runtime/data/`, sem processos filhos/workers/addons):
`node scripts/runtime-start.mjs`

Limites e honestidade: o Node não restringe rede. O isolamento de rede exige regra do firewall do Windows
(`runtime/firewall-windows.ps1`, precisa de administrador, NÃO aplicada automaticamente). Veja docs/society-intelligence.md.
Nesta fase só existem providers de **teste (mocks/fixtures)**; nada real é chamado.
