# -*- coding: utf-8 -*-
"""从 世界书请求.md 提取：蛋小黑词条正文 + 世界书词条清单。

输出：
  danzai/世界书-蛋小黑.md   词条正文
  danzai/世界书-词条清单.md 全部 doc_title 与所属维度
"""
import json
import os
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
raw = open(os.path.join(ROOT, "世界书请求.md"), encoding="utf-8").read()

# ---------- 1. 正文 blocks ----------
m = re.search(r'"body_content_json"\s*:\s*"', raw)
body_str, _ = json.JSONDecoder().raw_decode(raw[m.end() - 1:])
doc = json.loads(body_str)

lines = []


def walk(node):
    if isinstance(node, dict):
        t = node.get("type")
        c = node.get("content")
        if t == 19 and isinstance(c, dict) and "heading" in c:
            lines.append("\n## " + c["heading"].get("title", "") + "\n")
            return
        if t == 1 and isinstance(c, dict) and "paragraph" in c:
            txt = "".join(s.get("text", "") for s in c["paragraph"].get("spans", []))
            if txt.strip():
                lines.append(txt + "\n")
            return
        if t == 2 and isinstance(c, dict) and "entry_summary_card" in c:
            for it in c["entry_summary_card"].get("items", []):
                lines.append(f"\n### {it.get('name','')}\n")
                for p in it.get("properties", []):
                    lines.append(f"- **{p.get('key')}**：{p.get('value')}\n")
                for im in it.get("summary_images", []):
                    lines.append(f"- 立绘：`{im.get('name')}`\n")
            return
        if t == 20 and isinstance(c, dict) and "profile" in c:
            for f in c["profile"].get("fields", []):
                lab = "".join(s.get("text", "") for s in f["label"].get("spans", []))
                val = "".join(s.get("text", "") for s in f["value"].get("spans", []))
                lines.append(f"- **{lab}**：{val}\n")
            return
        for k, v in node.items():
            if k in ("id", "type"):
                continue
            walk(v)
    elif isinstance(node, list):
        for i in node:
            walk(i)


walk(doc)
body_md = "# 蛋小黑 · 世界书词条\n\n" + "".join(lines)
body_md = re.sub(r"\n{3,}", "\n\n", body_md)
open(os.path.join(ROOT, "世界书-蛋小黑.md"), "w", encoding="utf-8").write(body_md)
print("词条正文:", len(body_md), "字符")

# ---------- 2. 词条清单 ----------
titles = re.findall(r'"doc_title"\s*:\s*"((?:[^"\\]|\\.)*)"', raw)
dims = re.findall(r'"dimension_name"\s*:\s*"((?:[^"\\]|\\.)*)"', raw)
uniq = []
seen = set()
for t in titles:
    t = t.encode().decode("unicode_escape") if "\\u" in t else t
    if t not in seen:
        seen.add(t)
        uniq.append(t)
dim_uniq = []
for d in dims:
    if d not in dim_uniq:
        dim_uniq.append(d)

out = ["# 蛋仔派对世界书 · 词条清单\n"]
out.append(f"\n共 {len(uniq)} 条词条，维度：{', '.join(dim_uniq)}\n")
for d in dim_uniq:
    out.append(f"\n## 维度：{d}\n")
for i, t in enumerate(uniq, 1):
    out.append(f"{i}. {t}\n")
open(os.path.join(ROOT, "世界书-词条清单.md"), "w", encoding="utf-8").write("".join(out))
print("词条数:", len(uniq), "维度:", dim_uniq)