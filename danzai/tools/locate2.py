# -*- coding: utf-8 -*-
"""精确定位视口截图里的画布，并按设计坐标核对各 UI 区域。

画布特征：蓝色系背景（B-R 明显大于 0）；外壳是灰白（B≈R）。
"""
import os
import sys

from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
EV = os.path.join(os.path.dirname(ROOT), "egg-rescue-evidence")
W, H = 720, 1560


def find_canvas(im):
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    step = 2

    def blue(x, y):
        r, g, b = px[x, y]
        return b - r > 14 and b > 40

    cols = []
    for x in range(0, w, step):
        n = sum(1 for y in range(0, h, step) if blue(x, y))
        if n > (h // step) * 0.30:
            cols.append(x)
    if not cols:
        return None
    x0, x1 = min(cols), max(cols)
    rows = []
    for y in range(0, h, step):
        n = sum(1 for x in range(x0, x1 + 1, step) if blue(x, y))
        if n > ((x1 - x0) // step) * 0.30:
            rows.append(y)
    if not rows:
        return None
    return x0, min(rows), x1, max(rows)


def mapper(canvas):
    x0, y0, x1, y1 = canvas
    cw, ch = x1 - x0 + 1, y1 - y0 + 1
    scale = min(cw / W, ch / H)
    ox = x0 + (cw - W * scale) / 2
    oy = y0 + (ch - H * scale) / 2

    def to_px(dx, dy):
        return ox + dx * scale, oy + dy * scale

    return to_px, scale


def region(im, to_px, name, dx0, dy0, dx1, dy1):
    px0, py0 = to_px(dx0, dy0)
    px1, py1 = to_px(dx1, dy1)
    box = (int(px0), int(py0), int(px1), int(py1))
    crop = im.crop(box)
    px = list(crop.getdata())
    n = len(px)
    # 非蓝背景：不是"蓝占主导"的像素
    nonbg = sum(1 for r, g, b in px if not (b - r > 14 and b > 40)) / n * 100
    warm = sum(1 for r, g, b in px if r > 140 and g > 90 and r - b > 45) / n * 100
    bright = sum(1 for r, g, b in px if (r + g + b) / 3 > 150) / n * 100
    red = sum(1 for r, g, b in px if r > 190 and g < 110 and 40 < b < 150) / n * 100
    print(f"  {name:<16} 非背景={nonbg:5.1f}%  暖色={warm:5.1f}%  亮={bright:5.1f}%  红={red:5.1f}%")


for name in sys.argv[1:] or ["dpr-1-action-06-3211894061.png"]:
    p = os.path.join(EV, "lit2", name)
    if not os.path.exists(p):
        print("缺失", p)
        continue
    im = Image.open(p).convert("RGB")
    canvas = find_canvas(im)
    print(f"\n=== {name} {im.size} 画布={canvas}")
    if not canvas:
        continue
    to_px, scale = mapper(canvas)
    print(f"  scale={scale:.4f}")
    region(im, to_px, "标题", 100, 300, 620, 390)
    region(im, to_px, "breakdown", 100, 440, 620, 540)
    region(im, to_px, "统计", 100, 560, 620, 650)
    region(im, to_px, "图鉴", 100, 680, 620, 810)
    region(im, to_px, "图鉴进度", 100, 810, 620, 910)
    region(im, to_px, "按钮", 160, 1110, 560, 1250)