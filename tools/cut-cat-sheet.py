# -*- coding: utf-8 -*-
"""从「喵星气球游戏素材图.png」里裁出每只猫的精灵图。

图里是若干只独立的猫（大连通域），文字标签是扁的（高约 50），小头像是矮胖的。
按连通域切出来，按面积从大到小命名 cat-01.png …，再拼一张 contact sheet 方便核对。
"""
import os

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

SRC = r"D:\project\douyin_station\喵星气球游戏素材图.png"
OUT = r"D:\project\douyin_station\cat-balloon\assets\cats-src"
SHEET_OUT = r"D:\project\douyin_station\_template\cats-contact.png"

os.makedirs(OUT, exist_ok=True)

im = Image.open(SRC).convert("RGBA")
a = np.asarray(im)
mask = a[:, :, 3] > 32
lab, n = ndimage.label(mask)
sizes = ndimage.sum(mask, lab, range(1, n + 1))

items = []
for idx, s in enumerate(sizes, start=1):
    if s < 3000:
        continue
    ys, xs = np.where(lab == idx)
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    w, h = x1 - x0 + 1, y1 - y0 + 1
    # 文字标签：扁而宽
    if h < 90:
        continue
    items.append((int(s), x0, y0, x1, y1, w, h))

# 面积大的在前
items.sort(key=lambda t: -t[0])

manifest = []
for i, (s, x0, y0, x1, y1, w, h) in enumerate(items, start=1):
    pad = 4
    box = (max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad + 1), min(im.height, y1 + pad + 1))
    cell = im.crop(box)
    # 裁到 alpha 边界
    bbox = cell.getbbox()
    if bbox:
        cell = cell.crop(bbox)
    name = "cat-%02d.png" % i
    cell.save(os.path.join(OUT, name))
    manifest.append({"file": name, "w": cell.width, "h": cell.height, "px": s})
    print("%-12s %3dx%-3d px=%6d  src x %d..%d y %d..%d" % (name, cell.width, cell.height, s, x0, x1, y0, y1))

# contact sheet：每格 220×260，缩放到 fits
cols = 6
cell_w, cell_h = 220, 280
rows = (len(manifest) + cols - 1) // cols
sheet = Image.new("RGB", (cols * cell_w, rows * cell_h), (28, 32, 44))
d = ImageDraw.Draw(sheet)
for i, m in enumerate(manifest):
    img = Image.open(os.path.join(OUT, m["file"])).convert("RGBA")
    scale = min((cell_w - 24) / img.width, (cell_h - 40) / img.height)
    img = img.resize((max(1, int(img.width * scale)), max(1, int(img.height * scale))), Image.LANCZOS)
    cx = (i % cols) * cell_w + cell_w // 2
    cy = (i // cols) * cell_h + (cell_h - 20) // 2
    sheet.paste(img, (cx - img.width // 2, cy - img.height // 2), img)
    d.text((cx - 24, (i // cols) * cell_h + cell_h - 22), m["file"], fill=(230, 230, 230))
sheet.save(SHEET_OUT)
print("contact sheet:", SHEET_OUT, sheet.size)
print("total:", len(manifest))
