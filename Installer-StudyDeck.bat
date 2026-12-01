@echo off
setlocal
set "SRC=%~dp0"
set "DEST=%LOCALAPPDATA%\StudyDeck"

if not exist "%SRC%StudyDeck.exe" (
  echo StudyDeck.exe est introuvable a cote de ce fichier.
  echo Placez Installer-StudyDeck.bat dans le dossier StudyDeck, a cote de StudyDeck.exe.
  pause
  exit /b 1
)

echo Installation de StudyDeck dans :
echo   %DEST%
echo.
echo Fermez StudyDeck s'il est ouvert, puis
pause

if exist "%DEST%" rmdir /s /q "%DEST%"
if exist "%DEST%" (
  echo Impossible de remplacer l'ancienne version : StudyDeck est probablement encore ouvert.
  echo Fermez-le puis relancez ce fichier.
  pause
  exit /b 1
)
mkdir "%DEST%"
robocopy "%SRC%." "%DEST%" /E /XF Installer-StudyDeck.bat Installer-StudyDeck.ps1 /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 (
  echo La copie a echoue.
  pause
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = New-Object -ComObject WScript.Shell; foreach ($d in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) { $l = $s.CreateShortcut((Join-Path $d 'StudyDeck.lnk')); $l.TargetPath = '%DEST%\StudyDeck.exe'; $l.WorkingDirectory = '%DEST%'; $l.Save() }"

echo.
echo StudyDeck est installe.
echo Des raccourcis ont ete crees sur le Bureau et dans le menu Demarrer.
echo Vos cartes ne sont jamais touchees (elles sont dans %%APPDATA%%\StudyDeck).
echo.
pause
