# 抖音小站 Skill 集

本目录存放 **3 个 Skill**（均可打包上传 WorkBuddy）和一套共享的 HTML 生成 / 校验脚本。

## Skill 一览

| Skill | 版本 | 什么时候用 | 可靠产出 | 上传包 |
| :--- | :--- | :--- | :--- | :--- |
| [douyin-station-playbook](douyin-station-playbook/SKILL.md) | 1.0.0 | 要策划选题、判断点子值不值得做、找灵感、写需求给 AI、优化发布与引流 | 五大高表现方向、拼积木选题公式、四个找点子渠道、动手前四问、AI 四步流程、发布与引流要点 | [douyin-station-playbook.zip](douyin-station-playbook.zip) |
| [game-production-pipeline](game-production-pipeline/SKILL.md) | 1.0.0 | 要从 0 到 1 做游戏、给已有原型做品质精修、按试玩反馈定向调优、或审查游戏还差什么 | 五阶段隔离管线、六维可用度门禁、反廉价感黑名单、定量手感参数、`docs/game/` 三份输出契约 | [game-production-pipeline.zip](game-production-pipeline.zip) |
| [danzai-douyin-station](danzai-douyin-station/SKILL.md) | 1.0.0 | 要参加蛋仔派对百万筑梦计划、创作蛋仔二创小站作品、判断作品是否符合赛道要求、或需要蛋仔角色设定与素材 | 三赛道内容要求与话题词、百万奖金池瓜分与榜单规则、蛋仔 IP 露出占比等合规红线、素材库与世界书 CLI 用法 | [danzai-douyin-station.zip](danzai-douyin-station.zip) |

三者都是**知识 / 方法论类** Skill：只给规则、流程、清单、参数与模板，不含可执行代码（`danzai-douyin-station` 是特定活动的参赛指南，另两个是通用方法论），可以叠加在实现类 Skill 或手写代码之上使用。

## 目录结构

```text
skills/
├─ douyin-station-playbook/       # 选题 / 策划 / 运营
│  ├─ SKILL.md                    # 主入口：双层体验模型、五条硬规律、标准流程、需求模板
│  └─ references/
│     ├─ niches.md                # 五大方向详解 + 拼积木公式
│     ├─ idea-sourcing.md         # 四个找点子渠道 + 动手前四问
│     ├─ ai-workflow.md           # 权限环境、需求描述、素材与手机实测
│     └─ publish-ops.md           # 发布核对、短视频引流、活动参与
├─ game-production-pipeline/      # 游戏品质管线与验收门禁
│  ├─ SKILL.md
│  └─ references/
│     ├─ quality-gates.md         # 六维门禁矩阵 + 反廉价感黑名单 + 试玩卡
│     ├─ feel-defaults.md         # 定量手感默认参数 + TUNING 键名分组
│     └─ output-contracts.md      # game-brief / Pass 汇报 / qa-report 模板
├─ danzai-douyin-station/         # 蛋仔派对 × 抖音小站「百万筑梦计划」参赛指南
│  ├─ SKILL.md                    # 活动速览、三赛道速查、合规红线、参赛流程、发布前清单
│  └─ references/
│     ├─ tracks.md                # 三赛道详细内容要求 + 官方想要的内容方向
│     ├─ rewards-and-rules.md     # 预算结构、瓜分/榜单/流量规则、合规细则、时间节点
│     └─ assets-and-tools.md      # 素材库、世界书 CLI、小站 CLI、邀请码与展示位
├─ shared/                        # 共享模板、JSON Schema 与脚本（见下）
├─ douyin-station-playbook.zip    # WorkBuddy 上传包
├─ game-production-pipeline.zip   # WorkBuddy 上传包
├─ danzai-douyin-station.zip      # WorkBuddy 上传包
└─ README.md
```

## 上传 WorkBuddy：frontmatter 必填字段

`SKILL.md` 的 frontmatter 除 `name` / `description` 外，**还必须包含以下 5 个字段**，否则平台解析直接失败：

| 字段 | 说明 | 示例 |
| :--- | :--- | :--- |
| `version` | 语义化版本号 | `1.0.0` |
| `display_name` | 中文展示名 | `抖音小站互动内容策划与运营` |
| `display_name_en` | 英文展示名 | `Douyin Station Interactive Content Playbook` |
| `description_zh` | 中文描述，需含触发场景 | 见各 `SKILL.md` |
| `description_en` | 英文描述，需含触发场景 | 见各 `SKILL.md` |

