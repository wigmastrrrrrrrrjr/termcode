#!/usr/bin/env python3
"""
termcode background updater.

This script is intentionally separate from the TUI. The editor schedules it on
exit so the update can happen in the background without blocking the user.

It talks to the termcode update server (Cloudflare Worker) which serves a
manifest and file payloads from an Upstash Blob-backed store. Uploads are done
directly to the database (Upstash Blob) out of band; this updater only reads.
"""

from __future__ import annotations

# update-test: harmless core comment for update flow verification

import argparse
import json
import os
import shutil
import sys
import tempfile
import time
import urllib.request
from pathlib import Path


def log(tmp_dir: Path, message: str) -> None:
    tmp_dir.mkdir(parents=True, exist_ok=True)
    line = f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {message}\n"
    (tmp_dir / "update.log").open("a", encoding="utf-8").write(line)


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "termcode-updater"})
    with urllib.request.urlopen(req, timeout=15) as res:
        return json.loads(res.read().decode("utf-8"))


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "termcode-updater"})
    with urllib.request.urlopen(req, timeout=30) as res:
        return res.read()


def apply_update(payload_path: Path) -> int:
    payload = json.loads(payload_path.read_text(encoding="utf-8"))
    server = payload["server"].rstrip("/")
    target_root = Path(payload["targetRoot"]).resolve()
    tmp_dir = Path(payload.get("tmpDir") or (Path.home() / ".termcode/appdata/core/update_files/data/tmp"))
    manifest = payload.get("manifest") or fetch_json(server + "/manifest.json")
    version = manifest.get("version", "unknown")
    log(tmp_dir, f"starting update to {version} from {server}")

    files = manifest.get("files") or []
    if not files:
        log(tmp_dir, "manifest has no files; nothing to do")
        return 0

    stage = Path(tempfile.mkdtemp(prefix="termcode-update-", dir=str(tmp_dir)))
    try:
        for entry in files:
            rel = entry["path"].lstrip("/")
            url = entry.get("url") or f"{server}/files/{rel}"
            data = fetch_bytes(url)
            dest = stage / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
            log(tmp_dir, f"downloaded {rel} ({len(data)} bytes)")

        # Apply after all downloads succeed.
        for entry in files:
            rel = entry["path"].lstrip("/")
            src = stage / rel
            dest = target_root / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dest)
            log(tmp_dir, f"applied {rel}")

        (target_root / "VERSION").write_text(version + "\n", encoding="utf-8")
        log(tmp_dir, f"update to {version} complete")
        return 0
    except Exception as exc:
        log(tmp_dir, f"update failed: {exc}")
        return 1
    finally:
        shutil.rmtree(stage, ignore_errors=True)


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="termcode updater")
    parser.add_argument("--apply", help="Path to pending-update.json payload")
    args = parser.parse_args(argv)

    if not args.apply:
        print("nothing to do (pass --apply <payload.json>)")
        return 0

    payload_path = Path(args.apply).resolve()
    if not payload_path.exists():
        print(f"payload not found: {payload_path}", file=sys.stderr)
        return 1
    return apply_update(payload_path)


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
