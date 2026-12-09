# Update-All.ps1 — Controlled immutable release update with backup + release_manager.py state machine (V10 P08/A11)
# Defaults to dry-run; pass -Apply to execute backup -> build new SHA -> migrate -> cutover -> smoke -> commit.
param(
    [switch]$Apply,
    [string]$ReleaseSha = '',
    [switch]$NonInteractive
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'Common-PcServer.ps1')

$paths = Get-KynangPaths -ScriptDir $PSScriptRoot
$logFile = Join-Path $paths.LogDir ("updateAll_" + (Get-Date -Format 'yyyyMMdd') + '.log')

if (-not $ReleaseSha) {
    $ReleaseSha = (& git -C $paths.RepoRoot rev-parse HEAD 2>$null).Trim()
}

Write-KynangLog -LogFile $logFile -Message "=== Kynang PC Server Controlled Update (ReleaseSha=$ReleaseSha, Apply=$Apply) ==="
if (-not $Apply) {
    Write-KynangLog -LogFile $logFile -Message "PLAN ONLY: pass -Apply (or updateAll.bat --apply) to backup DB, build kynang-*:$ReleaseSha, migrate, verify & commit."
    & python $paths.ReleaseMgrPy --state-dir $paths.StateDir status
    exit 0
}

$mutex = Acquire-KynangMutex -TimeoutSeconds 15
if ($null -eq $mutex) {
    Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message 'Another lifecycle operation holds the mutex.'
    exit 3
}

try {
    & python $paths.ReleaseMgrPy --state-dir $paths.StateDir transition --state STARTED --release-id $ReleaseSha --note 'PC updateAll started'
    if ($LASTEXITCODE -ne 0) { throw 'Release state machine refused transition to STARTED (check RECOVERY_REQUIRED).' }

    Write-KynangLog -LogFile $logFile -Message 'Step 1/5: Pre-update MySQL backup...'
    & (Join-Path $PSScriptRoot 'Backup-All.ps1') -NonInteractive
    if ($LASTEXITCODE -ne 0) { throw 'Pre-update backup failed.' }
    & python $paths.ReleaseMgrPy --state-dir $paths.StateDir transition --state BACKUP_OK --release-id $ReleaseSha --note 'Pre-update backup verified'

    Write-KynangLog -LogFile $logFile -Message "Step 2/5: Building immutable images for $ReleaseSha..."
    & docker build -f (Join-Path $paths.AppRoot 'backend\core-api-backend\Dockerfile.prod') -t "kynang-core-api:$ReleaseSha" (Join-Path $paths.AppRoot 'backend\core-api-backend')
    if ($LASTEXITCODE -ne 0) { throw 'Core API build failed.' }
    $digest = (& docker image inspect "kynang-core-api:$ReleaseSha" --format '{{.Id}}').Trim()

    # Update RELEASE_SHA in .env.pc-server atomically
    $lines = Get-Content -LiteralPath $paths.EnvFile -Encoding UTF8
    $updated = $lines | ForEach-Object { if ($_ -match '^RELEASE_SHA=') { "RELEASE_SHA=$ReleaseSha" } else { $_ } }
    Set-Content -LiteralPath $paths.EnvFile -Value ($updated -join "`n") -Encoding UTF8

    Write-KynangLog -LogFile $logFile -Message 'Step 3/5: Running one-shot DB migration...'
    & python $paths.ReleaseMgrPy --state-dir $paths.StateDir transition --state MIGRATION_STARTED --release-id $ReleaseSha --image-digest $digest --note 'db-migrate'
    $rc = Invoke-KynangCompose -Paths $paths -ComposeArgs @('run', '--rm', '--no-deps', 'db-migrate')
    if ($rc -ne 0) {
        & python $paths.ReleaseMgrPy --state-dir $paths.StateDir transition --state RECOVERY_REQUIRED --release-id $ReleaseSha --image-digest $digest --note 'Migration failed'
        throw 'Migration failed; journal marked RECOVERY_REQUIRED.'
    }
    & python $paths.ReleaseMgrPy --state-dir $paths.StateDir transition --state MIGRATION_OK --release-id $ReleaseSha --image-digest $digest --note 'Migration OK'

    Write-KynangLog -LogFile $logFile -Message 'Step 4/5: Restarting API & gateway with new immutable image...'
    $rc = Invoke-KynangCompose -Paths $paths -ComposeArgs @('up', '-d', '--no-build', '--wait', 'core-api', 'caddy-pc')
    if ($rc -ne 0) { throw 'Services failed to start.' }
    & python $paths.ReleaseMgrPy --state-dir $paths.StateDir transition --state SERVICES_STARTED --release-id $ReleaseSha --image-digest $digest --note 'Services healthy'

    Write-KynangLog -LogFile $logFile -Message 'Step 5/5: Verifying local readiness & committing release...'
    $envMap = Read-DotEnvFile -EnvPath $paths.EnvFile
    $port = if ($envMap.ContainsKey('PC_GATEWAY_PORT')) { $envMap['PC_GATEWAY_PORT'] } else { '18080' }
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:$port/health/ready" -UseBasicParsing -TimeoutSec 10
    if ($r.StatusCode -ne 200) { throw "Smoke returned HTTP $($r.StatusCode)" }

    & python $paths.ReleaseMgrPy --state-dir $paths.StateDir transition --state SMOKE_OK --release-id $ReleaseSha --image-digest $digest --note 'Local smoke 200'
    & python $paths.ReleaseMgrPy --state-dir $paths.StateDir transition --state COMMITTED --release-id $ReleaseSha --image-digest $digest --note 'PC update committed'
    Write-KynangLog -LogFile $logFile -Message "Update committed cleanly to $ReleaseSha ($digest)."
} catch {
    Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message $_.Exception.Message
    exit 1
} finally {
    Release-KynangMutex -Mutex $mutex
}
exit 0
