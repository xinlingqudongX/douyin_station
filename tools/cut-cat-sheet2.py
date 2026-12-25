# -*- coding: utf-8 -*-
"""重新裁猫：排除实心背景板（填充率 > 0.9），只保留真正的猫。

输出 6 只大猫的精灵图，统一高度 256、保留比例。
"""
import json
import os

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

SRC = r"D:\project\douyin_station\喵星气球游戏素材图.png"
OUT = r"D:\project\douyin_station\cat-balloon\assets"
CONTACT = r"D:\project\douyin_station\_template\cats-contact2.png"
TARGET_H = 256

im = Image.open(SRC).convert("RGBA")
a = np.asarray(im)
mask = a[:, :, 3] > 32
lab, n = ndimage.label(mask)
sizes = ndimage.sum(mask, lab, range(1, n + 1))

cats = []
for idx, s in enumerate(sizes, start=1):
    if s < 8000:
        continue
    ys, xs = np.where(lab == idx)
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    w, h = x1 - x0 + 1, y1 - y0 + 1
    fill = s / (w * h)
    if h < 150 or fill > 0.9:      # 太矮是文字，太满为背景板
        continue
    px = a[ys, xs, :3][a[ys, xs, 3] > 160]
    cats.append(dict(idx=idx, x0=x0, x1=x1, y0=y0, y1=y1, w=w, h=h, fill=fill,
                     rgb=px.mean(axis=0).round(0).tolist()))

# 按 x 排序，命名 cat-01..cat-06
cats.sort(key=lambda c: c["x0"])
print("cats found:", len(cats))

manifest = []
for i, c in enumerate(cats, start=1):
    pad = 4
    box = (max(0, c["x0"] - pad), max(0, c["y0"] - pad),
           min(im.width, c["x1"] + pad + 1), min(im.height, c["y1"] + pad + 1))
    cell = im.crop(box)
    bbox = cell.getbbox()
    if bbox:
        cell = cell.crop(bbox)
    scale = TARGET_H / cell.height
    cell = cell.resize((max(1, int(round(cell.width * scale))), TARGET_H), Image.LANCZOS)
    name = "cat-%02d.png" % i
    cell.save(os.path.join(OUT, name))
    manifest.append(dict(file=name, w=cell.width, h=cell.height, rgb=c["rgb"], fill=round(c["fill"], 2)))
    print("%-10s %3dx%-3d rgb=%s fill=%.2f" % (name, cell.width, cell.height, c["rgb"], c["fill"]))

# contact sheet
cols = 6
cw, ch = 240, 320
sheet = Image.new("RGB", (cols * cw, ch), (28, 32, 44))
d = ImageDraw.Draw(sheet)
for i, m in enumerate(manifest):
    img = Image.open(os.path.join(OUT, m["file"])).convert("RGBA")
    s = min((cw - 24) / img.width, (ch - 50) / img.height)
    img = img.resize((max(1, int(img.width * s)), max(1, int(img.height * s))), Image.LANCZOS)
    cx = i * cw + cw // 2
    sheet.paste(img, (cx - img.width // 2, 16), img)
    d.text((i * cw + 70, ch - 30), m["file"], fill=(235, 235, 235))
sheet.save(CONTACT)
print("contact:", CONTACT)
json.dump(manifest, open(r"D:\project\douyin_station\_template\cats-manifest.json", "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
