# -*- coding: utf-8 -*-
"""程序化核对自检截图：有没有蛋仔、有没有结算按钮、详情页有没有图鉴。

当前模型不能直接看图，这里用颜色占比和帧间差异做客观核对。
"""
import colorsys
import os
import sys

from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
EV = os.path.join(os.path.dirname(ROOT), "egg-rescue-evidence")


def stats(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    small = im.resize((195, 380))
    px = list(small.getdata())
    n = len(px)
    warm = 0      # 黄/橙（黄蛋、金气球）
    pink = 0      # 粉
    cyan = 0      # 青蓝（蓝蛋）
    green = 0     # 绿
    red_btn = 0   # #fe2c55 按钮
    dark = 0
    for r, g, b in px:
        hh, ss, vv = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        deg = hh * 360
        if ss > 0.35 and vv > 0.35:
            if 30 <= deg <= 62:
                warm += 1
            elif 300 <= deg <= 350:
                pink += 1
            elif 170 <= deg <= 210:
                cyan += 1
            elif 70 <= deg <= 150:
                green += 1
        if r > 200 and 20 < g < 90 and 60 < b < 130:
            red_btn += 1
        if vv < 0.12:
            dark += 1
    return {
        "size": (w, h),
        "warm%": round(warm / n * 100, 2),
        "pink%": round(pink / n * 100, 2),
        "cyan%": round(cyan / n * 100, 2),
        "green%": round(green / n * 100, 2),
        "btn_red%": round(red_btn / n * 100, 2),
        "dark%": round(dark / n * 100, 2),
    }


def diff(a, b):
    ia = Image.open(a).convert("L").resize((195, 380))
    ib = Image.open(b).convert("L").resize((195, 380))
    pa, pb = list(ia.getdata()), list(ib.getdata())
    changed = sum(1 for x, y in zip(pa, pb) if abs(x - y) >= 24)
    return round(changed / len(pa) * 100, 2)


def find(pattern):
    for name in sorted(os.listdir(EV)):
        pass
    hits = []
    for base, _dirs, files in os.walk(EV):
        for f in files:
            if pattern in f and f.endswith(".png"):
                hits.append(os.path.join(base, f))
    return sorted(hits)


print("== 首帧（Feed 首屏，应有蛋仔+气球）==")
for p in find("feed-first-screen"):
    print(" ", os.path.relpath(p, EV), stats(p))

print("\n== 结算帧（action-06，应有红色再来一局按钮）==")
for p in find("action-06"):
    print(" ", os.path.relpath(p, EV), stats(p))

print("\n== 详情页（应有六只蛋仔图鉴）==")
for p in find("dpr-1-detail-") + find("dpr-2-detail-"):
    print(" ", os.path.relpath(p, EV), stats(p))

print("\n== 帧间差异（首帧 vs 结算帧）==")
for first in find("feed-first-screen"):
    dpr = "dpr-2" if "dpr-2" in first else "dpr-1"
    for settle in find("action-06"):
        if dpr in settle:
            print(f"  {dpr}: {diff(first, settle)}% 像素变化")

print("\n== 帧间差异（首帧 vs 详情页）==")
for first in find("feed-first-screen"):
    dpr = "dpr-2" if "dpr-2" in first else "dpr-1"
    for det in find("dpr-1-detail-") + find("dpr-2-detail-"):
        if dpr in det:
            print(f"  {dpr}: {diff(first, det)}% 像素变化")