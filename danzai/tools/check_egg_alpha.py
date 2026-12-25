# -*- coding: utf-8 -*-
"""检查六小只渲染图的背景干净程度：角落 alpha、半透明比例、边缘残留。"""
import os
import sys
from collections import Counter
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
D = os.path.join(ROOT, "20260313六小只渲染图片")

print(f"{'文件':<24}{'尺寸':<14}{'四角alpha':<22}{'半透明%':<9}{'近白像素%':<10}有效包围盒")
for name in sorted(os.listdir(D)):
    p = os.path.join(D, name)
    if not name.lower().endswith(".png"):
        continue
    im = Image.open(p).convert("RGBA")
    w, h = im.size
    px = im.load()
    corners = [px[2, 2][3], px[w - 3, 2][3], px[2, h - 3][3], px[w - 3, h - 3][3]]
    small = im.resize((160, 160))
    sp = list(small.getdata())
    semi = sum(1 for *_, a in sp if 20 < a < 235) / len(sp) * 100
    near_white = sum(1 for r, g, b, a in sp if a > 200 and r > 235 and g > 235 and b > 235) / len(sp) * 100
    # 有效包围盒（alpha > 20）
    bbox = im.getbbox()
    print(f"{name:<24}{str(im.size):<14}{str(corners):<22}{semi:<9.1f}{near_white:<10.1f}{bbox}")