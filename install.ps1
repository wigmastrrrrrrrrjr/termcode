# Tcode installer (Windows PowerShell)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not (Get-Command bun -ErrorAction SilentlyContinue)) {
  Write-Host "bun is required. Install it from https://bun.sh then run this again."
  exit 1
}

Write-Host "Installing Tcode dependencies..."
Set-Location $Root
bun install

$Target = Join-Path $HOME ".termcode\bin"
New-Item -ItemType Directory -Force -Path $Target | Out-Null
$Cmd = Join-Path $Target "tcode.cmd"
$CmdAlias = Join-Path $Target "termcode.cmd"
Set-Content -Path $Cmd -Value "@echo off`r`nbun run `"$Root\src\index.tsx`" %*`r`n"
Set-Content -Path $CmdAlias -Value "@echo off`r`nbun run `"$Root\src\index.tsx`" %*`r`n"

$UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($UserPath -notlike "*$Target*") {
  [Environment]::SetEnvironmentVariable("Path", "$UserPath;$Target", "User")
  Write-Host "Added $Target to user PATH. Restart your terminal."
}
Write-Host "Installed Tcode. Run: tcode (alias: termcode)"
