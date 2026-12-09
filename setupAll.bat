@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

set "PS_ARGS="
set "NONINTERACTIVE=0"
:parse_args
if "%~1"=="" goto run_ps
if /I "%~1"=="--apply" (set "PS_ARGS=%PS_ARGS% -Apply" & shift & goto parse_args)
if /I "%~1"=="--skip-power" (set "PS_ARGS=%PS_ARGS% -SkipPower" & shift & goto parse_args)
if /I "%~1"=="--skip-task" (set "PS_ARGS=%PS_ARGS% -SkipTask" & shift & goto parse_args)
if /I "%~1"=="--noninteractive" (set "PS_ARGS=%PS_ARGS% -NonInteractive" & set "NONINTERACTIVE=1" & shift & goto parse_args)
shift
goto parse_args

:run_ps
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0ai-skill-gap-system\scripts\pc\Setup-All.ps1" %PS_ARGS%
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" if "%NONINTERACTIVE%"=="0" pause
exit /b %RC%
