# -*- coding: utf-8 -*-
"""解析 世界书请求.md 里记录的 API 请求：端点、方法、请求头、请求体，以及返回结构里的词条索引。"""
import json
import os
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
raw = open(os.path.join(ROOT, "世界书请求.md"), encoding="utf-8").read()

print("== 出现的 URL ==")
for u in sorted(set(re.findall(r'https?://[^\s"\'\\)]+', raw))):
    print("  ", u[:160])

print("\n== fetch 调用 ==")
for m in re.finditer(r'fetch\(\s*"([^"]+)"\s*,\s*\{', raw):
    print("  ", m.group(1))

print("\n== 顶层键（返回结构）==")
i = raw.find("返回结构")
print("  返回结构 位置:", i)
tail = raw[i:]
print("  长度:", len(tail))
print("  前 1200 字符:")
print(tail[:1200])