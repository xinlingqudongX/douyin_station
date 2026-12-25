# -*- coding: utf-8 -*-
"""把 cat-feed/index.html 里的 base64 内嵌资源剥离，导出纯代码便于阅读。"""
import os
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, "..", "cat-feed", "index.html")
DST = os.path.join(ROOT, "cat-feed-index.code.txt")

html = open(SRC, encoding="utf-8").read()
print("原文件:", len(html), "字符")
# 剥离 data URI
html2 = re.sub(r'data:[a-zA-Z0-9/+.-]+;base64,[A-Za-z0-9+/=\s]+', "data:BASE64_REMOVED", html)
print("剥离后:", len(html2), "字符")
open(DST, "w", encoding="utf-8").write(html2)
print("输出:", DST)

# 统计行数
lines = html2.splitlines()
print("行数:", len(lines))
for i, ln in enumerate(lines, 1):
    if re.search(r"<script|</script>|<style|</style>|function |const |=>|requestAnimationFrame", ln):
        print(f"{i:5}: {ln[:110]}")