@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-local.ps1" -OpenBrowser
if errorlevel 1 (
    echo The guest guide could not start. See the error above.
    pause
    exit /b 1
)
