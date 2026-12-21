# Isolamento de rede do runtime — revisão do script e procedimento

Script: `runtime/firewall-windows.ps1`. **Não foi executado como administrador.** Foi revisado e rodado apenas no modo "plano" (sem alterar nada).

## Revisão (o que foi verificado no código)
- **Escopo restrito a um programa:** as regras usam `-Program runtime\bin\node-agente.exe` (uma CÓPIA do node.exe). Regras do Firewall do Windows valem por caminho de programa, então **não afetam** o navegador, o Claude Code, o Codex, o Ollama nem o `node.exe` normal (`npm run dev`, testes, backup).
- **O que bloqueia:** saída para qualquer endereço IPv4 exceto `127.0.0.0/8` (inclui a rede local), saída para a internet IPv6 (palavra-chave "Internet") e toda entrada. O painel em `localhost` continua alcançável.
- **Não mexe em** políticas gerais do firewall, perfis, portas ou outros programas. Não instala nada, não baixa nada.
- **Modo seguro por padrão:** sem parâmetros só mostra o plano. Alterações exigem `-Apply` e administrador (o script verifica e recusa se não for).
- **Reversão:** `-Remove` apaga as 3 regras e a cópia do executável.
- **Teste de isolamento:** `-Test` usa o `node-agente.exe` para tentar conectar em `127.0.0.1:<porta do painel>` (deve conectar, se o painel estiver no ar) e em `1.1.1.1:443` (deve ser bloqueado). Só abre conexão TCP, não envia dados.
- Ajuste feito na revisão: a versão anterior misturava faixas IPv6 de forma não verificável; foi trocada pela palavra-chave `Internet`.

## Limites
- Não testado com direitos de administrador nesta máquina (não autorizado ainda): **a eficácia real só é comprovada após `-Apply` + `-Test`**.
- IPv6 de rede local (fe80::/fc00::) não é bloqueado. Quem iniciar o runtime com outro `node.exe` não terá o bloqueio; por isso `scripts/runtime-start.mjs` usa `runtime\bin\node-agente.exe` automaticamente quando existe.
- Depois de atualizar o Node, rode `-Apply` de novo.

## Procedimento para você (se autorizar)
1. PowerShell **como Administrador**, na pasta do projeto: `powershell -ExecutionPolicy Bypass -File runtime\firewall-windows.ps1` (só mostra o plano).
2. Leia o plano. Se concordar: `... -Apply`.
3. Suba o painel (`npm run dev`) e rode `... -Test`. Esperado: `127.0.0.1:3000 ... CONECTOU` e `1.1.1.1:443 ... BLOQUEADO`.
4. Confirme que o navegador e o `node` normal seguem com internet.
5. Para desfazer: `... -Remove`.
