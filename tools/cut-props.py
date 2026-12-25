# -*- coding: utf-8 -*-
"""把素材图里的小元素单独裁出来放大，做成核对图。

6 个中号（57×73，宽度剖面是「上圆下尖」→ 气球）
6 个小号（22~38px，形状不对称 → 待定）
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

SRC = r"D:\project\douyin_station\喵星气球游戏素材图.png"
OUT = r"D:\project\douyin_station\_template\props"
SHEET = r"D:\project\douyin_station\道具-核对图.png"
FONT = r"C:\Windows\Fonts\msyhbd.ttc"

os.makedirs(OUT, exist_ok=True)

im = Image.open(SRC).convert("RGBA")
a = np.asarray(im)
m = a[:, :, 3] > 32
lab, n = ndimage.label(m)
sizes = ndimage.sum(m, lab, range(1, n + 1))

MEDIUM = [58, 59, 60, 61, 62, 63]
SMALL = [13, 16, 24, 30, 34, 36]
NAMES = {58: "红", 59: "蓝", 60: "黄", 61: "紫", 62: "绿", 63: "粉"}


def crop(idx, pad=3):
    ys, xs = np.where(lab == idx)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    box = (max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad + 1), min(im.height, y1 + pad + 1))
    cell = im.crop(box)
    bb = cell.getbbox()
    return cell.crop(bb) if bb else cell


items = []
for idx in MEDIUM:
    c = crop(idx)
    c.save(os.path.join(OUT, "medium-%d.png" % idx))
    items.append(("中号 %s %dx%d" % (NAMES.get(idx, "?"), c.width, c.height), c, (60, 200, 60)))
for idx in SMALL:
    c = crop(idx)
    c.save(os.path.join(OUT, "small-%d.png" % idx))
    items.append(("小号 #%d %dx%d" % (idx, c.width, c.height), c, (200, 160, 60)))

# 核对图：每格 260×300，元素放大到 200px 高
cols = 6
cw, ch = 260, 320
rows = (len(items) + cols - 1) // cols
sheet = Image.new("RGB", (cols * cw, rows * ch), (26, 28, 38))
d = ImageDraw.Draw(sheet)
f = ImageFont.truetype(FONT, 22)
for i, (label, cell, tint) in enumerate(items):
    scale = min((cw - 40) / cell.width, 200 / cell.height)
    big = cell.resize((max(1, int(cell.width * scale)), max(1, int(cell.height * scale))), Image.LANCZOS)
    cx = (i % cols) * cw + cw // 2
    cy = (i // cols) * ch + 120
    sheet.paste(big, (cx - big.width // 2, cy - big.height // 2), big)
    d.text((cx - 100, (i // cols) * ch + 250), label, font=f, fill=(235, 235, 235))
sheet.save(SHEET)
print("saved:", SHEET, sheet.size)
for label, cell, _ in items:
    print(" ", label)