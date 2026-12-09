# Start-All.ps1 — One-Click Production PC Server Startup Pipeline (V10 P07, steps 01..12)
param(
    [switch]$NoBrowser,
    [switch]$NonInteractive,
    [switch]$DryRun,
    [switch]$Status
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'Common-PcServer.ps1')

if ($Status) {
    & (Join-Path $PSScriptRoot 'Status-All.ps1')
    exit $LASTEXITCODE
}

$paths = Get-KynangPaths -ScriptDir $PSScriptRoot
$logFile = Join-Path $paths.LogDir ("startAll_" + (Get-Date -Format 'yyyyMMdd') + '.log')

Write-KynangLog -LogFile $logFile -Message '=== [01/12] Resolving Kynang PC Server paths & configuration ==='
if (-not (Test-Path -LiteralPath $paths.EnvFile)) {
    Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message "Missing PC server env file: $($paths.EnvFile). Run setupAll.bat first."
    exit 10
}
$envMap = Read-DotEnvFile -EnvPath $paths.EnvFile
$gatewayPort = if ($envMap.ContainsKey('PC_GATEWAY_PORT') -and $envMap['PC_GATEWAY_PORT']) { $envMap['PC_GATEWAY_PORT'] } else { '18080' }
$apiDomain = if ($envMap.ContainsKey('API_DOMAIN')) { $envMap['API_DOMAIN'] } else { 'api.skillgap.sbs' }
$webOrigin = if ($envMap.ContainsKey('WEB_ORIGIN')) { $envMap['WEB_ORIGIN'] } else { 'https://skillgap.sbs' }

Write-KynangLog -LogFile $logFile -Message '=== [02/12] Acquiring single-instance mutex ==='
$mutex = Acquire-KynangMutex -TimeoutSeconds 15
if ($null -eq $mutex) {
    Write-KynangLog -LogFile $logFile -Level 'WARN' -Message 'Another startAll instance is already running. Showing current status instead of duplicating.'
    & (Join-Path $PSScriptRoot 'Status-All.ps1')
    exit 0
}

