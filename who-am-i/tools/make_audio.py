# -*- coding: utf-8 -*-
"""离线合成《我是谁》的音效素材。

全部音效用 numpy 离线渲染成 44.1 kHz 单声道 MP3，运行时只播放包内现成文件，
不做任何合成或效果处理（符合 resources.md 的音频要求）。

用法：python make_audio.py <输出目录>
"""
import os
import sys

import numpy as np

SR = 44100


def tone(freq, dur, amp=1.0, harmonics=((1, 1.0), (2, 0.3), (3, 0.12)), decay=6.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for k, a in harmonics:
        y += a * np.sin(2.0 * np.pi * freq * k * t)
    return y * np.exp(-decay * t) * amp


def env_ad(n, attack, decay, curve=2.0):
    a = max(1, int(attack * SR))
    d = max(1, n - a)
    head = np.linspace(0.0, 1.0, a, endpoint=False)
    tail = np.exp(-curve * np.linspace(0.0, 1.0, d))
    return np.concatenate([head, tail])[:n]


def correct():
    """答对：上行三音琶音，明亮短促。"""
    dur = 0.46
    n = int(dur * SR)
    y = np.zeros(n)
    for start, freq in ((0.00, 523.25), (0.075, 659.25), (0.15, 783.99)):
        s = int(start * SR)
        m = n - s
        seg = tone(freq, m / float(SR), amp=0.9, decay=7.0)
        if len(seg) < m:
            seg = np.pad(seg, (0, m - len(seg)))
        y[s:] += seg[:m]
    y *= env_ad(n, 0.004, dur - 0.004, curve=1.6)
    return y


def wrong():
    """答错：下行两音，方波感，低沉。"""
    dur = 0.42
    n = int(dur * SR)
    y = np.zeros(n)
    for start, freq in ((0.00, 392.0), (0.13, 261.63)):
        s = int(start * SR)
        m = n - s
        t = np.arange(m) / SR
        seg = np.zeros(m)
        for k, a in ((1, 1.0), (2, 0.45), (3, 0.25), (4, 0.12)):
            seg += a * np.sin(2.0 * np.pi * freq * k * t)
        seg *= np.exp(-5.0 * t)
        y[s:] += seg
    y *= env_ad(n, 0.006, dur - 0.006, curve=1.4)
    return y


def timeout():
    """倒计时结束：两声钟摆 + 低频余响。"""
    dur = 0.85
    n = int(dur * SR)
    y = np.zeros(n)
    for start in (0.0, 0.2):
        s = int(start * SR)
        m = n - s
        t = np.arange(m) / SR
        seg = np.zeros(m)
        for k, a in ((1, 1.0), (2, 0.4), (3, 0.2), (5, 0.08)):
            seg += a * np.sin(2.0 * np.pi * 320.0 * k * t) * np.exp(-(9.0 + 3.0 * k) * t)
        y[s:] += seg * 0.8
    t = np.arange(n) / SR
    y += 0.35 * np.sin(2.0 * np.pi * 110.0 * t) * np.exp(-4.0 * t)
    y *= env_ad(n, 0.005, dur - 0.005, curve=1.2)
    return y


def over():
    """结算：四音上行和弦，收尾柔和。"""
    dur = 1.25
    n = int(dur * SR)
    y = np.zeros(n)
    for start, freq in ((0.00, 523.25), (0.10, 659.25), (0.20, 783.99), (0.30, 1046.5)):
        s = int(start * SR)
        m = n - s
        t = np.arange(m) / SR
        seg = np.zeros(m)
        for k, a in ((1, 1.0), (2, 0.3), (3, 0.14), (4, 0.07)):
            seg += a * np.sin(2.0 * np.pi * freq * k * t) * np.exp(-(3.2 + 1.4 * k) * t)
        y[s:] += seg * 0.85
    y *= env_ad(n, 0.01, dur - 0.01, curve=1.1)
    return y


def normalize(x, peak=0.89):
    m = float(np.max(np.abs(x))) or 1.0
    return x * (peak / m)


def write_mp3(path, x, bitrate=80):
    import lameenc

    pcm = np.clip(normalize(x), -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype('<i2').tobytes()
    enc = lameenc.Encoder()
    enc.set_bit_rate(bitrate)
    enc.set_in_sample_rate(SR)
    enc.set_channels(1)
    enc.set_quality(2)
    data = enc.encode(pcm16) + enc.flush()
    with open(path, 'wb') as fh:
        fh.write(bytes(data))
    return len(data)


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    os.makedirs(out, exist_ok=True)
    jobs = [
        ('correct.mp3', correct()),
        ('wrong.mp3', wrong()),
        ('timeout.mp3', timeout()),
        ('over.mp3', over()),
    ]
    for name, sig in jobs:
        path = os.path.join(out, name)
        size = write_mp3(path, sig)
        print('%-12s %6d bytes  %.2fs' % (name, size, len(sig) / SR))


if __name__ == '__main__':
    main()
