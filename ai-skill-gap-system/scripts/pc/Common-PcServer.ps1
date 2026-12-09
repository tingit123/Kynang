# Common-PcServer.ps1 — Shared utilities for Kynang PC Production Server (V10 P07-P09)
# Zero secrets stored here; all secrets reside under %LOCALAPPDATA%\KynangServer\config\ with strict user ACL.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Get-KynangPaths {
    param([string]$ScriptDir)
    $appRoot = (Resolve-Path (Join-Path $ScriptDir '..\..')).Path
    $repoRoot = (Resolve-Path (Join-Path $appRoot '..')).Path
    $serverHome = Join-Path $env:LOCALAPPDATA 'KynangServer'
    $configDir = Join-Path $serverHome 'config'
    $stateDir = Join-Path $serverHome 'state'
    $logDir = Join-Path $serverHome 'logs'
    $backupDir = Join-Path $serverHome 'backups'
    $binDir = Join-Path $serverHome 'bin'
    foreach ($d in @($serverHome, $configDir, $stateDir, $logDir, $backupDir, $binDir)) {
        if (-not (Test-Path -LiteralPath $d)) {
            New-Item -ItemType Directory -Force -Path $d | Out-Null
        }
    }
    return [pscustomobject]@{
        RepoRoot      = $repoRoot
        AppRoot       = $appRoot
        ComposeFile   = Join-Path $appRoot 'infra\production\compose.pc-server.yml'
        PreflightPy   = Join-Path $appRoot 'scripts\deploy\preflight.py'
        ReleaseMgrPy  = Join-Path $appRoot 'scripts\deploy\release_manager.py'
        ServerHome    = $serverHome
        ConfigDir     = $configDir
        EnvFile       = Join-Path $configDir '.env.pc-server'
        TunnelToken   = Join-Path $configDir 'tunnel.token'
        TunnelConfig  = Join-Path $configDir 'cloudflared.yml'
        StateDir      = $stateDir
        DesiredState  = Join-Path $stateDir 'desired_state.json'
        TunnelPidFile = Join-Path $stateDir 'cloudflared.pid'
        PowerBackup   = Join-Path $stateDir 'power_settings_backup.json'
        LogDir        = $logDir
        BackupDir     = $backupDir
        BinDir        = $binDir
        Cloudflared   = Join-Path $binDir 'cloudflared.exe'
        ProjectName   = 'kynang-pc-server'
    }
}

function Write-KynangLog {
    param(
        [string]$LogFile,
        [string]$Message,
        [string]$Level = 'INFO'
    )
    $ts = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    # Redact any accidental token/password patterns
    $safe = $Message -replace '(?i)(token|password|secret|key)\s*[:=]\s*\S+', '$1=[REDACTED]'
    $line = "[$ts] [$Level] $safe"
    Write-Host $line
    if ($LogFile) {
        Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8
    }
}

function Read-DotEnvFile {
    param([string]$EnvPath)
    $map = @{}
    if (-not (Test-Path -LiteralPath $EnvPath)) { return $map }
    foreach ($raw in Get-Content -LiteralPath $EnvPath -Encoding UTF8) {
        $line = $raw.Trim()
        if (-not $line -or $line.StartsWith('#')) { continue }
        $idx = $line.IndexOf('=')
        if ($idx -lt 1) { continue }
        $k = $line.Substring(0, $idx).Trim()
        $v = $line.Substring($idx + 1).Trim().Trim('"').Trim("'")
        $map[$k] = $v
    }
    return $map
}

function Set-DesiredState {
    param(
        [string]$Path,
        [ValidateSet('RUNNING', 'STOPPED')][string]$State,
        [string]$Reason = ''
    )
    $payload = @{
        desired_state  = $State
        updated_at_utc = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
        reason         = $Reason
    } | ConvertTo-Json -Depth 4
    $tmp = "$Path.tmp.$PID"
    Set-Content -LiteralPath $tmp -Value $payload -Encoding UTF8
    Move-Item -Force -LiteralPath $tmp -Destination $Path
}

