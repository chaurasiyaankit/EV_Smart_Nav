@echo off
setlocal
title EV SmartNav Unified Platform (Port 8000)

cd /d "%~dp0"
call npm run dev
if errorlevel 1 (
    echo.
    echo Failed to start EV SmartNav. Ensure Node.js and Python dependencies are installed.
    pause
    exit /b 1
)
