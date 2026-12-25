# -*- coding: utf-8 -*-
"""生成《拯救猫猫》的封面图：1080×1920（9:16 供给），名称与按钮落在 3:4 裁切区内。

按 container.md 第 4 节：名称距顶部 ≥64pt、距左右 ≥24pt；按钮距底部 ≥76pt；
3:4 居中裁切会切掉上下各 240px，所以名称和按钮都放在 y 240..1680 之间。
"""
import math
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920
S = 2  # 2 倍超采样，最后缩小，边缘更干净
FONT = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_R = r"C:\Windows\Fonts\msyh.ttc"

# 3:4 居中裁切后的可见范围
CROP_TOP, CROP_BOTTOM = 240, 1680


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def background(img):
    d = ImageDraw.Draw(img)
    stops = [(0.0, (16, 20, 42)), (0.42, (34, 26, 66)), (0.72, (58, 34, 88)), (1.0, (30, 22, 52))]
    h = img.height
    for y in range(h):
        t = y / h
        for i in range(len(stops) - 1):
            t0, c0 = stops[i]
            t1, c1 = stops[i + 1]
            if t0 <= t <= t1:
                c = lerp(c0, c1, (t - t0) / (t1 - t0))
                break
        else:
            c = stops[-1][1]
        d.line([(0, y), (img.width, y)], fill=c)

    # 星星
    rnd = random.Random(7)
    for _ in range(150):
        x = rnd.uniform(0, img.width)
        y = rnd.uniform(0, img.height * 0.8)
        r = rnd.uniform(1.2, 4.2) * S
        a = rnd.randint(40, 150)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, a))

    # 月亮光晕
    glow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    mx, my, mr = img.width * 0.8, img.height * 0.16, 120 * S
    for i in range(12, 0, -1):
        rr = mr * (1 + i * 0.22)
        gd.ellipse([mx - rr, my - rr, mx + rr, my + rr], fill=(255, 240, 200, 6))
    glow = glow.filter(ImageFilter.GaussianBlur(18 * S))
    img.paste(glow, (0, 0), glow)
    d.ellipse([mx - mr, my - mr, mx + mr, my + mr], fill=(255, 246, 214, 235))
    d.ellipse([mx - mr * 0.72, my - mr * 0.78, mx + mr * 0.55, my + mr * 0.5], fill=(248, 236, 200, 255))


def balloon(d, cx, cy, r, color, phase=0.0):
    # 绳子
    d.line([(cx, cy + r * 0.95), (cx + 14 * S, cy + r * 1.5), (cx - 10 * S, cy + r * 2.0)],
           fill=(255, 255, 255, 90), width=int(2.4 * S), joint="curve")
    # 球体
    d.ellipse([cx - r * 0.86, cy - r, cx + r * 0.86, cy + r], fill=color)
    # 高光
    d.ellipse([cx - r * 0.52, cy - r * 0.62, cx - r * 0.14, cy - r * 0.18], fill=(255, 255, 255, 120))
    # 结
    d.polygon([(cx - 10 * S, cy + r * 0.88), (cx + 10 * S, cy + r * 0.88), (cx, cy + r * 1.16)], fill=color)


