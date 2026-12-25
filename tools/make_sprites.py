# -*- coding: utf-8 -*-
"""生成《拯救猫猫》的精灵图：4 种猫 × 3 帧、5 色气球、箭、弓。

全部离线用 Pillow 画成 PNG，运行时只做 drawImage，不画矢量路径。
猫按 4 倍超采样绘制后缩小，边缘干净。
"""
import math
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter

SS = 4  # 超采样倍数
CELL = 256  # 单帧逻辑尺寸


def px(v):
    return int(round(v * SS))


def ellipse(d, cx, cy, rx, ry, fill):
    d.ellipse([px(cx - rx), px(cy - ry), px(cx + rx), px(cy + ry)], fill=fill)


def line(d, pts, fill, width, joint="curve"):
    d.line([(px(x), px(y)) for x, y in pts], fill=fill, width=px(width), joint=joint)


def polygon(d, pts, fill):
    d.polygon([(px(x), px(y)) for x, y in pts], fill=fill)


CATS = {
    # 狸花猫：棕灰底 + 深色虎斑
    "tabby": dict(
        base=(178, 148, 112), dark=(94, 70, 48), light=(214, 190, 158),
        belly=(238, 224, 202), eye=(126, 196, 128), pattern="tabby",
    ),
    # 橘猫：橙底 + 浅纹
    "orange": dict(
        base=(242, 166, 74), dark=(198, 118, 44), light=(255, 210, 158),
        belly=(255, 238, 216), eye=(112, 182, 122), pattern="orange",
    ),
    # 奶牛猫：白底 + 黑斑
    "cow": dict(
        base=(250, 250, 248), dark=(50, 50, 56), light=(255, 255, 255),
        belly=(255, 255, 255), eye=(118, 178, 202), pattern="cow",
    ),
    # 三花猫：白底 + 橘黑斑
    "calico": dict(
        base=(252, 249, 242), dark=(58, 54, 56), light=(255, 252, 246),
        belly=(255, 250, 242), eye=(132, 172, 122), pattern="calico",
    ),
}

# 每帧的爪子位置（下垂程度递增）和尾巴角度
FRAMES = [
    dict(paw_y=196, paw_dx=6, tail=(-18, -34), squash=0.0),
    dict(paw_y=214, paw_dx=2, tail=(-6, -20), squash=0.03),
    dict(paw_y=230, paw_dx=-2, tail=(6, -6), squash=0.06),
]


def cat_geometry(frame):
    """返回这一帧各部件的坐标。"""
    f = FRAMES[frame]
    cx = 128
    head_cy = 96 + f["squash"] * 40
    body_cy = 172 + f["squash"] * 26
    return dict(
        cx=cx, head_cy=head_cy, body_cy=body_cy,
        head_r=54, body_rx=58, body_ry=60,
        paw_y=f["paw_y"], paw_dx=f["paw_dx"],
        tail=f["tail"],
    )


def silhouette(d, g):
    """猫的整体轮廓，画在 mask 上。"""
    cx, head_cy, body_cy = g["cx"], g["head_cy"], g["body_cy"]
    # 尾巴（在身体后面）
    tx, ty = g["tail"]
    line(d, [(cx + 46, body_cy + 26), (cx + 96 + tx, body_cy + 6 + ty), (cx + 84 + tx, body_cy - 58 + ty)],
         255, 26)
    # 身体
    ellipse(d, cx, body_cy, g["body_rx"], g["body_ry"], 255)
    # 后爪
    ellipse(d, cx - 40, g["paw_y"] - 18, 24, 17, 255)
    ellipse(d, cx + 40, g["paw_y"] - 18, 24, 17, 255)
    # 头
    ellipse(d, cx, head_cy, g["head_r"], g["head_r"] * 0.94, 255)
    # 耳朵
    polygon(d, [(cx - 44, head_cy - 34), (cx - 62, head_cy - 88), (cx - 12, head_cy - 56)], 255)
    polygon(d, [(cx + 44, head_cy - 34), (cx + 62, head_cy - 88), (cx + 12, head_cy - 56)], 255)
    # 前爪
    ellipse(d, cx - 30 + g["paw_dx"], g["paw_y"], 23, 18, 255)
    ellipse(d, cx + 30 + g["paw_dx"], g["paw_y"], 23, 18, 255)


