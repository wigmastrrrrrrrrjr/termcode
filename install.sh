#!/usr/bin/env bash
# Tcode installer (macOS/Linux)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if ! command -v bun >/dev/null 2>&1; then
  echo "bun is required. Install it from https://bun.sh then run this again."
  exit 1
fi

echo "Installing Tcode dependencies..."
cd "$ROOT"
bun install

TARGET="${HOME}/.local/bin"
mkdir -p "$TARGET"
ln -sf "$ROOT/bin/tcode" "$TARGET/tcode"
ln -sf "$ROOT/bin/termcode" "$TARGET/termcode"
chmod +x "$ROOT/bin/tcode" "$ROOT/bin/termcode"

echo ""
echo "Installed Tcode to $TARGET/tcode (alias: termcode)"
if ! echo ":$PATH:" | grep -q ":$TARGET:"; then
  echo "Add $TARGET to your PATH, then run: tcode"
else
  echo "Run: tcode"
fi
