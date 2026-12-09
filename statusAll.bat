@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0ai-skill-gap-system\scripts\pc\Status-All.ps1"
set "RC=%ERRORLEVEL%"
if /I not "%~1"=="--noninteractive" (
  echo Press any key to close...
  pause >nul
)
exit /b %RC%
