# Stop-All.ps1 — Graceful Stop for Kynang PC Server ONLY (V10 P08)
# Preserves DB volumes & backups. Sets desired_state=STOPPED so watchdog does not auto-restart.
# Never stops Docker Desktop or other projects (e.g. MathVisionKid).
param([switch]$NonInteractive)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'Common-PcServer.ps1')

$paths = Get-KynangPaths -ScriptDir $PSScriptRoot
$logFile = Join-Path $paths.LogDir ("stopAll_" + (Get-Date -Format 'yyyyMMdd') + '.log')

$mutex = Acquire-KynangMutex -TimeoutSeconds 15
try {
    Write-KynangLog -LogFile $logFile -Message 'Recording intentional desired_state=STOPPED...'
    Set-DesiredState -Path $paths.DesiredState -State 'STOPPED' -Reason 'stopAll invoked by owner'

    $cfProc = Test-CloudflaredRunning -Paths $paths
    if ($cfProc) {
        Write-KynangLog -LogFile $logFile -Message "Stopping Kynang cloudflared connector (PID $($cfProc.Id))..."
        Stop-Process -Id $cfProc.Id -Force -ErrorAction SilentlyContinue
        Remove-Item -LiteralPath $paths.TunnelPidFile -Force -ErrorAction SilentlyContinue
    }

    if ((Test-Path -LiteralPath $paths.EnvFile) -and (Test-DockerLinuxReady)) {
        Write-KynangLog -LogFile $logFile -Message "Stopping Docker compose project '$($paths.ProjectName)' (preserving all volumes)..."
        $rc = Invoke-KynangCompose -Paths $paths -ComposeArgs @('stop')
        if ($rc -ne 0) {
            Write-KynangLog -LogFile $logFile -Level 'WARN' -Message "docker compose stop returned exit=$rc"
        }
    } else {
        Write-KynangLog -LogFile $logFile -Message 'Docker engine not running or env missing; nothing to stop in Docker.'
    }

    Write-KynangLog -LogFile $logFile -Message 'Kynang PC Server stopped gracefully. All database volumes and backups are preserved.'
} finally {
    Release-KynangMutex -Mutex $mutex
}
exit 0
