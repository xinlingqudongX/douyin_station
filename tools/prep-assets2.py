# -*- coding: utf-8 -*-
"""把 6 只大猫落到游戏素材目录，并把用户给的音效转成 44.1 kHz 单声道 MP3。"""
import os

import numpy as np
import soundfile as sf
from PIL import Image

ASSETS = r"D:\project\douyin_station\cat-balloon\assets"
TMP = r"D:\project\douyin_station\_template"

# 6 只大猫（按 x 排序后的编号）→ 游戏里的颜色名
CAT_MAP = [
    ("cat-01.png", "cat-orange.png", "橘猫"),
    ("cat-03.png", "cat-grey.png", "灰猫"),
    ("cat-05.png", "cat-yellow.png", "黄猫"),
    ("cat-07.png", "cat-purple.png", "紫猫"),
    ("cat-09.png", "cat-green.png", "青猫"),
    ("cat-10.png", "cat-pink.png", "粉猫"),
]

for src, dst, name in CAT_MAP:
    p = os.path.join(ASSETS, src)
    if not os.path.exists(p):
        print("MISSING", src)
        continue
    os.replace(p, os.path.join(ASSETS, dst))
    print("%-14s -> %-16s %s" % (src, dst, name))

# 清掉剩下的中号猫
for f in os.listdir(ASSETS):
    if f.startswith("cat-") and f[4:6].isdigit():
        os.remove(os.path.join(ASSETS, f))
        print("removed", f)


def to_mono_441(src, dst, trim_start=0.0, trim_end=None, peak=0.89):
    data, sr = sf.read(src, always_2d=True)
    mono = data.mean(axis=1)
    if trim_end is not None:
        mono = mono[int(trim_start * sr): int(trim_end * sr)]
    elif trim_start > 0:
        mono = mono[int(trim_start * sr):]
    # 重采样到 44100
    if sr != 44100:
        n = int(round(len(mono) * 44100 / sr))
        idx = np.linspace(0, len(mono) - 1, n)
        mono = np.interp(idx, np.arange(len(mono)), mono)
    m = float(np.max(np.abs(mono))) or 1.0
    mono = mono * (peak / m)
    # 末尾淡出 15ms 防爆音
    k = min(len(mono), int(0.015 * 44100))
    if k > 0:
        mono[-k:] *= np.linspace(1.0, 0.0, k)
    import lameenc
    pcm = (np.clip(mono, -1, 1) * 32767).astype("<i2").tobytes()
    enc = lameenc.Encoder()
    enc.set_bit_rate(80)
    enc.set_in_sample_rate(44100)
    enc.set_channels(1)
    enc.set_quality(2)
    blob = enc.encode(pcm) + enc.flush()
    open(dst, "wb").write(bytes(blob))
    print("%-36s -> %-14s %.2fs  %d bytes" % (os.path.basename(src), os.path.basename(dst), len(mono) / 44100, len(blob)))


to_mono_441(r"D:\project\douyin_station\soundreality-pop-423717.mp3", os.path.join(ASSETS, "pop.mp3"))
to_mono_441(r"D:\project\douyin_station\stu9-cute-cat-352656.mp3", os.path.join(ASSETS, "meow1.mp3"))
