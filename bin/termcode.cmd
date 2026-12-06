@echo off
set "ROOT=%~dp0.."
bun "%ROOT%\src\index.tsx" %*
