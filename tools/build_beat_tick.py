# -*- coding: utf-8 -*-
"""离线生成《蛋仔主唱》的每拍主拍音（运行时不合成，只播包内 MP3）。

- beat-tick.mp3  普通拍：660Hz 短促木质 tick，约 90ms
- beat-accent.mp3 每 4 拍的重拍：880Hz，稍亮稍长，约 120ms

44.1kHz 单声道，lameenc 96kbps。
"""
import os
import sys
import wave  # noqa: F401  (保持与 build_egg_audio.py 一致的环境探测)

import numpy as np

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "assets", "common", "audio")
os.makedirs(OUT_DIR, exist_ok=True)

SR = 44100


def make_tick(freq, dur, decay, click=0.35):
    t = np.arange(int(SR * dur)) / SR
    # 主音 + 低八度的木质感 + 一点高频泛音
    wave_f = (
        np.sin(2 * np.pi * freq * t) * 0.62
        + np.sin(2 * np.pi * freq * 0.5 * t) * 0.18
        + np.sin(2 * np.pi * freq * 2.0 * t) * 0.12
    )
    env = np.exp(-t / decay)
    # 2ms 淡入，避免爆音
    attack = np.minimum(1.0, t / 0.002)
    # 一次极短的噪声瞬态（敲击感）
    rng = np.random.default_rng(7 + int(freq))
    noise = rng.normal(0, 1, len(t)) * np.exp(-t / 0.006) * click
    sig = wave_f * env * attack + noise * 0.4
    # 尾部 4ms 淡出
    tail = int(SR * 0.004)
    sig[-tail:] *= np.linspace(1, 0, tail)
    peak = np.max(np.abs(sig)) or 1.0
    return sig / peak * 0.85


def encode(sig, path):
    import lameenc

    pcm16 = (np.clip(sig, -1, 1) * 32767.0).astype("<i2").tobytes()
    enc = lameenc.Encoder()
    enc.set_bit_rate(96)
    enc.set_in_sample_rate(SR)
    enc.set_channels(1)
    enc.set_quality(3)
    blob = enc.encode(pcm16) + enc.flush()
    open(path, "wb").write(blob)
    return len(blob)


jobs = [
    ("beat-tick.mp3", make_tick(660, 0.09, 0.022, click=0.3)),
    ("beat-accent.mp3", make_tick(880, 0.12, 0.032, click=0.4)),
]
for name, sig in jobs:
    p = os.path.join(OUT_DIR, name)
    n = encode(sig, p)
    print(f"  {name:<16} {len(sig)/SR*1000:5.0f}ms  {n//1024:3d} KB")
print("完成 ->", os.path.relpath(OUT_DIR, ROOT))
