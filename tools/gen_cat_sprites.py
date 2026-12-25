# -*- coding: utf-8 -*-
"""用 MiniMax 图生图，按 霓虹怒目机械猫.png 生成猫的多个姿态精灵。

目标：看得出是猫（耳朵、尾巴、四肢、眼镜），不只是红色块。
生成后去白底、裁边、缩放到目标高度。
"""
import base64
import json
import os
import re
import sys
import urllib.error
import urllib.request

import numpy as np
from PIL import Image, ImageFilter

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://maas-api.antdigital.com"
RAW = os.path.join(ROOT, "danzai", "猫精灵-raw")
OUT = os.path.join(ROOT, "assets", "cats")
os.makedirs(RAW, exist_ok=True)
os.makedirs(OUT, exist_ok=True)

REF = os.path.join(ROOT, "霓虹怒目机械猫.png")
TARGET_H = 420


def load_key():
    env = os.environ.get("ANTD_API_KEY")
    if env:
        return env.strip()
    cred = os.path.expanduser("~/.dsh/.credentials.yaml")
    if os.path.exists(cred):
        text = open(cred, encoding="utf-8", errors="ignore").read()
        m = re.search(r"ANTD_API_KEY:\s*([A-Za-z0-9_\-]+)", text)
        if m:
            return m.group(1)
    return None


KEY = load_key()
if not KEY:
    raise SystemExit("ANTD_API_KEY not found")


def post(path, payload, timeout=300):
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", errors="ignore")
    except Exception as e:
        return -1, f"{type(e).__name__}: {e}"


BASE_PROMPT = (
    "2D flat vector cartoon sticker illustration, one single chubby red tabby cat, "
    "clearly readable cat silhouette with two pointed ears, long curved tail, four short legs, "
    "wearing round black-framed cyberpunk glasses with glowing cyan eyes and faint circuit pattern, "
    "same red fur color as the reference image. {pose} "
    "Clean solid pure white background, no text, no watermark, full body centered, kawaii style, simple clean shapes"
)

POSES = [
    ("cat-idle", "standing on hind legs, both front paws down at the sides, calm gentle smile, tail curled around the body, looking straight at the viewer"),
    ("cat-beat", "standing on hind legs, right front paw raised high holding a small wooden drumstick, left paw on a tiny drum, tail up, cheerful playing pose"),
    ("cat-sign", "standing on hind legs, both front paws raised holding a blank rectangular sign board in front of its chest, tail up, proud pose"),
    ("cat-happy", "standing on hind legs, both front paws raised in the air, big open smile, tail curved up high, two small floating hearts beside the head, joyful"),
]

# 接口限制请求体 1MB，参考图先压缩到 512px
_ref = Image.open(REF).convert("RGB")
_ref.thumbnail((512, 512), Image.LANCZOS)
_buf = os.path.join(RAW, "_ref-512.jpg")
_ref.save(_buf, "JPEG", quality=88)
ref_b64 = base64.b64encode(open(_buf, "rb").read()).decode()
print(f"参考图压缩: {_ref.size[0]}x{_ref.size[1]} {os.path.getsize(_buf)//1024} KB")


def generate(name, pose):
    payload = {
        "model": "minimax-h3-image",
        "prompt": BASE_PROMPT.format(pose=pose),
        "n": 1,
        "size": "1024x1024",
        "response_format": "b64_json",
        "image": f"data:image/png;base64,{ref_b64}",
    }
    code, body = post("/v1/images/generations", payload)
    if code != 200:
        print(f"  {name}: HTTP {code} {body[:200]}")
        return None
    try:
        b64img = json.loads(body)["data"][0]["b64_json"]
    except Exception as e:
        print(f"  {name}: 解析失败 {e}")
        return None
    path = os.path.join(RAW, name + ".png")
    open(path, "wb").write(base64.b64decode(b64img))
    print(f"  {name}: {os.path.getsize(path)//1024} KB")
    return path


def cutout(src, dst, target_h):
    im = Image.open(src).convert("RGBA")
    arr = np.array(im).astype(np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    mx = np.maximum(np.maximum(r, g), b).astype(np.float32)
    mn = np.minimum(np.minimum(r, g), b).astype(np.float32)
    sat = (mx - mn) / np.maximum(mx, 1.0)
    bg = ((mx > 232) & (sat < 0.16)) | ((mx > 245) & (sat < 0.3))
    out = arr.copy()
    out[bg, 3] = 0
    im2 = Image.fromarray(out.astype(np.uint8), "RGBA")
    bbox = im2.getbbox()
    if bbox:
        im2 = im2.crop(bbox)
    w, h = im2.size
    nw = max(1, round(w * target_h / h))
    im2 = im2.resize((nw, target_h), Image.LANCZOS)

    # 外发光 + 描边，保证在深色舞台上看得清
    PAD = 28
    alpha = im2.getchannel("A")
    canvas = Image.new("RGBA", (nw + PAD * 2, target_h + PAD * 2), (0, 0, 0, 0))
    glow_alpha = alpha.filter(ImageFilter.GaussianBlur(13))
    glow = Image.new("RGBA", im2.size, (255, 150, 110, 0))
    glow.putalpha(glow_alpha.point(lambda v: int(v * 0.9)))
    canvas.alpha_composite(glow, (PAD, PAD))
    mask = alpha.point(lambda v: 255 if v > 60 else 0)
    grown = mask.filter(ImageFilter.MaxFilter(9))
    outline = Image.new("RGBA", im2.size, (255, 214, 180, 255))
    outline.putalpha(grown)
    canvas.alpha_composite(outline, (PAD, PAD))
    canvas.alpha_composite(im2, (PAD, PAD))
    canvas.save(dst, "PNG", optimize=True)
    return canvas.size


print("== 生成猫精灵 ==")
for name, pose in POSES:
    src = generate(name, pose)
    if not src:
        continue
    dst = os.path.join(OUT, name + ".png")
    size = cutout(src, dst, TARGET_H)
    print(f"    -> {os.path.relpath(dst, ROOT)} {size[0]}x{size[1]} {os.path.getsize(dst)//1024} KB")