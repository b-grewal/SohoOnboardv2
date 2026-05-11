@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed or not found in PATH.
  echo Install Node.js from https://nodejs.org then run this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installing app packages. This only needs to happen once per app version...
  call npm install
)
start http://localhost:3000
node server.js
pause
