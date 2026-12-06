@echo off
setlocal
set "ROOT=%~dp0.."
bun run "%ROOT%\src\index.tsx" %*
