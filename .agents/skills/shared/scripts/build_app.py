#!/usr/bin/env python3
"""把本地模型产出的 JSON 规格安全地套入已验证的单页 HTML 模板。

用法:
    python build_app.py --kind game --spec game.json --out index.html --slug cat-tap
    python build_app.py --kind project --spec checkin.json --out index.html --slug water-log

退出码: 0 成功；1 规格不合法；2 参数/文件错误。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

SKILLS_ROOT = Path(__file__).resolve().parents[2]
TEMPLATES = SKILLS_ROOT / "shared" / "templates"
SCHEMAS = SKILLS_ROOT / "shared" / "schemas"
KINDS = {
    "game": ("game-tap.html", "game-tap.schema.json", "tap"),
    "project": ("project-checkin.html", "project-checkin.schema.json", "checkin"),
}
PLACEHOLDER = "__APP_CONFIG_JSON__"


def validate_schema(instance, schema, path="$") -> list[str]:
    """支持本项目 JSON Schema 用到的关键字，不依赖第三方库。"""
    errors: list[str] = []
    expected = schema.get("type")
    if expected == "object":
        if not isinstance(instance, dict):
            return [f"{path}: 需要对象"]
        props = schema.get("properties", {})
        for key in schema.get("required", []):
            if key not in instance:
                errors.append(f"{path}.{key}: 缺少必填字段")
        if schema.get("additionalProperties") is False:
            for key in instance:
                if key not in props:
                    errors.append(f"{path}.{key}: 不允许的额外字段")
        for key, val in instance.items():
            if key in props:
                errors.extend(validate_schema(val, props[key], f"{path}.{key}"))
        return errors
    if expected == "string":
        if not isinstance(instance, str):
            return [f"{path}: 需要字符串"]
        if "minLength" in schema and len(instance.strip()) < schema["minLength"]:
            errors.append(f"{path}: 至少 {schema['minLength']} 个字符")
        if "maxLength" in schema and len(instance) > schema["maxLength"]:
            errors.append(f"{path}: 最多 {schema['maxLength']} 个字符")
        if "pattern" in schema and not re.fullmatch(schema["pattern"], instance):
            errors.append(f"{path}: 需要匹配 {schema['pattern']}")
        if any(ord(ch) < 32 for ch in instance):
            errors.append(f"{path}: 不能包含控制字符")
        return errors
    if expected in ("integer", "number"):
        if isinstance(instance, bool) or not isinstance(instance, (int, float)):
            return [f"{path}: 需要数字"]
        if expected == "integer" and not isinstance(instance, int):
            return [f"{path}: 需要整数"]
        if "minimum" in schema and instance < schema["minimum"]:
            errors.append(f"{path}: 不能小于 {schema['minimum']}")
        if "maximum" in schema and instance > schema["maximum"]:
            errors.append(f"{path}: 不能大于 {schema['maximum']}")
        return errors
    return errors


def _channel(v: int) -> float:
    c = v / 255
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def luminance(hex_color: str) -> float:
    n = int(hex_color[1:], 16)
    return 0.2126 * _channel((n >> 16) & 255) + 0.7152 * _channel((n >> 8) & 255) + 0.0722 * _channel(n & 255)


def contrast(a: str, b: str) -> float:
    la, lb = luminance(a), luminance(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def readable_on(background: str) -> str:
    """在纯白与深墨之间选一个对比度更高的文字颜色。"""
    return "#ffffff" if contrast("#ffffff", background) >= contrast("#1d1a17", background) else "#1d1a17"


def check_contrast(spec: dict) -> list[str]:
    p = spec["palette"]
    errors: list[str] = []
    if contrast(p["ink"], p["bg"]) < 4.5:
        errors.append(f"palette.ink 与 palette.bg 对比度不足 4.5（当前 {contrast(p['ink'], p['bg']):.2f}）")
    if contrast(p["ink"], p["surface"]) < 4.5:
        errors.append(f"palette.ink 与 palette.surface 对比度不足 4.5（当前 {contrast(p['ink'], p['surface']):.2f}）")
    if contrast(p["muted"], p["surface"]) < 3.0:
        errors.append(f"palette.muted 与 palette.surface 对比度不足 3.0（当前 {contrast(p['muted'], p['surface']):.2f}）")
    if contrast(readable_on(p["accent"]), p["accent"]) < 4.5:
        errors.append("palette.accent 上放白色或深墨文字都看不清，请换更深或更浅的强调色")
    return errors


def validate_spec(kind: str, spec: object) -> list[str]:
    schema = json.loads((SCHEMAS / KINDS[kind][1]).read_text(encoding="utf-8"))
    errors = validate_schema(spec, schema)
    if errors:
        return errors
    if kind == "game":
        # 目标出现间隔比单个目标寿命长，否则漏掉判定会被生成频率掩盖。
        if spec["spawnInterval"] > spec["targetLife"]:
            errors.append("spawnInterval 不应大于 targetLife，否则目标还没漏掉就停止生成")
    if kind == "project":
        if spec["goal"] < spec["step"]:
            errors.append("goal 不应小于 step")
    return errors + check_contrast(spec)  # type: ignore[arg-type]


def build(kind: str, spec_path: Path, out_path: Path, slug: str | None = None) -> dict:
    template_name, _, recipe = KINDS[kind]
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    errors = validate_spec(kind, spec)
    if errors:
        raise ValueError("规格不合法:\n- " + "\n- ".join(errors))
    config = dict(spec)
    raw_slug = slug or out_path.stem
    safe_slug = re.sub(r"[^A-Za-z0-9_-]+", "-", raw_slug).strip("-") or "app"
    config["storageKey"] = safe_slug[:40] + "-" + hashlib.sha1(str(out_path.resolve()).encode("utf-8")).hexdigest()[:6]
    config["recipe"] = recipe

    template = (TEMPLATES / template_name).read_text(encoding="utf-8")
    if template.count(PLACEHOLDER) != 1:
        raise ValueError(f"模板占位符数量异常: {template_name}")
    # 让 JSON 可以安全嵌入 <script>，同时保持字符串内容不变。
    payload = json.dumps(config, ensure_ascii=False, separators=(",", ":"))
    payload = payload.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    payload = payload.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    html = template.replace(PLACEHOLDER, payload)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(html, encoding="utf-8")
    return {
        "ok": True, "kind": kind, "recipe": recipe, "out": str(out_path),
        "bytes": len(html.encode("utf-8")), "lines": len(html.splitlines()),
        "storageKey": config["storageKey"],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kind", choices=["game", "project"], required=True)
    parser.add_argument("--spec", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--slug")
    args = parser.parse_args()
    try:
        report = build(args.kind, Path(args.spec).resolve(), Path(args.out).resolve(), args.slug)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False, indent=2), file=sys.stderr)
        return 1
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
