# Agenda o backup diário no Agendador de Tarefas do Windows (gratuito, local). Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\agendar-backup.ps1 -Hora 03:00
# Para remover: schtasks /Delete /TN "GarimpoSociety-Backup" /F
param([string]$Hora = "03:00")
$proj = Split-Path -Parent $PSScriptRoot
$cmd = "cmd /c cd /d `"$proj`" && node scripts\backup.mjs"
schtasks /Create /TN "GarimpoSociety-Backup" /TR $cmd /SC DAILY /ST $Hora /F
