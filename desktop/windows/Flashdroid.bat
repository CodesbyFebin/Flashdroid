@echo off
REM FLASHDROID launcher (Windows). Double-click this file.
setlocal EnableDelayedExpansion
title FLASHDROID
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js 22.15+ is required.
  echo   Install it from https://nodejs.org  ^(LTS installer^), then run this again.
  echo.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -v') do set NODEV=%%v
node -e "process.exit((()=>{const [m,n]=process.versions.node.split('.').map(Number);return m>22||m===22&&n>=15?0:1})())"
if errorlevel 1 (
  echo.
  echo   Node.js !NODEV! is too old - FLASHDROID needs 22.15 or newer.
  echo.
  pause
  exit /b 1
)

if not exist "app\server\index.js" (
  echo   app\server\index.js is missing - unzip the whole archive, do not move files out of it.
  pause
  exit /b 1
)

set "PORT=%FLASHDROID_PORT%"
if "%PORT%"=="" set "PORT=8756"
set "URL=http://127.0.0.1:%PORT%"

echo   FLASHDROID - starting the local backend on %URL%
pushd app
set "PORT=%PORT%"
set "FLASHDROID_PORT=%PORT%"
start "FLASHDROID backend" /min cmd /c "node server/index.js"
popd

REM wait for the backend to answer
for /l %%i in (1,1,60) do (
  node -e "fetch('%URL%/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >nul 2>nul
  if not errorlevel 1 goto ready
  timeout /t 1 /nobreak >nul
)
echo   The backend did not start. Open a terminal in app\ and run: node server/index.js
pause
exit /b 1

:ready
echo   backend ready - opening the app window
set "CHROME="
for %%p in (
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
  "%LocalAppData%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
) do if exist %%p if not defined CHROME set "CHROME=%%~p"

if defined CHROME (
  start "" "!CHROME!" --app="%URL%" --new-window
) else (
  echo   Chrome/Edge not found - opening your default browser
  start "" "%URL%"
)

echo.
echo   FLASHDROID is running. Close the "FLASHDROID backend" window to stop it.
echo   If Windows Firewall asks, allow it on private networks only (127.0.0.1).
echo.
timeout /t 6 /nobreak >nul
endlocal
