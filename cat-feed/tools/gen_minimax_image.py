#!/usr/bin/env python3
"""Generate one image with the antd MaaS MiniMax image model.

Usage:
    python gen_minimax_image.py --prompt "..." --out out.png [--model minimax-h3-image] [--size 1024x1024]

The API key is read from the ANTD_API_KEY environment variable when present,
otherwise from ~/.dsh/.credentials.yaml.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ENDPOINT = "https://maas-api.antdigital.com/v1/images/generations"


def load_api_key() -> str:
    env = os.environ.get("ANTD_API_KEY")
    if env:
        return env.strip()
    cred = Path.home() / ".dsh" / ".credentials.yaml"
    if cred.exists():
        text = cred.read_text(encoding="utf-8", errors="ignore")
        match = re.search(r"ANTD_API_KEY:\s*([A-Za-z0-9_\-]+)", text)
        if match:
            return match.group(1)
    raise SystemExit("ANTD_API_KEY not found")


def generate(prompt: str, model: str, size: str, api_key: str, retries: int = 3) -> bytes:
    payload = {
        "model": model,
        "prompt": prompt,
        "n": 1,
        "size": size,
        "response_format": "b64_json",
    }
    body = json.dumps(payload).encode("utf-8")
    last_error = ""
    for attempt in range(1, retries + 1):
        req = urllib.request.Request(
            ENDPOINT,
            data=body,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        started = time.time()
        try:
            with urllib.request.urlopen(req, timeout=240) as resp:
                raw = resp.read()
        except urllib.error.HTTPError as exc:
            last_error = f"HTTP {exc.code}: {exc.read().decode('utf-8', 'ignore')[:400]}"
            print(f"  attempt {attempt} failed: {last_error}", file=sys.stderr)
            time.sleep(3 * attempt)
            continue
        except Exception as exc:  # noqa: BLE001 - network errors vary
            last_error = f"{type(exc).__name__}: {exc}"
            print(f"  attempt {attempt} failed: {last_error}", file=sys.stderr)
            time.sleep(3 * attempt)
            continue

        data = json.loads(raw.decode("utf-8"))
        if "error" in data:
            last_error = json.dumps(data["error"], ensure_ascii=False)[:400]
            print(f"  attempt {attempt} failed: {last_error}", file=sys.stderr)
            time.sleep(3 * attempt)
            continue
        item = data["data"][0]
        if item.get("b64_json"):
            print(f"  ok in {time.time() - started:.1f}s", file=sys.stderr)
            return base64.b64decode(item["b64_json"])
        if item.get("url"):
            print(f"  ok (url) in {time.time() - started:.1f}s", file=sys.stderr)
            with urllib.request.urlopen(item["url"], timeout=120) as resp:
                return resp.read()
        raise SystemExit(f"unexpected response: {json.dumps(data)[:400]}")
    raise SystemExit(f"generation failed: {last_error}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--prompt", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--model", default="minimax-h3-image")
    parser.add_argument("--size", default="1024x1024")
    parser.add_argument("--retries", type=int, default=3)
    args = parser.parse_args()

    key = load_api_key()
    png = generate(args.prompt, args.model, args.size, key, args.retries)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(png)
    print(f"wrote {out} ({len(png)} bytes)")


if __name__ == "__main__":
    main()