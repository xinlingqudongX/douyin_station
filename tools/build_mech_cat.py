# -*- coding: utf-8 -*-
"""把 霓虹怒目机械猫.png 处理成包内素材。

原图是黄底 + 红色机械猫（戴电子眼镜）。去黄底、裁边、缩放到目标高度。
"""
import os
import sys

import numpy as np
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "霓虹怒目机械猫.png")
DST = os.path.join(ROOT, "assets", "cats", "mech-cat.png")
TARGET_H = 420

im = Image.open(SRC).convert("RGBA")
print("原始:", im.size, im.mode)

arr = np.array(im).astype(np.int16)
r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]

# 原图背景是米白到米黄的渐变（约 253,240,230 → 189,163,135）。
# 判据：亮度高 + 饱和度低（背景是"灰米色"，猫是红色/深色，饱和度高或亮度低）
mx = np.maximum(np.maximum(r, g), b).astype(np.float32)
mn = np.minimum(np.minimum(r, g), b).astype(np.float32)
sat = (mx - mn) / np.maximum(mx, 1.0)
cream = (mx > 128) & (sat < 0.40)
white = (mx > 240) & (sat < 0.12)
bg = cream | white
# 半透明边缘也清掉（抗锯齿留下的米色描边）
edge = (a < 200) & (mx > 120) & (sat < 0.45)
bg = bg | edge

out = arr.copy()
out[bg, 3] = 0
im2 = Image.fromarray(out.astype(np.uint8), "RGBA")
print(f"去背景像素: {int(bg.sum())} / {h if False else im.size[0] * im.size[1]} ({bg.sum()/(im.size[0]*im.size[1])*100:.1f}%)")

bbox = im2.getbbox()
if bbox:
    im2 = im2.crop(bbox)
w2, h2 = im2.size
nw = max(1, round(w2 * TARGET_H / h2))
im2 = im2.resize((nw, TARGET_H), Image.LANCZOS)

# 二创处理：暖色外发光 + 深色描边，让暗红色的猫在深色舞台上能看清
from PIL import ImageFilter

PAD = 30
alpha = im2.getchannel("A")
canvas = Image.new("RGBA", (nw + PAD * 2, TARGET_H + PAD * 2), (0, 0, 0, 0))

glow_alpha = alpha.filter(ImageFilter.GaussianBlur(14))
glow = Image.new("RGBA", im2.size, (255, 170, 90, 0))
glow.putalpha(glow_alpha.point(lambda v: int(v * 0.85)))
canvas.alpha_composite(glow, (PAD, PAD))

mask = alpha.point(lambda v: 255 if v > 60 else 0)
grown = mask.filter(ImageFilter.MaxFilter(9))
outline = Image.new("RGBA", im2.size, (255, 226, 170, 255))
outline.putalpha(grown)
canvas.alpha_composite(outline, (PAD, PAD))

canvas.alpha_composite(im2, (PAD, PAD))
im2 = canvas

im2.save(DST, "PNG", optimize=True)
print(f"输出: {os.path.relpath(DST, ROOT)} {im2.size[0]}x{im2.size[1]} {os.path.getsize(DST)//1024} KB")