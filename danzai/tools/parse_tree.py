# -*- coding: utf-8 -*-
"""解析 世界书-树.json，列出维度与词条（含 doc_id），并搜出六小只等目标角色。"""
import json
import os
import sys

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
tree = json.load(open(os.path.join(ROOT, "世界书-树.json"), encoding="utf-8"))
data = tree["data"]


def walk(node, path, out, depth=0):
    if isinstance(node, dict):
        title = node.get("title") or node.get("name") or node.get("doc_title")
        doc_id = node.get("doc_id") or node.get("id")
        if title:
            out.append((depth, title, doc_id, "/".join(path)))
        for k, v in node.items():
            if k in ("title", "name", "doc_title", "doc_id", "id"):
                continue
            if isinstance(v, (dict, list)):
                walk(v, path + [str(title or k)], out, depth + 1)
    elif isinstance(node, list):
        for item in node:
            walk(item, path, out, depth)


out = []
walk(data, [], out)
print("节点总数:", len(out))
print("\n== 顶层维度 ==")
for depth, title, doc_id, path in out:
    if depth <= 2:
        print(f"  {'  ' * depth}[{depth}] {title}  doc_id={doc_id}")

TARGETS = ["蛋小黑", "蛋小红", "粉蛋", "绿蛋", "蓝蛋", "黄蛋", "六小只", "蛋仔圆宇宙", "惊魂夜", "寻宝队"]
print("\n== 目标角色 ==")
for depth, title, doc_id, path in out:
    if any(t in str(title) for t in TARGETS):
        print(f"  {title}  doc_id={doc_id}  path={path[:80]}")