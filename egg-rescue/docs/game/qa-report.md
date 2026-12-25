# 拯救蛋仔 · 质量审查报告

审查时间：2026-12-24
产物版本：`.douyin-interact-bridge-cli/build`（check 通过，814 KB / 40 文件）
审查模式：原型精修（Polish Existing）

## 结论

**USABLE（可用级通过，自动化验收范围内）**

6 维门禁全部满足；真机手感、音效听感、触控延迟属于 AI 无法感知项，标记 `UNVERIFIED`，见文末试玩卡。

## 门禁矩阵

| 维度 | 状态 | 证据 |
| --- | --- | --- |
| 1. 核心闭环 | PASS | `ready → play → over → restart` 完整；`start()` 清空气球/蛋仔/箭/特效/连击/计时，重开无残留；无重复 RAF（`main.js` 用 `frameId` 单例调度） |
| 2. 操作与公平 | PASS | `dt` 钳制 `Math.min(0.05, …)`；箭用 `segDist` 线段扫掠，2400 单位/秒不穿模；命中箱比气球半径大 12 单位；距弓 70 单位内不发射 |
| 3. 反馈密度 | PASS | 单次命中同步 5 层：气球皮缩放淡出、方向性碎片、冲击环、顿帧 55 ms、震屏、闪白、飘字；音频首手势解锁 + 静音开关（偏好存 localStorage） |
| 4. 视觉与排版 | PASS | 无纯黑/纯白平铺；六段夜空色带 + 星星/月亮/远山/摩天轮/云/草地 + 预渲染暗角；官方立绘；HUD 只在 play 态绘制，不再和标题叠 |
| 5. 节奏与重开 | PASS | 难度 3 档分段插值（175→222→284→330 速度，0.62→0.34s 生成间隔，6%→14% 特殊气球）；结算含本局只数、评价档位、品种统计、图鉴、最高纪录、再来一局 |
| 6. 稳健与兼容 | PASS | DPR 钳制 ≤ 2；`touch-action: none`；零外链；`localStorage` 读写全部 try/catch；无头自检运行错误 0 |

## 本轮改动

### Phase 1：参数外置（补红线 3）

新增 `tuning.js`，把散落在 `game.js` 顶部的裸数字全部收拢：

- `stage` / `round` / `balloon` / `egg` / `arrow` / `bow`
- `feel`（顿帧、震屏衰减、闪白衰减、后坐衰减）
- `combo` / `effects`
- `difficulty`（4 个关键帧，`difficultyAt(progress)` 分段插值）
- `palette`（夜空、草地、文字、强调色、HUD、按钮、图鉴锁定态）

`spawnBalloon` / `tick` / `dropEgg` / `shakeOffset` / `drawButton` 全部改为读 `TUNING`。

### Phase 2：手感注入

| 事件 | 新增反馈层 | 调参键 |
| --- | --- | --- |
| 气球爆开 | 气球皮残影：0.2 s 内放大 1.55 倍并淡出，替代原来的瞬移消失 | `effects.popupLife`（复用）、`pop` 分支硬编码 0.55 |
| 气球爆开 | 碎片颜色改为该气球自身主色（`BALLOON_TINTS`），不再统一黄点 | `BALLOON_TINTS` |
| 静音 | 右上角喇叭按钮，任何状态可点；偏好写 `localStorage` | `TUNING.palette.hud` |
| 按钮按下 | 整体缩到 0.96 + 下沉 4 px，抬手回弹 | `drawButton` 内 `scale` / `dy` |

### Phase 3：视觉包装

- 预渲染暗角（256×256 径向渐变，每帧 `drawImage`），给画面加景深，避免每帧建渐变
- 结算页加评价档位：`手忙脚乱 / 渐入佳境 / 蛋仔守护者 / 六小只全员救援`
- HUD 底板宽度减去静音按钮占位，连击移到 HUD 第三行，不再和静音按钮抢位置

## 自动化验收记录

| 项 | 结果 | 证据 |
| --- | --- | --- |
| `check --json` | 通过，0 error | `egg-rescue-evidence/check-p3.json` |
| 双 DPR 操作用例 | 通过（开始 → 连射 → 等结算 → 再来一局） | `egg-rescue-evidence/accept.json` |
| 详情页冷启动 | 通过 | `egg-rescue-evidence/accept-detail.json` |
| 首屏就绪 | 73 ms | 同上 |
| 运行错误 | 0 | `report.errors: []` |

### 遗留警告（均不阻断）

- `h5.local-storage`：静音偏好存本机。静音是设备级偏好，不是跨次进度，最高分和图鉴仍走 `dy.saveArchive`。
- `canvas2d.review-gradient-fill-opacity`：`vignette()` / `drawSky()` 里渐变填充的静态扫描提醒，已显式重置 `globalAlpha`，实际渲染正常。
- `perf.three-lifecycle-pause-no-resume`：模板 `onLifecycleChange` 的误报，回调里已调用 `invalidate()` 重启帧循环。
- `api.ignored` / `api.escape`：`dy.vibrateShort` 与 SDK 内部调用的提示，保留能力探测与降级。

## 未验证项

- 真机手感：箭的出手速度、气球爆开的顿帧是否「够重」
- 音效听感：`rescue.mp3` / `combo.mp3` 的合成音是否悦耳、音量是否压得住
- 真机触控延迟与震动强度
- 图鉴点亮后的彩色态（需要实际救到蛋仔，模拟器首次进入全是暗盘）
- 云存档在真机的读写

## 60 秒实机试玩检查卡

1. 点一下屏幕，箭是不是「立刻」飞出去？还是有一帧延迟？
2. 气球爆开的那一下，有没有「啪」的重量感？顿帧是不是太长/太短？
3. 蛋仔掉出屏幕底部时，计数和音效是不是同时到？
4. 连击到 5 的时候，右上角数字有没有弹一下？
5. 右上角喇叭点一下，声音是不是立刻没了？再点一下能不能恢复？
6. 结算页的「再来一局」点下去，是不是零延迟直接开新一局？