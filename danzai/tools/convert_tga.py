# -*- coding: utf-8 -*-
"""把 danzai 里的 .tga 服饰贴图转成 PNG，并输出尺寸/主色，判断能否用于 2D 叠加。"""
import os
import sys
from collections import Counter
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "服饰贴图-png")
os.makedirs(OUT, exist_ok=True)

for sub in ("t1电子头显", "t2像素眼镜"):
    d = os.path.join(ROOT, sub)
    if not os.path.isdir(d):
        continue
    for name in sorted(os.listdir(d)):
        if not name.lower().endswith(".tga"):
            continue
        p = os.path.join(d, name)
        try:
            im = Image.open(p)
            im.load()
        except Exception as e:
            print(f"{name}: 读取失败 {e}")
            continue
        info = f"{name:<24}{str(im.size):<14}{im.mode:<6}"
        rgb = im.convert("RGBA")
        small = rgb.resize((48, 48))
        data = list(small.getdata())
        c = Counter((r // 32 * 32, g // 32 * 32, b // 32 * 32) for r, g, b, a in data)
        top = " ".join(f"#{r:02x}{g:02x}{b:02x}" for (r, g, b), _ in c.most_common(3))
        # 非黑色像素占比（判断是不是 UV 展开图）
        nonblack = sum(1 for r, g, b, a in data if r + g + b > 90) / len(data) * 100
        dst = os.path.join(OUT, os.path.splitext(name)[0] + ".png")
        rgb.save(dst)
        print(f"{info} 非黑%={nonblack:<6.1f} 主色={top}  -> {os.path.relpath(dst, ROOT)}")