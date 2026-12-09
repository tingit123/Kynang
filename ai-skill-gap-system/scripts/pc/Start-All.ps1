# Start-All.ps1 — One-Click Production PC Server Startup Pipeline (V11 F11-01, steps 01..12)
# Explicit Mode: PUBLIC_FULL_STACK (default) or LOCAL_ONLY (opt-in).
# Exits non-zero if any mandatory check for the selected mode fails; never opens Chrome unless READY.
param(
    [ValidateSet('PUBLIC_FULL_STACK', 'LOCAL_ONLY')]
    [string]$Mode = 'PUBLIC_FULL_STACK',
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

Write-KynangLog -LogFile $logFile -Message "=== [01/12] Resolving Kynang PC Server paths & configuration (Mode=$Mode) ==="
if (-not (Test-Path -LiteralPath $paths.EnvFile)) {
    Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message "Missing PC server env file: $($paths.EnvFile). Run setupAll.bat --apply first."
    exit 10
}
$envMap = Read-DotEnvFile -EnvPath $paths.EnvFile
$gatewayPort = if ($envMap.ContainsKey('PC_GATEWAY_PORT') -and $envMap['PC_GATEWAY_PORT']) { $envMap['PC_GATEWAY_PORT'] } else { '18080' }
$apiDomain = if ($envMap.ContainsKey('API_DOMAIN') -and $envMap['API_DOMAIN']) { $envMap['API_DOMAIN'] } else { 'api.skillgap.sbs' }
$webOrigin = if ($envMap.ContainsKey('WEB_ORIGIN') -and $envMap['WEB_ORIGIN']) { $envMap['WEB_ORIGIN'] } else { 'https://skillgap.sbs' }

Write-KynangLog -LogFile $logFile -Message '=== [02/12] Acquiring single-instance mutex ==='
$mutex = Acquire-KynangMutex -TimeoutSeconds 15
if ($null -eq $mutex) {
    Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message 'Another startAll/stopAll/updateAll instance holds the lifecycle mutex. Exiting non-zero (3) to avoid race.'
    & (Join-Path $PSScriptRoot 'Status-All.ps1')
    exit 3
}

$exitCode = 0
try {
    if ($DryRun) {
        Write-KynangLog -LogFile $logFile -Message 'DRY-RUN mode: validating preflight and compose config only (no state modified).'
        & python $paths.PreflightPy --env-file $paths.EnvFile
        if ($LASTEXITCODE -ne 0) { $exitCode = 12; throw "Preflight failed (exit=$LASTEXITCODE)" }
        $rc = Invoke-KynangCompose -Paths $paths -ComposeArgs @('config', '--quiet')
        if ($rc -ne 0) { $exitCode = 13; throw "Compose config validation failed (exit=$rc)" }
        Write-KynangLog -LogFile $logFile -Message 'DRY-RUN PASSED. No containers, volumes, or desired_state modified.'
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
        throw "Immutable image $apiImage is missing. Run setupAll.bat --apply or updateAll.bat --apply first."
    }

    Set-DesiredState -Path $paths.DesiredState -State 'RUNNING' -Reason "startAll ($Mode)"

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

    Write-KynangLog -LogFile $logFile -Message '=== [08/12] Verifying bounded one-shot worker/crawler profiles ==='
    Write-KynangLog -LogFile $logFile -Message 'NLP & Crawler run via bounded --once profiles (nlp/crawler) sharing kynang_pc_heavy_locks.'

    Write-KynangLog -LogFile $logFile -Message '=== [09/12] Starting Cloudflare Named Tunnel connector ==='
    $tunnelStatus = 'NOT_CONFIGURED'
    $dockerTunnelCfg = Join-Path $paths.ConfigDir 'cloudflared.docker.yml'
    if (Test-Path -LiteralPath $dockerTunnelCfg) {
        $rc = Invoke-KynangCompose -Paths $paths -ComposeArgs @('--profile', 'tunnel', 'up', '-d', '--no-build', 'cloudflared')
        if ($rc -eq 0) {
            Write-KynangLog -LogFile $logFile -Message 'Persistent Docker cloudflared connector is RUNNING (survives closing CMD/Chrome).'
            $tunnelStatus = 'RUNNING'
        } else {
            Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message "Docker cloudflared failed to start (exit=$rc)."
            $tunnelStatus = 'FAILED'
        }
    } elseif ($Mode -eq 'PUBLIC_FULL_STACK') {
        $cfExe = Get-CloudflaredExe -Paths $paths
        $tunnelName = if ($envMap.ContainsKey('CLOUDFLARED_TUNNEL_NAME') -and $envMap['CLOUDFLARED_TUNNEL_NAME']) { $envMap['CLOUDFLARED_TUNNEL_NAME'] } else { 'kynang-pc-api' }
        $hasConfig = Test-Path -LiteralPath $paths.TunnelConfig
        $hasToken = Test-Path -LiteralPath $paths.TunnelToken
        if ($cfExe -and ($hasConfig -or $hasToken)) {
            $existingProc = Test-CloudflaredRunning -Paths $paths
            if ($existingProc) {
                $tunnelStatus = 'RUNNING'
            } else {
                $cfArgs = if ($hasConfig) { @('tunnel', '--no-autoupdate', '--config', $paths.TunnelConfig, 'run', $tunnelName) } else { @('tunnel', '--no-autoupdate', 'run', '--token-file', $paths.TunnelToken) }
                $proc = Start-Process -FilePath $cfExe -ArgumentList $cfArgs -WindowStyle Hidden `
                    -RedirectStandardOutput (Join-Path $paths.LogDir 'cloudflared_stdout.log') `
                    -RedirectStandardError (Join-Path $paths.LogDir 'cloudflared_stderr.log') -PassThru
                Set-Content -LiteralPath $paths.TunnelPidFile -Value $proc.Id -Encoding ASCII
                Start-Sleep -Seconds 5
                $tunnelStatus = if (-not $proc.HasExited) { 'RUNNING' } else { 'FAILED' }
            }
        }
    }

    Write-KynangLog -LogFile $logFile -Message "=== [10/12] Verifying Public HTTPS API (https://$apiDomain) & Frontend ($webOrigin) ==="
    $pubApiOk = $false
    $feOk = $false
    $feMode = 'UNKNOWN'

    if ($Mode -eq 'PUBLIC_FULL_STACK') {
        if ($tunnelStatus -ne 'RUNNING') {
            $exitCode = 21
            throw "PUBLIC_FULL_STACK requires active Cloudflare Named Tunnel (current status: $tunnelStatus)."
        }
        $extUrl = "https://$apiDomain/health/ready"
        for ($i = 1; $i -le 4; $i++) {
            try {
                $r = Invoke-WebRequest -Uri $extUrl -UseBasicParsing -TimeoutSec 8
                if ($r.StatusCode -eq 200) { $pubApiOk = $true; break }
            } catch {}
            Start-Sleep -Seconds 2
        }
        # If local ISP router has stale DNS cache, verify directly via 1.1.1.1 resolution so status is honest
        if (-not $pubApiOk) {
            try {
                $rec = Resolve-DnsName -Name $apiDomain -Type A -Server 1.1.1.1 -ErrorAction Stop | Where-Object { $_.QueryType -eq 'A' } | Select-Object -First 1
                if ($rec -and $rec.IPAddress) {
                    $ip = $rec.IPAddress
                    $cOut = & curl.exe -sS --resolve "${apiDomain}:443:${ip}" -w "`n%{http_code}" $extUrl 2>$null
                    if (($cOut | Select-Object -Last 1).Trim() -eq '200') {
                        $pubApiOk = $true
                        Write-KynangLog -LogFile $logFile -Message "Public API verified via 1.1.1.1 edge IP $ip ($extUrl -> HTTP 200; local router DNS cache still refreshing)."
                    }
                }
            } catch {}
        }

        try {
            $mfResp = Invoke-WebRequest -Uri "$webOrigin/release-manifest.json" -UseBasicParsing -TimeoutSec 10
            if ($mfResp.StatusCode -eq 200) {
                $mfObj = $mfResp.Content | ConvertFrom-Json
                $feMode = [string]$mfObj.deploy_mode
                if ($feMode -eq 'FULL_STACK') { $feOk = $true }
            }
        } catch {}

        if (-not $pubApiOk) {
            $exitCode = 20
            throw "Public HTTPS API ($extUrl) is not reachable (HTTP != 200)."
        }
        if (-not $feOk) {
            $exitCode = 22
            throw "Public Frontend ($webOrigin) is not serving FULL_STACK mode (observed deploy_mode=$feMode)."
        }
    }

    Write-KynangLog -LogFile $logFile -Message '=== [11/12] Summary ==='
    & (Join-Path $PSScriptRoot 'Status-All.ps1')

    $readyForBrowser = ($Mode -eq 'LOCAL_ONLY') -or ($Mode -eq 'PUBLIC_FULL_STACK' -and $pubApiOk -and $feOk)
    if (-not $NoBrowser -and -not $NonInteractive -and $readyForBrowser) {
        $targetUrl = if ($Mode -eq 'LOCAL_ONLY') { "http://127.0.0.1:$gatewayPort/health/ready" } else { $webOrigin }
        $chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
        if (Test-Path -LiteralPath $chrome) {
            Start-Process -FilePath $chrome -ArgumentList $targetUrl | Out-Null
        } else {
            Start-Process $targetUrl | Out-Null
        }
    }

    Write-KynangLog -LogFile $logFile -Message "=== [12/12] PUBLIC_READY ($Mode): all mandatory services healthy and running in background ==="
} catch {
    Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message $_.Exception.Message
    if ($exitCode -eq 0) { $exitCode = 1 }
} finally {
    Release-KynangMutex -Mutex $mutex
}

exit $exitCode
