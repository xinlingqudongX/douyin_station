# -*- coding: utf-8 -*-
"""拯救蛋仔：把 danzai 的官方六小只渲染图处理成包内资源。

- 裁掉透明边，统一缩放到高度 480px，导出 webp（质量 82）
- 从 cat-balloon 复制气球 / 箭 / 弓精灵图
- 合成「救到蛋仔」的叮声音效，导出 44.1kHz 单声道 MP3

用法：python egg-rescue/tools/build_assets.py
"""
import os
import shutil
import sys

import numpy as np
from PIL import Image, ImageFilter

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)              # douyin_station/
SRC_EGG = os.path.join(ROOT, "danzai", "20260313六小只渲染图片")
SRC_OLD = os.path.join(ROOT, "cat-balloon", "assets")
DST = os.path.join(ROOT, "egg-rescue", "assets")
os.makedirs(DST, exist_ok=True)

# 六小只：角色 key -> 源图（选动态感强的 pose 图）
EGGS = {
    "yellow": "黄蛋-pose.png",
    "pink": "粉蛋-pose.png",
    "blue": "蓝蛋-pose.png",
    "green": "绿蛋-poss.png",
    "black": "黑蛋-pose.png",
    "red": "蛋小红_01.png",
}
TARGET_H = 360
# 平台打包会剔除 .webp，所以统一导出 PNG；量化到 256 色把单张压在 60KB 以内
QUANT_COLORS = 256
# 二创处理：深色描边 + 暖色外发光，避免与官号画面雷同，同时提升蛋仔的视觉权重
OUTLINE_RGB = (18, 24, 46)
OUTLINE_WIDTH = 9          # MaxFilter 的核大小（奇数），实际描边约 4px
GLOW_RGB = (255, 209, 102)
GLOW_BLUR = 10
GLOW_STRENGTH = 0.55
PAD = 26                   # 发光外扩的留白

print("== 蛋仔立绘（含二创描边 + 外发光）==")
for key, name in EGGS.items():
    src = os.path.join(SRC_EGG, name)
    im = Image.open(src).convert("RGBA")
    box = im.getbbox()
    if box:
        im = im.crop(box)
    w, h = im.size
    nw = max(1, round(w * TARGET_H / h))
    im = im.resize((nw, TARGET_H), Image.LANCZOS)

    # 1) 量化压体积
    alpha = im.getchannel("A")
    base = im.convert("RGB").quantize(colors=QUANT_COLORS, method=Image.FASTOCTREE, dither=Image.NONE).convert("RGBA")
    base.putalpha(alpha)

    # 2) 新画布，给发光留出边距
    canvas = Image.new("RGBA", (nw + PAD * 2, TARGET_H + PAD * 2), (0, 0, 0, 0))

    # 3) 暖色外发光（最底层）
    glow_alpha = alpha.filter(ImageFilter.GaussianBlur(GLOW_BLUR))
    glow = Image.new("RGBA", base.size, GLOW_RGB + (0,))
    glow.putalpha(glow_alpha.point(lambda v: int(v * GLOW_STRENGTH)))
    canvas.alpha_composite(glow, (PAD, PAD))

    # 4) 深色描边（中间层）
    mask = alpha.point(lambda v: 255 if v > 60 else 0)
    grown = mask.filter(ImageFilter.MaxFilter(OUTLINE_WIDTH))
    outline = Image.new("RGBA", base.size, OUTLINE_RGB + (255,))
    outline.putalpha(grown)
    canvas.alpha_composite(outline, (PAD, PAD))

    # 5) 原图（最上层）
    canvas.alpha_composite(base, (PAD, PAD))

    out = os.path.join(DST, f"egg-{key}.png")
    canvas.save(out, "PNG", optimize=True)
    print(f"  {key:<7} {name:<18} {w}x{h} -> {canvas.size[0]}x{canvas.size[1]}  {os.path.getsize(out)//1024} KB")

print("== 气球 / 箭 / 弓 ==")
for name in sorted(os.listdir(SRC_OLD)):
    if name.startswith("balloon-") or name in ("arrow.png", "bow.png"):
        shutil.copy2(os.path.join(SRC_OLD, name), os.path.join(DST, name))
        print("  " + name)

# ---------------- 音效合成 ----------------
SR = 44100


def write_mp3(samples, path, volume=0.9):
    """float32 样本 -> 44.1kHz 单声道 128kbps MP3（离线渲染，运行时只播放文件）。"""
    import lameenc

    pcm = np.clip(samples * volume, -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype("<i2").tobytes()
    enc = lameenc.Encoder()
    enc.set_bit_rate(128)
    enc.set_in_sample_rate(SR)
    enc.set_channels(1)
    enc.set_quality(2)
    data = enc.encode(pcm16) + enc.flush()
    with open(path, "wb") as fh:
        fh.write(data)


def env(n, attack=0.005, decay=None):
    a = max(1, int(SR * attack))
    d = n if decay is None else max(1, int(SR * decay))
    e = np.ones(n, dtype=np.float32)
    e[:a] = np.linspace(0, 1, a, dtype=np.float32)
    tail = np.linspace(1, 0, min(d, n), dtype=np.float32) ** 2
    e[-len(tail):] = tail
    return e


def bell(freq, dur, harmonics=(1.0, 0.5, 0.28, 0.16), slide=1.0):
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float32) / SR
    f = freq * (1 + (slide - 1) * (t / dur))
    phase = 2 * np.pi * np.cumsum(f) / SR
    out = np.zeros(n, dtype=np.float32)
    for i, amp in enumerate(harmonics):
        out += amp * np.sin(phase * (i + 1))
    return out * env(n, 0.004, dur * 0.85) * 0.32


def rescue_sound():
    """救到蛋仔：上行三音叮咚，越听越开心。"""
    a = bell(880, 0.16)
    b = bell(1174.7, 0.16)
    c = bell(1568, 0.34)
    gap = np.zeros(int(SR * 0.045), dtype=np.float32)
    return np.concatenate([a, gap, b, gap, c])


def combo_sound():
    """连击奖励：更高的双音。"""
    return np.concatenate([bell(1318.5, 0.12), np.zeros(int(SR * 0.03), dtype=np.float32), bell(1975.5, 0.26)])


print("== 音效 ==")
for name, samples in (("rescue", rescue_sound()), ("combo", combo_sound())):
    out = os.path.join(DST, name + ".mp3")
    write_mp3(samples, out, 0.85)
    print(f"  {name}.mp3  {len(samples)/SR:.2f}s  {os.path.getsize(out)//1024} KB")

for name in ("pop.mp3", "arrow.mp3", "over.mp3"):
    shutil.copy2(os.path.join(SRC_OLD, name), os.path.join(DST, name))
    print("  " + name)

print("完成，输出目录：", DST)