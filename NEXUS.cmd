@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\.bin\electron.cmd" (
  echo Bitte zuerst im NEXUS-Ordner npm ci ausfuehren.
  pause
  exit /b 1
)
if not exist "dist\core\main.js" (
  call npm.cmd run build
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
call node_modules\.bin\electron.cmd .
if errorlevel 1 pause
