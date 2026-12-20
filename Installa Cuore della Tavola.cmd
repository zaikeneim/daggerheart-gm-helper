@echo off
rem Compila l'ultima versione committata e la installa per questo utente di Windows.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\app\installa.ps1"
echo.
pause
