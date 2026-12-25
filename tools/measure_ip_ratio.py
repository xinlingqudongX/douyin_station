# -*- coding: utf-8 -*-
"""量化截图里蛋仔 IP 的露出占比。

蛋仔立绘主色（来自 danzai 官方渲染图）：
  黄 #e0a040 / 粉 #e080a0 / 蓝 #5cc8d8 / 绿 #8fc46a / 黑 #202020 / 红 #e04a4a
背景是蓝色系夜空 + 绿色草地，用「色相接近六小只主色」来判定蛋仔像素。
"""
import os
import sys

from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
EV = os.path.join(ROOT, "egg-rescue-evidence")

# 六小只立绘的主色（RGB）。黑蛋 #202020 和深色背景太接近，容易误判，这里只统计彩色蛋仔
EGG_COLORS = [
    (224, 160, 64),   # 黄蛋
    (224, 128, 160),  # 粉蛋
    (92, 200, 216),   # 蓝蛋
    (143, 196, 106),  # 绿蛋
    (224, 74, 74),    # 红蛋
]


def is_egg_pixel(r, g, b):
    for er, eg, eb in EGG_COLORS:
        if abs(r - er) < 46 and abs(g - eg) < 46 and abs(b - eb) < 46:
            return True
    return False


def report(path, label):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    step = 2
    total = 0
    egg = 0
    for y in range(0, h, step):
        for x in range(0, w, step):
            total += 1
            if is_egg_pixel(*px[x, y]):
                egg += 1
    pct = egg / total * 100
    print(f"{label:<28} {os.path.basename(path):<34} 蛋仔像素占比 {pct:5.2f}%")
    return pct


targets = sys.argv[1:]
if not targets:
    targets = [
        os.path.join(EV, "device", "v2-shot1.png"),
        os.path.join(EV, "accept", "dpr-1-feed-first-screen.png"),
        os.path.join(EV, "accept", "dpr-1-action-02-3373216042.png"),
        os.path.join(EV, "accept", "dpr-1-action-05-3044155322.png"),
    ]

for p in targets:
    if os.path.exists(p):
        report(p, os.path.relpath(p, EV))
    else:
        print("缺失:", p)