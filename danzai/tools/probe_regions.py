# -*- coding: utf-8 -*-
"""在视口截图里定位画布，按设计坐标裁剪关键区域做定量核对。

设计坐标 720x1560，画布在截图中按 min(视口宽/720, 视口高/1560) 等比缩放并居中。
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
    """画布是蓝色系深色区域，外壳是灰白；用 B-R 色差找蓝色包围盒。"""
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    step = max(1, min(w, h) // 300)
    xs = range(0, w, step)
    ys = range(0, h, step)
    nx, ny = len(list(xs)), len(list(ys))

    def blue(x, y):
        r, g, b = px[x, y]
        return b - r > 10 and b > 26

    cols = [x for x in xs if sum(1 for y in ys if blue(x, y)) > ny * 0.35]
    rows = [y for y in ys if sum(1 for x in xs if blue(x, y)) > nx * 0.35]
    if not cols or not rows:
        return None
    return min(cols), min(rows), max(cols), max(rows)


def design_box(canvas, d_left, d_top, d_right, d_bottom):
    """设计坐标矩形 -> 截图坐标"""
    x0, y0, x1, y1 = canvas
    cw, ch = x1 - x0 + 1, y1 - y0 + 1
    scale = min(cw / W, ch / H)
    ox = x0 + (cw - W * scale) / 2
    oy = y0 + (ch - H * scale) / 2
    return (
        int(ox + d_left * scale),
        int(oy + d_top * scale),
        int(ox + d_right * scale),
        int(oy + d_bottom * scale),
    )


def region_stats(im, box):
    crop = im.crop(box).convert("RGB")
    px = list(crop.getdata())
    n = len(px)
    bright = sum(1 for r, g, b in px if (r + g + b) / 3 > 150) / n * 100
    colored = sum(1 for r, g, b in px if max(r, g, b) - min(r, g, b) > 45) / n * 100
    lum = [0.299 * r + 0.587 * g + 0.114 * b for r, g, b in px]
    mean = sum(lum) / n
    var = sum((v - mean) ** 2 for v in lum) / n
    return {
        "size": crop.size,
        "bright%": round(bright, 2),
        "colored%": round(colored, 2),
        "luma_mean": round(mean, 1),
        "luma_std": round(var ** 0.5, 1),
    }


def report(path, label):
    im = Image.open(path).convert("RGB")
    canvas = find_canvas(im)
    print(f"\n=== {label}: {os.path.relpath(path, EV)}  {im.size}  画布={canvas}")
    if not canvas:
        print("  没找到画布")
        return
    # 图鉴区（结算页 box.top + H*0.48 附近，六只蛋仔一行）
    print("  图鉴区(设计 y 700-800, x 100-620):", region_stats(im, design_box(canvas, 100, 700, 620, 800)))
    # 按钮区（设计 y 1122-1234）
    print("  按钮区(设计 y 1122-1234, x 160-560):", region_stats(im, design_box(canvas, 160, 1122, 560, 1234)))
    # 标题区
    print("  标题区(设计 y 320-420, x 100-620):", region_stats(im, design_box(canvas, 100, 320, 620, 420)))
    # 场地中部（playing 时的气球/蛋仔）
    print("  场地中(设计 y 400-900, x 100-620):", region_stats(im, design_box(canvas, 100, 400, 620, 900)))


for f in sys.argv[1:]:
    report(f, "手动指定")
if not sys.argv[1:]:
    for name in ("dpr-1-feed-first-screen.png", "dpr-1-action-06-1017374598.png", "dpr-1-detail-2565666901.png"):
        p = os.path.join(EV, "final", name)
        if os.path.exists(p):
            report(p, name)