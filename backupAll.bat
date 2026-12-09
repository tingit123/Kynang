@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

set "PS_ARGS="
set "NONINTERACTIVE=0"
if /I "%~1"=="--noninteractive" (set "PS_ARGS=-NonInteractive" & set "NONINTERACTIVE=1")

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0ai-skill-gap-system\scripts\pc\Backup-All.ps1" %PS_ARGS%
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" if "%NONINTERACTIVE%"=="0" pause
exit /b %RC%
