# -*- coding: utf-8 -*-
"""把素材图里 6 个中号气球裁出来，归一化到现有气球精灵的版式（160×220，球心 80,84，半径 72）。

这样它们可以和现有 5 色气球混用，绘制代码不用改。
"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage

SRC = r"D:\project\douyin_station\喵星气球游戏素材图.png"
DST = r"D:\project\douyin_station\cat-balloon\assets"
CANVAS_W, CANVAS_H = 160, 220
BODY_CX, BODY_CY, BODY_RY = 80, 84, 72

im = Image.open(SRC).convert("RGBA")
a = np.asarray(im)
m = a[:, :, 3] > 32
lab, n = ndimage.label(m)

MEDIUM = [(58, "coral"), (59, "azure"), (60, "honey"), (61, "lilac"), (62, "jade"), (63, "blush")]

for idx, name in MEDIUM:
    ys, xs = np.where(lab == idx)
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    cell = im.crop((x0, y0, x1 + 1, y1 + 1))
    bb = cell.getbbox()
    if bb:
        cell = cell.crop(bb)
    # 球体高度缩放到 2*BODY_RY，保持比例
    target_h = BODY_RY * 2
    scale = target_h / cell.height
    w = max(1, int(round(cell.width * scale)))
    cell = cell.resize((w, target_h), Image.LANCZOS)

    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    # 球心对齐到 (BODY_CX, BODY_CY)
    canvas.paste(cell, (int(BODY_CX - w / 2), int(BODY_CY - target_h / 2)), cell)
    out = os.path.join(DST, "balloon-%s.png" % name)
    canvas.save(out)
    print("%-8s id%-3d -> %-24s %dx%d  %d bytes" % (name, idx, os.path.basename(out), w, target_h, os.path.getsize(out)))