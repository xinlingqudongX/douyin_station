# -*- coding: utf-8 -*-
"""修剪 pop 的静音尾，并生成第二个喵叫变体。"""
import os

import numpy as np
import soundfile as sf
import lameenc

ASSETS = r"D:\project\douyin_station\cat-balloon\assets"


def write_mp3(path, mono, peak=0.89):
    m = float(np.max(np.abs(mono))) or 1.0
    mono = mono * (peak / m)
    k = min(len(mono), int(0.012 * 44100))
    if k > 0:
        mono[-k:] *= np.linspace(1.0, 0.0, k)
    pcm = (np.clip(mono, -1, 1) * 32767).astype("<i2").tobytes()
    enc = lameenc.Encoder()
    enc.set_bit_rate(80)
    enc.set_in_sample_rate(44100)
    enc.set_channels(1)
    enc.set_quality(2)
    blob = enc.encode(pcm) + enc.flush()
    open(path, "wb").write(bytes(blob))
    return len(blob)


# 1) pop：只保留有声音的一段（0.10s ~ 0.36s）
d, sr = sf.read(os.path.join(ASSETS, "pop.mp3"), always_2d=True)
mono = d.mean(axis=1)
seg = mono[int(0.10 * sr): int(0.36 * sr)]
n = int(round(len(seg) * 44100 / sr))
idx = np.linspace(0, len(seg) - 1, n)
seg = np.interp(idx, np.arange(len(seg)), seg)
size = write_mp3(os.path.join(ASSETS, "pop.mp3"), seg)
print("pop.mp3 trimmed -> %.2fs  %d bytes" % (len(seg) / 44100, size))

# 2) meow2：把 meow1 音高抬一点（重采样实现），时长略短
d, sr = sf.read(os.path.join(ASSETS, "meow1.mp3"), always_2d=True)
mono = d.mean(axis=1)
ratio = 1.09
n = int(len(mono) / ratio)
idx = np.linspace(0, len(mono) - 1, n)
shifted = np.interp(idx, np.arange(len(mono)), mono)
size = write_mp3(os.path.join(ASSETS, "meow2.mp3"), shifted, peak=0.82)
print("meow2.mp3 pitch+9%% -> %.2fs  %d bytes" % (len(shifted) / 44100, size))
