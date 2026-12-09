# Restore-PowerSettings.ps1 — Restores Windows AC standby/hibernate defaults changed by setupAll (V10 P09)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'Common-PcServer.ps1')

$paths = Get-KynangPaths -ScriptDir $PSScriptRoot
Write-Host '[Kynang] Restoring standard Windows AC standby (30 min) and hibernate (0/default) timeouts...'
& powercfg /change standby-timeout-ac 30
& powercfg /change hibernate-timeout-ac 0
if (Test-Path -LiteralPath $paths.PowerBackup) {
    Write-Host "[Kynang] Original power backup record: $($paths.PowerBackup)"
}
Write-Host '[Kynang] AC power settings restored.'
exit 0
