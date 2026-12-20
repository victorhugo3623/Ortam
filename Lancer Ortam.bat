@echo off
rem Lance Ortam sur cet ordinateur (version d'essai, codes de test 123456 et 654321).
rem A chaque lancement, recupere d'abord la derniere version depuis GitHub (si internet est disponible).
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

echo.
echo   Recherche d'une mise a jour...
set "MAJ=%TEMP%\ortam-maj"
if exist "%MAJ%" rmdir /s /q "%MAJ%"
mkdir "%MAJ%"
curl.exe -sfL --max-time 60 -o "%MAJ%\ortam.zip" "https://codeload.github.com/victorhugo3623/Ortam/zip/refs/heads/main"
if errorlevel 1 goto pasdemaj
tar -xf "%MAJ%\ortam.zip" -C "%MAJ%"
if errorlevel 1 goto pasdemaj
set "SRC="
for /d %%D in ("%MAJ%\*") do set "SRC=%%D"
if not defined SRC goto pasdemaj
if not exist "%SRC%\server.js" goto pasdemaj
rem Copie les nouveaux fichiers. Ne touche pas a node (node.exe), data (les commandes) ni a ce lanceur.
robocopy "%SRC%" "%~dp0." /E /XD node data .git /XF "Lancer Ortam.bat" /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto pasdemaj
echo   Ortam est a jour.
goto lancer
:pasdemaj
echo   Mise a jour impossible (pas d'internet ?). Lancement de la version actuelle.
:lancer
if exist "%MAJ%" rmdir /s /q "%MAJ%"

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
