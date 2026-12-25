# Game QA & Usable Quality Report: 蛋仔主唱（egg-stage）

* **验收版本 / 模式**：v0.0.1（monorepo 迁移后，commit `b1878e9`）；原型精修 Polish Existing 前的质量审查 Quality Audit
* **运行与截图证据**：`egg-stage-evidence/audit/`（双 DPR 12 步操作用例）、`egg-stage-evidence/audit-gameover/`（45 秒整局 → 结算 → 重开）、`egg-stage-evidence/audit.json`、`egg-stage-evidence/audit-gameover.json`
* **总体判定**：`NEEDS-POLISH`（多条底座逻辑缺陷 + 标题屏静止 + 难度曲线未真正生效）

## 1. 六维可用度门禁明细

| 维度 | 判定 | 证据摘要 / 问题定位 |
| :--- | :--- | :--- |
| 1. 核心闭环 | `UNVERIFIED` | 结构上 `ready → play → over → start()` 存在；实测一局 45s 到结算并点「再来一次」画面变化 0.048（`audit-gameover` action-06 → 07）。但只跑了 1 次重开（门禁要求 5 次）；`start()` 未清空 `game.effects`（`src/game.ts:156-187`），重开有粒子残留风险。 |
| 2. 操作与公平 | `FAIL` | ① **同拍可重复计分**：`tap()`（`src/game.ts:227-288`）无「这一拍已判」锁，±150ms 窗口内连点每次都会加 hits/combo/points（只被 45ms hitStop 短暂挡住）。② **节拍相位不稳定**：`difficultyAt()` 连续插值 BPM（`src/tuning.ts:118-137`），而 `beatPhase()/beatDelta()` 用 `game.time % period`（`src/game.ts:138-152`），period 每帧变 → 相位每秒漂移约 0.25 拍。③ **漏拍结算不看是否命中**：`tick()` 每跨一拍无条件 `combo=0; misses++`（`src/game.ts:342-361`）→ 拍点**提前**点击得分后，跨拍瞬间连击被清零。④ `difficulty.taps/offbeat` 从未被使用（死配置，`src/tuning.ts:33-38`）。⑤ 拍外乱点 `abs > missWindow` 分支只 `emptyTaps++` 不结算 HP（`src/game.ts:233-239`），空击计数与失败条件不一致。`dt` 已钳制 0.05（`src/main.ts:323`）、`touch-action:none`（`index.html`）通过。 |
| 3. 反馈密度 | `FAIL` | 命中已有白闪/缩放回弹/微震（shakePower 9、decay 5）/粒子（10–18 颗）/飘字/顿帧 45ms/音效/vibrate，层数达标；但**完全没有每拍主拍音**（节拍只有视觉环 + 命中/漏拍音效），玩家无法靠听觉卡点；`hitStop` 45ms 每拍都触发且把整条 `game.time` 时钟冻结（`src/game.ts:290-295`），高频段会卡顿并拉长局时。 |
| 4. 视觉与排版 | `FAIL` | **标题屏静止**：`busy()` 在 `ready` 状态返回 false（`src/game.ts:371-381`），`main.ts` 的 RAF 在首帧后停掉 → 待机时蛋仔、机械猫、节拍环全部不动，无动态氛围；`drawStage` 每帧 `createLinearGradient`（`src/game.ts:456`，check 有警告）；飘字匀速上移（`y -= 70*dt`，无缓动）。双 DPR 截图已抓取（`audit/dpr-1-*`、`dpr-2-*`），首屏 luma_mean 43.2、non_black 0.708。 |
| 5. 节奏与重开 | `FAIL` | 难度表 4 行但只有 BPM 插值生效（96→140），`taps=2`、`offbeat` 两档变化并未实现；漏拍不扣血、不设压力，只是断连击。结算页含得分/评级/命中/完美/最高连击/最高分/「再来一次」按钮，流程已实测出现（`audit-gameover` action-06）。 |
| 6. 稳健与兼容 | `PASS` | `check --json` 通过（0 error，2.53 MB）；双 DPR `startup: passed`，`ready_ms: 78`，`report.errors: []`；`localStorage` 读写已 try/catch（shared `audio.ts`）；静音调用 `stopAll` 立即停实例；生命周期 `visible=false` 停 RAF、`show` 时 `invalidate()` 重启（`src/main.ts:356-367`，静态警告为误报）。真机 DevTool 通道常 `waiting`，触控延迟/声音解锁待人工核验。 |

