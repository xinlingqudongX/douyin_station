# 默认定量手感参数（Quantitative Feel Defaults）

无特殊美术/品类要求时，Phase 2 & 3 直接以下表作为 `TUNING` 初始锚点，按项目品类等比缩放。
**禁止把“手感爽快/画面高级/动画丝滑”当目标或完成标准**——一切落到数值。

## 参数表

| 参数类别 | 默认参考范围 | 用途说明 |
| :--- | :--- | :--- |
| **时间步长钳制 `maxDt`** | `0.05s`（50ms） | 防切标签页后物体瞬间飞出界 |
| **命中顿帧 `hitstopMs`** | `25–50ms`（连续高频射击取 `0–20ms` 或仅重击触发） | 制造“打击入肉”停顿感，不拖慢快节奏 |
| **微震屏 `shakeAmp / Duration`** | `3–7px` / `100–160ms`（指数衰减） | 配合强命中或受伤反馈 |
| **弹出/销毁过渡 `transitionMs`** | `120–180ms`（`ease-out-back` / `ease-out-cubic`） | 消除硬切瞬移感 |
| **命中粒子数 `particleCount`** | `8–16` 颗（带初速散射、微重力、缩放与透明度衰减） | 强化爆破/击中视觉厚度 |
| **连击音高阶梯 `pitchStep`** | 每次连击 `+4% ~ +7%`（上限约 `1.6x`–`1.8x`） | 制造渐强多巴胺正反馈 |
| **Canvas DPR 上限 `maxDpr`** | `2` | 兼顾 Retina/手机清晰度与低端机帧率 |
| **判定宽容度 `hitForgiveness`** | 玩家有利目标半径 `+8% ~ +15%`；危险障碍物略收紧 `-5% ~ -10%` | 降低挫败感，提升“玩起来很准”的体感 |

## 建议的 TUNING 键名分组

把参数集中外置时，按用途分组，便于定向调优时只动一组：

```text
TUNING = {
  time:      { maxDt, hitstopMs, transitionMs, shakeDuration },
  physics:   { gravity, friction, maxSpeed, subStepCount },
  hit:       { hitForgivenessPlayer, hitForgivenessHazard, particleCount },
  shake:     { amp, duration, decay },
  color:     { bg, mid, subject, accent },      // 4 色受控色板 Hex
  combo:     { pitchStep, pitchMax, haloLevel },
  ui:        { buttonPressScale, hudPopMs, tabularNums },
  difficulty:{ stageThresholds: [t1, t2], spawnRateCurve }
}
```

## 使用约束

1. **快慢分离**：这些数值必须集中外置，严禁散落硬编码在业务函数里。
2. **Phase 2 锁**：调参只动 `Feel` 相关键，不得改玩法规则、碰撞逻辑与状态流转。
3. **Phase 3 锁**：调参只动 `Visual` 相关键，不得改玩法逻辑与已定型的手感时序（前摇/顿帧/缓动时长）。
4. **定向调优时**：给用户 **2–3 个可直接试改的旋钮**（例如“把 `hitstopMs` 从 25 提到 50”“`shakeAmp` 从 3 提到 6”），而不是笼统说“优化手感”。