#!/usr/bin/env python3
"""Generate the cat-feed sprite frames in parallel.

Usage:
    python gen_batch.py --ids 01,02,03
    python gen_batch.py --all --force
    python gen_batch.py --list
"""
from __future__ import annotations

import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

from gen_minimax_image import generate, load_api_key  # noqa: E402

PROMPTS = ROOT / "prompts.json"
RAW = ROOT / "raw"


def load_items(path: Path) -> list[dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    base = data["base"]
    return [
        {"id": item["id"], "prompt": f"{base}, {item['action']}"}
        for item in data["items"]
    ]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--ids", default="", help="comma separated id prefixes, e.g. 01,02")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--list", action="store_true")
    parser.add_argument("--prompts", default="prompts.json", help="prompt spec file name")
    parser.add_argument("--raw-dir", default="raw", help="output directory for frames")
    parser.add_argument("--model", default="minimax-h3-image-highspeed")
    parser.add_argument("--size", default="1024x1024")
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()

    items = load_items(ROOT / args.prompts)
    if args.list:
        for item in items:
            print(item["id"])
        return

    if args.all:
        selected = items
    else:
        wanted = {part.strip() for part in args.ids.split(",") if part.strip()}
        selected = [item for item in items if item["id"].split("-")[0] in wanted]
        if not selected:
            raise SystemExit(f"no items matched --ids {args.ids!r}")

    key = load_api_key()
    RAW = ROOT / args.raw_dir
    RAW.mkdir(parents=True, exist_ok=True)

    def work(item: dict) -> str:
        out = RAW / f"{item['id']}.png"
        if out.exists() and not args.force:
            return f"skip {out.name}"
        try:
            png = generate(item["prompt"], args.model, args.size, key)
            out.write_bytes(png)
            return f"ok   {out.name} ({len(png)} bytes)"
        except SystemExit as exc:
            return f"FAIL {out.name}: {exc}"

    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        for line in pool.map(work, selected):
            print(line)


if __name__ == "__main__":
    main()