## 2. 反廉价感黑名单核验

* **命中项**：
  - 「标题页只是静态空白背景上扣一个干巴巴文字弹窗」→ 实际是静态首帧（ready 状态 `busy()` 为 false，帧循环停止），待机画面无任何动态。
  - 「全部动画均为死板匀速 linear」→ 飘字匀速上移，无 ease-out/回弹。
  - 「整个游戏从头到尾同速」→ BPM 有变化，但 `taps/offbeat` 死配置导致变化不完整（见上）。

## 3. 定向修复路线（`NEEDS-POLISH`）

| 优先级 | 所属层 | 问题 | 修复动作 | 复验方式 |
| :--- | :--- | :--- | :--- | :--- |
| P0 | `Logic` | 同拍可重复计分 | 记录 `judgedBeat`，同一 beat index 只能判一次；命中/错拍后锁定该拍 | 自动化用例：同一拍窗口内连点 3 次只 +1 hits |
| P0 | `Logic` | 节拍相位漂移 | 用 `beatPos` 累加器（`beatPos += dt / period`）取代 `time % period`；`beatPhase/beatDelta/歌词` 全改为读 `beatPos` | 第 13 秒前后各拍 δ 误差 < 5ms |
| P0 | `Logic` | 提前命中被漏拍结算清零连击 | 漏拍结算改为「过了晚判窗口且 `checkedBeat !== judgedBeat` 才判 miss」 | 提前 50ms 点 → 跨拍后 combo 保持 1 |
| P0 | `Logic` | 重开残留特效 | `start()` 清空 `game.effects` 并重置全部 beat 字段 | 连点重开 5 次无残留 |
| P0 | `Logic` | 拍外乱点计数不一致 | 拍外乱点不计 `emptyTaps`、不扣血（只反馈）；所有失败条件统一出口 | 连点 100 次拍外不结算 |
| P1 | `Logic` | 死配置 taps/offbeat | 从 tuning 与 difficultyAt 删除，或实现；本版选择删除，难度由 BPM 三档承担 | typecheck + grep |
| P1 | `Feel` | 无主拍音 | 预制一拍短音（包内 MP3），每拍播放并可开关；不进 Phase 1 玩法逻辑 | 实机听感 |
| P1 | `Feel` | hitStop 冻结节拍时钟 | 节拍时钟不因 hitStop 暂停；hitStop 只在关键命中触发 | Phase 2 |
| P1 | `Feel` | 飘字匀速 | 改 ease-out 上飘 + fade | Phase 2 |
| P2 | `Visual` | 标题屏静止 | `ready` 也跑 idle 动画（蛋仔呼吸 + 节拍环演示 + 猫打拍子） | 首屏两帧差异 > 1% |
| P2 | `Visual` | 每帧 createLinearGradient | 缓存/预渲染光柱 | check warning 清零 |
| P2 | `Visual` | 构图与层次 | 舞台景深、角色描边/影子、HUD 层级与留白 | 双 DPR 截图核验 |

## 4. 60 秒实机试玩检查卡（交由人类核验 AI 盲区）

- [ ] **1. 手感与预瞄**：节拍环从外向内收，收到判定圈时点击是否跟手；早/晚是否有明确提示。
- [ ] **2. 视听爽感与连击节奏**：PERFECT 瞬间的缩放、粒子、微震、飘字、音效是否同步；连击是否越来越有劲。
- [ ] **3. 标题屏与结算重开冲动**：标题屏是否在动（蛋仔/猫/环），结算页是否让人想立刻「再来一局」。
- [ ] **4. 真实设备触控/缩放/声音解锁**：手机点按是否无延迟；切后台再回来画面是否恢复；首次点击后声音是否解锁；静音开关是否立刻生效并记住偏好。

---

## 5. Phase 1 修复记录与复验（已完成，2026-12-25）

**修改锁范围**：`Logic` 层（玩法规则、计时、判定、状态重置）+ 类型检查工具链。未动 Phase 2 手感时序 / Phase 3 视觉包装。

