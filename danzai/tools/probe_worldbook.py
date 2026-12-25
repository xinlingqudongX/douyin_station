# -*- coding: utf-8 -*-
"""统计 世界书请求.md 的结构与可读文本量。"""
import json
import os
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
raw = open(os.path.join(ROOT, "世界书请求.md"), encoding="utf-8").read()
print("总长", len(raw))
for k in ["返回结构", "body_content_json", "doc_page_module", '"doc_title"', "worldbook",
          "auto_link_module", '"blocks"', "conversation_id", '"url"', "summary_card"]:
    print(f"{k:<24}", len(re.findall(re.escape(k), raw)))

# 提取所有中文为主的 value，看看文件里还有哪些可读内容
vals = re.findall(r'"([a-z_]+)"\s*:\s*"((?:[^"\\]|\\.){4,})"', raw)
seen = {}
for k, v in vals:
    if re.search(r"[\u4e00-\u9fff]", v) and len(v) > 6 and not v.startswith("http"):
        seen.setdefault(k, []).append(v)
for k, lst in sorted(seen.items(), key=lambda x: -len(x[1]))[:25]:
    print(f"--- {k} x{len(lst)}")
    for v in lst[:2]:
        print("   ", v[:160].replace("\n", " "))