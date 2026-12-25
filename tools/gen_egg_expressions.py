# -*- coding: utf-8 -*-
"""用官方蛋仔渲染图做参考，让 MiniMax 生成夸张表情；同时探 happywan 视频接口。"""
import base64
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://maas-api.antdigital.com"
OUT = os.path.join(ROOT, "danzai", "蛋仔表情-ai")
os.makedirs(OUT, exist_ok=True)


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


def post(path, payload, timeout=240):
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


ref = os.path.join(ROOT, "egg-rescue", "assets", "egg-yellow.png")
b64 = base64.b64encode(open(ref, "rb").read()).decode()

BASE_PROMPT = (
    "2D flat vector cartoon sticker illustration, keep the exact same egg-shaped character "
    "design, colors, outfit and accessories as the reference image, only change the facial "
    "expression and pose. {expr} Clean solid white background, no text, no watermark, "
    "full body centered, kawaii style, simple clean shapes"
)

EXPRESSIONS = [
    ("01-开心", "huge open-mouth laugh, eyes squinted into happy crescents, cheeks puffed, both arms raised in joy"),
    ("02-震惊", "eyes wide open behind glowing glasses, mouth in a big O shape, both hands on cheeks, shocked"),
    ("03-生气", "angry frowning eyebrows, puffed cheeks, arms crossed, steam puffing from the head"),
    ("04-困倦", "sleepy half-closed eyes, big yawn, lying down curled up, small Zzz bubble"),
    ("05-委屈", "teary watery eyes, trembling lips, hugging own body, about to cry"),
    ("06-得意", "smug confident grin, one hand on hip, sunglasses glinting, cool pose"),
]

for name, expr in EXPRESSIONS:
    payload = {
        "model": "minimax-h3-image",
        "prompt": BASE_PROMPT.format(expr=expr),
        "n": 1,
        "size": "1024x1024",
        "response_format": "b64_json",
        "image": f"data:image/png;base64,{b64}",
    }
    code, body = post("/v1/images/generations", payload)
    print(f"{name}: HTTP {code}")
    if code != 200:
        print("  ", body[:300])
        continue
    try:
        data = json.loads(body)
        b64img = data["data"][0]["b64_json"]
    except Exception as e:
        print("  解析失败:", e, body[:200])
        continue
    out = os.path.join(OUT, f"egg-expr-{name}.png")
    open(out, "wb").write(base64.b64decode(b64img))
    print("  保存:", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")

# 探 happywan 视频接口
print("\n== 探视频接口 ==")
for path in ("/v1/videos/create", "/v1/video/create", "/v1/tasks", "/v1/videos", "/v1/generation/video"):
    code, body = post(path, {"model": "happywan", "prompt": "a cute egg-shaped cartoon character laughing", "duration": 4}, timeout=60)
    print(f"{path}: HTTP {code}  {body[:200]}")