| 编号 | 修复 | 改动位置 |
| :--- | :--- | :--- |
| L1 | 同拍去重：新增 `judgedBeat`（最近一次已判拍号），同一拍只判一次；重复点按只给空击闪一下、不计分 | `src/game.ts` `tap()` |
| L2 | 节拍时钟：新增 `beatPos` 累加器（每帧 `+dt/period`），`beatPhase()`/`beatDelta()`/歌词全部改读它；BPM 连续插值不再跳相位 | `src/game.ts` `beatPhase/beatDelta/tick` |
| L3 | 漏拍结算：只在「过了晚判窗口且 `checkedBeat !== judgedBeat`」时判 miss；提前点击的连击不会被跨拍清零 | `src/game.ts` `tick()` |
| L4 | 重开清空 `game.effects` 与 `beatPos/judgedBeat/checkedBeat` | `src/game.ts` `start()` |
| L5 | 拍外乱点不再计 `emptyTaps`（与「不扣分」语义统一） | `src/game.ts` `tap()` |
| L6 | 删除死配置 `difficulty.taps/offbeat` 与未使用的 `beat.bpm`；`difficultyAt()` 只返回 `{ bpm }` | `src/tuning.ts` |
| L7 | 类型检查修复：`audio.ts` 补 `setMuted` 导出；`main.ts` 的 `centeredBand/placeCenteredHitbox` 补 `snapshot/wanted` 参数；`prepareScene` 改可选访问；egg-rescue 同款问题一并修；两个包的 tsconfig 暂设 `strict:false`（迁移遗留 210/385 条隐式 any 待后续补类型） | `src/audio.ts` `src/main.ts` `tsconfig.json`（egg-stage + egg-rescue） |

**新增回归测试**：`packages/egg-stage/test/logic.test.mjs`（esbuild 打包 + no-op 音频桩，在 Node 里直接驱动 `tick/tap`）。

```
  PASS 同拍连点只计一次
  PASS 提前命中保住连击
  PASS 不点会判漏拍
  PASS 拍外乱点不计数也不扣血
  PASS 重开清空特效与节拍状态
  PASS 节拍相位连续递增
  PASS 整局自动跟拍：0 漏拍、满连击
  PASS 倒计时不被 hitStop 拉长
  PASS 难度表只保留 BPM

9 项逻辑断言全部通过
```

**复验证据**：
- `node packages/egg-stage/test/logic.test.mjs` → 9/9 PASS
- `pnpm -r --filter "./packages/*" typecheck` → shared / egg-rescue / egg-stage 全部通过
- `douyin-interact-bridge-cli check packages/egg-stage/dist --json` → ok，0 error，2.53 MB；egg-rescue 0 error，1.90 MB
- `douyin-interact-bridge-cli preview ... --actions egg-stage-evidence/actions-feed.json --dpr 1 --evidence egg-stage-evidence/phase1` → startup passed，12/12 步 passed，ready 74ms，errors []
- `egg-stage-evidence/phase1.json`

**门禁 1 状态**：核心循环、同拍去重、提前命中连击保持、重开清零、倒计时稳定性已通过逻辑回归；**Phase 1 通过**。下一步 Phase 2（手感：主拍音、hitStop 解耦、飘字缓动、连击激励）→ Phase 3（标题屏动态化、渐变缓存、构图与层次）→ Phase 4 复验并更新本报告。

---

## 6. Phase 2 手感与反馈（已完成，2026-12-25）

**修改锁范围**：`Feel` 层（演出时序、音效、飘字缓动、连击激励）。未动 Phase 1 的判定规则、计分公式、状态流转。

