@echo off
rem Ouvre Survol en direct. Laisser cette fenetre ouverte : la fermer arrete la surveillance.
cd /d "%~dp0"
title Survol en direct
start "" http://localhost:4747
node tools\veille.mjs
pause
