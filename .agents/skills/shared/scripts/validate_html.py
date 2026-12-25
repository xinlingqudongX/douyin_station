#!/usr/bin/env python3
"""单页 HTML 应用静态质量与抖音小站合规校验脚本。"""

from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path


def check_html(html_path: Path) -> dict:
    text = html_path.read_text(encoding="utf-8", errors="replace")
    errors: list[str] = []
    warnings: list[str] = []

    lower = text.lower()
    if "<!doctype html" not in lower:
        errors.append("缺少 <!doctype html> 声明")
    if "<html" not in lower or "</html>" not in lower:
        errors.append("缺少完整的 <html>...</html> 闭合结构（可能被截断）")
    if "<body" not in lower or "</body>" not in lower:
        errors.append("缺少完整的 <body>...</body> 闭合结构")
    if "<script" not in lower or "</script>" not in lower:
        errors.append("缺少内联 <script> 脚本")
    if "__APP_CONFIG_JSON__" in text:
        errors.append("模板占位符 __APP_CONFIG_JSON__ 未替换，请使用 build_app.py 构建")

    # 检查外部链接（排除 SVG 命名空间等常见非加载 URI）
    ext_matches = re.findall(
        r"""(?:src|href|url\()\s*(?:=\s*)?['"]?(https?://[^'"\s)>]+)""",
        text,
        flags=re.IGNORECASE,
    )
    filtered_ext = [
        u for u in ext_matches if "w3.org/2000/svg" not in u.lower()
    ]
    if filtered_ext:
        errors.append(f"存在外部链接引用（违反零外链规范）: {filtered_ext[:5]}")
    if re.search(r"@import\s", text, flags=re.IGNORECASE):
        errors.append("CSS 中使用了 @import，可能引入外部资源")

    # 检查禁用弹窗
    if re.search(r"\b(?:window\.)?(?:alert|prompt|confirm)\s*\(", text):
        errors.append("使用了禁止的原生弹窗 alert/prompt/confirm")

    # 检查自由文本输入
    text_inputs = re.findall(
        r"""<input\b[^>]*type\s*=\s*['"]?(?:text|search|password|email|tel|url|textarea)['"]?[^>]*>|<textarea\b""",
        text,
        flags=re.IGNORECASE,
    )
    # 同时检查省略 type 的 <input>（默认即为 text）
    for m in re.finditer(r"<input\b[^>]*>", text, flags=re.IGNORECASE):
        tag = m.group(0)
        if not re.search(r"\btype\s*=", tag, flags=re.IGNORECASE):
            text_inputs.append(tag)
    if text_inputs:
        errors.append(f"存在自由文本输入框（抖音小站禁止）: {text_inputs[:3]}")

    # 检查占位省略代码
    placeholder_hits = re.findall(
        r"(?://|/\*)\s*(?:\.\.\.|…|其余.{0,8}省略|TODO|FIXME|占位)",
        text,
        flags=re.IGNORECASE,
    )
    if placeholder_hits:
        errors.append(f"存在省略或未完成占位注释: {placeholder_hits[:5]}")

    # 检查非标准 event.canvasX / canvasY
    if re.search(r"\.canvas[XY]\b", text):
        errors.append("读取了非标准字段 event.canvasX/canvasY，应使用 getBoundingClientRect() 换算")

    # 检查 viewport-fit=cover 与移动 viewport
    if "viewport" not in lower:
        warnings.append("缺少 <meta name=\"viewport\">，移动端缩放可能异常")

    # 提取所有内联 <script> 并用 node --check 验证语法
    scripts = re.findall(
        r"<script\b(?![^>]*\bsrc=)[^>]*>(.*?)</script>",
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    if not scripts:
        errors.append("未找到内联 JavaScript 代码")
    else:
        for idx, code in enumerate(scripts, start=1):
            with tempfile.NamedTemporaryFile(
                "w", suffix=".js", encoding="utf-8", delete=False
            ) as tmp:
                tmp.write(code)
                tmp_path = Path(tmp.name)
            try:
                proc = subprocess.run(
                    ["node", "--check", str(tmp_path)],
                    capture_output=True,
                    text=True,
                    timeout=15,
                )
                if proc.returncode != 0:
                    err_msg = (proc.stderr or proc.stdout).strip().splitlines()[:6]
                    errors.append(f"第 {idx} 段 <script> JS 语法错误: {' | '.join(err_msg)}")
            except FileNotFoundError:
                warnings.append("本机未找到 node，跳过 JS 语法检查")
                break
            finally:
                tmp_path.unlink(missing_ok=True)

    return {
        "file": str(html_path),
        "bytes": html_path.stat().st_size,
        "lines": len(text.splitlines()),
        "ok": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
    }


def main() -> int:
    if len(sys.argv) < 2:
        print("用法: python validate_html.py <file.html>", file=sys.stderr)
        return 2
    path = Path(sys.argv[1]).resolve()
    if not path.is_file():
        print(json.dumps({"ok": False, "errors": [f"文件不存在: {path}"]}, ensure_ascii=False))
        return 2
    report = check_html(path)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
