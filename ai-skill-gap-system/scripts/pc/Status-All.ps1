# Status-All.ps1 — Read-only status & actionable diagnostics for Kynang PC Server (V10 P08)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Continue'

. (Join-Path $PSScriptRoot 'Common-PcServer.ps1')

$paths = Get-KynangPaths -ScriptDir $PSScriptRoot
$envMap = Read-DotEnvFile -EnvPath $paths.EnvFile
$gatewayPort = if ($envMap.ContainsKey('PC_GATEWAY_PORT') -and $envMap['PC_GATEWAY_PORT']) { $envMap['PC_GATEWAY_PORT'] } else { '18080' }
$apiDomain = if ($envMap.ContainsKey('API_DOMAIN')) { $envMap['API_DOMAIN'] } else { 'api.skillgap.sbs' }
$webOrigin = if ($envMap.ContainsKey('WEB_ORIGIN')) { $envMap['WEB_ORIGIN'] } else { 'https://skillgap.sbs' }
$desired = Get-DesiredState -Path $paths.DesiredState
$dockerReady = Test-DockerLinuxReady
$cfProc = Test-CloudflaredRunning -Paths $paths

Write-Host ''
Write-Host '================ KYNANG PC SERVER STATUS ================' -ForegroundColor Cyan
Write-Host ("Timestamp UTC : " + (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))
Write-Host ("Desired State : " + $desired)
Write-Host ("Docker Linux  : " + $(if ($dockerReady) { 'READY' } else { 'STOPPED/UNAVAILABLE' }))
Write-Host ("Config Env    : " + $(if (Test-Path -LiteralPath $paths.EnvFile) { 'PRESENT' } else { 'MISSING (run setupAll.bat)' }))
Write-Host ("Tunnel Config : " + $(if ((Test-Path -LiteralPath $paths.TunnelConfig) -or (Test-Path -LiteralPath $paths.TunnelToken)) { 'PRESENT' } else { 'NOT_CONFIGURED' }))
Write-Host ("Tunnel Proc   : " + $(if ($cfProc) { "RUNNING (PID $($cfProc.Id))" } else { 'STOPPED' }))

$localOk = $false
try {
    $lr = Invoke-WebRequest -Uri "http://127.0.0.1:$gatewayPort/health/ready" -UseBasicParsing -TimeoutSec 5
    if ($lr.StatusCode -eq 200) { $localOk = $true }
} catch {}
Write-Host ("Local Gateway : http://127.0.0.1:$gatewayPort/health/ready -> " + $(if ($localOk) { 'READY (200)' } else { 'DOWN' }))

$pubApiOk = $false
try {
    $pr = Invoke-WebRequest -Uri "https://$apiDomain/health/ready" -UseBasicParsing -TimeoutSec 6
    if ($pr.StatusCode -eq 200) { $pubApiOk = $true }
} catch {}
Write-Host ("Public API    : https://$apiDomain/health/ready -> " + $(if ($pubApiOk) { 'READY (200)' } else { 'UNREACHABLE' }))

$feOk = $false
try {
    $fr = Invoke-WebRequest -Uri $webOrigin -UseBasicParsing -TimeoutSec 6
    if ($fr.StatusCode -eq 200) { $feOk = $true }
} catch {}
Write-Host ("Public Web    : $webOrigin -> " + $(if ($feOk) { 'READY (200)' } else { 'UNREACHABLE' }))

if ($dockerReady -and (Test-Path -LiteralPath $paths.EnvFile)) {
    Write-Host ''
    Write-Host '--- Docker Containers (kynang-pc-server) ---' -ForegroundColor Cyan
    & docker compose -p $paths.ProjectName -f $paths.ComposeFile --env-file $paths.EnvFile ps
}
Write-Host '=========================================================' -ForegroundColor Cyan
Write-Host ''
exit 0
