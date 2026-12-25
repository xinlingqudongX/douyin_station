# -*- coding: utf-8 -*-
"""在画布截图里按设计坐标定位 UI 元素，输出每个区域的「非蓝背景像素占比」。

画布区域从字符画观察得到（视口截图里手机屏的位置），设计坐标 720x1560。
"""
import os
import sys

from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
EV = os.path.join(os.path.dirname(ROOT), "egg-rescue-evidence")
W, H = 720, 1560
CANVAS = (394, 80, 787, 840)  # 视口截图里画布的左上右下


def to_px(dx, dy):
    x0, y0, x1, y1 = CANVAS
    cw, ch = x1 - x0, y1 - y0
    scale = min(cw / W, ch / H)
    ox = x0 + (cw - W * scale) / 2
    oy = y0 + (ch - H * scale) / 2
    return ox + dx * scale, oy + dy * scale


def region(im, name, dx0, dy0, dx1, dy1):
    px0, py0 = to_px(dx0, dy0)
    px1, py1 = to_px(dx1, dy1)
    box = (int(px0), int(py0), int(px1), int(py1))
    crop = im.crop(box)
    px = list(crop.getdata())
    n = len(px)
    nonbg = sum(1 for r, g, b in px if not (b - r > 10 and b > 26)) / n * 100
    warm = sum(1 for r, g, b in px if r > 150 and g > 100 and b < 140 and r - b > 50) / n * 100
    red = sum(1 for r, g, b in px if r > 190 and g < 110 and 50 < b < 150) / n * 100
    bright = sum(1 for r, g, b in px if (r + g + b) / 3 > 170) / n * 100
    print(f"  {name:<18} 非背景={nonbg:5.1f}%  暖色={warm:5.1f}%  红={red:5.1f}%  亮={bright:5.1f}%  box={box}")


for name in sys.argv[1:] or ["dpr-1-action-06-1017374598.png", "dpr-1-detail-2565666901.png"]:
    p = os.path.join(EV, "final", name)
    if not os.path.exists(p):
        print("缺失", p)
        continue
    im = Image.open(p).convert("RGB")
    print(f"\n=== {name} {im.size}")
    region(im, "标题 y341", 100, 310, 620, 380)
    region(im, "breakdown y486", 100, 450, 620, 530)
    region(im, "统计 y600", 100, 570, 620, 640)
    region(im, "图鉴 y733", 100, 690, 620, 800)
    region(im, "图鉴进度 y857", 100, 820, 620, 900)
    region(im, "按钮 y1122", 160, 1122, 560, 1234)
    region(im, "场地中 y400-900", 100, 400, 620, 900)