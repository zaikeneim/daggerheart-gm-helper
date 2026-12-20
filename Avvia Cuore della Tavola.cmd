@echo off
start "" "%SystemRoot%\System32\conhost.exe" --headless powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0scripts\app\avvia-windows.ps1"
