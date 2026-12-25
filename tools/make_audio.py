# -*- coding: utf-8 -*-
"""离线合成抖音小站互动内容《猫猫气球》的音效素材。

全部音效在本脚本里用 numpy 离线渲染，导出为 44.1 kHz 单声道 MP3，
运行时只播放包内现成文件，不做任何合成（符合 resources.md 的音频要求）。

用法：python make_audio.py <输出目录>
"""
import os
import sys

import numpy as np

SR = 44100


def env_ad(n, attack, decay, curve=2.0):
    """起音-衰减包络，长度 n。"""
    a = max(1, int(attack * SR))
    d = max(1, n - a)
    head = np.linspace(0.0, 1.0, a, endpoint=False)
    tail = np.exp(-curve * np.linspace(0.0, 1.0, d))
    return np.concatenate([head, tail])[:n]


def smoothstep(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3.0 - 2.0 * x)


def formant_resonator(x, f, bw):
    """二阶共振滤波器（时不变），返回与 x 等长的信号。"""
    r = np.exp(-np.pi * bw / SR)
    theta = 2.0 * np.pi * f / SR
    a1 = 2.0 * r * np.cos(theta)
    a2 = -r * r
    gain = (1.0 - r) * np.sqrt(1.0 - 2.0 * r * np.cos(2.0 * theta) + r * r)
    y = np.zeros_like(x)
    y1 = 0.0
    y2 = 0.0
    for i in range(len(x)):
        v = gain * x[i] + a1 * y1 + a2 * y2
        y[i] = v
        y2 = y1
        y1 = v
    return y


def glottal_source(n, f0_curve, breath=0.05, rng=None):
    """由基频曲线生成声门激励：锯齿波 + 少量气声噪声。"""
    phase = np.cumsum(f0_curve) / SR
    saw = 2.0 * (phase - np.floor(phase + 0.5))
    if rng is not None:
        saw = saw + breath * rng.standard_normal(n)
    return saw


def meow(f0_start, f0_peak, f0_end, dur, seed, breath=0.06):
    """合成一声「喵」：先升后降的基频 + 三个共振峰 + 气声 + 轻微颤音。"""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur

    # 基频轮廓：起音略低 -> 快速上扬 -> 缓慢下滑收尾
    rise = smoothstep(u / 0.28)
    fall = smoothstep((u - 0.28) / 0.72)
    f0 = f0_start + (f0_peak - f0_start) * rise - (f0_peak - f0_end) * fall
    # 颤音：猫叫有轻微抖动
    f0 = f0 * (1.0 + 0.018 * np.sin(2.0 * np.pi * 7.0 * t))

    src = glottal_source(n, f0, breath=breath, rng=rng)

    # 共振峰随口型滑动：/a/ -> /o/ 的感觉（喵的元音迁移）
    f1 = 900.0 - 260.0 * fall
    f2 = 2050.0 - 700.0 * fall
    f3 = 2850.0 - 500.0 * fall
    y = (
        1.00 * formant_resonator(src, float(np.mean(f1)), 130.0)
        + 0.55 * formant_resonator(src, float(np.mean(f2)), 190.0)
        + 0.22 * formant_resonator(src, float(np.mean(f3)), 260.0)
    )

    # 整体音量包络：快速起音 + 长尾衰减
    amp = env_ad(n, 0.045, dur - 0.045, curve=2.4)
    # 结尾再压一下，避免爆音
    fade = np.ones(n)
    k = int(0.05 * SR)
    fade[-k:] = np.linspace(1.0, 0.0, k)
    y = y * amp * fade
    return y


