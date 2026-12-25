# -*- coding: utf-8 -*-
"""把裁好的 4 只大猫转成游戏用的精灵图（统一高度、保留比例、去掉多余空白）。

cat-01 橘猫 / cat-02 白猫 / cat-03 灰猫 / cat-04 黄猫
"""
import os

from PIL import Image

SRC = r"D:\project\douyin_station\cat-balloon\assets\cats-src"
DST = r"D:\project\douyin_station\cat-balloon\assets"
TARGET_H = 256

MAP = [
    ("cat-01.png", "cat-orange.png"),
    ("cat-02.png", "cat-white.png"),
    ("cat-03.png", "cat-grey.png"),
    ("cat-04.png", "cat-yellow.png"),
]

for src_name, dst_name in MAP:
    img = Image.open(os.path.join(SRC, src_name)).convert("RGBA")
    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
    scale = TARGET_H / img.height
    w = max(1, int(round(img.width * scale)))
    img = img.resize((w, TARGET_H), Image.LANCZOS)
    out = os.path.join(DST, dst_name)
    img.save(out)
    print("%-16s -> %-18s %dx%d  %d bytes" % (src_name, dst_name, w, TARGET_H, os.path.getsize(out)))
