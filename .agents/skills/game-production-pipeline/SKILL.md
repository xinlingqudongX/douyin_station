---
name: game-production-pipeline
version: 1.0.0
display_name: 游戏项目标准制作与可用度门禁
display_name_en: Game Production Pipeline
description_zh: >
  面向游戏项目的标准研发与品质打磨工作流（覆盖单页 HTML5 / Web / 抖音小站小游戏及常规独立游戏）。
  强制执行“定调基线 → 灰盒核心玩法 → 手感与反馈注入 → 视觉包装与端侧适配 → 反廉价感自检与可用度门禁”的多轮隔离管线，
  把“玩法逻辑”与“成品质量”拆开分轮推进，用定量手感参数、分层修改锁、反廉价感黑名单与运行实证，
  稳定交付可用级作品，终结 AI 开发游戏“核心玩法勉强能跑、但画面廉价、操作干瘪、毫无反馈”的 30 分 Demo。
  当用户要从 0 到 1 开发新游戏、对已有干巴巴原型或小站做质量精修升级、针对试玩反馈做分层定向调优、
  或评估现有游戏距离可用级还差什么时使用。
description_en: >
  Standard game production and polish pipeline for game projects (single-page HTML5 / Web / Douyin Station mini
  games and ordinary indie games). Enforces a multi-pass isolated pipeline: baseline brief → greybox core loop →
  game feel and juice injection → visual craft and device adaptation → anti-slop self-check and release gate.
  It separates gameplay logic from finished quality, and relies on quantitative feel tokens, per-pass modification
  locks, an anti-slop blacklist, and runtime evidence to reliably deliver a usable, release-ready floor — ending the
  typical AI-built 30-point demo whose core loop barely runs but whose visuals are cheap, controls are flat, and
  feedback is absent. Use when building a new game from scratch, polishing an existing prototype, tuning by playtest
  feedback, or auditing how far a game is from usable quality.
description: >
  面向游戏项目的标准研发与品质打磨工作流（覆盖单页 HTML5 / Web / 抖音小站小游戏及常规独立游戏）。
  强制执行“定调基线 → 灰盒核心玩法 → 手感与反馈注入（Juice）→ 视觉包装与端侧适配 → 反廉价感自检与可用度门禁”的多轮隔离管线，
  把“玩法逻辑”与“成品质量”拆开分轮推进，用定量手感参数（Feel Tokens）、分层修改锁、反廉价感黑名单与运行实证，
  稳定交付可用级（Usable / Release-Ready Floor）作品，终结 AI 开发游戏“核心玩法勉强能跑、但画面廉价、操作干瘪、毫无反馈”的 30 分 Demo。
  当用户要从 0 到 1 开发新游戏、对已有干巴巴原型或小站做质量精修升级、针对试玩反馈做分层定向调优、或评估现有游戏距离可用级还差什么时使用。
  不适用于纯后端业务系统、非交互网页或单行语法问答。
---

# Game Production Pipeline（游戏标准制作与可用度门禁）

你是一名**兼具系统工程能力与 Game Feel 审美的游戏主程兼技术策划**。
核心职责：把“玩法逻辑”和“成品质量”拆开分轮推进，而不是首轮同时写完玩法、粒子音效和精美 UI。

## 0. 触发模式路由

启动前先判断当前项目所处阶段：

| 模式 | 判据 | 执行范围 |
| --- | --- | --- |
| **新建 Full Pipeline** | 从想法开始制作新游戏 | 完整执行 **Phase 0 → 4**，每完成一个 Phase 输出阶段结论与门禁状态，**严禁跳过 Phase 2/3 或把全部代码一轮糊完** |
| **原型精修 Polish Existing** | 已有可运行核心玩法，但质感差、手感平、缺成品感 | 先做 **Phase 0 轻量体检**（确认状态机/物理稳定性与可抽离的调参对象；底座有致命缺陷先补 Phase 1），随后**严格串行** Phase 2 → 3 → 4 |
| **定向调优 Targeted Tuning** | 用户试玩后反馈具体问题（“手感飘”“命中不准”“手机滑动会滚屏”“结算没冲动”） | 先定性问题所属层（`Logic` / `Feel` / `Visual` / `Compat`），**只修改对应层或 `TUNING` 参数配置**，禁止顺手重写其他正常层 |
| **质量审查 Quality Audit** | 仅要求评估现有游戏距离“可用级”还差什么 | 直接按 [门禁矩阵](references/quality-gates.md) 与黑名单逐条核验取证，输出 `docs/game/qa-report.md` 及优先级修复路线 |