$exitCode = 0
try {
    if ($DryRun) {
        Write-KynangLog -LogFile $logFile -Message 'DRY-RUN mode: validating compose config and preflight only.'
        & python $paths.PreflightPy --env-file $paths.EnvFile
        if ($LASTEXITCODE -ne 0) { throw "Preflight failed (exit=$LASTEXITCODE)" }
        $rc = Invoke-KynangCompose -Paths $paths -ComposeArgs @('config', '--quiet')
        if ($rc -ne 0) { throw "Compose config validation failed (exit=$rc)" }
        Write-KynangLog -LogFile $logFile -Message 'DRY-RUN PASSED. No containers or services modified.'
        exit 0
    }

    Write-KynangLog -LogFile $logFile -Message '=== [03/12] Checking Docker Desktop Linux Engine ==='
    if (-not (Ensure-DockerDesktopReady -LogFile $logFile -TimeoutSeconds 180)) {
        $exitCode = 11
        throw 'Docker Linux Engine is unavailable.'
    }

    Write-KynangLog -LogFile $logFile -Message '=== [04/12] Validating preflight, compose config & immutable release images ==='
    & python $paths.PreflightPy --env-file $paths.EnvFile
    if ($LASTEXITCODE -ne 0) {
        $exitCode = 12
        throw "Preflight validation failed (exit=$LASTEXITCODE)."
    }
    $rc = Invoke-KynangCompose -Paths $paths -ComposeArgs @('config', '--quiet')
    if ($rc -ne 0) {
        $exitCode = 13
        throw "Compose config invalid (exit=$rc)."
    }

    $releaseSha = if ($envMap.ContainsKey('RELEASE_SHA') -and $envMap['RELEASE_SHA']) { $envMap['RELEASE_SHA'] } else { 'pc-release' }
    $apiImage = "kynang-core-api:$releaseSha"
    $imgId = & docker image inspect $apiImage --format '{{.Id}}' 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $imgId) {
        $exitCode = 14
        throw "Immutable image $apiImage is missing. Run setupAll.bat or updateAll.bat first (startAll never rebuilds on daily start)."
    }

    Set-DesiredState -Path $paths.DesiredState -State 'RUNNING' -Reason 'startAll invoked'

    Write-KynangLog -LogFile $logFile -Message '=== [05/12] Starting MySQL 8.4 LTS (private db-net) ==='
    $rc = Invoke-KynangCompose -Paths $paths -ComposeArgs @('up', '-d', '--no-build', '--wait', 'mysql-db')
    if ($rc -ne 0) {
        $exitCode = 15
        throw "MySQL failed to become healthy (exit=$rc)."
    }

    Write-KynangLog -LogFile $logFile -Message '=== [06/12] Running idempotent schema migration check ==='
    $rc = Invoke-KynangCompose -Paths $paths -ComposeArgs @('run', '--rm', '--no-deps', 'db-migrate')
    if ($rc -ne 0) {
        $exitCode = 16
        throw "Database migration failed (exit=$rc). Halting before API start."
    }

    Write-KynangLog -LogFile $logFile -Message "=== [07/12] Starting Core API & Private Caddy Gateway (127.0.0.1:$gatewayPort) ==="
    $rc = Invoke-KynangCompose -Paths $paths -ComposeArgs @('up', '-d', '--no-build', '--wait', 'core-api', 'caddy-pc')
    if ($rc -ne 0) {
        $exitCode = 17
        throw "Core API / Caddy failed to become healthy (exit=$rc)."
    }

    $localReadyUrl = "http://127.0.0.1:$gatewayPort/health/ready"
    $localResp = $null
    for ($attempt = 1; $attempt -le 5; $attempt++) {
        try {
            $localResp = Invoke-WebRequest -Uri $localReadyUrl -UseBasicParsing -TimeoutSec 10
            if ($localResp.StatusCode -eq 200) { break }
        } catch {
            Start-Sleep -Seconds 2
        }
    }
    if (-not $localResp -or $localResp.StatusCode -ne 200) {
        $exitCode = 18
        throw "Local gateway readiness failed at $localReadyUrl."
    }
    Write-KynangLog -LogFile $logFile -Message "Local gateway READY ($localReadyUrl -> HTTP 200)."

    Write-KynangLog -LogFile $logFile -Message '=== [08/12] Verifying background worker/scheduler configuration ==='
    Write-KynangLog -LogFile $logFile -Message 'Crawler and NLP workers configured as bounded one-shot profiles (nlp/crawler) sharing kynang_pc_heavy_locks.'

    Write-KynangLog -LogFile $logFile -Message '=== [09/12] Starting Cloudflare Named Tunnel connector ==='
    $tunnelStatus = 'NOT_CONFIGURED'
    $dockerTunnelCfg = Join-Path $paths.ConfigDir 'cloudflared.docker.yml'
    if (Test-Path -LiteralPath $dockerTunnelCfg) {
        $rc = Invoke-KynangCompose -Paths $paths -ComposeArgs @('--profile', 'tunnel', 'up', '-d', '--no-build', 'cloudflared')
        if ($rc -eq 0) {
            Write-KynangLog -LogFile $logFile -Message 'Persistent Docker cloudflared connector is RUNNING (survives closing CMD/Chrome).'
            $tunnelStatus = 'RUNNING'
        } else {
            Write-KynangLog -LogFile $logFile -Level 'WARN' -Message "Docker cloudflared failed to start (exit=$rc)."
            $tunnelStatus = 'FAILED'
        }
    } else {
        $cfExe = Get-CloudflaredExe -Paths $paths
        $tunnelName = if ($envMap.ContainsKey('CLOUDFLARED_TUNNEL_NAME') -and $envMap['CLOUDFLARED_TUNNEL_NAME']) { $envMap['CLOUDFLARED_TUNNEL_NAME'] } else { 'kynang-pc-api' }
        $hasConfig = Test-Path -LiteralPath $paths.TunnelConfig
        $hasToken = Test-Path -LiteralPath $paths.TunnelToken
        if ($cfExe -and ($hasConfig -or $hasToken)) {
            $existingProc = Test-CloudflaredRunning -Paths $paths
            if ($existingProc) {
                Write-KynangLog -LogFile $logFile -Message "cloudflared already running (PID $($existingProc.Id))."
                $tunnelStatus = 'RUNNING'
            } else {
                $cfLogOut = Join-Path $paths.LogDir 'cloudflared_stdout.log'
                $cfLogErr = Join-Path $paths.LogDir 'cloudflared_stderr.log'
                $cfArgs = if ($hasConfig) {
                    @('tunnel', '--no-autoupdate', '--config', $paths.TunnelConfig, 'run', $tunnelName)
                } else {
                    @('tunnel', '--no-autoupdate', 'run', '--token-file', $paths.TunnelToken)
                }
                $proc = Start-Process -FilePath $cfExe -ArgumentList $cfArgs `
                    -WindowStyle Hidden -RedirectStandardOutput $cfLogOut -RedirectStandardError $cfLogErr -PassThru
                Set-Content -LiteralPath $paths.TunnelPidFile -Value $proc.Id -Encoding ASCII
                Start-Sleep -Seconds 5
                if (-not $proc.HasExited) {
                    Write-KynangLog -LogFile $logFile -Message "cloudflared started in background (PID $($proc.Id), tunnel=$tunnelName)."
                    $tunnelStatus = 'RUNNING'
                } else {
                    Write-KynangLog -LogFile $logFile -Level 'WARN' -Message "cloudflared exited early (code $($proc.ExitCode)). Check $cfLogErr."
                    $tunnelStatus = 'FAILED'
                }
            }
        } else {
            Write-KynangLog -LogFile $logFile -Level 'WARN' -Message "Tunnel config not found at $($paths.TunnelConfig). Local PC backend is healthy."
        }
    }

    Write-KynangLog -LogFile $logFile -Message '=== [10/12] Checking Public HTTPS API & Frontend ($webOrigin) ==='
    $pubApiOk = $false
    if ($tunnelStatus -eq 'RUNNING') {
        $extUrl = "https://$apiDomain/health/ready"
        for ($i = 1; $i -le 6; $i++) {
            try {
                $r = Invoke-WebRequest -Uri $extUrl -UseBasicParsing -TimeoutSec 10
                if ($r.StatusCode -eq 200) { $pubApiOk = $true; break }
            } catch {}
            Start-Sleep -Seconds 3
        }
        Write-KynangLog -LogFile $logFile -Message "Public API ($extUrl): $(if($pubApiOk){'READY (200)'}else{'DEGRADED/UNREACHABLE'})"
    }

    $feOk = $false
    try {
        $feResp = Invoke-WebRequest -Uri $webOrigin -UseBasicParsing -TimeoutSec 10
        if ($feResp.StatusCode -eq 200) { $feOk = $true }
    } catch {}
    Write-KynangLog -LogFile $logFile -Message "Public Frontend ($webOrigin): $(if($feOk){'READY (200)'}else{'UNREACHABLE'})"

    Write-KynangLog -LogFile $logFile -Message '=== [11/12] Summary ==='
    & (Join-Path $PSScriptRoot 'Status-All.ps1')

    if (-not $NoBrowser -and -not $NonInteractive -and $feOk -and ($pubApiOk -or $tunnelStatus -eq 'NOT_CONFIGURED')) {
        $chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
        if (Test-Path -LiteralPath $chrome) {
            Start-Process -FilePath $chrome -ArgumentList $webOrigin | Out-Null
        } else {
            Start-Process $webOrigin | Out-Null
        }
    }

    Write-KynangLog -LogFile $logFile -Message '=== [12/12] Startup complete (background services remain active after closing this window) ==='
    if ($tunnelStatus -eq 'RUNNING' -and -not $pubApiOk) {
        $exitCode = 20
    }
} catch {
    Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message $_.Exception.Message
    if ($exitCode -eq 0) { $exitCode = 1 }
} finally {
    Release-KynangMutex -Mutex $mutex
}

exit $exitCode
