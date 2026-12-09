@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

set "PS_ARGS="
set "NONINTERACTIVE=0"
:parse_args
if "%~1"=="" goto run_ps
if /I "%~1"=="--no-browser" (set "PS_ARGS=%PS_ARGS% -NoBrowser" & shift & goto parse_args)
if /I "%~1"=="--noninteractive" (set "PS_ARGS=%PS_ARGS% -NonInteractive" & set "NONINTERACTIVE=1" & shift & goto parse_args)
shift
goto parse_args

:run_ps
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0ai-skill-gap-system\scripts\pc\Restart-All.ps1" %PS_ARGS%
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" if "%NONINTERACTIVE%"=="0" pause
exit /b %RC%
