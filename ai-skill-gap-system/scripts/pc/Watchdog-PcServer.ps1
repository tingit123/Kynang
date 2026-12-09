# Watchdog-PcServer.ps1 — Lightweight bounded watchdog respecting desired_state=STOPPED (V10 P09)
param([switch]$Once)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Continue'

. (Join-Path $PSScriptRoot 'Common-PcServer.ps1')

$paths = Get-KynangPaths -ScriptDir $PSScriptRoot
$logFile = Join-Path $paths.LogDir ("watchdog_" + (Get-Date -Format 'yyyyMMdd') + '.log')

function Invoke-WatchdogCheck {
    $desired = Get-DesiredState -Path $paths.DesiredState
    if ($desired -ne 'RUNNING') {
        Write-KynangLog -LogFile $logFile -Message "Desired state is '$desired' (intentional stop). Watchdog taking no action."
        return
    }
    if (-not (Test-DockerLinuxReady)) {
        Write-KynangLog -LogFile $logFile -Level 'WARN' -Message 'Docker Linux Engine down while desired_state=RUNNING; skipping blind restart.'
        return
    }
    $envMap = Read-DotEnvFile -EnvPath $paths.EnvFile
    $port = if ($envMap.ContainsKey('PC_GATEWAY_PORT')) { $envMap['PC_GATEWAY_PORT'] } else { '18080' }

    $localOk = $false
    try {
        $r = Invoke-WebRequest -Uri "http://127.0.0.1:$port/health/ready" -UseBasicParsing -TimeoutSec 5
        if ($r.StatusCode -eq 200) { $localOk = $true }
    } catch {}

    if (-not $localOk) {
        Write-KynangLog -LogFile $logFile -Level 'WARN' -Message 'Local API/gateway unhealthy; restarting core-api and caddy-pc (preserving healthy mysql-db)...'
        Invoke-KynangCompose -Paths $paths -ComposeArgs @('up', '-d', '--no-build', 'core-api', 'caddy-pc') | Out-Null
    }

    $hasConfig = Test-Path -LiteralPath $paths.TunnelConfig
    $hasToken = Test-Path -LiteralPath $paths.TunnelToken
    if (($hasConfig -or $hasToken) -and -not (Test-CloudflaredRunning -Paths $paths)) {
        Write-KynangLog -LogFile $logFile -Level 'WARN' -Message 'cloudflared stopped while desired_state=RUNNING; restarting tunnel connector only (DB untouched)...'
        $cfExe = Get-CloudflaredExe -Paths $paths
        $tunnelName = if ($envMap.ContainsKey('CLOUDFLARED_TUNNEL_NAME') -and $envMap['CLOUDFLARED_TUNNEL_NAME']) { $envMap['CLOUDFLARED_TUNNEL_NAME'] } else { 'kynang-pc-api' }
        if ($cfExe) {
            $cfArgs = if ($hasConfig) {
                @('tunnel', '--no-autoupdate', '--config', $paths.TunnelConfig, 'run', $tunnelName)
            } else {
                @('tunnel', '--no-autoupdate', 'run', '--token-file', $paths.TunnelToken)
            }
            $proc = Start-Process -FilePath $cfExe -ArgumentList $cfArgs `
                -WindowStyle Hidden -RedirectStandardOutput (Join-Path $paths.LogDir 'cloudflared_stdout.log') `
                -RedirectStandardError (Join-Path $paths.LogDir 'cloudflared_stderr.log') -PassThru
            Set-Content -LiteralPath $paths.TunnelPidFile -Value $proc.Id -Encoding ASCII
        }
    }
}

Invoke-WatchdogCheck
if ($Once) { exit 0 }

$backoff = 60
while ($true) {
    Start-Sleep -Seconds $backoff
    Invoke-WatchdogCheck
}
