# -*- coding: utf-8 -*-
"""批量拉取世界书词条正文，整理成 Markdown。

用法：python danzai/tools/fetch_docs.py
"""
import json
import os
import re
import sys
import time

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT_DOCS = os.path.join(ROOT, "世界书-词条")
OUT_MD = os.path.join(ROOT, "世界书-六小只.md")

TARGETS = [
    ("蛋小黄", "202605420386"),
    ("蛋小黑", "202605420387"),
    ("蛋小粉", "202605420382"),
    ("蛋小蓝", "202605420385"),
    ("蛋小绿", "202605420384"),
    ("蛋小红", "202605420383"),
]

raw = open(os.path.join(ROOT, "世界书请求.md"), encoding="utf-8").read()
idx = raw.find("get_doc_page")
start = raw.rfind("fetch(", 0, idx)
block = raw[start:raw.find("});", idx)]
m = re.search(r'"headers"\s*:\s*\{', block)
headers, _ = json.JSONDecoder().raw_decode(block[m.end() - 1:])
keep = ["accept", "accept-language", "content-type", "x-appid", "referer", "cookie", "agw-js-conv"]
send = {k: v for k, v in headers.items() if k.lower() in keep}
send["user-agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36"

import requests

os.makedirs(OUT_DOCS, exist_ok=True)


def blocks_to_md(node, out, depth=0):
    if isinstance(node, dict):
        t = node.get("type")
        c = node.get("content")
        if t == 19 and isinstance(c, dict) and "heading" in c:
            out.append("\n" + "#" * min(6, depth + 2) + " " + c["heading"].get("title", "") + "\n")
            return
        if t == 1 and isinstance(c, dict) and "paragraph" in c:
            txt = "".join(s.get("text", "") for s in c["paragraph"].get("spans", []))
            if txt.strip():
                out.append(txt + "\n")
            return
        if t == 2 and isinstance(c, dict) and "entry_summary_card" in c:
            for it in c["entry_summary_card"].get("items", []):
                out.append(f"\n### {it.get('name', '')}\n")
                for p in it.get("properties", []):
                    out.append(f"- **{p.get('key')}**：{p.get('value')}\n")
            return
        if t == 20 and isinstance(c, dict) and "profile" in c:
            for f in c["profile"].get("fields", []):
                lab = "".join(s.get("text", "") for s in f["label"].get("spans", []))
                val = "".join(s.get("text", "") for s in f["value"].get("spans", []))
                out.append(f"- **{lab}**：{val}\n")
            return
        for k, v in node.items():
            if k in ("id", "type"):
                continue
            blocks_to_md(v, out, depth + 1)
    elif isinstance(node, list):
        for i in node:
            blocks_to_md(i, out, depth)


md = ["# 蛋仔派对 · 六小只世界书\n"]
for name, doc_id in TARGETS:
    path = os.path.join(OUT_DOCS, doc_id + ".json")
    if os.path.exists(path):
        data = json.load(open(path, encoding="utf-8"))
    else:
        url = f"https://baike.douyin.com/webcast/ip/wiki/get_doc_page?doc_id={doc_id}"
        resp = requests.get(url, headers=send, timeout=30)
        print(name, doc_id, "HTTP", resp.status_code, len(resp.text))
        try:
            data = resp.json()
        except Exception:
            print("  非 JSON:", resp.text[:200])
            continue
        json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False)
        time.sleep(1.2)

    body = (
        data.get("data", {})
        .get("doc_page_module", {})
        .get("body_module", {})
        .get("doc_content", {})
        .get("body_content_json")
    )
    if not body:
        print(f"  {name}: 没有 body_content_json，键={list(data.get('data', {}).keys())}")
        continue
    doc = json.loads(body) if isinstance(body, str) else body
    out = []
    blocks_to_md(doc, out)
    text = re.sub(r"\n{3,}", "\n\n", "".join(out)).strip()
    md.append(f"\n## {name}（doc_id {doc_id}）\n\n{text}\n")
    print(f"  {name}: {len(text)} 字")

open(OUT_MD, "w", encoding="utf-8").write("".join(md))
print("已保存", OUT_MD)