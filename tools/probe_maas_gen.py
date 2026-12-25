# -*- coding: utf-8 -*-
"""试探 antd MaaS 的图生图与视频生成接口。

先看 /v1/images/generations 能不能带参考图，再探 /v1/videos/* 的格式。
"""
import base64
import json
import os
import re
import sys
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")

BASE = "https://maas-api.antdigital.com"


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


def post(path, payload, timeout=180):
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


# 1) 图生图：把官方蛋仔图转 base64 当参考图
img_path = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "egg-rescue", "assets", "egg-yellow.png",
)
b64 = base64.b64encode(open(img_path, "rb").read()).decode()
print("参考图 base64 长度:", len(b64))

prompt = "2D flat vector cartoon sticker, one chubby egg-shaped character with the same colors and outfit as the reference image, big round eyes behind glowing cyan cyberpunk glasses,夸张的大笑表情, clean solid white background, kawaii style"

for path, payload in (
    ("/v1/images/generations", {"model": "minimax-h3-image", "prompt": prompt, "n": 1, "size": "1024x1024", "response_format": "b64_json", "image": f"data:image/png;base64,{b64}"}),
    ("/v1/images/edits", {"model": "minimax-h3-image", "prompt": prompt, "n": 1, "size": "1024x1024", "response_format": "b64_json", "image": f"data:image/png;base64,{b64}"}),
):
    code, body = post(path, payload, timeout=120)
    print(f"\n=== {path} -> HTTP {code}")
    print(body[:600])

# 2) 视频生成：探 happywan 的入参
for path in ("/v1/videos/generations", "/v1/video/generations"):
    code, body = post(path, {"model": "happywan", "prompt": "a cute egg-shaped cartoon character waving", "duration": 4}, timeout=120)
    print(f"\n=== {path} -> HTTP {code}")
    print(body[:600])