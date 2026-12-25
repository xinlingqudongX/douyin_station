#!/usr/bin/env python3
"""Turn the raw MiniMax frames into a clean, consistent sprite sheet.

Steps per frame:
  1. flood-fill the connected pure-white background to transparency
  2. crop to the alpha bounding box
  3. scale every frame with one shared factor (based on the idle frame) so the
     cat keeps the same size across expressions
  4. place it bottom-centred on a square canvas

Outputs:
  assets/frames/<id>.webp   single transparent frames
  assets/cat-sprite.webp    sprite sheet, COLS x ROWS grid of CELL px
  assets/manifest.json      frame order + geometry for the page
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent

CELL = 360          # sprite cell size
COLS = 5
MARGIN_BOTTOM = 18  # px of empty space under the paws inside a cell
TARGET_AREA = 82000 # normalised silhouette area, keeps every pose visually equal
FILL = (255, 0, 255)
WHITE_TOL = 46


def cut_background(im: Image.Image) -> Image.Image:
    """Remove the connected white backdrop, keeping interior whites intact."""
    rgb = im.convert("RGB")
    w, h = rgb.size
    flood = rgb.copy()
    draw = ImageDraw.Draw(flood)
    for seed in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)):
        try:
            ImageDraw.floodfill(flood, seed, FILL, thresh=WHITE_TOL)
        except Exception:  # noqa: BLE001 - a seed already filled is fine
            pass

    flood_arr = np.asarray(flood, dtype=np.uint8)
    src_arr = np.asarray(rgb, dtype=np.uint8)
    backdrop = np.all(flood_arr == np.array(FILL, dtype=np.uint8), axis=-1)
    halo = np.all(src_arr > 246, axis=-1)
    alpha = (~backdrop & ~halo).astype(np.uint8) * 255
    return Image.fromarray(
        np.dstack([src_arr, alpha]), "RGBA"
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--prompts", default="prompts.json")
    parser.add_argument("--raw-dir", default="raw")
    parser.add_argument("--out-dir", default="assets")
    parser.add_argument("--sprite-name", default="cat-sprite.webp")
    args = parser.parse_args()

    raw_dir = ROOT / args.raw_dir
    out_dir = ROOT / args.out_dir
    frames_dir = out_dir / "frames"

    items = json.loads((ROOT / args.prompts).read_text(encoding="utf-8"))["items"]
    ids = [item["id"] for item in items]

    frames_dir.mkdir(parents=True, exist_ok=True)
    cut: dict[str, Image.Image] = {}
    for frame_id in ids:
        src = raw_dir / f"{frame_id}.png"
        if not src.exists():
            print(f"missing {src}", file=sys.stderr)
            continue
        rgba = cut_background(Image.open(src).convert("RGBA"))
        bbox = rgba.getbbox()
        if bbox is None:
            print(f"empty cutout {src}", file=sys.stderr)
            continue
        cut[frame_id] = rgba.crop(bbox)

    if "01-idle" not in cut:
        raise SystemExit("idle frame missing, cannot derive the shared scale")
    base_h = cut["01-idle"].height
    print(f"idle height {base_h}px, area normalisation target {TARGET_AREA}")

    manifest = {"cell": CELL, "cols": COLS, "frames": []}
    limit = CELL - MARGIN_BOTTOM - 6
    for index, frame_id in enumerate(ids):
        if frame_id not in cut:
            continue
        frame = cut[frame_id]
        scale = (TARGET_AREA / float(frame.width * frame.height)) ** 0.5
        new_w = max(1, round(frame.width * scale))
        new_h = max(1, round(frame.height * scale))
        if max(new_w, new_h) > limit:
            shrink = limit / float(max(new_w, new_h))
            new_w = max(1, round(new_w * shrink))
            new_h = max(1, round(new_h * shrink))
        frame = frame.resize((new_w, new_h), Image.LANCZOS)

        cell = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
        x = (CELL - new_w) // 2
        y = CELL - MARGIN_BOTTOM - new_h
        cell.alpha_composite(frame, (x, y))

        cell.save(frames_dir / f"{frame_id}.webp", "WEBP", quality=88, method=6)
        manifest["frames"].append(
            {"id": frame_id, "index": index, "w": new_w, "h": new_h}
        )
        print(f"frame {frame_id}: {new_w}x{new_h}")

    rows = (len(manifest["frames"]) + COLS - 1) // COLS
    sheet = Image.new("RGBA", (CELL * COLS, CELL * rows), (0, 0, 0, 0))
    for slot, frame in enumerate(manifest["frames"]):
        img = Image.open(frames_dir / f"{frame['id']}.webp").convert("RGBA")
        col, row = slot % COLS, slot // COLS
        sheet.alpha_composite(img, (col * CELL, row * CELL))
    sheet.save(out_dir / args.sprite_name, "WEBP", quality=86, method=6)
    manifest["rows"] = rows
    manifest["sheet"] = args.sprite_name
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"sprite {sheet.size[0]}x{sheet.size[1]}, {len(manifest['frames'])} frames")


if __name__ == "__main__":
    main()