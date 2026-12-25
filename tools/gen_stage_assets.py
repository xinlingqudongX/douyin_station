# -*- coding: utf-8 -*-
"""《蛋仔主唱》素材生成：用 MiniMax 图生图产出蛋仔唱歌帧、猫举牌、舞台背景。

- 有参考图的（蛋仔、猫）走图生图，保持形象
- 生成后统一去白底、裁边、缩放到目标高度，导出 PNG
"""
import base64
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://maas-api.antdigital.com"
RAW = os.path.join(ROOT, "danzai", "蛋仔主唱-raw")
OUT = os.path.join(ROOT, "egg-stage", "assets")
os.makedirs(RAW, exist_ok=True)
os.makedirs(OUT, exist_ok=True)

REF_EGG = os.path.join(ROOT, "egg-rescue", "assets", "egg-yellow.png")
REF_CAT = os.path.join(ROOT, "cat-feed", "assets", "frames", "01-idle.webp")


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


def generate(name, prompt, ref_path=None, size="1024x1024"):
    payload = {
        "model": "minimax-h3-image",
        "prompt": prompt,
        "n": 1,
        "size": size,
        "response_format": "b64_json",
    }
    if ref_path:
        payload["image"] = "data:image/png;base64," + base64.b64encode(open(ref_path, "rb").read()).decode()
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


def cutout(src, dst, target_h, trim_white=True):
    """去白底 + 裁边 + 缩放到目标高度。"""
    im = Image.open(src).convert("RGBA")
    if trim_white:
        px = im.load()
        w, h = im.size
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if r > 238 and g > 238 and b > 238:
                    px[x, y] = (r, g, b, 0)
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    w, h = im.size
    nw = max(1, round(w * target_h / h))
    im = im.resize((nw, target_h), Image.LANCZOS)
    im.save(dst, "PNG", optimize=True)
    return im.size


EGG_PROMPT = (
    "2D flat vector cartoon sticker illustration, keep the exact same egg-shaped character "
    "design, colors and accessories as the reference image. {action} "
    "Clean solid pure white background, no text, no watermark, full body centered, kawaii style"
)

JOBS = [
    ("egg-sing-a", EGG_PROMPT.format(action="standing on a concert stage, holding a microphone with both hands, mouth wide open singing loudly, eyes closed, one foot lifted, energetic"), REF_EGG, 420),
    ("egg-sing-b", EGG_PROMPT.format(action="standing on a concert stage, holding a microphone, mouth half open singing, eyes open sparkling, one arm raised"), REF_EGG, 420),
    ("egg-sing-c", EGG_PROMPT.format(action="standing on a concert stage, holding a microphone, mouth closed smiling between lyrics, eyes happy crescents"), REF_EGG, 420),
    ("cat-sign", (
        "2D flat vector cartoon sticker illustration, one single chubby orange tabby cat with darker "
        "orange stripes, round big head, short legs, wearing round black-framed glasses with cyberpunk "
        "glowing cyan eyes, standing on hind legs, holding a blank rectangular sign board with both front paws, "
        "the sign board is empty white, clean solid pure white background, no text, no watermark, kawaii style"
    ), REF_CAT, 360),
]

print("== 生成素材 ==")
made = []
for name, prompt, ref, target_h in JOBS:
    src = generate(name, prompt, ref)
    if not src:
        continue
    dst = os.path.join(OUT, name + ".png")
    size = cutout(src, dst, target_h)
    print(f"    -> {os.path.relpath(dst, ROOT)} {size[0]}x{size[1]} {os.path.getsize(dst)//1024} KB")
    made.append(dst)

print(f"\n完成 {len(made)}/{len(JOBS)} 张")