# -*- coding: utf-8 -*-
"""探查 antd MaaS 的模型清单，确认有没有图生图 / 视频生成能力。"""
import json
import os
import re
import sys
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


key = load_key()
print("API key:", "found" if key else "missing")
if not key:
    raise SystemExit(1)

for path in ("/v1/models", "/v1/model/list"):
    url = BASE + path
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        print(f"\n=== {path} ===")
        items = data.get("data") if isinstance(data, dict) else data
        if isinstance(items, list):
            for it in items:
                if isinstance(it, dict):
                    print(" ", it.get("id") or it.get("model") or it.get("name"))
                else:
                    print(" ", it)
        else:
            print(json.dumps(data, ensure_ascii=False)[:1500])
    except Exception as e:
        print(f"{path} 失败: {type(e).__name__}: {e}")