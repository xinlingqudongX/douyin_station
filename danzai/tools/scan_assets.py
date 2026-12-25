# -*- coding: utf-8 -*-
"""扫描图片素材：尺寸、透明通道、主色，输出 CSV 便于判断可用性。"""
import os
import sys
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TARGETS = [
    os.path.join(ROOT, "20260313六小只渲染图片"),
    os.path.join(ROOT, "惊魂夜-追捕者渲染图"),
    os.path.join(ROOT, "惊魂夜-逃生者png"),
    os.path.join(ROOT, "t1电子头显"),
    os.path.join(ROOT, "t2像素眼镜"),
    os.path.join(ROOT, "..", "cat-balloon", "assets"),
]

print(f"{'文件':<44}{'尺寸':<14}{'模式':<6}{'alpha均值':<10}{'不透明占比':<10}主色")
for d in TARGETS:
    if not os.path.isdir(d):
        continue
    print("=" * 20, os.path.relpath(d, ROOT))
    for name in sorted(os.listdir(d)):
        p = os.path.join(d, name)
        if not os.path.isfile(p):
            continue
        if not name.lower().endswith((".png", ".jpg", ".jpeg", ".webp")):
            print(f"{name:<44}{'-':<14}{'-':<6}（非位图）")
            continue
        try:
            im = Image.open(p)
        except Exception as e:
            print(f"{name:<44}读取失败 {e}")
            continue
        im2 = im.convert("RGBA")
        small = im2.resize((64, 64))
        px = list(small.getdata())
        alphas = [a for *_, a in px]
        opaque = sum(1 for a in alphas if a > 32) / len(alphas)
        # 主色：只取不透明像素，量化到 32 级
        from collections import Counter
        c = Counter()
        for r, g, b, a in px:
            if a > 128:
                c[(r // 32 * 32, g // 32 * 32, b // 32 * 32)] += 1
        top = c.most_common(3)
        top_s = " ".join(f"#{r:02x}{g:02x}{b:02x}({n})" for (r, g, b), n in top)
        print(f"{name:<44}{str(im.size):<14}{im.mode:<6}{sum(alphas)/len(alphas):<10.1f}{opaque:<10.2f}{top_s}")