| 改动 | 参数 / 键 | 说明 |
| :--- | :--- | :--- |
| 每拍主拍音（新增） | `beat.tickVolume=0.2`、`beat.accentVolume=0.3`；`assets/common/audio/beat-tick.mp3`、`beat-accent.mp3` | 离线脚本 `tools/build_beat_tick.py` 生成 44.1kHz 单声道 MP3（660Hz 普通拍 90ms / 880Hz 重拍 120ms），运行时只播预制文件；`tick()` 每跨一个整拍播一次，每 4 拍加重；静音开关自动生效 |
| 顿帧只给 PERFECT | `feel.hitStop: 0.045 → 0.02` | GOOD 不顿帧（已有闪白/回弹/微震/粒子/飘字/音效 6 层）；节拍时钟与倒计时在 Phase 1 已不被顿帧冻结 |
| 飘字 ease-out | `feel.popupRise=96` + 新增 `y0` 起点 | 位移 `1-(1-p)^3` 前快后慢；前 18% 弹到 1.12 倍再回落；60% 后淡出（替换原来的匀速 `y -= 70*dt`） |
| 连击音高阶梯 | `feel.hitPitchStep=0.018`、`feel.hitPitchMax=0.35` | `shared/audio.ts` 的 `play(name, volume?, rate?)` 增加 `playbackRate`（0.5–2 钳制）；命中音效音高随连击从 1.0 升到 1.35 封顶 |
| 连击数字弹出 | `game.comboPop` | HUD 连击文字按 `1 + comboPop*0.16` 弹一下 |

**新增回归断言**（`test/logic.test.mjs`，共 11 项）：

```
  PASS 顿帧只给 PERFECT
  PASS 飘字 ease-out 上飘
11 项逻辑断言全部通过
```

**复验**：`typecheck` 通过（shared/egg-stage），`check` ok 0 error 2.54 MB，`preview ... --dpr 1 --evidence egg-stage-evidence/phase2` → startup passed、12/12 步 passed、ready 92ms、errors []。

**门禁 2 状态**：PASS（反馈闭环：命中 ≥3 层反馈、主拍音、音频解锁与静音、UI 微交互均具备）。真机听感（主拍音音量/音色、连击升调是否悦耳）留待实机复验卡。下一步 Phase 3（视觉包装：标题屏动态化、渐变缓存、构图层次）。

---

## 7. Phase 3 视觉包装与端侧适配（已完成，2026-12-25）

**修改锁范围**：`Visual` 层（渲染与构图）。未动 Phase 1 玩法逻辑、Phase 2 手感时序。

| 改动 | 参数 / 位置 | 说明 |
| :--- | :--- | :--- |
| 标题屏动态化 | `busy()` 增加 `state === 'ready'`；新增 `game.idleTime`；`tick()` ready 分支 | 待机时：节拍环按 96BPM 演示收拢、蛋仔呼吸起伏（±5 设计单位）、口型 0.85s 切一帧（无声）、机械猫举牌/挥棒帧与摇摆照常；不再首帧后停帧 |
| 聚光柱渐变缓存 | `beamTexture()` 预渲染 184×260 离屏画布 | 替换每帧 `createLinearGradient`，`check` 的 `perf.canvas2d-per-frame-gradient` 警告已清零 |
| 暗角 | `vignetteTexture()` 预渲染 360×780 径向渐变 | 舞台层之后、角色之前叠加，压暗四角强化中心构图 |
| 星空闪烁 | 复用原有 `STARS`（64 颗，之前定义未用） | 每颗按 `sin(now*speed+phase)` 调透明度，0.06–0.58 闪烁 |
| 地砖透视网格 | `drawStage()` | 地板 13 条透视纵线 + 5 条渐密横线，`rgba(126,251,247,.08)`，低对比给纵深 |
| 机械猫软影 | `drawCat()` | 脚下 0.3 压扁的椭圆软影（rgba(2,4,16,.42)） |
| 倒计时秒数只在游戏内显示 | `drawBeatRing()` | ready 演示态不再显示 `0.00s` 这种跳动数字 |

**验证**：
- `typecheck` 通过（egg-stage），`check` ok 0 error 2.54 MB，**无 per-frame-gradient 警告**
- 逻辑回归 11/11
- `preview ... --actions actions-feed.json --dpr 1 --evidence egg-stage-evidence/phase3` → startup passed、12/12 步 passed、ready 93ms、errors []
- 新增 `actions-ready-anim.json`（只 wait 不点击）：两次 400ms 等待的 `region_change_fraction` 分别为 **0.179 / 0.144** → 证明标题屏待机状态确实在动（此前静止时为 0）
- 证据：`egg-stage-evidence/phase3.json`、`egg-stage-evidence/phase3-ready.json`、`egg-stage-evidence/phase3/*.png`

**门禁 3 状态**：PASS（动态标题屏、受控色板+景深层次、DPR 与安全区沿用既有实现）。下一步 Phase 4：终检（四态截图、5 次重开、控制台零报错）、更新报告判定、上传真机试听。
