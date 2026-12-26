@echo off
setlocal
cd /d "%~dp0"
if not exist dist\index.html (
  where npm.cmd >nul 2>nul
  if errorlevel 1 (
    echo The source edition requires Node.js 24 to build the PDF workspace.
    pause
    exit /b 1
  )
  call npm ci
  if errorlevel 1 exit /b 1
  call npm run build
  if errorlevel 1 exit /b 1
)
where python >nul 2>nul
if errorlevel 1 (
  py -3 -B server.py --open
) else (
  python -B server.py --open
)
