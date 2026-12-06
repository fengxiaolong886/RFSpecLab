@echo off
setlocal
cd /d "%~dp0"
node "%~dp0version-review\review.cjs" %*
if errorlevel 1 (
  pause
  exit /b 1
)
start "" "%~dp0version-review\index.html"
