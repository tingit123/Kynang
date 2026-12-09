# Setup-All.ps1 — Idempotent first-time bootstrap for Kynang PC Server (V10 P08/P09)
# Defaults to --Plan (dry-run); pass -Apply to generate CSPRNG secrets, build immutable release images,
# configure AC sleep prevention (with backup for Restore-PowerSettings.ps1), and register logon scheduled task.
param(
    [switch]$Apply,
    [switch]$SkipPower,
    [switch]$SkipTask,
    [switch]$NonInteractive
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'Common-PcServer.ps1')

$paths = Get-KynangPaths -ScriptDir $PSScriptRoot
$logFile = Join-Path $paths.LogDir ("setupAll_" + (Get-Date -Format 'yyyyMMdd') + '.log')

function New-RandomSecret {
    param([int]$Bytes = 32)
    $buf = New-Object byte[] $Bytes
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($buf)
    return ([Convert]::ToBase64String($buf) -replace '[^A-Za-z0-9]', '').Substring(0, 40)
}

Write-KynangLog -LogFile $logFile -Message "=== Kynang PC Server Setup (Apply=$Apply) ==="
$gitSha = (& git -C $paths.RepoRoot rev-parse HEAD 2>$null).Trim()
if (-not $gitSha) { $gitSha = 'pc-release' }

if (-not $Apply) {
    Write-KynangLog -LogFile $logFile -Message "PLAN ONLY (no changes applied). Re-run with -Apply (or setupAll.bat --apply) to:"
    Write-KynangLog -LogFile $logFile -Message "  1. Create owner-only env at $($paths.EnvFile) if missing (preserving existing secrets)"
    Write-KynangLog -LogFile $logFile -Message "  2. Build immutable local release images tagged kynang-*:$gitSha"
    Write-KynangLog -LogFile $logFile -Message "  3. Save current AC power settings and disable AC sleep/hibernate (reversible via Restore-PowerSettings.ps1)"
    Write-KynangLog -LogFile $logFile -Message "  4. Register Windows Task Scheduler logon task 'KynangPcServerOnLogon'"
    exit 0
}

# 1. Generate env file outside repo with CSPRNG secrets if absent (never overwrite existing)
if (-not (Test-Path -LiteralPath $paths.EnvFile)) {
    Write-KynangLog -LogFile $logFile -Message "Generating owner-only PC server env at $($paths.EnvFile)..."
    $localDevEnv = Read-DotEnvFile -EnvPath (Join-Path $paths.AppRoot '.env')
    $gemKey = if ($localDevEnv.ContainsKey('GEMINI_API_KEY')) { $localDevEnv['GEMINI_API_KEY'] } else { '' }
    $groqKey = if ($localDevEnv.ContainsKey('GROQ_API_KEY')) { $localDevEnv['GROQ_API_KEY'] } else { '' }

    $content = @(
        "RELEASE_SHA=$gitSha"
        "PC_GATEWAY_PORT=18080"
        "API_DOMAIN=api.skillgap.sbs"
        "WEB_ORIGIN=https://skillgap.sbs"
        "CORS_ORIGINS=https://skillgap.sbs,https://www.skillgap.sbs"
        "CADDY_EMAIL=admin@skillgap.sbs"
        "APP_ENV=production"
        "APP_STARTUP_DB_WRITES=false"
        "ENABLE_API_DOCS=false"
        "COOKIE_SECURE=true"
        "COOKIE_SAMESITE=lax"
        "COOKIE_DOMAIN="
        "DEMO_EMPLOYER_LOGIN=0"
        "NOTIFY_SIMULATE=0"
        "MYSQL_DATABASE=skill_intelligence"
        ("MYSQL_ROOT_PASSWORD=KyRoot!" + (New-RandomSecret))
        "MYSQL_USER=skillgap_pc"
        ("MYSQL_PASSWORD=KyApp!" + (New-RandomSecret))
        ("JWT_SECRET=KyJwt!" + (New-RandomSecret))
        ("CRAWLER_RECRUITMENT_INGEST_TOKEN=KyCrawl!" + (New-RandomSecret))
        ("AI_WORKER_API_TOKEN=KyWork!" + (New-RandomSecret))
        "GEMINI_API_KEY=$gemKey"
        "GROQ_API_KEY=$groqKey"
        "EVIDENCE_PROVIDER=auto"
        "EVIDENCE_GEMINI_MODEL=gemini-3.5-flash-lite"
        "EVIDENCE_GROQ_MODEL=qwen/qwen3.8-27b"
        "CLOUDFLARED_TUNNEL_NAME=kynang-pc-api"
    ) -join "`n"
    Set-Content -LiteralPath $paths.EnvFile -Value $content -Encoding UTF8
    Protect-OwnerOnlyAcl -TargetPath $paths.EnvFile
    Write-KynangLog -LogFile $logFile -Message 'Created .env.pc-server with owner-only ACL.'
} else {
    Write-KynangLog -LogFile $logFile -Message 'Existing .env.pc-server preserved (secrets not rotated).'
}

