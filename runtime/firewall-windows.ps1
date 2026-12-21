# Isolamento de REDE do runtime dos agentes (o Node não restringe rede sozinho).
#
# O QUE FAZ: cria uma cópia do node.exe usada SOMENTE pelo runtime (runtime\bin\node-agente.exe) e cria regras do
# Firewall do Windows que bloqueiam a saída DESSE programa para tudo, exceto o próprio computador (127.0.0.1 / ::1).
# O QUE NÃO FAZ: não toca em outros programas. Regras de firewall são por caminho de programa: o navegador, o Claude Code,
# o Codex, o Ollama, o `node.exe` normal (npm run dev etc.) NÃO são afetados.
#
# MODOS (sem parâmetro = apenas MOSTRA o plano; não altera nada e não precisa de administrador):
#   .\firewall-windows.ps1            -> mostra o que seria feito
#   .\firewall-windows.ps1 -Apply     -> aplica (EXIGE PowerShell como Administrador)
#   .\firewall-windows.ps1 -Test      -> testa o isolamento (127.0.0.1 deve funcionar; internet deve falhar)
#   .\firewall-windows.ps1 -Remove    -> reverte tudo (EXIGE Administrador)
# Depois de atualizar o Node, rode -Apply de novo (a cópia não se atualiza sozinha).
#
# LIMITES CONHECIDOS: endereços IPv6 de rede local (fe80::/fc00::) não são bloqueados por estas regras; o bloqueio de IPv6
# usa a palavra-chave "Internet" do Windows. O isolamento é por programa: quem iniciar o runtime com outro node.exe não o terá.
param([switch]$Apply, [switch]$Remove, [switch]$Test, [string]$Node = (Get-Command node -ErrorAction SilentlyContinue).Source, [int]$PanelPort = 3000)

$ErrorActionPreference = "Stop"
$bin = Join-Path $PSScriptRoot "bin"
$dest = Join-Path $bin "node-agente.exe"
$rules = @("Garimpo runtime - bloquear saida IPv4", "Garimpo runtime - bloquear saida internet", "Garimpo runtime - bloquear entrada")
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

function Show-Plan {
  Write-Host "PLANO (nada foi alterado):"
  Write-Host "  1. Copiar $Node  ->  $dest"
  Write-Host "  2. Regra '$($rules[0])': BLOQUEAR saída de $dest para 0.0.0.0-126.255.255.255 e 128.0.0.0-255.255.255.255 (tudo, menos 127.0.0.0/8)"
  Write-Host "  3. Regra '$($rules[1])': BLOQUEAR saída de $dest para 'Internet' (IPv6 público)"
  Write-Host "  4. Regra '$($rules[2])': BLOQUEAR entrada para $dest"
  Write-Host "  Reversão: .\firewall-windows.ps1 -Remove (como Administrador)"
  Write-Host "  Teste:    .\firewall-windows.ps1 -Test"
}

if ($Remove) {
  if (-not $isAdmin) { Write-Host "Execute como Administrador."; exit 1 }
  foreach ($r in $rules) { Get-NetFirewallRule -DisplayName $r -ErrorAction SilentlyContinue | Remove-NetFirewallRule }
  if (Test-Path $dest) { Remove-Item $dest -Force }
  Write-Host "Regras e cópia removidas."; exit 0
}
if ($Apply) {
  if (-not $isAdmin) { Write-Host "Execute como Administrador (botão direito no PowerShell > Executar como administrador)."; exit 1 }
  if (-not $Node -or -not (Test-Path $Node)) { Write-Host "node.exe não encontrado."; exit 1 }
  New-Item -ItemType Directory -Force $bin | Out-Null
  Copy-Item $Node $dest -Force
  foreach ($r in $rules) { Get-NetFirewallRule -DisplayName $r -ErrorAction SilentlyContinue | Remove-NetFirewallRule }
  New-NetFirewallRule -DisplayName $rules[0] -Direction Outbound -Program $dest -Action Block -RemoteAddress @("0.0.0.0-126.255.255.255", "128.0.0.0-255.255.255.255") | Out-Null
  New-NetFirewallRule -DisplayName $rules[1] -Direction Outbound -Program $dest -Action Block -RemoteAddress "Internet" | Out-Null
  New-NetFirewallRule -DisplayName $rules[2] -Direction Inbound -Program $dest -Action Block | Out-Null
  Write-Host "Regras criadas para $dest. Rode '.\firewall-windows.ps1 -Test' para conferir."; exit 0
}
if ($Test) {
  if (-not (Test-Path $dest)) { Write-Host "Cópia $dest não existe: aplique primeiro (-Apply)."; exit 1 }
  $js = @"
const net = require('net');
const tryConn = (host, port) => new Promise((res) => { const s = net.connect({ host, port, timeout: 3000 }); s.on('connect', () => { s.destroy(); res('CONECTOU'); }); s.on('timeout', () => { s.destroy(); res('BLOQUEADO(timeout)'); }); s.on('error', (e) => res('BLOQUEADO(' + e.code + ')')); });
(async () => { console.log('127.0.0.1:$PanelPort (painel, deve CONECTAR se estiver no ar):', await tryConn('127.0.0.1', $PanelPort)); console.log('1.1.1.1:443 (internet, deve ser BLOQUEADO):', await tryConn('1.1.1.1', 443)); })();
"@
  & $dest -e $js
  Write-Host "Confira também que o navegador e o node normal continuam acessando a internet: (Get-Command node).Source -e `"fetch('https://example.com').then(r=>console.log('node normal OK', r.status))`""
  exit 0
}
Show-Plan
if (-not $isAdmin) { Write-Host "`n(Você NÃO está como administrador: esta execução só mostrou o plano.)" }
