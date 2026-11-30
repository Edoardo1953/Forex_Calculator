@echo off
title Forex_Calculator - Server Locale
cd /d "%~dp0"
echo Avvio server locale su http://localhost:8760 ...
start "" http://localhost:8760/index.html
python -m http.server 8760
pause
