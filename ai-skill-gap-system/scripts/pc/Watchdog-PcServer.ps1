# Watchdog-PcServer.ps1 — Bounded recovery watchdog respecting desired_state=STOPPED (V11 F11-03)
# Uses shared mutex to avoid racing startAll/stopAll/updateAll/backupAll.
# Never blindly restarts healthy mysql-db for tunnel/API hiccups.
param([switch]$Once)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Continue'

. (Join-Path $PSScriptRoot 'Common-PcServer.ps1')

$paths = Get-KynangPaths -ScriptDir $PSScriptRoot
$logFile = Join-Path $paths.LogDir ("watchdog_" + (Get-Date -Format 'yyyyMMdd') + '.log')

function Get-ContainerHealthStatus {
    param([string]$ContainerName)
    $st = & docker inspect --format '{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' $ContainerName 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $st) { return 'missing|none' }
    return $st.Trim()
}

function Invoke-WatchdogCheck {
    $mutex = Acquire-KynangMutex -TimeoutSeconds 5
    if ($null -eq $mutex) {
        Write-KynangLog -LogFile $logFile -Message 'Lifecycle mutex busy (start/stop/update in progress); skipping watchdog cycle.'
        return 0
    }
    try {
        $desired = Get-DesiredState -Path $paths.DesiredState
        if ($desired -ne 'RUNNING') {
            Write-KynangLog -LogFile $logFile -Message "Desired state is '$desired' (intentional stop/maintenance). Watchdog taking no action."
            return 0
        }

        if (-not (Test-DockerLinuxReady)) {
            Write-KynangLog -LogFile $logFile -Level 'WARN' -Message 'Docker Linux Engine down while desired_state=RUNNING; attempting bounded Docker Desktop recovery...'
            if (-not (Ensure-DockerDesktopReady -LogFile $logFile -TimeoutSeconds 120)) {
                Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message 'Docker recovery failed; manual Docker Desktop check required.'
                return 11
            }
        }

        $envMap = Read-DotEnvFile -EnvPath $paths.EnvFile
        $port = if ($envMap.ContainsKey('PC_GATEWAY_PORT') -and $envMap['PC_GATEWAY_PORT']) { $envMap['PC_GATEWAY_PORT'] } else { '18080' }

        # 1. Verify MySQL first (only start if stopped, never blindly restart healthy DB)
        $dbState = Get-ContainerHealthStatus -ContainerName 'kynang-pc-server-mysql-db-1'
        if ($dbState -notlike 'running|healthy') {
            Write-KynangLog -LogFile $logFile -Level 'WARN' -Message "mysql-db state=$dbState; attempting safe up -d --no-build --wait mysql-db..."
            $rc = Invoke-KynangCompose -Paths $paths -ComposeArgs @('up', '-d', '--no-build', '--wait', 'mysql-db')
            if ($rc -ne 0) {
                Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message "mysql-db recovery failed (exit=$rc)."
                return 15
            }
        }

        # 2. Verify Core API & Caddy local readiness; restart ONLY unhealthy containers
        $localOk = $false
        try {
            $r = Invoke-WebRequest -Uri "http://127.0.0.1:$port/health/ready" -UseBasicParsing -TimeoutSec 5
            if ($r.StatusCode -eq 200) { $localOk = $true }
        } catch {}

        if (-not $localOk) {
            $apiState = Get-ContainerHealthStatus -ContainerName 'kynang-pc-server-core-api-1'
            $caddyState = Get-ContainerHealthStatus -ContainerName 'kynang-pc-server-caddy-pc-1'
            Write-KynangLog -LogFile $logFile -Level 'WARN' -Message "Local gateway unhealthy (core-api=$apiState, caddy-pc=$caddyState); restarting unhealthy service(s) while keeping mysql-db untouched..."
            if ($apiState -like '*unhealthy*' -or $apiState -notlike 'running|*') {
                Invoke-KynangCompose -Paths $paths -ComposeArgs @('restart', 'core-api') | Out-Null
            }
            if ($caddyState -like '*unhealthy*' -or $caddyState -notlike 'running|*') {
                Invoke-KynangCompose -Paths $paths -ComposeArgs @('restart', 'caddy-pc') | Out-Null
            }
            Invoke-KynangCompose -Paths $paths -ComposeArgs @('up', '-d', '--no-build', '--wait', 'core-api', 'caddy-pc') | Out-Null
        }

        # 3. Verify Cloudflare Named Tunnel connector (Docker preferred, native fallback)
        $dockerTunnelCfg = Join-Path $paths.ConfigDir 'cloudflared.docker.yml'
        if (Test-Path -LiteralPath $dockerTunnelCfg) {
            $cfState = Get-ContainerHealthStatus -ContainerName 'kynang-pc-server-cloudflared-1'
            if ($cfState -notlike 'running|*') {
                Write-KynangLog -LogFile $logFile -Level 'WARN' -Message "Docker cloudflared state=$cfState; restarting tunnel connector only (DB untouched)..."
                Invoke-KynangCompose -Paths $paths -ComposeArgs @('--profile', 'tunnel', 'up', '-d', '--no-build', 'cloudflared') | Out-Null
            }
        } else {
            $hasConfig = Test-Path -LiteralPath $paths.TunnelConfig
            $hasToken = Test-Path -LiteralPath $paths.TunnelToken
            if (($hasConfig -or $hasToken) -and -not (Test-CloudflaredRunning -Paths $paths)) {
                Write-KynangLog -LogFile $logFile -Level 'WARN' -Message 'Native cloudflared stopped while desired_state=RUNNING; restarting tunnel connector only...'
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
        return 0
    } finally {
        Release-KynangMutex -Mutex $mutex
    }
}

$rc = Invoke-WatchdogCheck
if ($Once) { exit $rc }

$backoff = 60
$maxBackoff = 300
while ($true) {
    $jitter = Get-Random -Minimum 0 -Maximum 15
    Start-Sleep -Seconds ($backoff + $jitter)
    $rc = Invoke-WatchdogCheck
    if ($rc -eq 0) { $backoff = 60 } else { $backoff = [Math]::Min($maxBackoff, $backoff * 2) }
}
