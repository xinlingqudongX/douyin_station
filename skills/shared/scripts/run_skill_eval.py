#!/usr/bin/env python3
"""运行完整的本地小模型 Skill 端到端验收，并生成可读的 REPORT.md。

默认在 skills/evaluations/latest 下生成 4 个真实产物（2 个游戏 + 2 个项目）：
    game-cat       暖色小猫点击（推荐口味）
    game-neon      深色霓虹星星点击（1B 2A）
    project-water  蓝白喝水打卡（推荐口味）
    project-reading 暖色阅读打卡 + 默认静音（1A 2B）

每个场景都走真实本地模型：第一轮对齐 → JSON 规格 → 模板构建 → 静态校验 → Playwright 实测。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
SKILLS = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(HERE))
import build_app  # noqa: E402

SCENARIOS = [
    {
        "name": "game-cat",
        "kind": "game",
        "label": "暖色小猫点击",
        "choices": "按推荐",
        "idea": "请做一个30秒的小游戏：屏幕里会冒出小猫，点中一只加10分；漏掉5只或时间到就结算。要暖色可爱风，有提示音和静音按钮，点开始后立刻开玩。",
        "expect": {"duration": 30, "missLimit": 5, "pointsPerHit": 10, "defaultMuted": False},
        "contains": {"targetName": "猫"},
        "bg": "light",
    },
    {
        "name": "game-neon",
        "kind": "game",
        "label": "深色霓虹星星点击",
        "choices": "1B 2A",
        "idea": "做一个小游戏：20秒内点击冒出来的星星，点中一个加5分，漏掉4个结束；要有提示音和静音按钮。",
        "expect": {"duration": 20, "missLimit": 4, "pointsPerHit": 5, "defaultMuted": False},
        "contains": {"targetName": "星"},
        "bg": "dark",
    },
    {
        "name": "project-water",
        "kind": "project",
        "label": "喝水打卡（推荐口味）",
        "choices": "按推荐",
        "idea": "请做一个今天喝水打卡小工具：每喝一杯点一下，目标8杯；达标后给我鼓励，能重置今天的记录，刷新页面也要记得今天喝了几杯。",
        "expect": {"goal": 8, "step": 1, "unit": "杯", "defaultMuted": False},
        "bg": "light",
    },
    {
        "name": "project-reading",
        "kind": "project",
        "label": "暖色阅读打卡（默认静音）",
        "choices": "1A 2B",
        "idea": "请做一个阅读打卡小工具：每读完一章点一下，今天的目标是5章；达标后给我温暖的鼓励，能重置今日记录，刷新页面后也要保留。",
        "expect": {"goal": 5, "step": 1, "unit": "章", "defaultMuted": True},
        "bg": "light",
    },
]


def get_json(url: str) -> dict | None:
    try:
        with urllib.request.urlopen(url, timeout=8) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def get_ctx_size(base_url: str) -> int | None:
    props = get_json(base_url.rstrip("/").removesuffix("/v1") + "/props")
    if isinstance(props, dict):
        return props.get("n_ctx") or props.get("default_generation_settings", {}).get("n_ctx")
    return None


def run_one(scenario: dict, out_root: Path, log_dir: Path) -> dict:
    out_dir = out_root / scenario["name"]
    if out_dir.exists():
        shutil.rmtree(out_dir)  # 只清理同名场景目录，保证结果来自本次运行
    out_dir.mkdir(parents=True, exist_ok=True)
    cmd = [
        sys.executable, str(HERE / "build_with_local_model.py"),
        "--kind", scenario["kind"], "--idea", scenario["idea"],
        "--choices", scenario["choices"], "--out-dir", str(out_dir), "--name", scenario["name"],
    ]
    print(f"[eval] {scenario['name']}: 调用本地模型并测试…", file=sys.stderr, flush=True)
    started = time.time()
    proc = subprocess.run(
        cmd, cwd=str(SKILLS.parent), capture_output=True, text=True,
        encoding="utf-8", errors="replace", timeout=420,
    )
    (log_dir / f"{scenario['name']}.stdout.txt").write_text(proc.stdout, encoding="utf-8")
    (log_dir / f"{scenario['name']}.stderr.txt").write_text(proc.stderr, encoding="utf-8")
    summary_path = out_dir / "summary.json"
    summary = json.loads(summary_path.read_text(encoding="utf-8")) if summary_path.is_file() else {}
    spec = json.loads((out_dir / "spec.json").read_text(encoding="utf-8")) if (out_dir / "spec.json").is_file() else {}
    html_path = out_dir / "index.html"
    html = html_path.read_text(encoding="utf-8") if html_path.is_file() else ""

    checks: list[dict] = []
    def add(name: str, ok: bool, detail: object = "") -> None:
        checks.append({"name": name, "ok": bool(ok), "detail": detail})

    add("生成器退出码为 0", proc.returncode == 0, proc.returncode)
    add("summary.ok 为 true", summary.get("ok") is True, summary.get("error", ""))
    add("第一轮未提前写代码", bool(summary.get("round1", {}).get("ok")), summary.get("round1", {}))
    add("规格通过校验", bool(summary.get("spec", {}).get("ok")), summary.get("spec", {}).get("attempts"))
    add("静态校验通过", bool(summary.get("validate", {}).get("ok")), summary.get("validate", {}))
    pw = summary.get("playwright", {})
    add("Playwright 通过且断言全过",
        bool(pw.get("ok")) and pw.get("checks_total", 0) > 0 and pw.get("checks_passed") == pw.get("checks_total"),
        f"{pw.get('checks_passed')}/{pw.get('checks_total')}")
    add("HTML 存在且包含模型规格标题", bool(html) and bool(spec.get("title")) and spec["title"] in html,
        spec.get("title", ""))
    for key, expected in scenario.get("expect", {}).items():
        actual = spec.get(key)
        add(f"规格字段 {key} == {expected!r}", actual == expected, actual)
    for key, needle in scenario.get("contains", {}).items():
        actual = str(spec.get(key, ""))
        add(f"规格字段 {key} 包含 {needle!r}", needle in actual, actual)
    if "title_contains" in scenario:
        add("标题贴合主题", scenario["title_contains"] in str(spec.get("title", "")), spec.get("title", ""))
    if "bg" in scenario and spec.get("palette", {}).get("bg"):
        lum = build_app.luminance(spec["palette"]["bg"])
        ok = lum < .25 if scenario["bg"] == "dark" else lum > .55
        add(f"背景亮度符合 {scenario['bg']} 风格", ok, round(lum, 3))
    add("HTML 无模板占位符", "__APP_CONFIG_JSON__" not in html and "__APP_" not in html)
    add("HTML 非空且为完整文档", "<!doctype html" in html.lower() and "</html>" in html.lower(), len(html))
    ok = all(c["ok"] for c in checks)
    print(f"[eval] {scenario['name']}: {'PASS' if ok else 'FAIL'} ({sum(c['ok'] for c in checks)}/{len(checks)})", file=sys.stderr, flush=True)
    return {
        "name": scenario["name"], "kind": scenario["kind"], "label": scenario["label"],
        "choices": scenario["choices"], "idea": scenario["idea"], "ok": ok,
        "elapsed_s": round(time.time() - started, 1),
        "checks": checks,
        "summary": summary, "spec": spec,
        "html_sha256": hashlib.sha256(html.encode("utf-8")).hexdigest() if html else "",
        "paths": {
            "dir": str(out_dir), "html": str(html_path), "spec": str(out_dir / "spec.json"),
            "round1": str(out_dir / "round1.md"), "summary": str(summary_path),
            "playwright": str(out_dir / "playwright.json"), "validate": str(out_dir / "validate.json"),
            "shots": str(out_dir / "shots"),
        },
    }


def markdown_report(result: dict) -> str:
    s = result
    lines: list[str] = []
    lines.append("# 本地小模型 Skill 端到端验收报告")
    lines.append("")
    lines.append(f"- 生成时间：{s['generated_at']}")
    lines.append(f"- 模型服务：`{s['base_url']}`（模型 `{s['model']}`，n_ctx={s['n_ctx']}）")
    lines.append(f"- 浏览器：`{s['browser']}`")
    lines.append(f"- 总结果：**{'通过' if s['ok'] else '未通过'}**（{sum(1 for x in s['scenarios'] if x['ok'])}/{len(s['scenarios'])} 个场景通过）")
    lines.append("")
    lines.append("## 结果总览")
    lines.append("")
    lines.append("| 场景 | 类型 | 口味选择 | 第一轮 | 规格尝试 | 静态 | Playwright | 用时 | 结果 |")
    lines.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for sc in s["scenarios"]:
        sm = sc["summary"]
        r1 = "通过" if sm.get("round1", {}).get("ok") else "失败"
        v = "通过" if sm.get("validate", {}).get("ok") else "失败"
        pw = sm.get("playwright", {})
        lines.append(
            f"| {sc['label']} (`{sc['name']}`) | {'游戏' if sc['kind']=='game' else '项目'} | {sc['choices']} | {r1} | "
            f"{sm.get('spec', {}).get('attempts', '?')} | {v} | {pw.get('checks_passed', '?')}/{pw.get('checks_total', '?')} | "
            f"{sc['elapsed_s']}s | {'通过' if sc['ok'] else '失败'} |"
        )
    lines.append("")
    lines.append("## 每个场景实际生成了什么")
    lines.append("")
    for sc in s["scenarios"]:
        sp = sc["spec"]
        sm = sc["summary"]
        lines.append(f"### {sc['label']} — `{sc['name']}`")
        lines.append("")
        lines.append(f"- 用户想法：{sc['idea']}")
        lines.append(f"- 本地模型生成的标题：**{sp.get('title', '')}**")
        if sc["kind"] == "game":
            lines.append(
                f"- 规格：时长 {sp.get('duration')} 秒；漏掉 {sp.get('missLimit')} 个结束；点中 +{sp.get('pointsPerHit')} 分；"
                f"目标 {sp.get('targetEmoji')} {sp.get('targetName')}；同屏最多 {sp.get('maxTargets')} 个；默认静音 {sp.get('defaultMuted')}"
            )
        else:
            lines.append(
                f"- 规格：{sp.get('emoji')} 每点 +{sp.get('step')} {sp.get('unit')}；目标 {sp.get('goal')} {sp.get('unit')}；"
                f"达标标题“{sp.get('doneTitle')}”；默认静音 {sp.get('defaultMuted')}"
            )
        lines.append(f"- 背景/强调色：`{sp.get('palette', {}).get('bg')}` / `{sp.get('palette', {}).get('accent')}`")
        lines.append(f"- 规格尝试：{sm.get('spec', {}).get('attempts', '?')} 次；Playwright：{sm.get('playwright', {}).get('checks_passed')}/{sm.get('playwright', {}).get('checks_total')} 条通过")
        lines.append(f"- 成品：[index.html](latest/{sc['name']}/index.html)；[规格](latest/{sc['name']}/spec.json)；[第一轮](latest/{sc['name']}/round1.md)；[验收 JSON](latest/{sc['name']}/summary.json)")
        shots = sm.get("playwright", {}).get("screenshots", [])
        if shots:
            labels = [Path(p).name for p in shots]
            lines.append("- 截图：" + " · ".join(f"[{label}](latest/{sc['name']}/shots/{label})" for label in labels))
        lines.append("")
    lines.append("## 断言覆盖")
    lines.append("")
    lines.append("- 第一轮：只输出默认底线 + 口味题，不出现代码围栏/HTML，也不复述内部说明。")
    lines.append("- 游戏：ready → 点击开始 → 目标生成 → 点中加分 → 点中移除 → 静音切换 → 目标超时漏掉 → 时间到/漏完结算 → 再来一局归零 → 倒计时归零再结算。")
    lines.append("- 项目：初始为 0 → 加一 → 刷新保留 → 加到目标达标 → 减一离开达标 → 重置为 0 → 刷新仍为 0 → 负数拦截 → 声音切换。")
    lines.append("- 三个视口：390×844、320×568、1280×720 都检查无横向溢出；控制台零 error、页面零未捕获异常。")
    lines.append("- 规格与文案来自模型：每个场景核对标题、时长/目标/分值、颜色风格、默认静音，并确认 HTML 包含模型规格标题。")
    lines.append("- 每次运行使用全新目录，并计算 4 份 HTML 的 SHA-256，确认不是同一份模板原样复制。")
    lines.append("")
    lines.append("## 测试边界")
    lines.append("")
    lines.append("- 本次端到端实测覆盖的是默认可靠模板：tap 反应点击小游戏与 checkin 打卡计数器。")
    lines.append("- 接物、弹射、番茄钟、测评、转盘等其他玩法可参考原有 references 自定义实现，但不在本次模板化端到端实测范围内，仍须跑同一套静态与浏览器测试。")
    lines.append("- 第一轮是本地模型生成的自然语言，验收关注结构完整、不提前写代码；具体措辞每次运行可能有轻微差异。")
    lines.append("")
    lines.append("## 失败与修复记录")
    lines.append("")
    lines.append("- 旧做法：把全部规范塞给本地小模型，让它一次性自由写 300 行 HTML。实测第 2 轮在 `SHOOT_DURATION_...` 常量处陷入复读，输出到 399 行仍未闭合；另一轮生成的 HTML 出现重复 `const`、拼写错误、未定义变量。")
    lines.append("- 新做法：小模型只产出受 JSON Schema 约束的短规格；HTML 由 `shared/templates` 里经过实测的模板生成；规格校验失败时把错误反馈给模型重试。")
    lines.append("- 第一轮曾复述“以上模板…”等内部说明：把规则全部移到模板前面，并把“不要复述本文件说明”写入规则；新版输出已无这些内部话术。")
    lines.append("- 测试曾写死等待 2.2 秒，遇到模型把 `targetLife` 设为 2.0 时会误报漏掉未增加；已改为按可控时钟轮询最多 6.5 秒。")
    lines.append("- 默认静音路径曾因模板的 `sfx.muted` 未暴露而 `aria-pressed` 变成 `undefined`；已补上 getter 并增加“初始静音状态符合规格”“静音状态与按钮 aria 一致”断言。")
    lines.append("")
    lines.append("## 复现命令")
    lines.append("")
    lines.append("```powershell")
    lines.append("python skills/shared/scripts/run_skill_eval.py")
    lines.append("# 单独生成一个游戏：")
    lines.append("python skills/shared/scripts/build_with_local_model.py --kind game --idea \"30秒点击冒出的小猫，点中+10分，漏掉5个结束\" --out-dir skill-eval-output/cat-tap --name cat-tap")
    lines.append("# 单独生成一个项目：")
    lines.append("python skills/shared/scripts/build_with_local_model.py --kind project --idea \"今天喝水打卡，目标8杯，可重置\" --out-dir skill-eval-output/water-log --name water-log")
    lines.append("```")
    lines.append("")
    lines.append("> 所有场景均为真实调用本地模型（`Ling-3.0-tiny-Q4_K_M`，64K 上下文），不是写死的静态示例。")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out-root", default=str(SKILLS / "evaluations" / "latest"))
    parser.add_argument("--report", default=str(SKILLS / "evaluations" / "REPORT.md"))
    parser.add_argument("--base-url", default=os.environ.get("LOCAL_LLM_BASE_URL", "http://127.0.0.1:8081/v1"))
    parser.add_argument("--model", default=os.environ.get("LOCAL_LLM_MODEL", "Ling-3.0-tiny-Q4_K_M"))
    parser.add_argument("--only", nargs="*", help="只跑指定场景名（调试用）")
    args = parser.parse_args()
    out_root = Path(args.out_root).resolve()
    report_path = Path(args.report).resolve()
    out_root.mkdir(parents=True, exist_ok=True)
    log_dir = out_root / "_logs"
    log_dir.mkdir(parents=True, exist_ok=True)

    scenarios = [s for s in SCENARIOS if not args.only or s["name"] in args.only]
    results = []
    for scenario in scenarios:
        try:
            results.append(run_one(scenario, out_root, log_dir))
        except Exception as exc:
            print(f"[eval] {scenario['name']} 崩溃: {exc}", file=sys.stderr, flush=True)
            results.append({
                "name": scenario["name"], "kind": scenario["kind"], "label": scenario["label"],
                "choices": scenario["choices"], "idea": scenario["idea"], "ok": False,
                "elapsed_s": 0, "checks": [{"name": "场景执行未崩溃", "ok": False, "detail": str(exc)}],
                "summary": {}, "spec": {}, "html_sha256": "", "paths": {},
            })
    hashes = [r["html_sha256"] for r in results if r.get("html_sha256")]
    unique_ok = len(hashes) == len(set(hashes)) if len(hashes) == len(results) else False
    for r in results:
        r["checks"].append({"name": "4 份 HTML 互不相同（非固定样例）", "ok": unique_ok, "detail": len(set(hashes))})
        r["ok"] = r["ok"] and unique_ok

    first_pw = None
    for r in results:
        p = r["paths"].get("playwright")
        if p and Path(p).is_file():
            first_pw = json.loads(Path(p).read_text(encoding="utf-8"))
            break
    browser = (first_pw or {}).get("browser", "")
    result = {
        "ok": bool(results) and all(r["ok"] for r in results),
        "generated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "model": args.model, "base_url": args.base_url, "n_ctx": get_ctx_size(args.base_url),
        "browser": browser, "scenarios": results,
    }
    (out_root / "eval-summary.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(markdown_report(result), encoding="utf-8")
    print(json.dumps({
        "ok": result["ok"], "scenarios": len(results), "passed": sum(1 for r in results if r["ok"]),
        "report": str(report_path), "out_root": str(out_root), "n_ctx": result["n_ctx"],
    }, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
