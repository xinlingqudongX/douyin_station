# 生成竖版封面：900x1600，深空背景 + 星尘果冻 + 标题。
# 运行：python tools/make_cover.py
import math
import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 900, 1600
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "slime-pop-cover.png")

FONT_CANDIDATES = [
    r"C:\Windows\Fonts\msyhbd.ttc",
    r"C:\Windows\Fonts\msyh.ttc",
    r"C:\Windows\Fonts\simhei.ttf",
]


def font(size):
    for path in FONT_CANDIDATES:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                continue
    return ImageFont.load_default()


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def main():
    img = Image.new("RGB", (W, H), (10, 7, 20))
    d = ImageDraw.Draw(img)

    # 深空渐变背景
    top, mid, bottom = (16, 12, 36), (22, 17, 56), (8, 5, 15)
    for y in range(H):
        t = y / H
        c = lerp(top, mid, t * 2) if t < 0.5 else lerp(mid, bottom, (t - 0.5) * 2)
        d.line([(0, y), (W, y)], fill=c)

    # 漂移光斑
    glow = Image.new("RGB", (W, H), (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for i, (cx, cy, r, col) in enumerate([
        (240, 420, 420, (60, 40, 130)),
        (700, 700, 380, (30, 90, 150)),
        (450, 1180, 460, (110, 50, 140)),
    ]):
        gd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    img = Image.blend(img, Image.blend(img, glow, 0.55), 0.55)
    d = ImageDraw.Draw(img)

    # 果冻主体
    cx, cy, r = W // 2, 760, 300
    # 接触阴影
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.ellipse([cx - r * 1.15, cy + r * 0.72, cx + r * 1.15, cy + r * 1.12], fill=(0, 0, 0, 150))
    shadow = shadow.filter(ImageFilter.GaussianBlur(40))
    img = Image.alpha_composite(img.convert("RGBA"), shadow)
    d = ImageDraw.Draw(img)

    # 主体：多层椭圆叠出体积
    for i in range(26, 0, -1):
        t = i / 26
        rr = r * (0.55 + 0.45 * t)
        col = lerp((255, 214, 120), (150, 88, 20), t)
        d.ellipse([cx - rr, cy - rr * 0.94, cx + rr, cy + rr * 0.94], fill=col)

    # 边缘透光
    rim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rim)
    rd.ellipse([cx - r * 1.02, cy - r * 0.96, cx + r * 1.02, cy + r * 0.96], outline=(255, 240, 190, 200), width=14)
    rim = rim.filter(ImageFilter.GaussianBlur(10))
    img = Image.alpha_composite(img, rim)
    d = ImageDraw.Draw(img)

    # 内部气泡与星尘
    for i in range(9):
        a = i * 2.399
        rr = r * (0.2 + (i % 4) * 0.14)
        bx, by = cx + math.cos(a) * rr, cy + math.sin(a * 1.3) * rr * 0.72
        br = r * (0.035 + (i % 3) * 0.02)
        d.ellipse([bx - br, by - br, bx + br, by + br], fill=(255, 250, 225))
    for i in range(14):
        a = i * 1.9
        rr = r * (0.22 + (i % 5) * 0.12)
        px, py = cx + math.cos(a) * rr, cy + math.sin(a * 0.8 + i) * rr * 0.7
        s = 4 + (i % 3) * 3
        d.ellipse([px - s, py - s, px + s, py + s], fill=(255, 255, 240))

    # 主高光
    hi = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hi)
    hd.ellipse([cx - r * 0.62, cy - r * 0.72, cx - r * 0.06, cy - r * 0.28], fill=(255, 255, 255, 210))
    hd.ellipse([cx + r * 0.22, cy - r * 0.3, cx + r * 0.42, cy - r * 0.12], fill=(255, 255, 255, 120))
    hi = hi.filter(ImageFilter.GaussianBlur(18))
    img = Image.alpha_composite(img, hi)
    d = ImageDraw.Draw(img)

    # 标题
    title = "星尘果冻"
    ft = font(148)
    tw = d.textlength(title, font=ft)
    d.text(((W - tw) / 2, 1180), title, font=ft, fill=(255, 209, 102))
    sub = "戳破它 · 30 秒一局"
    fs = font(52)
    sw = d.textlength(sub, font=fs)
    d.text(((W - sw) / 2, 1360), sub, font=fs, fill=(230, 226, 245))

    img.convert("RGB").save(OUT, "PNG")
    print("wrote", OUT, os.path.getsize(OUT), "bytes")


if __name__ == "__main__":
    main()