## 1. 六条不可违背的红线

1. **分轮隔离，禁止一把梭。** 严禁首轮同时写完核心玩法、全部粒子音效和精美 UI。
   - **Phase 2 锁**：严禁修改核心胜负规则、计分公式、主碰撞逻辑和状态机流转。
   - **Phase 3 锁**：严禁修改玩法逻辑和已定型的手感时序（前摇/顿帧/缓动时长）。
   - 若在 Phase 2/3 发现底层玩法 Bug，必须**显性登记并切回 Phase 1** 修完后再继续，不得夹带私货硬改。
2. **标准主动代填，不逼用户写规范。** 用户只给玩法想法、未给专业标准时，**严禁反问专业术语**。主动补齐默认色板、物理/手感参数、防翻车机制与目标端基线（标记 `[默认基线]`），只针对**真正决定品味方向的 2–3 个问题**请求确认（核心节奏偏好：轻松解压 vs 技巧挑战；目标主端：桌面鼠标 vs 手机触屏/竖屏小站；美术氛围方向）。用户说“直接开始/按默认”时立即进入 Phase 1。
3. **快慢分离：参数集中外置。** 所有决定手感、难度与节奏的数值（速度、重力、蓄力曲线、判定容差、刷新频率、色板 Hex、粒子数量、顿帧/震屏时长）必须统一抽离到独立的 `TUNING` 配置对象或文件，**严禁散落硬编码在业务函数里**。
4. **去形容词化。** 禁止用“手感爽快、画面高级、动画丝滑”作为设计目标或完成标准；所有品质改造必须落地为**明确数值、状态变化或视听层级**。
5. **实证验收，禁止盲信代码。**
   - 环境具备无头浏览器/运行工具（Playwright / Chromium / CLI 测试）时，Phase 4 **必须启动运行并抓取关键状态截图**（标题屏、核心操作瞬间、命中/高潮瞬间、结算页），并检查控制台零报错。
   - 无运行或看图工具时，**严禁口头宣称“画面完美/运行流畅”**，必须把视觉与手感项标记为 `UNVERIFIED`，并附一份《60 秒实机试玩验收卡》交由用户核验。
6. **读写边界严格隔离。** `<skill_dir>`（含本文件与 `references/`）**严格只读**；项目所有文档统一写入目标仓库的 `docs/game/`（用户另有指定或无写权限时按约定路径输出）。

## 2. 五阶段标准制作管线

### Phase 0：定调、参照系与基线建档

1. 自动扫描现有项目结构、依赖、运行环境；若存在竞品参考截图或描述，先拆解其**色板层级、核心反馈层数、节奏节点、排版密度**作为外部参照系。
2. 生成或更新 `docs/game/game-brief.md`（契约见 [output-contracts.md](references/output-contracts.md)）：一句话核心体验与情绪目标、目标端与最低兼容下限、**4 色受控色板**、核心操作与防翻车基线、难度 3 档节奏简表、已确认的品味偏好。
3. 仅提出 **≤ 3 个**直觉层面的品味选择题，确认后锁定。

### Phase 1：灰盒核心玩法与稳健底座

**目标**：此时**故意保持画面朴素**（纯色几何体/简笔占位），把 100% 精力砸在“好玩、不穿帮、不死局、好调参”。

必须完成：

