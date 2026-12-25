# -*- coding: utf-8 -*-
"""最小实验：把参考模板改成 .ts，验证 check 的 esbuild 链路认不认 TypeScript。"""
import pathlib
import shutil

src = pathlib.Path(r"D:\project\douyin_station\_template\ref")
dst = pathlib.Path(r"D:\project\douyin_station\_template\ts-test")

if dst.exists():
    shutil.rmtree(dst)
shutil.copytree(src, dst)

for rel in ("main.js", "scenes/feed.js", "scenes/detail.js"):
    p = dst / rel
    p.rename(p.with_suffix(".ts"))

html = dst / "index.html"
html.write_text(html.read_text(encoding="utf-8").replace("main.js", "main.ts"), encoding="utf-8")

main = dst / "main.ts"
text = main.read_text(encoding="utf-8").replace("from './scenes/feed.js'", "from './scenes/feed.ts'")
# 加一个真实的 TS 语法，确认会被编译掉
text += "\nconst __tsProbe: number = 41 + 1;\nexport type Probe = string;\n"
main.write_text(text, encoding="utf-8")

(dst / "openplay.json").write_text('{"detailEntry": "scenes/detail.ts"}', encoding="utf-8")
print("prepared:", dst)