function Get-DesiredState {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path)) { return 'UNKNOWN' }
    try {
        $obj = Get-Content -LiteralPath $Path -Raw -Encoding UTF8 | ConvertFrom-Json
        return [string]$obj.desired_state
    } catch {
        return 'UNKNOWN'
    }
}

function Acquire-KynangMutex {
    param([int]$TimeoutSeconds = 10)
    $createdNew = $false
    $mutex = New-Object System.Threading.Mutex($false, 'Global\KynangPcServerLifecycleMutex', [ref]$createdNew)
    $acquired = $false
    try {
        $acquired = $mutex.WaitOne([TimeSpan]::FromSeconds($TimeoutSeconds))
    } catch [System.Threading.AbandonedMutexException] {
        $acquired = $true
    }
    if (-not $acquired) {
        $mutex.Dispose()
        return $null
    }
    return $mutex
}

function Release-KynangMutex {
    param($Mutex)
    if ($null -ne $Mutex) {
        try { $Mutex.ReleaseMutex() } catch {}
        try { $Mutex.Dispose() } catch {}
    }
}

function Test-DockerLinuxReady {
    try {
        $info = & docker info --format '{{.OSType}}|{{.ServerVersion}}' 2>$null
        if ($LASTEXITCODE -eq 0 -and $info -match '^linux\|') {
            return $true
        }
    } catch {}
    return $false
}

function Ensure-DockerDesktopReady {
    param(
        [string]$LogFile,
        [int]$TimeoutSeconds = 180
    )
    if (Test-DockerLinuxReady) {
        Write-KynangLog -LogFile $LogFile -Message 'Docker Linux Engine is already running.'
        return $true
    }
    Write-KynangLog -LogFile $LogFile -Message 'Docker Linux Engine not ready; attempting official Docker Desktop start...'
    $ddPaths = @(
        'C:\Program Files\Docker\Docker\Docker Desktop.exe',
        (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe')
    )
    $started = $false
    try {
        & docker desktop start 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $started = $true }
    } catch {}
    if (-not $started) {
        foreach ($p in $ddPaths) {
            if (Test-Path -LiteralPath $p) {
                Start-Process -FilePath $p | Out-Null
                $started = $true
                break
            }
        }
    }
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Seconds 3
        if (Test-DockerLinuxReady) {
            Write-KynangLog -LogFile $LogFile -Message 'Docker Linux Engine is READY.'
            return $true
        }
    }
    Write-KynangLog -LogFile $LogFile -Level 'ERROR' -Message "Docker Linux Engine did not become ready within ${TimeoutSeconds}s. Please open Docker Desktop manually and verify Linux containers are running."
    return $false
}

function Get-CloudflaredExe {
    param($Paths)
    if (Test-Path -LiteralPath $Paths.Cloudflared) { return $Paths.Cloudflared }
    $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return $null
}

function Test-CloudflaredRunning {
    param($Paths)
    if (Test-Path -LiteralPath $Paths.TunnelPidFile) {
        $pidVal = (Get-Content -LiteralPath $Paths.TunnelPidFile -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
        if ($pidVal -match '^\d+$') {
            $proc = Get-Process -Id ([int]$pidVal) -ErrorAction SilentlyContinue
            if ($proc -and $proc.ProcessName -like '*cloudflared*') {
                return $proc
            }
        }
    }
    return $null
}

function Invoke-KynangCompose {
    param(
        $Paths,
        [string[]]$ComposeArgs
    )
    $fullArgs = @('compose', '-p', $Paths.ProjectName, '-f', $Paths.ComposeFile, '--env-file', $Paths.EnvFile) + $ComposeArgs
    & docker @fullArgs
    return $LASTEXITCODE
}

function Protect-OwnerOnlyAcl {
    param([string]$TargetPath)
    if (-not (Test-Path -LiteralPath $TargetPath)) { return }
    try {
        $acl = Get-Acl -LiteralPath $TargetPath
        $acl.SetAccessRuleProtection($true, $false)
        $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
        $rule = New-Object System.Security.AccessControl.FileSystemAccessRule($user, 'FullControl', 'Allow')
        $acl.SetAccessRule($rule)
        Set-Acl -LiteralPath $TargetPath -AclObject $acl
    } catch {}
}