`description` 保留给本地 Agent 判断是否加载该 Skill，与 `description_zh` 并存不冲突。

## 打包与上传

包结构要求：**顶层为 Skill 目录**，内含 `SKILL.md` 与 `references/`；ZIP 条目路径必须使用**正斜杠**。

> `Compress-Archive` 会把条目写成反斜杠（`douyin-station-playbook\SKILL.md`），不符合 ZIP 规范，跨平台解析会出问题，**不要用**。用下面的 Python 脚本打包：

```python
# pack_skill.py —— 用法: python pack_skill.py <skill 目录名>
# 例: python pack_skill.py douyin-station-playbook
#     python pack_skill.py danzai-douyin-station
import sys, zipfile, os

root = os.path.dirname(os.path.abspath(__file__))
name = sys.argv[1] if len(sys.argv) > 1 else "douyin-station-playbook"
src, out = os.path.join(root, name), os.path.join(root, name + ".zip")

with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for dirpath, dirnames, filenames in os.walk(src):
        dirnames.sort(); filenames.sort()
        rel = os.path.relpath(dirpath, root).replace(os.sep, "/")
        z.write(dirpath, rel + "/")
        for f in filenames:
            z.write(os.path.join(dirpath, f), rel + "/" + f)

with zipfile.ZipFile(out) as z:
    bad = [i.filename for i in z.infolist() if "\\" in i.filename]
    print("OK" if not bad else "BAD PATHS: %s" % bad)
```

打完包后自检字段与条目：

```python
import zipfile, re, yaml
name = "danzai-douyin-station"          # 换成要自检的 skill 目录名
z = zipfile.ZipFile(name + ".zip")
raw = z.read(name + "/SKILL.md").decode("utf-8")
d = yaml.safe_load(re.match(r"^---\r?\n(.*?)\r?\n---", raw, re.S).group(1))
need = ["version", "display_name", "display_name_en", "description_zh", "description_en"]
print({k: bool(d.get(k)) for k in need})          # 全 True 才算通过
print([i.filename for i in z.infolist()])         # 确认是正斜杠
```

## shared/：脚本可用性提醒

`shared/` 下保留了单页 HTML 的模板、JSON Schema 与脚本，但其中两个脚本**依赖本目录已移除的三个实现类 Skill 目录**（`domain-baseline-starter`、`douyin-game-html`、`douyin-project-html`），当前无法直接运行：

| 脚本 | 状态 |
| :--- | :--- |
| `build_app.py` | 可用：JSON 规格 → 单文件 HTML，只依赖 `templates/` 与 `schemas/` |
| `validate_html.py` | 可用：零外链 / 语法 / 禁止项静态检查 |
| `test_html_playwright.py` | 可用：手机 / 窄屏 / 桌面视口 + 交互闭环实测 |
| `build_with_local_model.py` | **不可用**：读取 `domain-baseline-starter`，并引用 `douyin-game-html` / `douyin-project-html` |
| `run_skill_eval.py` | **不可用**：内部调用 `build_with_local_model.py`，且默认输出到已移除的 `evaluations/` |

本地小模型实测配置（恢复实现类 Skill 后可参考）：`http://127.0.0.1:8081/v1`，API Key `12345`，模型 `Ling-3.0-tiny-Q4_K_M`，上下文 `n_ctx=65536`；可用 `LOCAL_LLM_BASE_URL`、`LOCAL_LLM_API_KEY`、`LOCAL_LLM_MODEL` 覆盖，或直接传 `--base-url`、`--api-key`、`--model`。运行环境需 Python 3.12（静态校验需 PATH 中有 Node.js）、Python `playwright` 与本机 Chrome/Edge；测试脚本用 `SKILL_TEST_BROWSER` 或自动寻找已安装的 Chrome/Edge，不依赖 Playwright 自带浏览器缓存。

> 早期让 7.9B 小模型一次性自由写 300 行 HTML 的实测结论：会在常量处无限复读、生成重复 `const`、函数名拼错、未定义变量。可靠路径是 **小模型只出 JSON 规格 → 已验证模板套入 → 静态校验 → Playwright 真浏览器验收**。相关调研见 [shared/references/local-model-research.md](shared/references/local-model-research.md)。