@echo off
title EV SmartNav Platform Launcher
color 0B

echo ==================================================
echo      EV SmartNav Unified Platform Launcher
echo ==================================================
echo.

echo [1/3] Starting Machine Learning Backend (Port 8000)...
start "EV SmartNav - ML Backend" cmd /k "cd /d "%~dp0EV-SmartNav-Driver\ai-engine" && python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000"

echo [2/3] Starting Driver Portal Frontend (Port 5173)...
start "EV SmartNav - Driver Portal" cmd /k "cd /d "%~dp0EV-SmartNav-Driver\frontend" && npm run dev -- --port 5173"

echo [3/3] Starting Infrastructure Intelligence Portal (Port 5174)...
start "EV SmartNav - Gov Portal" cmd /k "cd /d "%~dp0EVSmartnav_part2\EV-Infrastructure-AI\frontend" && npm run dev -- --port 5174"

echo.
echo Services are booting up... Waiting 5 seconds before opening browser...
timeout /t 5 /nobreak > nul

echo Opening Unified Auth Portal...
start http://localhost:5173/auth

echo Done! The platform is now running.
exit
