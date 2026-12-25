#!/usr/bin/env python3
"""Build a looping preview GIF from the transparent frames."""
from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SIZE = 240
DURATION = 620


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--frames-dir", default="assets/frames")
    parser.add_argument("--out", default="assets/cat-moods.gif")
    args = parser.parse_args()

    source = ROOT / args.frames_dir
    out = ROOT / args.out
    paths = sorted(source.glob("*.webp"))
    if not paths:
        raise SystemExit(f"no frames found in {source}")
    images = []
    for path in paths:
        frame = Image.open(path).convert("RGBA")
        frame.thumbnail((SIZE, SIZE), Image.LANCZOS)
        canvas = Image.new("RGBA", (SIZE, SIZE), (22, 15, 43, 255))
        canvas.alpha_composite(frame, ((SIZE - frame.width) // 2, (SIZE - frame.height) // 2))
        images.append(canvas.convert("RGB"))
    images[0].save(
        out,
        "GIF",
        save_all=True,
        append_images=images[1:],
        duration=DURATION,
        loop=0,
        optimize=True,
    )
    print(f"wrote {out} ({out.stat().st_size} bytes, {len(images)} frames)")


if __name__ == "__main__":
    main()