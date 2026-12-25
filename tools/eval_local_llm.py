#!/usr/bin/env python3
"""兼容入口（已废弃旧的一次性 HTML 评测方式）。

新流程在 skills/shared/scripts：
    python skills/shared/scripts/build_with_local_model.py --kind game --idea "..." --out-dir ... --name ...
    python skills/shared/scripts/run_skill_eval.py

本文件只把参数转发给新构建脚本，避免旧的一次性生成脚本误用。
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "skills" / "shared" / "scripts" / "build_with_local_model.py"


def main() -> int:
    if not sys.argv[1:] or "--help" in sys.argv or "-h" in sys.argv:
        print(__doc__)
        return 0 if sys.argv[1:] else 2
    return subprocess.call([sys.executable, str(TARGET), *sys.argv[1:]])


if __name__ == "__main__":
    raise SystemExit(main())
