# Restart-All.ps1 — Graceful restart without rebuilding images or resetting DB (V10 P08)
param(
    [switch]$NoBrowser,
    [switch]$NonInteractive
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

& (Join-Path $PSScriptRoot 'Stop-All.ps1') -NonInteractive:$NonInteractive
& (Join-Path $PSScriptRoot 'Start-All.ps1') -NoBrowser:$NoBrowser -NonInteractive:$NonInteractive
exit $LASTEXITCODE
