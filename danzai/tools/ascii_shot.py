# -*- coding: utf-8 -*-
"""把截图转成字符画，用颜色类别代替像素，便于在无图像输入的模型里核对布局。

图例：
  . 暗背景   - 中间调   # 亮/白
  R 红/玫红  Y 黄/橙    B 青蓝   G 绿   P 粉紫
"""
import colorsys
import os
import sys

from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
EV = os.path.join(os.path.dirname(ROOT), "egg-rescue-evidence")


def char_for(r, g, b):
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    deg = h * 360
    if v < 0.16:
        return "."
    if s < 0.18:
        return "#" if v > 0.72 else ("-" if v > 0.34 else ".")
    if s > 0.55 and v > 0.5 and 330 <= deg or (deg <= 12 or deg >= 345) and s > 0.5 and v > 0.45:
        return "R"
    if 20 <= deg <= 68:
        return "Y"
    if 70 <= deg <= 165:
        return "G"
    if 165 <= deg <= 250:
        return "B"
    if 250 <= deg <= 330:
        return "P"
    return "-"


def render(path, cols=64):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    rows = max(1, round(cols * h / w / 2.1))
    small = im.resize((cols, rows))
    px = small.load()
    print(f"--- {os.path.relpath(path, EV)}  {w}x{h} -> {cols}x{rows}")
    for y in range(rows):
        print("".join(char_for(*px[x, y]) for x in range(cols)))


targets = sys.argv[1:]
if not targets:
    targets = [
        os.path.join(EV, "final", "dpr-1-feed-first-screen.png"),
        os.path.join(EV, "final", "dpr-1-action-06-1017374598.png"),
        os.path.join(EV, "final", "dpr-1-detail-2565666901.png"),
    ]
for t in targets:
    if os.path.exists(t):
        render(t)
    else:
        print("缺失:", t)