def pattern_tabby(d, g, pal):
    cx, head_cy, body_cy = g["cx"], g["head_cy"], g["body_cy"]
    dk = pal["dark"]
    # 额头 M 纹
    for i, dx in enumerate((-20, 0, 20)):
        line(d, [(cx + dx, head_cy - 46), (cx + dx * 1.15, head_cy - 22)], dk, 7)
    line(d, [(cx - 34, head_cy - 30), (cx + 34, head_cy - 30)], dk, 6)
    # 颊纹
    for sx in (-1, 1):
        for i in range(3):
            y = head_cy - 6 + i * 15
            line(d, [(cx + sx * 30, y), (cx + sx * 52, y + 4)], dk, 6)
    # 身体虎斑
    for sx in (-1, 1):
        for i in range(4):
            y = body_cy - 34 + i * 20
            line(d, [(cx + sx * 20, y), (cx + sx * 54, y + 10)], dk, 8)
    # 尾巴环
    tx, ty = g["tail"]
    for i in range(3):
        t = 0.35 + i * 0.22
        x = cx + 46 + (96 + tx - 46) * t
        y = body_cy + 26 + (6 + ty - 26) * t
        line(d, [(x - 12, y - 12), (x + 12, y + 12)], dk, 8)


def pattern_orange(d, g, pal):
    cx, head_cy, body_cy = g["cx"], g["head_cy"], g["body_cy"]
    dk = (pal["dark"][0], pal["dark"][1], pal["dark"][2], 150)
    for i, dx in enumerate((-18, 0, 18)):
        line(d, [(cx + dx, head_cy - 44), (cx + dx * 1.1, head_cy - 26)], dk, 6)
    for sx in (-1, 1):
        for i in range(3):
            y = body_cy - 30 + i * 22
            line(d, [(cx + sx * 24, y), (cx + sx * 52, y + 8)], dk, 7)


def pattern_cow(d, g, pal):
    cx, head_cy, body_cy = g["cx"], g["head_cy"], g["body_cy"]
    dk = pal["dark"]
    # 左眼上的黑斑
    ellipse(d, cx - 30, head_cy - 18, 30, 26, dk)
    # 右耳根部
    polygon(d, [(cx + 30, head_cy - 40), (cx + 62, head_cy - 86), (cx + 20, head_cy - 58)], dk)
    # 身体大块黑斑
    ellipse(d, cx - 34, body_cy - 14, 34, 30, dk)
    ellipse(d, cx + 30, body_cy + 26, 26, 22, dk)
    ellipse(d, cx + 44, body_cy - 30, 20, 18, dk)


def pattern_calico(d, g, pal):
    cx, head_cy, body_cy = g["cx"], g["head_cy"], g["body_cy"]
    dk = pal["dark"]
    org = (236, 152, 72, 255)
    # 橘色块
    ellipse(d, cx + 30, head_cy - 24, 26, 22, org)
    ellipse(d, cx - 36, body_cy + 18, 30, 26, org)
    ellipse(d, cx + 40, body_cy - 22, 22, 20, org)
    # 黑色块
    ellipse(d, cx - 28, head_cy - 20, 24, 20, dk)
    polygon(d, [(cx - 62, head_cy - 84), (cx - 20, head_cy - 56), (cx - 58, head_cy - 40)], dk)
    ellipse(d, cx + 34, body_cy + 30, 22, 18, dk)


PATTERNS = {
    "tabby": pattern_tabby,
    "orange": pattern_orange,
    "cow": pattern_cow,
    "calico": pattern_calico,
}