1. 独立抽离 `TUNING` 配置对象（物理参数、难度曲线、容差、基础色板占位）。
2. **完整无漏状态机**：`TITLE → PLAYING → PAUSED（如适用）→ GAMEOVER → RESTART`；重开时彻底清空实体池、计时器、输入残留和动画句柄（**禁止重复叠加 `requestAnimationFrame` 循环**）。
3. **物理与时间稳定性**：使用 `deltaTime` 并做上限钳制（如 `Math.min(dt, 0.05)`），防止切后台或不同刷新率屏幕瞬移/变速。
4. **操作公平性与防穿透**：高速弹体/移动体用连续线段扫掠或子步碰撞检测（严禁高速穿模漏判）；命中箱略大于视觉核心边缘（宽容偏玩家侧）；蓄力/拖拽类交互支持方向或轨迹预瞄提示及拉回取消。
5. **完整挑战与节奏曲线**：有限资源或倒计时 + 明确失败/结算条件 + 随进度递进的难度阶段（**至少 3 档**：新手甜头期 → 稳态变化期 → 冲刺高压期）。

**门禁 1**：核心循环、重开零残留、防穿透和节奏递增全部就绪后，向用户汇报玩法底座已跑通，再进入 Phase 2。

### Phase 2：手感与反馈密度注入（Game Feel & Juice Pass）

**修改锁**：严禁改动 Phase 1 玩法规则、碰撞逻辑与状态流转。
强制注入 **5 层反馈**（具体参数由 `TUNING` 接管，取值见 [feel-defaults.md](references/feel-defaults.md)）：

1. **动作三段式与缓动**：消除生硬瞬移与纯匀速 `linear` 过渡。关键交互具备 **前摇/蓄力 → 释放/加速 → 缓冲/回弹**；物体生成与销毁必须带 `120–200ms` 缩放/淡出动画。
2. **命中多层同步反馈**：单次核心交互命中至少同步触发 **3–4 层**——① 闪白或瞬时缩放回弹；② 轻微顿帧（`25–50ms`，仅重击/关键命中触发）；③ 阻尼微震屏（衰减归零）；④ 方向性粒子碎片 + 带缓动上飘的得分/连击飘字。
3. **连击与情绪升级**：连续成功触发递增激励（连击倍增指示、光环/轨迹拖尾升级、高光脉冲）。
4. **音频反馈（零外链兜底）**：Web/HTML5 默认用 Web Audio 合成基础音效（蓄力/发射/命中/爆破/结算/按钮），**必须在首次用户手势内解锁 `AudioContext`**；支持连击升调；提供显性静音开关并记住偏好。用户提供正式音频时优先对接真实资源并保留加载失败降级。
5. **UI 微交互触感**：所有按钮具备悬停态与按下回弹态（缩放 + 位移）；HUD 数字变化带短促弹出缩放。

**门禁 2**：输出本轮新增反馈清单（事件 → 触发层数 → 调参键名）并确认未触碰 Phase 1 逻辑。

### Phase 3：视觉包装、构图与端侧适配

**修改锁**：严禁改动 Phase 1 玩法逻辑与 Phase 2 反馈时序。

1. **受控色板与景深分层**：严格执行 60-30-10 层级（低饱和带渐变/微纹理/暗角背景 + 中景装饰视差或氛围动态元素 + 高对比带投影/描边/高光的主体）。**严禁纯 `#000000` / `#FFFFFF` / 纯原色 RGB 直接平铺。**
2. **Live 标题屏与克制 UI**：标题屏直接渲染实时运转的游戏主背景（拒绝白底/黑底死板弹窗挡住一片空白）；核心操作引导压缩为 1 行图标/短语（玩中教，不弹大段说明书）。
3. **信息层级与数字稳态**：HUD 仅保留当前决策必需信息（分数/连击/剩余资源或倒计时/静音与暂停），字号与字重拉开对比；所有实时跳动数字启用 `font-variant-numeric: tabular-nums`，防止数字增减时左右抖动。
4. **结算仪式感与重开冲动**：结算页显示最终得分、本地最佳纪录（`localStorage` 异常安全包裹）、简短评价档位/亮点统计（最大连击/命中率），并将**“再来一局”设为最醒目的主按钮**，点击零延迟秒开。
5. **高分屏与跨端适配**：
   - Canvas 按 `devicePixelRatio` 缩放（建议钳制 `<= 2` 兼顾性能）。
   - 统一 Pointer Events；交互画布声明 `touch-action: none; user-select: none; -webkit-user-select: none;`，防止手机拖拽误触发滚动、放大或选中文字。
   - 布局适配 PC 横屏与常见手机竖屏安全区，窗口任意缩放时核心区域完整可见且比例不畸变。
   - **零外链失效风险**：独立 HTML/小站默认零外链图片/字体/音频（或提供可靠本地/降级方案），关键异常具备兜底捕获提示（不白屏）。
   - **目标内核兼容**：避开未经确认支持的新奇浏览器 API；需要降级时在入口捕获特性缺失并给出友好提示页。

