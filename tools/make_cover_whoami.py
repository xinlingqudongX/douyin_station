# -*- coding: utf-8 -*-
"""生成《我是谁》的封面：1080×1920（9:16 供给），名称与按钮落在 3:4 裁切区内。

画面：深色渐变 + 中央黑色宝可梦剪影 + 问号 + 标题 + 按钮。
"""
import os
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920
S = 2
FONT = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_R = r"C:\Windows\Fonts\msyh.ttc"
SIL = r"D:\project\douyin_station\who-am-i\assets\pokemon\150-sil.png"  # 超梦剪影
CROP_TOP, CROP_BOTTOM = 240, 1680


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def background(img):
    d = ImageDraw.Draw(img)
    stops = [(0.0, (18, 12, 44)), (0.45, (44, 26, 92)), (0.75, (72, 36, 128)), (1.0, (26, 16, 54))]
    for y in range(img.height):
        t = y / img.height
        for i in range(len(stops) - 1):
            t0, c0 = stops[i]
            t1, c1 = stops[i + 1]
            if t0 <= t <= t1:
                c = lerp(c0, c1, (t - t0) / (t1 - t0))
                break
        else:
            c = stops[-1][1]
        d.line([(0, y), (img.width, y)], fill=c)
    rnd = random.Random(11)
    for _ in range(170):
        x = rnd.uniform(0, img.width)
        y = rnd.uniform(0, img.height * 0.85)
        r = rnd.uniform(1.2, 4.0) * S
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, rnd.randint(35, 140)))


def main(out_path):
    img = Image.new("RGB", (W * S, H * S), (18, 12, 44))
    background(img)
    d = ImageDraw.Draw(img, "RGBA")

    # 剪影背后的光晕
    glow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    cx, cy = W * S * 0.5, H * S * 0.53
    for i in range(14, 0, -1):
        rr = 230 * S * (1 + i * 0.16)
        gd.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(150, 110, 255, 5))
    glow = glow.filter(ImageFilter.GaussianBlur(22 * S))
    img.paste(glow, (0, 0), glow)

    # 剪影
    sil = Image.open(SIL).convert("RGBA")
    bbox = sil.getbbox()
    if bbox:
        sil = sil.crop(bbox)
    target_h = int(470 * S)
    sil = sil.resize((max(1, int(sil.width * target_h / sil.height)), target_h), Image.LANCZOS)
    # 剪影本体压成纯黑，只留形状
    alpha = sil.getchannel("A")
    black = Image.new("RGBA", sil.size, (0, 0, 0, 255))
    black.putalpha(alpha)
    img.paste(black, (int(cx - black.width / 2), int(cy - black.height * 0.55)), black)

    # 问号
    f_q = ImageFont.truetype(FONT, int(150 * S))
    for (qx, qy, size, alpha) in [(0.24, 0.30, 1.0, 150), (0.77, 0.26, 0.78, 120), (0.80, 0.42, 0.6, 90), (0.21, 0.44, 0.66, 100)]:
        f = ImageFont.truetype(FONT, int(150 * S * size))
        d.text((W * S * qx, H * S * qy), "?", font=f, fill=(255, 255, 255, alpha), anchor="mm")

    # 标题
    f_title = ImageFont.truetype(FONT, int(150 * S))
    d.text((W * S / 2 + 6 * S, 470 * S + 6 * S), "我是谁", font=f_title, fill=(8, 6, 20, 200), anchor="mm")
    d.text((W * S / 2, 470 * S), "我是谁", font=f_title, fill=(255, 255, 255, 255), anchor="mm")

    # 副标题
    f_sub = ImageFont.truetype(FONT_R, int(44 * S))
    d.text((W * S / 2, 600 * S), "看剪影猜宝可梦，10 秒一题", font=f_sub, fill=(255, 255, 255, 200), anchor="mm")

    # 按钮
    bw, bh = 264 * S, 72 * S
    bx, by = (W * S - bw) / 2, 1456 * S
    d.rounded_rectangle([bx, by, bx + bw, by + bh], radius=bh / 2, fill=(254, 44, 85, 255))
    f_btn = ImageFont.truetype(FONT, int(40 * S))
    d.text((bx + bw / 2, by + bh / 2), "开始挑战", font=f_btn, fill=(255, 255, 255, 255), anchor="mm")

    out = img.resize((W, H), Image.LANCZOS)
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    out.save(out_path, "PNG", optimize=True)
    print("saved:", out_path, os.path.getsize(out_path), "bytes", out.size)


if __name__ == "__main__":
    import sys
    main(sys.argv[1] if len(sys.argv) > 1 else "cover.png")
