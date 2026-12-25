# -*- coding: utf-8 -*-
"""从 世界书请求.md 提取 API 请求头，调世界书接口拉取词条树和指定词条正文。

用法：
  python danzai/tools/fetch_worldbook.py tree           # 拉词条树，存 danzai/世界书-树.json
  python danzai/tools/fetch_worldbook.py doc <doc_id>   # 拉单个词条，存 danzai/世界书-词条/<id>.json
"""
import json
import os
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, "世界书请求.md")
OUT_TREE = os.path.join(ROOT, "世界书-树.json")
OUT_DOCS = os.path.join(ROOT, "世界书-词条")

raw = open(SRC, encoding="utf-8").read()


def extract_request(url_keyword):
    """取出包含指定 URL 的那次 fetch 的 headers。"""
    idx = raw.find(url_keyword)
    if idx < 0:
        raise SystemExit("找不到 " + url_keyword)
    start = raw.rfind("fetch(", 0, idx)
    end = raw.find("});", idx)
    block = raw[start:end]
    m = re.search(r'"headers"\s*:\s*\{', block)
    if not m:
        raise SystemExit("找不到 headers")
    hstart = m.end() - 1
    headers, _ = json.JSONDecoder().raw_decode(block[hstart:])
    return headers


def main():
    import requests

    mode = sys.argv[1] if len(sys.argv) > 1 else "tree"

    if mode == "tree":
        url = "https://baike.douyin.com/webcast/ip/wiki/get_community_published_doc_tree?community_id=7685492905734537791"
        headers = extract_request("get_community_published_doc_tree")
    else:
        doc_id = sys.argv[2]
        url = f"https://baike.douyin.com/webcast/ip/wiki/get_doc_page?doc_id={doc_id}"
        headers = extract_request("get_doc_page")

    # 只保留接口需要的头，避免把整份抓包头都发出去
    keep = ["accept", "accept-language", "content-type", "x-appid", "referer", "cookie", "agw-js-conv"]
    send = {k: v for k, v in headers.items() if k.lower() in keep}
    send.setdefault("user-agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36")

    resp = requests.get(url, headers=send, timeout=30)
    print("HTTP", resp.status_code, "长度", len(resp.text))
    try:
        data = resp.json()
    except Exception:
        print(resp.text[:500])
        raise SystemExit("返回不是 JSON")

    status = data.get("data", {}).get("base_resp", {}).get("status_code")
    print("status_code:", status, data.get("data", {}).get("base_resp", {}).get("status_message"))

    if mode == "tree":
        json.dump(data, open(OUT_TREE, "w", encoding="utf-8"), ensure_ascii=False)
        print("已保存", OUT_TREE)
        d = data.get("data", {})
        print("data 键:", list(d.keys()))
    else:
        os.makedirs(OUT_DOCS, exist_ok=True)
        path = os.path.join(OUT_DOCS, doc_id + ".json")
        json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False)
        print("已保存", path)


if __name__ == "__main__":
    main()