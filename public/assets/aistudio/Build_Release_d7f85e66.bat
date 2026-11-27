@echo off
title Compilar Lamion Source
cd /d "%~dp0"
echo ========================================================
echo        COMPILANDO LAMION SOURCE (1-CLIQUE)
echo ========================================================
echo.
py build_dist.py
echo.
pause
