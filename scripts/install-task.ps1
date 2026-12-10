# Registra o servidor no Agendador de Tarefas do Windows (inicia no login do usuário atual).
# Rode no PowerShell, dentro da pasta do repositório: .\scripts\install-task.ps1
$repo = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node).Source
$action = New-ScheduledTaskAction -Execute $node -Argument "--env-file=.env --disable-warning=ExperimentalWarning --import tsx server/main.ts" -WorkingDirectory $repo
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName "PlataformaEstudos" -Action $action -Trigger $trigger -Settings $settings -Description "Servidor da plataforma de estudos" -Force
Write-Host "Tarefa 'PlataformaEstudos' registrada. Ela inicia no próximo login; para iniciar agora: Start-ScheduledTask -TaskName PlataformaEstudos"
