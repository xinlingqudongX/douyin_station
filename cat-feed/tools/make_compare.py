#!/usr/bin/env python3
"""Build a two-row comparison sheet from two frame directories."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
TILE = 220
COLS = 5


def load_frames(directory: Path, ids: list[str]) -> list[Image.Image]:
    frames = []
    for frame_id in ids:
        path = directory / "frames" / f"{frame_id}.webp"
        if not path.exists():
            frames.append(Image.new("RGBA", (TILE, TILE), (0, 0, 0, 0)))
            continue
        frame = Image.open(path).convert("RGBA")
        frame.thumbnail((TILE - 12, TILE - 12), Image.LANCZOS)
        frames.append(frame)
    return frames


def paste(sheet: Image.Image, frame: Image.Image, x: int, y: int, draw: ImageDraw.ImageDraw) -> None:
    flat = Image.new("RGBA", (TILE, TILE), (24, 16, 42, 255))
    flat.alpha_composite(frame, ((TILE - frame.width) // 2, (TILE - frame.height) // 2))
    sheet.paste(flat.convert("RGB"), (x, y))
    draw.rectangle([x, y, x + TILE - 1, y + TILE - 1], outline=(70, 56, 104))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--top-dir", default="assets")
    parser.add_argument("--bottom-dir", default="assets-v2")
    parser.add_argument("--top-label", default="v1")
    parser.add_argument("--bottom-label", default="v2")
    parser.add_argument("--out", default="assets-v2/compare-v1-v2.jpg")
    args = parser.parse_args()

    ids = [item["id"] for item in json.loads((ROOT / "prompts.json").read_text(encoding="utf-8"))["items"]]
    top = load_frames(ROOT / args.top_dir, ids)
    bottom = load_frames(ROOT / args.bottom_dir, ids)

    rows = (len(ids) + COLS - 1) // COLS
    sheet = Image.new("RGB", (COLS * TILE, rows * TILE * 2), (14, 9, 26))
    draw = ImageDraw.Draw(sheet)
    for index, frame_id in enumerate(ids):
        col, row = index % COLS, index // COLS
        x = col * TILE
        y = row * TILE * 2
        paste(sheet, top[index], x, y, draw)
        paste(sheet, bottom[index], x, y + TILE, draw)
        draw.text((x + 8, y + 8), f"{frame_id}  {args.top_label}", fill=(255, 200, 120))
        draw.text((x + 8, y + TILE + 8), f"{frame_id}  {args.bottom_label}", fill=(120, 235, 255))
    out = ROOT / args.out
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, "JPEG", quality=90)
    print(f"wrote {out} ({out.stat().st_size} bytes, {sheet.size[0]}x{sheet.size[1]})")


if __name__ == "__main__":
    main()