# 2. Validate preflight
& python $paths.PreflightPy --env-file $paths.EnvFile
if ($LASTEXITCODE -ne 0) {
    Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message "Preflight failed (exit=$LASTEXITCODE)."
    exit 12
}

# 3. Build immutable release images once (only if Docker Linux Engine is ready)
if (Ensure-DockerDesktopReady -LogFile $logFile -TimeoutSeconds 180) {
    $envMap = Read-DotEnvFile -EnvPath $paths.EnvFile
    $relSha = if ($envMap.ContainsKey('RELEASE_SHA') -and $envMap['RELEASE_SHA']) { $envMap['RELEASE_SHA'] } else { $gitSha }
    Write-KynangLog -LogFile $logFile -Message "Building immutable production images for RELEASE_SHA=$relSha..."
    & docker build -f (Join-Path $paths.AppRoot 'backend\core-api-backend\Dockerfile.prod') -t "kynang-core-api:$relSha" (Join-Path $paths.AppRoot 'backend\core-api-backend')
    if ($LASTEXITCODE -ne 0) { throw "Core API image build failed." }
    & docker build -f (Join-Path $paths.AppRoot 'backend\ai-nlp-worker\Dockerfile') -t "kynang-ai-nlp-worker:$relSha" (Join-Path $paths.AppRoot 'backend\ai-nlp-worker')
    if ($LASTEXITCODE -ne 0) { throw "AI NLP Worker image build failed." }
    & docker build -f (Join-Path $paths.AppRoot 'backend\data-crawler\Dockerfile') -t "kynang-data-crawler:$relSha" (Join-Path $paths.AppRoot 'backend\data-crawler')
    if ($LASTEXITCODE -ne 0) { throw "Data Crawler image build failed." }
    Write-KynangLog -LogFile $logFile -Message "Immutable release images built cleanly for $relSha."
} else {
    Write-KynangLog -LogFile $logFile -Level 'WARN' -Message 'Docker Desktop not ready yet; re-run setupAll.bat --apply after opening Docker Desktop.'
    exit 11
}

# 4. AC Power policy (never touch battery/DC; record previous values for Restore-PowerSettings.ps1)
if (-not $SkipPower) {
    if (-not (Test-Path -LiteralPath $paths.PowerBackup)) {
        $scheme = (& powercfg /getactivescheme 2>$null) -join "`n"
        $backupObj = @{
            captured_at_utc = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
            active_scheme   = $scheme
            note            = 'AC standby/hibernate disabled for Kynang PC Server; restore via Restore-PowerSettings.ps1'
        } | ConvertTo-Json -Depth 4
        Set-Content -LiteralPath $paths.PowerBackup -Value $backupObj -Encoding UTF8
    }
    & powercfg /change standby-timeout-ac 0 2>$null
    & powercfg /change hibernate-timeout-ac 0 2>$null
    Write-KynangLog -LogFile $logFile -Message 'Configured AC plugged-in standby/hibernate timeout to 0 (battery/DC unchanged).'
}

# 5. Windows Task Scheduler logon trigger (current user, no plaintext password)
if (-not $SkipTask) {
    try {
        $startBat = Join-Path $paths.RepoRoot 'startAll.bat'
        $action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$startBat`" --no-browser --noninteractive" -WorkingDirectory $paths.RepoRoot
        $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
        $trigger.Delay = 'PT45S'
        $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries:$false -DontStopIfGoingOnBatteries:$true -MultipleInstances IgnoreNew
        Register-ScheduledTask -TaskName 'KynangPcServerOnLogon' -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
        Write-KynangLog -LogFile $logFile -Message "Registered logon scheduled task 'KynangPcServerOnLogon' (45s delay)."
    } catch {
        Write-KynangLog -LogFile $logFile -Level 'WARN' -Message "Scheduled task registration skipped (insufficient privileges): $($_.Exception.Message)"
    }
}

Write-KynangLog -LogFile $logFile -Message '=== Setup complete! Double-click startAll.bat to run Kynang PC Server. ==='
exit 0
