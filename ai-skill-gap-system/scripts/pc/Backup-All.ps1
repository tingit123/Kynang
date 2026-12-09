# Backup-All.ps1 — Consistent logical MySQL backup with SHA256 checksum & retention (V10 P08/P17)
param(
    [int]$RetainDays = 14,
    [switch]$NonInteractive
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'Common-PcServer.ps1')

$paths = Get-KynangPaths -ScriptDir $PSScriptRoot
$logFile = Join-Path $paths.LogDir ("backupAll_" + (Get-Date -Format 'yyyyMMdd') + '.log')

if (-not (Test-Path -LiteralPath $paths.EnvFile)) {
    Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message "Missing env file: $($paths.EnvFile)"
    exit 10
}
if (-not (Test-DockerLinuxReady)) {
    Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message 'Docker Linux Engine is not running.'
    exit 11
}

$envMap = Read-DotEnvFile -EnvPath $paths.EnvFile
$dbName = if ($envMap.ContainsKey('MYSQL_DATABASE')) { $envMap['MYSQL_DATABASE'] } else { 'skill_intelligence' }
$dbUser = $envMap['MYSQL_USER']
$dbPass = $envMap['MYSQL_PASSWORD']

$ts = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$sqlPath = Join-Path $paths.BackupDir ("kynang_pc_${dbName}_${ts}.sql")
$shaPath = "$sqlPath.sha256"

Write-KynangLog -LogFile $logFile -Message "Starting consistent MySQL logical backup for $dbName -> $sqlPath..."
& docker compose -p $paths.ProjectName -f $paths.ComposeFile --env-file $paths.EnvFile exec -T `
    -e "MYSQL_PWD=$dbPass" mysql-db `
    mysqldump --single-transaction --no-tablespaces --routines --triggers --events --set-gtid-purged=OFF -u "$dbUser" "$dbName" > $sqlPath

if ($LASTEXITCODE -ne 0 -or (Get-Item -LiteralPath $sqlPath).Length -lt 1024) {
    Remove-Item -LiteralPath $sqlPath -Force -ErrorAction SilentlyContinue
    Write-KynangLog -LogFile $logFile -Level 'ERROR' -Message "Backup failed or output too small (exit=$LASTEXITCODE)."
    exit 21
}

$hash = (Get-FileHash -LiteralPath $sqlPath -Algorithm SHA256).Hash.ToLower()
Set-Content -LiteralPath $shaPath -Value "$hash  $(Split-Path -Leaf $sqlPath)" -Encoding ASCII
Protect-OwnerOnlyAcl -TargetPath $sqlPath
Protect-OwnerOnlyAcl -TargetPath $shaPath

# Enforce retention
$cutoff = (Get-Date).AddDays(-$RetainDays)
Get-ChildItem -LiteralPath $paths.BackupDir -Filter 'kynang_pc_*.sql*' | Where-Object { $_.LastWriteTime -lt $cutoff } | Remove-Item -Force -ErrorAction SilentlyContinue

Write-KynangLog -LogFile $logFile -Message "Backup verified: $sqlPath (SHA256=$hash)"
exit 0