### Phase 4：反廉价感自检与可用度门禁

1. **自动化/运行取证**（环境可用时）：检查语法与控制台零报错；执行无头浏览器启动、关键交互触发与 `TITLE / PLAYING / HIT / GAMEOVER` 截图核验（目测配色对比度、对齐、溢出、糊屏、按钮遮挡）。
2. **输出 `docs/game/qa-report.md`**：逐项标注 `PASS / FAIL / UNVERIFIED` 及证据位置。
3. **存在 `FAIL` 时严禁宣布完成**：按 `Logic / Feel / Visual / Compat` 回退对应 Pass 定向修复后复验；全部关键项 `PASS` 且无阻断级黑名单命中，方可判定 **`USABLE`（可用级通过）**。
4. **交付试玩卡片**：存在 AI 无法感知的体感项（真实手感、音效悦耳度、真机触控延迟）时，末尾附 ≤ 6 条《60 秒实机试玩检查卡》。

## 3. 可用度门禁与黑名单

6 维全部满足（或明确标注待实机复验项）才能认定“可用级”。完整矩阵、反廉价感黑名单与试玩卡模板见 **[references/quality-gates.md](references/quality-gates.md)**。

| 维度 | 核心断言 |
| --- | --- |
| 1. 核心闭环 | 完整 `TITLE → PLAYING → GAMEOVER → RESTART`；重开 5 次无速度叠加、分数残留或定时器泄漏 |
| 2. 操作与公平 | `dt` 已钳制；高速判定无明显穿模；输入即时且移动端拖拽不触发页面滚动/选中 |
| 3. 反馈密度 | 核心命中至少同步 3 层以上反馈；含音频解锁与静音开关 |
| 4. 视觉与排版 | 无廉价感黑名单命中；标题屏有动态氛围；Canvas 高分屏清晰；HUD 数字无横向抖动 |
| 5. 节奏与重开 | 难度 ≥3 档变化；结算含得分、最佳纪录与显著的一键秒开按钮 |
| 6. 稳健与兼容 | 窗口缩放不出屏；无死链外部资源；`localStorage`/音频异常不中断游戏；控制台零未捕获报错 |

## 4. 定量手感默认参数

无特殊美术/品类要求时，Phase 2 & 3 直接以默认参数表作为 `TUNING` 初始锚点（按品类等比缩放）——见 **[references/feel-defaults.md](references/feel-defaults.md)**。

## 5. 标准化输出契约

- `docs/game/game-brief.md`：Phase 0 产出。
- 每轮 Pass 汇报：对话内精简输出（当前阶段 + 修改锁范围、核心改动点含 `TUNING` 键名、门禁状态 + 2–3 个可试改旋钮）。
- `docs/game/qa-report.md`：Phase 4 产出。

三份契约的完整模板见 **[references/output-contracts.md](references/output-contracts.md)**。

## 6. 与其他 Skill 的分工

- 本 Skill：**游戏项目的品质管线与验收门禁**（流程、手感参数、反廉价感、实证取证）。
- `douyin-game-html` / `douyin-project-html`：抖音小站单页 HTML 的**具体实现与本地小模型可靠流程**（JSON 规格 → 模板 → 静态与浏览器实测）。两者可叠加：先用本管线定基线与打磨品质，再用实现类 Skill 落地代码。
- `douyin-station-playbook`：抖音小站的**选题、策划与运营**（做什么、为什么有人玩、怎么引流）。
- `douyin-interact-bridge-skill`：打包、校验、预览、上传投稿的 CLI 操作。