@echo off
start "POS Backend" cmd /k "bun run --cwd ..\tvsrt-backend dev"
start "POS Web" cmd /k "bun run dev:web"
echo Started backend (4000) and web (3000).
