# Status-All.ps1 — Read-only status & actionable diagnostics for Kynang PC Server (V11 F11-01)
param([switch]$Strict)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Continue'

. (Join-Path $PSScriptRoot 'Common-PcServer.ps1')

$paths = Get-KynangPaths -ScriptDir $PSScriptRoot
$envMap = Read-DotEnvFile -EnvPath $paths.EnvFile
$gatewayPort = if ($envMap.ContainsKey('PC_GATEWAY_PORT') -and $envMap['PC_GATEWAY_PORT']) { $envMap['PC_GATEWAY_PORT'] } else { '18080' }
$apiDomain = if ($envMap.ContainsKey('API_DOMAIN') -and $envMap['API_DOMAIN']) { $envMap['API_DOMAIN'] } else { 'api.skillgap.sbs' }
$webOrigin = if ($envMap.ContainsKey('WEB_ORIGIN') -and $envMap['WEB_ORIGIN']) { $envMap['WEB_ORIGIN'] } else { 'https://skillgap.sbs' }
$desired = Get-DesiredState -Path $paths.DesiredState
$dockerReady = Test-DockerLinuxReady

$dockerTunnelRunning = $false
if ($dockerReady) {
    $cfSt = & docker inspect --format '{{.State.Status}}' kynang-pc-server-cloudflared-1 2>$null
    if ($LASTEXITCODE -eq 0 -and $cfSt -and $cfSt.Trim() -eq 'running') { $dockerTunnelRunning = $true }
}
$cfProc = Test-CloudflaredRunning -Paths $paths
$tunnelLive = $dockerTunnelRunning -or ($null -ne $cfProc)

Write-Host ''
Write-Host '================ KYNANG PC SERVER STATUS ================' -ForegroundColor Cyan
Write-Host ("Timestamp UTC : " + (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))
Write-Host ("Desired State : " + $desired)
Write-Host ("Docker Linux  : " + $(if ($dockerReady) { 'READY' } else { 'STOPPED/UNAVAILABLE' }))
Write-Host ("Config Env    : " + $(if (Test-Path -LiteralPath $paths.EnvFile) { 'PRESENT' } else { 'MISSING (run setupAll.bat --apply)' }))
Write-Host ("Tunnel Mode   : " + $(if ($dockerTunnelRunning) { 'DOCKER CONTAINER (running)' } elseif ($cfProc) { "NATIVE PID $($cfProc.Id)" } else { 'STOPPED' }))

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
if (-not $pubApiOk) {
    try {
        $rec = Resolve-DnsName -Name $apiDomain -Type A -Server 1.1.1.1 -ErrorAction Stop | Where-Object { $_.QueryType -eq 'A' } | Select-Object -First 1
        if ($rec -and $rec.IPAddress) {
            $ip = $rec.IPAddress
            $cOut = & curl.exe -sS --resolve "${apiDomain}:443:${ip}" -w "`n%{http_code}" "https://$apiDomain/health/ready" 2>$null
            if (($cOut | Select-Object -Last 1).Trim() -eq '200') { $pubApiOk = $true }
        }
    } catch {}
}
Write-Host ("Public API    : https://$apiDomain/health/ready -> " + $(if ($pubApiOk) { 'READY (200)' } else { 'UNREACHABLE' }))

$feMode = 'UNREACHABLE'
try {
    $mr = Invoke-WebRequest -Uri "$webOrigin/release-manifest.json" -UseBasicParsing -TimeoutSec 6
    if ($mr.StatusCode -eq 200) {
        $feMode = ([string]($mr.Content | ConvertFrom-Json).deploy_mode)
    }
} catch {}
Write-Host ("Public Web    : $webOrigin -> deploy_mode=$feMode")

if ($dockerReady -and (Test-Path -LiteralPath $paths.EnvFile)) {
    Write-Host ''
    Write-Host '--- Docker Containers (kynang-pc-server) ---' -ForegroundColor Cyan
    & docker ps --filter "name=kynang-pc-server" --format "table {{.Names}}`t{{.Status}}`t{{.Ports}}"
}
Write-Host '=========================================================' -ForegroundColor Cyan
Write-Host ''

if ($Strict -and (-not $localOk -or -not $tunnelLive -or -not $pubApiOk -or $feMode -ne 'FULL_STACK')) {
    exit 1
}
exit 0
