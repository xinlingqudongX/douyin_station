# -*- coding: utf-8 -*-
"""按行/列统计截图里「非蓝色背景」像素的分布，定位 UI 元素，不需要知道画布精确位置。"""
import os
import sys

from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
EV = os.path.join(os.path.dirname(ROOT), "egg-rescue-evidence")


def profile_rows(path, cols=56):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    step = max(1, w // 400)
    print(f"\n=== {os.path.relpath(path, EV)} {w}x{h}")
    print("行分布（每行非蓝像素占比，# = 超过 25%）")
    for y in range(0, h, max(1, h // 46)):
        cnt = 0
        tot = 0
        for x in range(0, w, step):
            r, g, b = px[x, y]
            tot += 1
            if not (b - r > 10 and b > 26):
                cnt += 1
        ratio = cnt / tot
        bar = "#" * int(ratio * 40)
        print(f"  y={y:4d} {ratio*100:5.1f}% {bar}")


for f in sys.argv[1:]:
    profile_rows(f)
if not sys.argv[1:]:
    for name in ("dpr-1-action-06-1017374598.png", "dpr-1-detail-2565666901.png"):
        p = os.path.join(EV, "final", name)
        if os.path.exists(p):
            profile_rows(p)