def cat_sprite(kind, frame):
    pal = CATS[kind]
    g = cat_geometry(frame)
    size = (CELL * SS, CELL * SS)

    # 轮廓 mask
    mask = Image.new("L", size, 0)
    md = ImageDraw.Draw(mask)
    silhouette(md, g)

    # 描边：把 mask 膨胀一圈
    edge = mask.filter(ImageFilter.MaxFilter(px(5) * 2 + 1))
    img = Image.new("RGBA", size, (0, 0, 0, 0))
    outline = Image.new("RGBA", size, pal["dark"] + (255,))
    outline.putalpha(edge)
    img = Image.alpha_composite(img, outline)

    # 底色
    base = Image.new("RGBA", size, pal["base"] + (255,))
    img = Image.alpha_composite(img, Image.composite(base, Image.new("RGBA", size, (0, 0, 0, 0)), mask))

    # 花纹
    pat = Image.new("RGBA", size, (0, 0, 0, 0))
    PATTERNS[pal["pattern"]](ImageDraw.Draw(pat), g, pal)
    img = Image.alpha_composite(img, Image.composite(pat, Image.new("RGBA", size, (0, 0, 0, 0)), mask))

    # 肚皮/口鼻浅色
    light = Image.new("RGBA", size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(light)
    ellipse(ld, g["cx"], g["body_cy"] + 22, 34, 32, pal["belly"] + (255,))
    ellipse(ld, g["cx"], g["head_cy"] + 26, 30, 22, pal["belly"] + (255,))
    img = Image.alpha_composite(img, Image.composite(light, Image.new("RGBA", size, (0, 0, 0, 0)), mask))

    # 五官
    d = ImageDraw.Draw(img, "RGBA")
    cx, head_cy = g["cx"], g["head_cy"]
    # 耳朵内侧
    polygon(d, [(cx - 40, head_cy - 40), (cx - 54, head_cy - 78), (cx - 20, head_cy - 56)], (255, 176, 194, 255))
    polygon(d, [(cx + 40, head_cy - 40), (cx + 54, head_cy - 78), (cx + 20, head_cy - 56)], (255, 176, 194, 255))
    # 眼睛
    for sx in (-1, 1):
        ex, ey = cx + sx * 21, head_cy - 4
        ellipse(d, ex, ey, 13, 15, (255, 255, 255, 255))
        ellipse(d, ex, ey + 1, 9, 11, pal["eye"] + (255,))
        ellipse(d, ex, ey + 2, 4.5, 6, (30, 26, 24, 255))
        ellipse(d, ex - 3, ey - 4, 3.2, 3.8, (255, 255, 255, 240))
    # 鼻子
    polygon(d, [(cx, head_cy + 22), (cx - 7, head_cy + 14), (cx + 7, head_cy + 14)], (226, 118, 140, 255))
    # 嘴
    d.arc([px(cx - 13), px(head_cy + 18), px(cx), px(head_cy + 32)], 0, 180, fill=(120, 82, 56, 255), width=px(2.2))
    d.arc([px(cx), px(head_cy + 18), px(cx + 13), px(head_cy + 32)], 0, 180, fill=(120, 82, 56, 255), width=px(2.2))
    # 胡须
    for sx in (-1, 1):
        for i in (-1, 0, 1):
            y0 = head_cy + 22 + i * 9
            line(d, [(cx + sx * 26, y0), (cx + sx * 62, y0 + i * 7)], (120, 92, 64, 130), 1.8)
    # 头顶高光
    hi = Image.new("RGBA", size, (0, 0, 0, 0))
    hd = ImageDraw.Draw(hi)
    ellipse(hd, cx - 16, head_cy - 40, 22, 14, (255, 255, 255, 70))
    img = Image.alpha_composite(img, Image.composite(hi, Image.new("RGBA", size, (0, 0, 0, 0)), mask))

    return img.resize((CELL, CELL), Image.LANCZOS)


BALLOON_COLORS = [
    ("rose", (255, 92, 138), (214, 48, 96)),
    ("amber", (255, 176, 58), (214, 128, 24)),
    ("sky", (90, 210, 255), (44, 150, 208)),
    ("violet", (160, 107, 255), (118, 66, 210)),
    ("mint", (77, 214, 160), (40, 160, 116)),
]


def balloon_sprite(color, dark):
    w, h = 160, 220
    img = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    cx, cy, rx, ry = 80, 84, 58, 72
    # 球体：分带渐变
    for i in range(24, 0, -1):
        t = i / 24
        c = tuple(int(dark[j] + (color[j] - dark[j]) * (1 - t)) for j in range(3))
        ellipse(d, cx, cy, rx * t, ry * t, c + (255,))
    # 高光
    ellipse(d, cx - 22, cy - 30, 15, 21, (255, 255, 255, 120))
    ellipse(d, cx - 26, cy - 36, 7, 10, (255, 255, 255, 190))
    # 结
    polygon(d, [(cx - 9, cy + ry - 6), (cx + 9, cy + ry - 6), (cx, cy + ry + 14)], dark + (255,))
    # 绳子
    line(d, [(cx, cy + ry + 12), (cx + 12, cy + ry + 48), (cx - 8, cy + ry + 78)], (255, 255, 255, 90), 2.4)
    return img.resize((w, h), Image.LANCZOS)


def arrow_sprite():
    w, h = 160, 48
    img = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    cy = h / 2
    # 箭杆
    d.rounded_rectangle([px(30), px(cy - 3.5), px(126), px(cy + 3.5)], radius=px(3.5), fill=(196, 150, 96, 255))
    d.rounded_rectangle([px(30), px(cy - 3.5), px(126), px(cy - 0.5)], radius=px(2), fill=(226, 186, 132, 255))
    # 箭头
    polygon(d, [(150, cy), (122, cy - 13), (128, cy), (122, cy + 13)], (226, 234, 246, 255))
    polygon(d, [(150, cy), (128, cy), (122, cy + 13)], (176, 188, 208, 255))
    # 尾羽
    polygon(d, [(30, cy), (10, cy - 15), (20, cy), (10, cy + 15)], (254, 84, 122, 255))
    polygon(d, [(30, cy), (14, cy - 9), (22, cy)], (255, 140, 168, 255))
    return img.resize((w, h), Image.LANCZOS)


def bow_sprite():
    w, h = 192, 192
    img = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    cx, cy, r = 96, 96, 62
    # 弓身（右半弧）
    d.arc([px(cx - r), px(cy - r), px(cx + r), px(cy + r)], -112, 112, fill=(178, 120, 66, 255), width=px(13))
    d.arc([px(cx - r), px(cy - r), px(cx + r), px(cy + r)], -112, 112, fill=(214, 158, 100, 255), width=px(6))
    # 弦
    tipx, tipy = cx + math.cos(math.radians(112)) * r, math.sin(math.radians(112)) * r
    line(d, [(tipx, cy - tipy), (tipx + 16, cy), (tipx, cy + tipy)], (238, 240, 255, 220), 3)
    # 握把
    d.rounded_rectangle([px(cx - 11), px(cy - 18), px(cx + 11), px(cy + 18)], radius=px(8), fill=(122, 80, 44, 255))
    return img.resize((w, h), Image.LANCZOS)


def main(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    made = []
    for kind in CATS:
        for frame in range(3):
            name = "cat-%s-%d.png" % (kind, frame)
            cat_sprite(kind, frame).save(os.path.join(out_dir, name))
            made.append(name)
    for name, color, dark in BALLOON_COLORS:
        fn = "balloon-%s.png" % name
        balloon_sprite(color, dark).save(os.path.join(out_dir, fn))
        made.append(fn)
    arrow_sprite().save(os.path.join(out_dir, "arrow.png"))
    bow_sprite().save(os.path.join(out_dir, "bow.png"))
    made += ["arrow.png", "bow.png"]
    for n in made:
        p = os.path.join(out_dir, n)
        print("%-18s %6d bytes" % (n, os.path.getsize(p)))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".")
