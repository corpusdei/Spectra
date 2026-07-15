@echo off
title SPECTRA Audio Visualizer
cd /d "%~dp0"
echo Starting SPECTRA at http://localhost:8000 ...
start "" http://localhost:8000

where python >nul 2>nul
if %errorlevel%==0 (
  python server.py 8000
  goto :eof
)
where py >nul 2>nul
if %errorlevel%==0 (
  py server.py 8000
  goto :eof
)
where npx >nul 2>nul
if %errorlevel%==0 (
  npx --yes serve -l 8000 .
  goto :eof
)
echo No python or Node found. Install one, or serve this folder with any static server.
pause
