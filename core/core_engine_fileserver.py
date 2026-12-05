#!/usr/bin/env python3
"""
termcode core engine fileserver (local helper).

Serves local termcode metadata and update payloads for debugging/tools.
The real update source of truth is the remote termcode server (Cloudflare Worker)
backed by Upstash Blob storage.
"""

from __future__ import annotations

import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSION = (ROOT / "VERSION").read_text(encoding="utf-8").strip() if (ROOT / "VERSION").exists() else "0.0.0"


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):  # noqa: N802
        if self.path in ("/", "/health"):
            body = json.dumps({"name": "termcode-core-engine", "version": VERSION}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if self.path == "/manifest.json":
            manifest = {
                "version": VERSION,
                "notes": "Local termcode core engine manifest.",
                "core": ["core/core_engine_fileserver.py", "core/update.py"],
                "files": [],
            }
            body = json.dumps(manifest).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        self.send_response(404)
        self.end_headers()

    def log_message(self, fmt, *args):  # quiet
        return


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8788"))
    server = HTTPServer(("127.0.0.1", port), Handler)
    print(f"termcode core engine fileserver on http://127.0.0.1:{port}")
    server.serve_forever()
