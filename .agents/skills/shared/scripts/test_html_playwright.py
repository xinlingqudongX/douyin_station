#!/usr/bin/env python3
"""使用 Playwright + 本机 Chrome/Edge 对单页 HTML 应用做真实交互验收。

用法:
    python test_html_playwright.py app.html shots --kind game
    python test_html_playwright.py app.html shots --kind project

不指定 --kind 时会读取页面暴露的 window.__SKILL_APP__.kind 自动识别；
识别不到时只做通用冒烟检查（能打开、无报错、无横向溢出）。
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright


def find_browser() -> str | None:
    """优先使用本机已安装的 Chrome / Edge，避免 Playwright 浏览器版本不匹配。"""
    candidates = [
        os.environ.get("SKILL_TEST_BROWSER"),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    for item in candidates:
        if item and Path(item).is_file():
            return item
    return None


def layout_metrics(page) -> dict:
    return page.evaluate(
        """() => ({
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
            scrollWidth: document.documentElement.scrollWidth,
            scrollHeight: document.documentElement.scrollHeight,
            horizontal_overflow: document.documentElement.scrollWidth > window.innerWidth + 2,
            has_canvas: !!document.querySelector('canvas'),
            button_count: document.querySelectorAll('button').length
        })"""
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html_path")
    parser.add_argument("shot_dir")
    parser.add_argument("--kind", choices=["auto", "game", "project"], default="auto")
    parser.add_argument("--report", help="另存 JSON 报告到此路径")
    args = parser.parse_args()

    html_path = Path(args.html_path).resolve()
    shot_dir = Path(args.shot_dir).resolve()
    if not html_path.is_file():
        print(json.dumps({"ok": False, "error": f"文件不存在: {html_path}"}, ensure_ascii=False))
        return 2
    shot_dir.mkdir(parents=True, exist_ok=True)
    file_url = html_path.as_uri()
    browser_path = find_browser()

    report: dict = {
        "file": str(html_path), "kind": args.kind, "ok": False,
        "checks": [], "console_errors": [], "page_errors": [],
        "viewports": {}, "screenshots": [], "browser": browser_path or "playwright-default",
    }
    checks = report["checks"]

    def check(name: str, ok: bool, detail: object = "") -> bool:
        checks.append({"name": name, "ok": bool(ok), "detail": detail})
        return bool(ok)

    def shot(page, name: str) -> None:
        path = shot_dir / f"{html_path.stem}-{name}.png"
        page.screenshot(path=str(path), full_page=False)
        report["screenshots"].append(str(path))

    def wire(page) -> None:
        page.on("console", lambda msg: report["console_errors"].append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: report["page_errors"].append(str(err)))

    def wait_app(page) -> None:
        try:
            page.wait_for_function("window.__SKILL_APP__ && window.__SKILL_APP__.snapshot", timeout=5000)
        except Exception:
            pass

    def run_game(page) -> None:
        """从 ready → 点中得分 → 漏掉/时间到 → 结算 → 重开完整走一遍。"""
        wait_app(page)
        snapshot = page.evaluate("() => window.__SKILL_APP__ && window.__SKILL_APP__.snapshot()")
        check("game snapshot 可用", bool(snapshot), snapshot)
        check(
            "初始静音状态符合规格",
            page.get_attribute("#muteBtn", "aria-pressed") == str(bool(snapshot.get("defaultMuted"))).lower(),
            [snapshot.get("defaultMuted"), page.get_attribute("#muteBtn", "aria-pressed")],
        )
        check("初始处于 ready", page.get_attribute("body", "data-phase") == "ready")
        check("开始按钮可见", page.locator("#startBtn").is_visible())
        check("开始按钮高度 >= 48", (page.locator("#startBtn").bounding_box() or {}).get("height", 0) >= 48)
        shot(page, "1-ready")

        page.locator("#startBtn").click()
        page.clock.run_for(120)
        snapshot = page.evaluate("() => window.__SKILL_APP__.snapshot()")
        check("点击开始进入 playing", snapshot["phase"] == "playing", snapshot)
        check("开始后生成目标", len(snapshot["targets"]) > 0, len(snapshot["targets"]))
        if snapshot["targets"]:
            box = page.locator("#game").bounding_box()
            if box:
                target = snapshot["targets"][0]
                # 逻辑坐标 → 页面坐标，验证模板的 getBoundingClientRect 换算。
                x = box["x"] + target["x"] / snapshot["logicWidth"] * box["width"]
                y = box["y"] + target["y"] / snapshot["logicHeight"] * box["height"]
                page.mouse.click(x, y)
                page.clock.run_for(30)
                after_hit = page.evaluate("() => window.__SKILL_APP__.snapshot()")
                check("点中目标后得分增加", after_hit["score"] > snapshot["score"], after_hit["score"])
                check("点中后目标被移除", len(after_hit["targets"]) < len(snapshot["targets"]))
                mute_before = page.evaluate("() => window.__SKILL_APP__.snapshot().muted")
                page.locator("#muteBtn").click()
                mute_after = page.evaluate("() => window.__SKILL_APP__.snapshot().muted")
                check("静音按钮切换 aria-pressed", mute_after != mute_before, [mute_before, mute_after])
                check(
                    "静音状态与按钮 aria 一致",
                    page.get_attribute("#muteBtn", "aria-pressed") == str(mute_after).lower(),
                    [mute_after, page.get_attribute("#muteBtn", "aria-pressed")],
                )
                shot(page, "2-playing")
                # 让目标自然超时，检查漏掉计数。targetLife/spawnInterval 可由模型调整，
                # 所以用可控时钟轮询，最多等 6.5 秒，而不是写死 2.2 秒。
                after_wait = page.evaluate("() => window.__SKILL_APP__.snapshot()")
                waited = 0
                while waited < 6500 and after_wait["misses"] == 0 and after_wait["phase"] == "playing":
                    page.clock.run_for(250)
                    waited += 250
                    after_wait = page.evaluate("() => window.__SKILL_APP__.snapshot()")
                check("目标超时会增加漏掉数", after_wait["misses"] > 0 or after_wait["phase"] == "over", after_wait["misses"])
                if after_wait["phase"] == "playing":
                    page.evaluate("() => window.__SKILL_APP__.setTimeLeft(0.05)")
                    page.clock.run_for(120)
                final = page.evaluate("() => window.__SKILL_APP__.snapshot()")
                check("时间到/漏完进入 over", final["phase"] == "over", final["phase"])
                check("结算页可见", page.locator("#overScreen").is_visible())
                check("结算显示本局得分", page.locator("#finalScore").inner_text().strip() == str(final["score"]))
                shot(page, "3-over")
                page.locator("#restartBtn").click()
                page.clock.run_for(60)
                restarted = page.evaluate("() => window.__SKILL_APP__.snapshot()")
                check("再来一局立即回到 playing", restarted["phase"] == "playing", restarted["phase"])
                check("重开后得分与漏掉归零", restarted["score"] == 0 and restarted["misses"] == 0, restarted)
                check("重开后时间恢复", restarted["timeLeft"] > 0)
                page.evaluate("() => window.__SKILL_APP__.setTimeLeft(0.05)")
                page.clock.run_for(120)
                timed = page.evaluate("() => window.__SKILL_APP__.snapshot()")
                check("倒计时归零立即结算", timed["phase"] == "over", timed["phase"])
                shot(page, "4-restart-over")

    def run_project(page) -> None:
        """检查加一、达标、持久化、减一、重置。"""
        wait_app(page)
        snapshot = page.evaluate("() => window.__SKILL_APP__ && window.__SKILL_APP__.snapshot()")
        check("project snapshot 可用", bool(snapshot), snapshot)
        check(
            "初始静音状态符合规格",
            page.get_attribute("#soundBtn", "aria-pressed") == str(bool(snapshot.get("defaultMuted"))).lower(),
            [snapshot.get("defaultMuted"), page.get_attribute("#soundBtn", "aria-pressed")],
        )
        check("初始未达标", page.get_attribute("#app", "data-state") == "active")
        check("初始计数为 0", snapshot["count"] == 0)
        check("主按钮高度 >= 48", (page.locator("#plusBtn").bounding_box() or {}).get("height", 0) >= 48)
        shot(page, "1-start")

        page.locator("#plusBtn").click()
        check("点一次加一", page.locator("#count").inner_text().strip() == "1")
        page.reload(wait_until="load")
        wait_app(page)
        check("刷新后今日记录保留", page.locator("#count").inner_text().strip() == "1")

        goal = int(page.evaluate("() => window.__SKILL_APP__.snapshot().goal"))
        while int(page.locator("#count").inner_text().strip()) < goal:
            page.locator("#plusBtn").click()
        check("达到目标进入 done", page.get_attribute("#app", "data-state") == "done")
        check("达标卡片可见", page.locator("#doneCard").is_visible())
        check("进度达到 100", page.locator("#ring").evaluate("el => getComputedStyle(el).getPropertyValue('--p').trim()") == "100")
        shot(page, "2-done")

        page.locator("#minusBtn").click()
        check("减一后离开 done", page.get_attribute("#app", "data-state") == "active")
        check("达标卡片收起", not page.locator("#doneCard").is_visible())
        page.locator("#resetBtn").click()
        check("重置后计数为 0", page.locator("#count").inner_text().strip() == "0")
        page.reload(wait_until="load")
        wait_app(page)
        check("刷新后重置状态保留", page.locator("#count").inner_text().strip() == "0")
        page.locator("#minusBtn").click()
        check("计数不会减到负数", page.locator("#count").inner_text().strip() == "0")
        sound_before = page.evaluate("() => window.__SKILL_APP__.snapshot().muted")
        page.locator("#soundBtn").click()
        sound_after = page.evaluate("() => window.__SKILL_APP__.snapshot().muted")
        check("声音按钮切换 aria-pressed", sound_after != sound_before, [sound_before, sound_after])
        check(
            "静音状态与按钮 aria 一致",
            page.get_attribute("#soundBtn", "aria-pressed") == str(sound_after).lower(),
            [sound_after, page.get_attribute("#soundBtn", "aria-pressed")],
        )
        shot(page, "3-reset")

    def run_generic(page) -> None:
        metrics = layout_metrics(page)
        check("页面有可见内容", bool(page.locator("body").inner_text().strip()) or metrics["has_canvas"])
        for label in ["开始游戏", "开始", "启动", "抽签", "测一测"]:
            btn = page.locator("button", has_text=label).first
            if btn.count() and btn.is_visible():
                btn.click()
                page.wait_for_timeout(300)
                break
        shot(page, "generic-active")

    with sync_playwright() as p:
        launch_kwargs = {"headless": True}
        if browser_path:
            launch_kwargs["executable_path"] = browser_path
        try:
            browser = p.chromium.launch(**launch_kwargs)
        except Exception as exc:
            report["fatal_error"] = f"浏览器启动失败: {exc}"
            print(json.dumps(report, ensure_ascii=False, indent=2))
            return 1
        try:
            # ---------- 手机竖屏（390×844） ----------
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, has_touch=True)
            page = ctx.new_page()
            wire(page)
            # 使用可控时钟：不真实等待 30 秒也能验证计时结束。
            page.clock.install()
            page.goto(file_url, wait_until="load", timeout=15000)
            page.clock.run_for(80)
            detected = page.evaluate("() => window.__SKILL_APP__ && window.__SKILL_APP__.kind")
            kind = args.kind
            if kind == "auto":
                kind = "game" if detected == "game-tap" else "project" if detected == "project-checkin" else "generic"
            report["kind"] = kind
            mobile_metrics = layout_metrics(page)
            report["viewports"]["mobile_390x844"] = mobile_metrics
            check("手机竖屏无横向溢出", not mobile_metrics["horizontal_overflow"], mobile_metrics["scrollWidth"])
            if kind == "game":
                run_game(page)
            elif kind == "project":
                run_project(page)
            else:
                run_generic(page)
            ctx.close()

            # ---------- 窄屏手机（320×568）：检查不挤出屏 ----------
            ctx_n = browser.new_context(viewport={"width": 320, "height": 568}, device_scale_factor=1, has_touch=True)
            page_n = ctx_n.new_page()
            wire(page_n)
            page_n.goto(file_url, wait_until="load", timeout=15000)
            wait_app(page_n)
            page_n.wait_for_timeout(180)
            narrow_metrics = layout_metrics(page_n)
            report["viewports"]["narrow_320x568"] = narrow_metrics
            check("窄屏 320×568 无横向溢出", not narrow_metrics["horizontal_overflow"], narrow_metrics["scrollWidth"])
            if kind == "project":
                reset_box = page_n.locator("#resetBtn").bounding_box() or {}
                check("窄屏下重置按钮在首屏内", reset_box.get("y", 1e9) + reset_box.get("height", 0) <= 570, reset_box)
            shot(page_n, "6-narrow")
            ctx_n.close()

            # ---------- 桌面宽屏（1280×720） ----------
            ctx_d = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
            page_d = ctx_d.new_page()
            wire(page_d)
            page_d.goto(file_url, wait_until="load", timeout=15000)
            wait_app(page_d)
            page_d.wait_for_timeout(300)
            desktop_metrics = layout_metrics(page_d)
            report["viewports"]["desktop_1280x720"] = desktop_metrics
            check("桌面宽屏无横向溢出", not desktop_metrics["horizontal_overflow"], desktop_metrics["scrollWidth"])
            shot(page_d, "7-desktop")
            ctx_d.close()
            report["console_errors"] = list(dict.fromkeys(report["console_errors"]))
            report["page_errors"] = list(dict.fromkeys(report["page_errors"]))
            check("手机/窄屏/桌面全程无 console.error", not report["console_errors"], report["console_errors"][:3])
            check("手机/窄屏/桌面全程无未捕获异常", not report["page_errors"], report["page_errors"][:3])
        except Exception as exc:
            report["fatal_error"] = f"{type(exc).__name__}: {exc}"
        finally:
            browser.close()

    report["ok"] = bool(checks) and all(c["ok"] for c in checks) and not report.get("fatal_error")
    text = json.dumps(report, ensure_ascii=False, indent=2)
    if args.report:
        Path(args.report).resolve().parent.mkdir(parents=True, exist_ok=True)
        Path(args.report).resolve().write_text(text, encoding="utf-8")
    print(text)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
