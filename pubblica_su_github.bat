@echo off
chcp 65001 > nul
title Pubblica Forex_Calculator su GitHub Pages
color 0A
cd /d "%~dp0"

echo ======================================================================
echo   PUBBLICAZIONE FOREX_CALCULATOR SU GITHUB PAGES
echo ======================================================================
echo.

git add -A
git commit -m "Aggiornamento Forex_Calculator" 2>nul
git push -u origin main
if %ERRORLEVEL% EQU 0 (
    echo.
    echo ======================================================================
    echo   SUCCESSO! Forex_Calculator e' stato caricato su GitHub!
    echo   Attiva GitHub Pages su:
    echo   https://github.com/Edoardo1953/Forex_Calculator/settings/pages
    echo ======================================================================
) else (
    echo.
    echo Assicurati di aver prima creato il repository vuoto su:
    echo https://github.com/new (chiamato: Forex_Calculator)
)
echo.
pause
