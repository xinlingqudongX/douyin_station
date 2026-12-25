#!/usr/bin/env python3
"""Inline the sprite sheet into the page and emit a single-file index.html."""
from __future__ import annotations

import argparse
import base64
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "page_template.html"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--assets-dir", default="assets")
    parser.add_argument("--sprite", default="cat-sprite.webp")
    parser.add_argument("--out", default="index.html")
    args = parser.parse_args()

    sprite = ROOT / args.assets_dir / args.sprite
    out = ROOT / args.out
    html = TEMPLATE.read_text(encoding="utf-8")
    encoded = base64.b64encode(sprite.read_bytes()).decode("ascii")
    if "__SPRITE_B64__" not in html:
        raise SystemExit("template placeholder missing")
    html = html.replace("__SPRITE_B64__", encoded)
    out.write_text(html, encoding="utf-8")
    print(f"wrote {out} ({out.stat().st_size} bytes, sprite {sprite.stat().st_size} bytes)")


if __name__ == "__main__":
    main()