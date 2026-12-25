# -*- coding: utf-8 -*-
"""从 52poke 的 Gadget-msp.css 解析「宝可梦编号 → 精灵表格子坐标」映射。

CSS 规则形如：
  .sprite-icon-001, .sprite-icon-0001 { background-position: -3em 0; }
background-size 是 40em auto，图宽 4480px，所以 1em = 112px，正好一格。
"""
import json
import re
import sys

SRC = r"C:\Users\scp\AppData\Local\Temp\dsh-spill-onqvom\session-7ddf3809b759\1edb35a65add-web_fetch.txt"
OUT = r"D:\project\douyin_station\_template\msp-map.json"

text = open(SRC, encoding="utf-8", errors="replace").read()

rule_re = re.compile(r"([^{}]+)\{\s*background-position:\s*(-?\d+)(?:em)?\s+(-?\d+)(?:em)?\s*;\s*\}")
code_re = re.compile(r"\.sprite-icon-([0-9A-Za-z]+)")

mapping = {}
for sel, x, y in rule_re.findall(text):
    for code in code_re.findall(sel):
        # 只保留 3 位或 4 位纯数字编号；形态后缀单独记录
        m = re.fullmatch(r"(\d{3,4})([A-Za-z]*)", code)
        if not m:
            continue
        num = m.group(1).zfill(4)
        forme = m.group(2)
        key = num + forme
        if key not in mapping:
            mapping[key] = [int(x), int(y)]

# 基础形态（无后缀）单独一份，便于直接用图鉴编号查
base = {}
for k, v in mapping.items():
    m = re.fullmatch(r"(\d{4})([A-Za-z]*)", k)
    if m and not m.group(2):
        base[m.group(1)] = v

print("total codes:", len(mapping))
print("base forms:", len(base))
for probe in ("0001", "0004", "0007", "0025", "0150", "0384", "0493", "1025"):
    print("  #%s -> %s" % (probe, base.get(probe)))

json.dump({"cells": mapping, "base": base}, open(OUT, "w", encoding="utf-8"), ensure_ascii=False)
print("saved:", OUT)
