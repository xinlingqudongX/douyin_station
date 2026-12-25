# 离线烘焙音效：numpy 合成波形 + lameenc 编码成 44.1 kHz 单声道 MP3。
# 运行：python tools/make_sfx.py
# 产物写到 assets/sfx/，运行时只播放这些文件（平台禁止运行时合成）。
import math
import os

import lameenc
import numpy as np
from scipy import signal

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "sfx")
os.makedirs(OUT, exist_ok=True)


def t_axis(dur):
    return np.arange(int(SR * dur)) / SR


def adsr(n, a=0.006, d=0.05, s=0.35, r=0.06):
    """起音-衰减-保持-释音包络，避免爆音。"""
    a_n = max(1, int(SR * a))
    d_n = max(1, int(SR * d))
    r_n = max(1, int(SR * r))
    s_n = max(1, n - a_n - d_n - r_n)
    parts = [
        np.linspace(0.0, 1.0, a_n),
        np.linspace(1.0, s, d_n),
        np.full(s_n, s),
        np.linspace(s, 0.0, r_n),
    ]
    env = np.concatenate(parts)
    if len(env) < n:
        env = np.pad(env, (0, n - len(env)))
    return env[:n]


def sine_sweep(f0, f1, dur, amp=0.5, kind="sine"):
    t = t_axis(dur)
    if f1 == f0:
        phase = 2 * np.pi * f0 * t
    else:
        # 指数滑音，听感更自然
        k = math.log(f1 / f0) / dur
        phase = 2 * np.pi * f0 * (np.exp(k * t) - 1) / k
    if kind == "sine":
        wave = np.sin(phase)
    elif kind == "tri":
        wave = 2 / np.pi * np.arcsin(np.sin(phase))
    else:
        wave = np.sin(phase) + 0.35 * np.sin(2 * phase) + 0.12 * np.sin(3 * phase)
    return wave * adsr(len(t)) * amp


def noise_burst(dur, amp, f0, f1, q=1.2):
    n = int(SR * dur)
    t = t_axis(dur)
    white = np.random.default_rng(7).normal(0, 1, n)
    # 带通：中心频率从 f0 滑到 f1
    center = np.geomspace(f0, f1, n)
    nyq = SR / 2
    lo = max(20.0, f0 * 0.6) / nyq
    hi = min(SR * 0.45, f0 * 1.8) / nyq
    b, a = signal.butter(2, [lo, hi], btype="band")
    shaped = signal.lfilter(b, a, white)
    # 用中心频率做幅度调制，模拟下滑
    mod = np.exp(-3.0 * t / dur)
    return shaped * mod * adsr(n, 0.002, 0.02, 0.5, 0.03) * amp


def mix(*tracks):
    n = max(len(x) for x in tracks)
    out = np.zeros(n)
    for x in tracks:
        out[: len(x)] += x
    return out


def write_mp3(name, samples, bitrate=88):
    enc = lameenc.Encoder()
    enc.set_bit_rate(bitrate)
    enc.set_in_sample_rate(SR)
    enc.set_channels(1)
    enc.set_quality(2)
    pcm = (np.clip(samples, -1.0, 1.0) * 32000).astype("<i2")
    data = enc.encode(pcm.tobytes()) + enc.flush()
    path = os.path.join(OUT, name)
    with open(path, "wb") as f:
        f.write(bytes(data))
    print("wrote", path, len(data), "bytes")


def main():
    # 挤压：低频柔和滑音，越压越沉
    write_mp3("squish.mp3", mix(sine_sweep(180, 118, 0.17, 0.42), sine_sweep(90, 68, 0.2, 0.16, "tri")))

    # 爆开：按品质分四档，越稀有越亮、越长
    for name, base, bright, tail in [
        ("pop_common.mp3", 620, 1.0, 0.0),
        ("pop_rare.mp3", 700, 1.15, 0.05),
        ("pop_legend.mp3", 780, 1.35, 0.12),
        ("pop_egg.mp3", 860, 1.55, 0.2),
    ]:
        body = mix(
            sine_sweep(base, base * 1.9, 0.11, 0.4),
            sine_sweep(base * 0.5, base * 0.8, 0.16, 0.2, "tri"),
            noise_burst(0.13, 0.26, 2400 * bright, 900 * bright),
        )
        if tail > 0:
            metal = mix(
                sine_sweep(base * 2.7, base * 2.6, 0.5, 0.12),
                sine_sweep(base * 4.1, base * 4.0, 0.42, 0.07),
                sine_sweep(base * 5.3, base * 5.2, 0.36, 0.05),
            )
            pad = np.zeros(int(SR * 0.03))
            body = np.concatenate([body, np.zeros(int(SR * tail))])
            metal = np.concatenate([pad, metal])
            body = mix(body, metal)
        write_mp3(name, body)

    # 切割：快速下滑 + 短噪声
    write_mp3("cut.mp3", mix(sine_sweep(900, 260, 0.09, 0.3, "tri"), noise_burst(0.07, 0.16, 3200, 1200, 2.0)))

    # 连击：8 个递进音高，运行时按连击数选
    for i in range(8):
        freq = 520 * (1.0595 ** i)
        write_mp3("chime%d.mp3" % (i + 1), sine_sweep(freq, freq * 1.02, 0.11, 0.26), 72)

    # 断连击：下行
    write_mp3("combo_break.mp3", sine_sweep(300, 150, 0.19, 0.3))

    # 最后 5 秒心跳：两下低频
    beat = np.concatenate([
        sine_sweep(130, 70, 0.13, 0.42),
        np.zeros(int(SR * 0.02)),
        sine_sweep(110, 60, 0.11, 0.3),
    ])
    write_mp3("heartbeat.mp3", beat)

    # 狂热开启：上行双音
    write_mp3("fever.mp3", mix(sine_sweep(440, 880, 0.12, 0.3, "tri"), sine_sweep(660, 1320, 0.16, 0.2)))
    write_mp3("fever_off.mp3", sine_sweep(400, 180, 0.2, 0.28))

    # 续命
    write_mp3("revive.mp3", mix(sine_sweep(300, 600, 0.14, 0.3, "tri"), sine_sweep(450, 900, 0.18, 0.2)))

    # 贪心抉择
    write_mp3("choice.mp3", mix(sine_sweep(520, 700, 0.1, 0.24), sine_sweep(780, 980, 0.12, 0.16)))
    write_mp3("choice_pick.mp3", sine_sweep(500, 380, 0.1, 0.24))

    # 成就
    write_mp3("achievement.mp3", mix(
        sine_sweep(660, 880, 0.12, 0.24),
        np.concatenate([np.zeros(int(SR * 0.09)), sine_sweep(880, 1180, 0.16, 0.2)]),
        np.concatenate([np.zeros(int(SR * 0.18)), sine_sweep(1320, 1500, 0.22, 0.14)]),
    ))


if __name__ == "__main__":
    main()