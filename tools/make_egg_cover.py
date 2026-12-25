# -*- coding: utf-8 -*-
"""生成《拯救蛋仔》上传封面：1080x1440，深蓝夜空 + 蛋小黄挂在气球下 + 标题。"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EGG = os.path.join(ROOT, "egg-rescue")
OUT = os.path.join(ROOT, "拯救蛋仔-cover.png")

W, H = 1080, 1440

FONT_CANDIDATES = [
    os.path.join(EGG, "fonts", "NotoSansSC-Subset.ttf"),
    r"C:\Windows\Fonts\msyhbd.ttc",
    r"C:\Windows\Fonts\msyh.ttc",
]


def load_font(size):
    for p in FONT_CANDIDATES:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                continue
    return ImageFont.load_default()


canvas = Image.new("RGB", (W, H), "#0b1430")
draw = ImageDraw.Draw(canvas)

# 夜空色带
bands = ["#0b1430", "#111d42", "#182756", "#20326a", "#2a3f7d", "#354d8f"]
bh = H // len(bands)
for i, c in enumerate(bands):
    draw.rectangle([0, i * bh, W, (i + 1) * bh + 1], fill=c)

# 星星
import random

random.seed(7)
for _ in range(120):
    x = random.randint(0, W)
    y = random.randint(0, int(H * 0.7))
    r = random.choice([1, 1, 2, 2, 3])
    a = random.randint(90, 220)
    draw.ellipse([x - r, y - r, x + r, y + r], fill=(a, a, min(255, a + 20)))

# 月亮
draw.ellipse([W - 300, 90, W - 130, 260], fill=(255, 244, 214))
draw.ellipse([W - 250, 60, W - 120, 190], fill=(240, 228, 196))

# 气球（玫红）+ 蛋小黄
balloon = Image.open(os.path.join(EGG, "assets", "balloon-rose.png")).convert("RGBA")
egg = Image.open(os.path.join(EGG, "assets", "egg-yellow.png")).convert("RGBA")

bw = 420
bh2 = int(balloon.height * bw / balloon.width)
balloon = balloon.resize((bw, bh2), Image.LANCZOS)

ew = 520
eh = int(egg.height * ew / egg.width)
egg = egg.resize((ew, eh), Image.LANCZOS)

bx = (W - bw) // 2
by = 300
canvas.paste(balloon, (bx, by), balloon)
ex = (W - ew) // 2
ey = by + bh2 - 40
canvas.paste(egg, (ex, ey), egg)

draw = ImageDraw.Draw(canvas)

# 标题
title_font = load_font(150)
sub_font = load_font(58)
tip_font = load_font(46)

title = "拯救蛋仔"
tw = draw.textlength(title, font=title_font)
draw.text(((W - tw) / 2, 900), title, font=title_font, fill="#ffffff")

sub = "点一下，射爆气球"
sw = draw.textlength(sub, font=sub_font)
draw.text(((W - sw) / 2, 1080), sub, font=sub_font, fill="#ffd166")

tip = "把六小只救回蛋仔岛"
tw2 = draw.textlength(tip, font=tip_font)
draw.text(((W - tw2) / 2, 1160), tip, font=tip_font, fill="rgba(255,255,255,200)" if False else "#c9d6f0")

# 底部草地
draw.rectangle([0, H - 150, W, H], fill="#1f4a37")
draw.rectangle([0, H - 150, W, H - 128], fill="#3f8f68")

canvas.save(OUT, "PNG", optimize=True)
print("封面:", OUT, os.path.getsize(OUT) // 1024, "KB", canvas.size)