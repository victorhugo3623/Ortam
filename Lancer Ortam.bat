@echo off
rem Lance Ortam sur cet ordinateur (version d'essai, codes de test 123456 et 654321).
chcp 65001 >nul
cd /d "%~dp0"
title Ortam - laissez cette fenetre ouverte
set "NODE=node"
if exist "%~dp0node\node.exe" set "NODE=%~dp0node\node.exe"
"%NODE%" --version >nul 2>&1
if errorlevel 1 (
  echo Node.js est introuvable. Installez-le depuis https://nodejs.org puis relancez ce fichier.
  pause
  exit /b 1
)
set "HOST=127.0.0.1"
echo.
echo   ORTAM demarre...
echo   Le navigateur va s'ouvrir sur http://localhost:3000
echo   Codes de test : cuisine 123456 / patron 654321
echo.
echo   Laissez cette fenetre ouverte. Fermez-la pour arreter Ortam.
echo.
start "" /min cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"
"%NODE%" --disable-warning=ExperimentalWarning server.js
echo.
echo Ortam s'est arrete.
pause
