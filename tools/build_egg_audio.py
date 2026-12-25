# -*- coding: utf-8 -*-
"""把 danzai 里的蛋仔官方音频转成包内 MP3（44.1kHz 单声道 128kbps）。

平台要求：音频统一 44.1kHz MP3，运行时只播放包内预制文件，不做任何合成。
"""
import os
import sys
import wave

import numpy as np
from PIL import Image  # noqa: F401  (确保 Pillow 可用，与项目其他脚本一致)

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DST = os.path.join(ROOT, "egg-stage", "assets")
os.makedirs(DST, exist_ok=True)

# 用途 -> (源文件, 是否截短到多少秒)
JOBS = {
    "open": (r"danzai/蛋仔语音+音效/音效/开局哨响.wav", None),
    "hit": (r"danzai/蛋仔语音+音效/音效/跳.wav", None),
    "perfect": (r"danzai/蛋仔语音+音效/音效/捡道具.wav", 1.2),
    "combo": (r"danzai/蛋仔语音+音效/蛋仔语音/金币金币-蛋仔派对电音.wav", None),
    "miss": (r"danzai/蛋仔语音+音效/蛋仔语音/来不及啦-蛋仔派对电音.wav", None),
    "fail": (r"danzai/蛋仔语音+音效/音效/蛋仔摔倒.wav", None),
    "over": (r"danzai/蛋仔语音+音效/音效/蛋仔被物体拍飞.wav", None),
    "sing-a": (r"danzai/蛋小黄音频/vo_action_huang_1_01.wav", None),
    "sing-b": (r"danzai/蛋小黄音频/vo_action_huang_5_01.wav", 1.2),
    "sing-c": (r"danzai/蛋小黄音频/vo_idle_huang_1.wav", 1.2),
}


def read_wav(path, max_seconds=None):
    w = wave.open(path, "rb")
    ch, sr, sw, n = w.getnchannels(), w.getframerate(), w.getsampwidth(), w.getnframes()
    raw = w.readframes(n)
    w.close()
    if sw == 3:
        # 24bit -> float
        b = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 3)
        v = (b[:, 0].astype(np.int32) | (b[:, 1].astype(np.int32) << 8) | (b[:, 2].astype(np.int32) << 16))
        v = np.where(v & 0x800000, v - 0x1000000, v)
        data = v.astype(np.float32) / 8388608.0
    elif sw == 2:
        data = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    else:
        raise SystemExit(f"不支持的位深 {sw * 8}bit: {path}")
    if ch > 1:
        data = data.reshape(-1, ch).mean(axis=1)
    if max_seconds:
        data = data[: int(sr * max_seconds)]
    return data, sr


def write_mp3(samples, path, volume=0.92):
    import lameenc

    peak = float(np.max(np.abs(samples))) or 1.0
    pcm = np.clip(samples / max(peak, 0.99) * 0.92, -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype("<i2").tobytes()
    enc = lameenc.Encoder()
    enc.set_bit_rate(128)
    enc.set_in_sample_rate(44100)
    enc.set_channels(1)
    enc.set_quality(2)
    blob = enc.encode(pcm16) + enc.flush()
    open(path, "wb").write(blob)


print("== 蛋仔官方音频转 MP3 ==")
total = 0
for name, (rel, cut) in JOBS.items():
    src = os.path.join(ROOT, rel)
    if not os.path.exists(src):
        print(f"  缺失 {rel}")
        continue
    data, sr = read_wav(src, cut)
    if sr != 44100:
        print(f"  {name}: 采样率 {sr}，跳过")
        continue
    out = os.path.join(DST, name + ".mp3")
    write_mp3(data, out)
    size = os.path.getsize(out)
    total += size
    print(f"  {name:<9} {len(data)/sr:5.2f}s  {size//1024:3d} KB  <- {os.path.basename(rel)}")

print(f"\n合计 {total//1024} KB")