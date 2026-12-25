#!/usr/bin/env python3
"""Playwright acceptance test for the cat-feed page.

Covers: mobile / narrow / desktop layout, ready -> playing -> over -> restart,
eight feedings, automatic mood switching and a clean console.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


def find_browser() -> str | None:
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


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("html_path")
    parser.add_argument("shot_dir")
    parser.add_argument("--report", default="")
    args = parser.parse_args()

    html_path = Path(args.html_path).resolve()
    shot_dir = Path(args.shot_dir).resolve()
    shot_dir.mkdir(parents=True, exist_ok=True)
    file_url = html_path.as_uri()
    browser_path = find_browser()

    report: dict = {
        "file": str(html_path),
        "ok": False,
        "checks": [],
        "console_errors": [],
        "page_errors": [],
        "viewports": {},
        "screenshots": [],
        "moods_seen": [],
    }

    def check(name: str, ok: bool, detail: object = "") -> None:
        report["checks"].append({"name": name, "ok": bool(ok), "detail": detail})

    def snap(page):
        return page.evaluate("() => window.__SKILL_APP__ && window.__SKILL_APP__.snapshot()")

    def shot(page, name: str) -> None:
        path = shot_dir / f"{html_path.stem}-{name}.png"
        page.screenshot(path=str(path), full_page=False)
        report["screenshots"].append(str(path))

    def layout(page) -> dict:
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

    with sync_playwright() as p:
        launch_kwargs: dict = {"headless": True}
        if browser_path:
            launch_kwargs["executable_path"] = browser_path
        browser = p.chromium.launch(**launch_kwargs)
        try:
            ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                device_scale_factor=1,
                has_touch=True,
            )
            page = ctx.new_page()
            page.on("console", lambda m: report["console_errors"].append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: report["page_errors"].append(str(e)))
            page.goto(file_url, wait_until="load", timeout=20000)
            page.wait_for_function("window.__SKILL_APP__", timeout=8000)

            mobile = layout(page)
            report["viewports"]["mobile_390x844"] = mobile
            check("手机竖屏无横向溢出", not mobile["horizontal_overflow"], mobile["scrollWidth"])
            check("页面含 canvas", mobile["has_canvas"])
            check("初始处于 ready", snap(page)["phase"] == "ready", snap(page)["phase"])

            start = page.locator("#startBtn")
            check("开始按钮可见", start.is_visible())
            box = start.bounding_box() or {}
            check("开始按钮高度 >= 48", box.get("height", 0) >= 48, box.get("height"))
            shot(page, "1-ready")

            start.click()
            page.wait_for_function("window.__SKILL_APP__.snapshot().phase === 'playing'", timeout=5000)
            check("点击开始进入 playing", snap(page)["phase"] == "playing", snap(page)["phase"])
            check("开始后猫粮为 8", snap(page)["food"] == 8, snap(page)["food"])

            moods: list[str] = []
            deadline = time.time() + 10.0
            while time.time() < deadline:
                current = snap(page)["mood"]
                if current not in moods:
                    moods.append(current)
                page.wait_for_timeout(100)
            report["moods_seen"] = moods
            check("自动切换表情至少 2 种", len(moods) >= 2, moods)

            for _ in range(8):
                page.wait_for_function(
                    "() => { const s = window.__SKILL_APP__.snapshot(); return s.phase !== 'playing' || (!document.getElementById('feedBtn').disabled); }",
                    timeout=8000,
                )
                if snap(page)["phase"] != "playing":
                    break
                page.locator("#feedBtn").click()
                page.wait_for_timeout(220)

            page.wait_for_function("window.__SKILL_APP__.snapshot().phase === 'over'", timeout=12000)
            final = snap(page)
            check("投喂 8 次后进入 over", final["phase"] == "over", final["phase"])
            check("投喂次数为 8", final["fedCount"] == 8, final["fedCount"])
            check("结算卡片可见", page.locator("#againBtn").is_visible())
            shot(page, "2-over")

            page.locator("#againBtn").click()
            page.wait_for_function("window.__SKILL_APP__.snapshot().phase === 'playing'", timeout=5000)
            restarted = snap(page)
            check("再来一局回到 playing", restarted["phase"] == "playing", restarted["phase"])
            check("重开后猫粮恢复 8", restarted["food"] == 8, restarted["food"])
            check("重开后投喂次数归零", restarted["fedCount"] == 0, restarted["fedCount"])

            page.locator("#petBtn").click()
            page.wait_for_timeout(200)
            check("逗猫后表情变化", snap(page)["mood"] in ("surprise", "love", "angry", "happy"), snap(page)["mood"])
            shot(page, "3-playing")
            ctx.close()

            ctx_n = browser.new_context(viewport={"width": 320, "height": 568}, device_scale_factor=1, has_touch=True)
            page_n = ctx_n.new_page()
            page_n.on("pageerror", lambda e: report["page_errors"].append(str(e)))
            page_n.goto(file_url, wait_until="load", timeout=20000)
            page_n.wait_for_function("window.__SKILL_APP__", timeout=8000)
            narrow = layout(page_n)
            report["viewports"]["narrow_320x568"] = narrow
            check("窄屏 320×568 无横向溢出", not narrow["horizontal_overflow"], narrow["scrollWidth"])
            shot(page_n, "4-narrow")
            ctx_n.close()

            ctx_d = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
            page_d = ctx_d.new_page()
            page_d.on("pageerror", lambda e: report["page_errors"].append(str(e)))
            page_d.goto(file_url, wait_until="load", timeout=20000)
            page_d.wait_for_function("window.__SKILL_APP__", timeout=8000)
            desktop = layout(page_d)
            report["viewports"]["desktop_1280x720"] = desktop
            check("桌面宽屏无横向溢出", not desktop["horizontal_overflow"], desktop["scrollWidth"])
            shot(page_d, "5-desktop")
            ctx_d.close()

            report["console_errors"] = list(dict.fromkeys(report["console_errors"]))
            report["page_errors"] = list(dict.fromkeys(report["page_errors"]))
            check("全程无 console.error", not report["console_errors"], report["console_errors"][:3])
            check("全程无未捕获异常", not report["page_errors"], report["page_errors"][:3])
        except Exception as exc:  # noqa: BLE001 - report any harness failure
            report["fatal_error"] = f"{type(exc).__name__}: {exc}"
        finally:
            browser.close()

    report["ok"] = bool(report["checks"]) and all(c["ok"] for c in report["checks"]) and not report.get("fatal_error")
    text = json.dumps(report, ensure_ascii=False, indent=2)
    if args.report:
        Path(args.report).resolve().write_text(text, encoding="utf-8")
    print(text)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())