def pop(seed):
    """气球爆破：噪声爆点 + 低频气压冲击。"""
    rng = np.random.default_rng(seed)
    n = int(0.24 * SR)
    t = np.arange(n) / SR

    noise = rng.standard_normal(n)
    # 噪声做简单一阶低通，去掉过于尖锐的高频
    lp = np.zeros(n)
    a = 0.35
    prev = 0.0
    for i in range(n):
        prev = prev + a * (noise[i] - prev)
        lp[i] = prev
    burst = lp * np.exp(-34.0 * t)

    # 低频冲击：频率快速下滑的正弦
    f = 240.0 * np.exp(-14.0 * t) + 70.0
    thump = np.sin(2.0 * np.pi * np.cumsum(f) / SR) * np.exp(-20.0 * t)

    y = 0.85 * burst + 0.7 * thump
    k = int(0.012 * SR)
    y[-k:] *= np.linspace(1.0, 0.0, k)
    return y


def arrow(seed):
    """放箭：弓弦「嘣」+ 破空「嗖」。"""
    rng = np.random.default_rng(seed)
    n = int(0.20 * SR)
    t = np.arange(n) / SR

    # 弓弦：多个谐波快速衰减
    string = np.zeros(n)
    for k, amp in ((1, 1.0), (2, 0.5), (3, 0.28), (4, 0.16), (6, 0.08)):
        string += amp * np.sin(2.0 * np.pi * 196.0 * k * t) * np.exp(-(18.0 + 7.0 * k) * t)

    # 破空：带通噪声，频率由高处下滑
    noise = rng.standard_normal(n)
    f_lo = 3600.0 * np.exp(-9.0 * t) + 700.0
    out = np.zeros(n)
    y1 = 0.0
    y2 = 0.0
    for i in range(n):
        r = np.exp(-np.pi * 900.0 / SR)
        theta = 2.0 * np.pi * f_lo[i] / SR
        a1 = 2.0 * r * np.cos(theta)
        a2 = -r * r
        v = noise[i] + a1 * y1 + a2 * y2
        out[i] = v
        y2 = y1
        y1 = v
    whoosh = out * np.exp(-16.0 * t) * 0.5

    y = 0.55 * string + whoosh
    k = int(0.01 * SR)
    y[-k:] *= np.linspace(1.0, 0.0, k)
    return y


def chime():
    """结算提示：三音上行小和弦，柔和一些。"""
    dur = 1.1
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for start, freq in ((0.00, 659.25), (0.11, 783.99), (0.22, 1046.50)):
        s = int(start * SR)
        m = n - s
        tt = t[:m]
        tone = np.zeros(m)
        for k, amp in ((1, 1.0), (2, 0.32), (3, 0.14), (4, 0.07)):
            tone += amp * np.sin(2.0 * np.pi * freq * k * tt) * np.exp(-(3.6 + 1.6 * k) * tt)
        tone *= env_ad(m, 0.008, m / SR - 0.008, curve=1.2)
        y[s:] += tone
    k = int(0.08 * SR)
    y[-k:] *= np.linspace(1.0, 0.0, k)
    return y


def normalize(x, peak=0.89):
    m = float(np.max(np.abs(x))) or 1.0
    return x * (peak / m)


def write_mp3(path, x, bitrate=80):
    import lameenc

    pcm = np.clip(normalize(x), -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype("<i2").tobytes()
    enc = lameenc.Encoder()
    enc.set_bit_rate(bitrate)
    enc.set_in_sample_rate(SR)
    enc.set_channels(1)
    enc.set_quality(2)
    data = enc.encode(pcm16) + enc.flush()
    with open(path, "wb") as fh:
        fh.write(bytes(data))
    return len(data)


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "."
    os.makedirs(out, exist_ok=True)
    jobs = [
        ("meow1.mp3", meow(430.0, 660.0, 330.0, 0.46, 11)),
        ("meow2.mp3", meow(390.0, 600.0, 300.0, 0.52, 27, breath=0.075)),
        ("pop.mp3", pop(5)),
        ("arrow.mp3", arrow(9)),
        ("over.mp3", chime()),
    ]
    for name, sig in jobs:
        path = os.path.join(out, name)
        size = write_mp3(path, sig)
        print("%-12s %6d bytes  %.2fs" % (name, size, len(sig) / SR))


if __name__ == "__main__":
    main()
