#!/usr/bin/env python3
"""用本地小模型 + 本目录 Skill 生成并测试一个完整的单页 HTML 应用。

示例（在 D:\\project\\douyin_station 下运行）:
    python skills/shared/scripts/build_with_local_model.py --kind game \
      --idea "30秒内点击冒出的小猫，点中+10分，漏掉5个结束，暖色可爱风" \
      --out-dir skill-eval-output/cat-tap --name cat-tap

    python skills/shared/scripts/build_with_local_model.py --kind project \
      --idea "今天喝水打卡，每喝一杯点一下，目标8杯，可重置" \
      --out-dir skill-eval-output/water-log --name water-log

流程：第一轮对齐 → 小模型只产出 JSON 规格（带校验与重试）→ 套入已验证模板
→ 静态校验 → Playwright 真实浏览器验收 → 写 summary.json。
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
SKILLS = Path(__file__).resolve().parents[2]
ROOT = SKILLS.parent
sys.path.insert(0, str(HERE))
import build_app  # noqa: E402
from local_model_client import (  # noqa: E402
    DEFAULT_API_KEY, DEFAULT_BASE_URL, DEFAULT_MODEL, chat_completion, list_models,
)

KIND_INFO: dict[str, dict[str, str]] = {
    "game": {
        "dir": "douyin-game-html",
        "spec_ref": "references/local-model-spec.md",
        "baseline_ref": "references/mini-game.md",
        "schema": "shared/schemas/game-tap.schema.json",
        "schema_name": "game_tap_spec",
        "recipe": "tap",
    },
    "project": {
        "dir": "douyin-project-html",
        "spec_ref": "references/local-model-spec.md",
        "baseline_ref": "references/mini-project.md",
        "schema": "shared/schemas/project-checkin.schema.json",
        "schema_name": "project_checkin_spec",
        "recipe": "checkin",
    },
}


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def round1_ok(text: str) -> bool:
    """第一轮只允许“默认底线 + 口味题”，出现 HTML/代码围栏就判失败。"""
    low = text.lower()
    return (
        "默认底线" in text
        and ("请选" in text or "口味" in text)
        and "```" not in text
        and "<!doctype" not in low
        and "<html" not in low
        and "<script" not in low
        and "<canvas" not in low
        and "输出到这里" not in text
        and "以上模板" not in text
    )


def parse_json_object(text: str) -> dict:
    """模型在 JSON Schema 约束下应只输出 JSON；这里兼容偶发的代码围栏。"""
    raw = text.strip()
    try:
        obj = json.loads(raw)
        if isinstance(obj, dict):
            return obj
        raise ValueError("JSON 顶层不是对象")
    except json.JSONDecodeError:
        pass
    fenced = re.search(r"```(?:json)?\s*(.*?)```", raw, re.DOTALL | re.IGNORECASE)
    if fenced:
        obj = json.loads(fenced.group(1).strip())
        if isinstance(obj, dict):
            return obj
    start, end = raw.find("{"), raw.rfind("}")
    if start >= 0 and end > start:
        obj = json.loads(raw[start:end + 1])
        if isinstance(obj, dict):
            return obj
    raise ValueError("无法从模型输出中解析 JSON 对象")


def call_chat(messages: list[dict[str, Any]], args: argparse.Namespace, **kwargs: Any) -> dict[str, Any]:
    return chat_completion(
        messages,
        base_url=args.base_url, api_key=args.api_key, model=args.model,
        timeout=args.timeout, **kwargs,
    )


def run_round1(kind: str, idea: str, out_dir: Path, args: argparse.Namespace) -> dict[str, Any]:
    """第一轮只加载总控 Skill 与对应参考卡，模型必须停下等待用户选口味。"""
    info = KIND_INFO[kind]
    system = "\n\n---\n\n".join([
        read_text(SKILLS / "domain-baseline-starter" / "SKILL.md"),
        read_text(SKILLS / "domain-baseline-starter" / info["baseline_ref"]),
        f"本次已判定为「{'游戏类' if kind == 'game' else '项目类'}」，只输出第一轮内容。",
    ])
    if kind == "game":
        system += "\n\n模板事实（必须遵守）：只可操作“开始游戏”、点击画面中的目标、“静音”和“再来一局”；目标随机冒出但不会移动，没有生命值、连击、拖拽或瞄准。"
    else:
        system += (
            "\n\n模板事实（必须遵守）：只可操作“+1 单位”“−1 单位”“重置今日记录”和声音按钮；进度条只显示不能点击，"
            "达标卡片只有文字没有“达标鼓励”按钮，没有开始打卡按钮或确认弹窗，也没有“再来一局”按钮。"
            "刷新页面只读取今天已保存的杯数，不显示昨天的记录；超过目标仍可继续加，不要写“不会超过目标”。"
        )
    attempts: list[dict[str, Any]] = []
    texts: list[str] = []
    for attempt in range(1, 3):
        note = "" if attempt == 1 else (
            "\n\n重要纠正：上一次错误地继续写了成品或代码。这一次只输出“默认底线”和“请选口味”两段，"
            "写到第二个问题后立刻结束，不要写 HTML、JS、验收卡或任何其他内容。"
        )
        messages = [
            {"role": "system", "content": system},
            {"role": "user", "content": idea + note},
        ]
        result = call_chat(messages, args, max_tokens=1000, temperature=0.18, repeat_penalty=1.05)
        text = result["content"]
        texts.append(text)
        ok = round1_ok(text)
        attempts.append({"attempt": attempt, "ok": ok, "meta": result["meta"]})
        (out_dir / f"round1-attempt-{attempt}.md").write_text(text, encoding="utf-8")
        print(f"[round1] 尝试 {attempt}: ok={ok}, chars={len(text)}, finish={result['meta']['finish_reason']}", file=sys.stderr, flush=True)
        if ok:
            break
    final = texts[-1]
    (out_dir / "round1.md").write_text(final, encoding="utf-8")
    return {
        "ok": attempts[-1]["ok"], "attempts": len(attempts),
        "chars": len(final), "details": attempts, "text": final,
    }


def build_spec_system(kind: str) -> str:
    info = KIND_INFO[kind]
    schema_path = SKILLS / info["schema"]
    return "\n\n---\n\n".join([
        read_text(SKILLS / info["dir"] / "SKILL.md"),
        read_text(SKILLS / info["dir"] / info["spec_ref"]),
        "JSON Schema（必须严格符合，字段全部必填，不得增加额外字段）:\n" + read_text(schema_path),
    ])


def describe_choices(choices: str) -> str:
    """把第一轮固定口味题的字母选项翻译成小模型能直接执行的规格要求。"""
    text = (choices or "").lower().replace(" ", "")
    hints: list[str] = []
    if "1b" in text:
        hints.append("第1题选了 B：画面风格用深色霓虹风；palette 必须用深色背景、浅色文字和高对比亮色强调，不能再用暖色。")
    elif "1a" in text or "按推荐" in choices:
        hints.append("第1题选 A / 按推荐：画面风格用暖色卡片风，可用规格卡里的安全暖色。")
    if "2b" in text:
        hints.append("第2题选了 B：静音只看画面；defaultMuted 必须为 true。")
    elif "2a" in text or "按推荐" in choices:
        hints.append("第2题选 A / 按推荐：轻柔合成提示音；defaultMuted 为 false。")
    return "\n".join(hints)


def run_spec(
    kind: str, idea: str, choices: str, round1_text: str,
    out_dir: Path, args: argparse.Namespace,
) -> dict[str, Any]:
    """小模型只产出短 JSON 规格；不通过就把校验错误反馈给它重试。"""
    info = KIND_INFO[kind]
    schema = json.loads(read_text(SKILLS / info["schema"]))
    response_format = {
        "type": "json_schema",
        "json_schema": {"name": info["schema_name"], "strict": True, "schema": schema},
    }
    alignment_block = ""
    if round1_text.strip():
        alignment_block = (
            "\n\n【第一轮对齐记录（只供理解用户的口味选择，绝对不要复述）】\n"
            + round1_text.strip() + "\n【对齐记录结束】\n"
        )
    hints = describe_choices(choices)
    if hints:
        alignment_block += "\n用户选择的直接含义：\n" + hints + "\n"
    messages: list[dict[str, Any]] = [
        {"role": "system", "content": build_spec_system(kind)},
        {"role": "user", "content": (
            "用户想法：\n" + idea + "\n\n"
            + alignment_block +
            "第一轮对齐已完成，用户回复：" + (choices or "按推荐") + "。\n"
            "现在只输出一个符合 JSON Schema 的规格 JSON 对象。"
            "不要输出 HTML、Markdown 代码块、解释或额外字段。"
            "标题、图标、文案和配色必须来自上面的主题，不要照抄示例。"
        )},
    ]
    attempts: list[dict[str, Any]] = []
    valid_spec: dict | None = None
    started = time.time()
    for attempt in range(1, args.max_attempts + 1):
        result = call_chat(
            messages, args, max_tokens=1500, temperature=0.25, repeat_penalty=1.03,
            response_format=response_format,
        )
        raw = result["content"]
        spec_obj: dict | None = None
        errors: list[str]
        try:
            spec_obj = parse_json_object(raw)
            errors = build_app.validate_spec(kind, spec_obj)
        except Exception as exc:
            errors = [f"JSON 解析失败: {exc}"]
        attempt_info = {
            "attempt": attempt, "valid": not errors, "errors": errors,
            "meta": result["meta"], "raw": raw, "spec": spec_obj,
        }
        attempts.append(attempt_info)
        (out_dir / f"spec-attempt-{attempt}.json").write_text(
            json.dumps(spec_obj, ensure_ascii=False, indent=2) if spec_obj is not None else raw,
            encoding="utf-8",
        )
        print(f"[spec] 尝试 {attempt}: valid={not errors}, errors={errors[:2]}", file=sys.stderr, flush=True)
        if not errors:
            valid_spec = spec_obj
            break
        messages.append({"role": "assistant", "content": raw})
        messages.append({"role": "user", "content": (
            "这份规格未通过校验：\n- " + "\n- ".join(errors) +
            "\n请修正全部问题，只输出修正后的完整 JSON 对象。"
            "配色问题请把 ink/muted 调深或把背景调浅，也可以直接换用规格卡里的安全配色。"
        )})
    if valid_spec is None:
        raise RuntimeError(f"规格连续 {args.max_attempts} 次未通过校验: {attempts[-1]['errors']}")
    (out_dir / "spec.json").write_text(json.dumps(valid_spec, ensure_ascii=False, indent=2), encoding="utf-8")
    (out_dir / "spec-attempts.json").write_text(
        json.dumps([{k: v for k, v in a.items() if k != "raw"} for a in attempts], ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return {
        "ok": True, "attempts": len(attempts), "elapsed_s": round(time.time() - started, 2),
        "spec": valid_spec, "details": [{k: v for k, v in a.items() if k != "raw"} for a in attempts],
    }


def run_script(cmd: list[str]) -> subprocess.CompletedProcess:
    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"
    return subprocess.run(
        cmd, cwd=str(ROOT), env=env, capture_output=True, text=True,
        encoding="utf-8", errors="replace", timeout=300,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kind", choices=["game", "project"], required=True)
    parser.add_argument("--idea", required=True, help="用户的一句话玩法/想法")
    parser.add_argument("--out-dir", help="输出目录，默认 skill-eval-output/<name>")
    parser.add_argument("--name", help="短横线英文名，默认 kind + 时间戳")
    parser.add_argument("--choices", default="按推荐", help="第一轮用户回复的口味选择")
    parser.add_argument("--base-url", help="默认取 LOCAL_LLM_BASE_URL 或 http://127.0.0.1:8081/v1")
    parser.add_argument("--api-key", help="默认取 LOCAL_LLM_API_KEY 或 12345")
    parser.add_argument("--model", help="默认取 LOCAL_LLM_MODEL 或 Ling-3.0-tiny-Q4_K_M")
    parser.add_argument("--timeout", type=float, default=240)
    parser.add_argument("--max-attempts", type=int, default=3, help="规格校验失败后的最多尝试次数")
    parser.add_argument("--skip-baseline", action="store_true", help="跳过第一轮对齐（调试用）")
    args = parser.parse_args()

    # 让客户端/摘要拿到同一个生效配置。
    args.base_url = args.base_url or os.environ.get("LOCAL_LLM_BASE_URL", DEFAULT_BASE_URL)
    args.api_key = args.api_key or os.environ.get("LOCAL_LLM_API_KEY", DEFAULT_API_KEY)
    args.model = args.model or os.environ.get("LOCAL_LLM_MODEL", DEFAULT_MODEL)

    name = re.sub(r"[^A-Za-z0-9_-]+", "-", args.name or f"{args.kind}-{int(time.time())}").strip("-") or args.kind
    out_dir = Path(args.out_dir).resolve() if args.out_dir else ROOT / "skill-eval-output" / name
    out_dir.mkdir(parents=True, exist_ok=True)
    started = time.time()
    summary: dict[str, Any] = {
        "ok": False, "name": name, "kind": args.kind, "recipe": KIND_INFO[args.kind]["recipe"],
        "idea": args.idea, "choices": args.choices, "model": args.model, "base_url": args.base_url,
        "out_dir": str(out_dir), "artifacts": {
            "html": str(out_dir / "index.html"), "spec": str(out_dir / "spec.json"),
            "round1": str(out_dir / "round1.md"), "validate": str(out_dir / "validate.json"),
            "playwright": str(out_dir / "playwright.json"), "summary": str(out_dir / "summary.json"),
        },
    }
    try:
        print(f"[{name}] 本地模型 {args.model} @ {args.base_url}", file=sys.stderr, flush=True)
        try:
            models = list_models(args.base_url, args.api_key)
            ids = [m.get("id") or m.get("name") for m in models.get("data", models.get("models", []))]
            summary["available_models"] = ids
            if args.model not in ids:
                print(f"[warn] 模型列表里没有 {args.model}: {ids}", file=sys.stderr, flush=True)
        except Exception as exc:
            summary["model_list_error"] = str(exc)

        round1_text = ""
        if args.skip_baseline:
            summary["round1"] = {"ok": True, "skipped": True}
        else:
            r1 = run_round1(args.kind, args.idea, out_dir, args)
            round1_text = r1.get("text", "")
            summary["round1"] = {k: v for k, v in r1.items() if k != "text"}
            if not r1["ok"]:
                raise RuntimeError("第一轮对齐失败：模型提前输出了代码或结构不完整")

        spec_result = run_spec(args.kind, args.idea, args.choices, round1_text, out_dir, args)
        summary["spec"] = {k: v for k, v in spec_result.items() if k not in ("spec", "details")}
        summary["spec"]["details"] = spec_result["details"]

        build_report = build_app.build(args.kind, out_dir / "spec.json", out_dir / "index.html", name)
        summary["build"] = build_report
        print(f"[build] {out_dir / 'index.html'} ({build_report['lines']} 行)", file=sys.stderr, flush=True)

        val_proc = run_script([sys.executable, str(HERE / "validate_html.py"), str(out_dir / "index.html")])
        (out_dir / "validate.json").write_text(val_proc.stdout, encoding="utf-8")
        try:
            val_report = json.loads(val_proc.stdout)
        except Exception:
            val_report = {"ok": False, "stdout": val_proc.stdout, "stderr": val_proc.stderr}
        summary["validate"] = {
            "ok": val_proc.returncode == 0 and bool(val_report.get("ok")),
            "errors": val_report.get("errors", []), "warnings": val_report.get("warnings", []),
        }

        pw_report_path = out_dir / "playwright.json"
        pw_proc = run_script([
            sys.executable, str(HERE / "test_html_playwright.py"),
            str(out_dir / "index.html"), str(out_dir / "shots"),
            "--kind", args.kind, "--report", str(pw_report_path),
        ])
        (out_dir / "playwright.stdout.txt").write_text(pw_proc.stdout, encoding="utf-8")
        (out_dir / "playwright.stderr.txt").write_text(pw_proc.stderr, encoding="utf-8")
        if pw_report_path.is_file():
            try:
                pw_report = json.loads(pw_report_path.read_text(encoding="utf-8"))
            except Exception:
                pw_report = {"ok": False, "error": "playwright.json 无法解析"}
        else:
            pw_report = {"ok": False, "error": pw_proc.stderr[-2000:] or "未生成 playwright.json"}
        checks = pw_report.get("checks", [])
        summary["playwright"] = {
            "ok": pw_proc.returncode == 0 and bool(pw_report.get("ok")),
            "checks_total": len(checks), "checks_passed": sum(1 for c in checks if c.get("ok")),
            "failed_checks": [c for c in checks if not c.get("ok")],
            "screenshots": pw_report.get("screenshots", []),
            "console_errors": pw_report.get("console_errors", []),
            "page_errors": pw_report.get("page_errors", []),
            "fatal_error": pw_report.get("fatal_error", ""),
        }
        summary["ok"] = bool(
            summary["round1"]["ok"] and summary["spec"]["ok"]
            and summary["validate"]["ok"] and summary["playwright"]["ok"]
        )
    except Exception as exc:
        summary["error"] = f"{type(exc).__name__}: {exc}"
        print(f"[FAIL] {summary['error']}", file=sys.stderr, flush=True)
    summary["elapsed_s"] = round(time.time() - started, 2)
    (out_dir / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({
        "ok": summary["ok"], "name": name, "kind": args.kind, "out_dir": str(out_dir),
        "round1": summary.get("round1", {}).get("ok"), "spec_attempts": summary.get("spec", {}).get("attempts"),
        "validate": summary.get("validate", {}).get("ok"),
        "playwright": summary.get("playwright", {}).get("ok"),
        "checks": f"{summary.get('playwright', {}).get('checks_passed', 0)}/{summary.get('playwright', {}).get('checks_total', 0)}",
        "error": summary.get("error", ""),
    }, ensure_ascii=False, indent=2))
    return 0 if summary["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
