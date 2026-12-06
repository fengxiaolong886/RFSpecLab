@echo off
setlocal
cd /d "%~dp0"
start "" "%~dp0index.html"
".\work\upstream\3gpp-mcp-v1.3.0\3gpp-mcp.exe" serve --db ".\work\evidence\rel18-18.9.0.db" --version-cache ".\work\evidence\versions.db" --transport http --addr 127.0.0.1:18080 --web
if errorlevel 1 pause
