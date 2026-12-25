#!/usr/bin/env python3
"""Ask a vision model to describe the generated contact sheet.

Usage:
    python qc_vision.py [--model lingsante-3.1-air-vl]
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import sys
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ENDPOINT = "https://maas-api.antdigital.com/v1/chat/completions"
TILE = 256


def build_sheet(frames_dir: Path | None = None) -> tuple[Image.Image, list[str]]:
    items = json.loads((ROOT / "prompts.json").read_text(encoding="utf-8"))["items"]
    names = [item["id"] for item in items]
    source = frames_dir or (ROOT / "assets" / "frames")
    cols = 5
    rows = (len(names) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * TILE, rows * TILE), "white")
    draw = ImageDraw.Draw(sheet)
    for index, name in enumerate(names):
        path = source / f"{name}.webp"
        if not path.exists():
            continue
        frame = Image.open(path).convert("RGBA")
        flat = Image.new("RGBA", frame.size, (255, 255, 255, 255))
        flat.alpha_composite(frame)
        tile = flat.convert("RGB")
        tile.thumbnail((TILE - 8, TILE - 24), Image.LANCZOS)
        x = (index % cols) * TILE
        y = (index // cols) * TILE
        sheet.paste(tile, (x + (TILE - tile.width) // 2, y + TILE - tile.height - 4))
        draw.rectangle([x, y, x + TILE - 1, y + TILE - 1], outline=(200, 200, 200))
        draw.text((x + 6, y + 6), name, fill=(20, 20, 20))
    return sheet, names


def ask(image: Image.Image, model: str, prompt: str = "") -> str:
    if image.mode != "RGB":
        flat = Image.new("RGB", image.size, (255, 255, 255))
        flat.paste(image.convert("RGBA"), mask=image.convert("RGBA").split()[-1])
        image = flat
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=88)
    encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
    question = prompt or (
        "This is a 5x2 contact sheet of game sprite frames, each tile labelled "
        "with its frame id. Describe precisely, tile by tile: what the animal "
        "looks like, whether it wears glasses, whether the eyes glow, what pose "
        "or expression it has, and whether any tile contains text, watermark, "
        "extra limbs, a distorted face or a broken silhouette. Be critical and "
        "concrete; list defects per tile id."
    )
    payload = {
        "model": model,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": question},
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:image/jpeg;base64,{encoded}"},
                    },
                ],
            }
        ],
        "max_tokens": 1200,
        "temperature": 0.2,
    }
    sys.path.insert(0, str(ROOT / "tools"))
    from gen_minimax_image import load_api_key

    req = urllib.request.Request(
        ENDPOINT,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {load_api_key()}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=240) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    if "error" in data:
        raise SystemExit(json.dumps(data["error"], ensure_ascii=False))
    return data["choices"][0]["message"]["content"]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", default="lingsante-3.1-air-vl")
    parser.add_argument("--out", default="")
    parser.add_argument("--frames-dir", default="")
    parser.add_argument("--sheet-out", default="")
    args = parser.parse_args()
    frames_dir = (ROOT / args.frames_dir) if args.frames_dir else None
    sheet, names = build_sheet(frames_dir)
    sheet_out = Path(args.sheet_out) if args.sheet_out else (ROOT / "assets" / "contact-sheet.jpg")
    sheet_out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(sheet_out, "JPEG", quality=90)
    print(f"tiles: {', '.join(names)}")
    answer = ask(sheet, args.model)
    if args.out:
        Path(args.out).write_text(answer, encoding="utf-8")
    print(answer)


if __name__ == "__main__":
    main()