def cat(d, cx, cy, r):
    """一只抬头看气球的猫。"""
    body = (255, 217, 138, 255)
    dark = (242, 185, 92, 255)
    # 尾巴
    d.line([(cx + r * 0.6, cy + r * 1.0), (cx + r * 1.5, cy + r * 0.9), (cx + r * 1.15, cy + r * 0.1)],
           fill=dark, width=int(r * 0.26), joint="curve")
    # 身体
    d.ellipse([cx - r * 0.78, cy + r * 0.3, cx + r * 0.78, cy + r * 1.55], fill=body)
    # 耳朵
    d.polygon([(cx - r * 0.72, cy - r * 0.36), (cx - r * 0.98, cy - r * 1.18), (cx - r * 0.14, cy - r * 0.74)], fill=dark)
    d.polygon([(cx + r * 0.72, cy - r * 0.36), (cx + r * 0.98, cy - r * 1.18), (cx + r * 0.14, cy - r * 0.74)], fill=dark)
    d.polygon([(cx - r * 0.66, cy - r * 0.5), (cx - r * 0.8, cy - r * 0.98), (cx - r * 0.34, cy - r * 0.72)], fill=(255, 170, 190, 255))
    d.polygon([(cx + r * 0.66, cy - r * 0.5), (cx + r * 0.8, cy - r * 0.98), (cx + r * 0.34, cy - r * 0.72)], fill=(255, 170, 190, 255))
    # 头
    d.ellipse([cx - r * 0.84, cy - r * 0.98, cx + r * 0.84, cy + r * 0.66], fill=body)
    # 眼睛（向上看）
    for sx in (-1, 1):
        ex = cx + sx * r * 0.32
        ey = cy - r * 0.26
        d.ellipse([ex - r * 0.15, ey - r * 0.19, ex + r * 0.15, ey + r * 0.19], fill=(58, 42, 26, 255))
        d.ellipse([ex - r * 0.05, ey - r * 0.13, ex + r * 0.05, ey - r * 0.03], fill=(255, 255, 255, 235))
    # 鼻子
    d.polygon([(cx, cy + r * 0.02), (cx - r * 0.1, cy - r * 0.1), (cx + r * 0.1, cy - r * 0.1)], fill=(226, 115, 138, 255))
    # 嘴
    d.arc([cx - r * 0.16, cy - r * 0.02, cx, cy + r * 0.16], 0, 180, fill=(120, 80, 50, 255), width=int(2.2 * S))
    d.arc([cx, cy - r * 0.02, cx + r * 0.16, cy + r * 0.16], 0, 180, fill=(120, 80, 50, 255), width=int(2.2 * S))
    # 胡须
    for i in (-1, 0, 1):
        y0 = cy + r * 0.04 + i * r * 0.15
        d.line([(cx - r * 0.34, y0), (cx - r * 0.95, y0 + i * r * 0.1)], fill=(120, 90, 60, 150), width=int(1.8 * S))
        d.line([(cx + r * 0.34, y0), (cx + r * 0.95, y0 + i * r * 0.1)], fill=(120, 90, 60, 150), width=int(1.8 * S))


def text_center(d, cx, cy, s, font, fill, shadow=None, offset=0):
    if shadow:
        d.text((cx + offset, cy + offset), s, font=font, fill=shadow, anchor="mm")
    d.text((cx, cy), s, font=font, fill=fill, anchor="mm")


def main(out_path):
    img = Image.new("RGB", (W * S, H * S), (16, 20, 42))
    background(img)
    d = ImageDraw.Draw(img, "RGBA")

    # 气球群
    balloon(d, W * S * 0.22, H * S * 0.30, 62 * S, (255, 92, 138, 255))
    balloon(d, W * S * 0.78, H * S * 0.26, 52 * S, (90, 210, 255, 255))
    balloon(d, W * S * 0.86, H * S * 0.44, 40 * S, (255, 176, 58, 255))
    balloon(d, W * S * 0.13, H * S * 0.50, 44 * S, (160, 107, 255, 255))

    # 猫：用新精灵图，放在 3:4 裁切区中心偏下
    sprite_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "cat-balloon", "assets", "cat-orange-1.png")
    sprite = Image.open(sprite_path).convert("RGBA")
    target = int(430 * S)
    sprite = sprite.resize((target, target), Image.LANCZOS)
    img.paste(sprite, (int(W * S * 0.5 - target / 2), int(H * S * 0.545 - target * 0.55)), sprite)

    # 标题（落在裁切区内：y 470 → 裁切后 230，距裁切顶 230 ≥ 128）
    f_title = ImageFont.truetype(FONT, int(132 * S))
    text_center(d, W * S / 2, 470 * S, "拯救猫猫", f_title, (255, 255, 255, 255),
                shadow=(10, 12, 28, 200), offset=int(6 * S))

    # 副标题
    f_sub = ImageFont.truetype(FONT_R, int(44 * S))
    text_center(d, W * S / 2, 596 * S, "10 秒射爆气球，接住掉下来的猫", f_sub, (255, 255, 255, 205),
                shadow=(10, 12, 28, 170), offset=int(3 * S))

    # 按钮：132×36pt 按 2px/pt 映射 → 264×72px，距裁切底 1680-1528=152 ≥ 152
    bw, bh = 264 * S, 72 * S
    bx, by = (W * S - bw) / 2, 1456 * S
    d.rounded_rectangle([bx, by, bx + bw, by + bh], radius=bh / 2, fill=(254, 44, 85, 255))
    f_btn = ImageFont.truetype(FONT, int(40 * S))
    text_center(d, bx + bw / 2, by + bh / 2, "开始玩", f_btn, (255, 255, 255, 255))

    out = img.resize((W, H), Image.LANCZOS)
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    out.save(out_path, "PNG", optimize=True)
    print("saved:", out_path, os.path.getsize(out_path), "bytes", out.size)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "cover.png")
