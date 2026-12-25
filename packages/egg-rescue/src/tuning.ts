// 《拯救蛋仔》全部可调参数。
// 手感、难度、节奏、色板集中在这里，业务函数里不写裸数字。
// 单位：设计坐标（720×1560），时间用秒。

export const TUNING = {
  // 场地
  stage: {
    width: 720,
    height: 1560,
  },

  // 一局
  round: {
    duration: 10, // 秒
    firstSpawnDelay: 0.2,
  },

  // 气球
  balloon: {
    radius: 42,
    radiusJitter: [0.88, 1.14],
    max: 14,
    swayMin: 26,
    swayMax: 60,
    swaySpeed: 2.2,
    bobAmplitude: 4,
    pulseAmplitude: 0.03,
    glowScale: { normal: 1.9, special: 2.5 },
  },

  // 蛋仔
  egg: {
    radius: 34,
    drawHeight: 260,
    hangGap: 14,
    gravity: 1500,
    maxFallSpeed: 900,
    initialFallSpeed: 170, // 掉得快一点，减少同屏堆叠
    horizontalJitter: 70,
    max: 24,
    // 外发光：提升蛋仔在画面里的视觉权重（官方素材二创的一部分）
    glowColor: 'rgba(255,209,102,.30)',
    glowBlur: 18,
  },

  // 箭与弓
  arrow: {
    speed: 2400,
    life: 1.4,
    max: 24,
    minDistance: 70,
    trailCount: 3,
    trailGap: 26,
  },

  bow: {
    width: 192,
    height: 192,
    recoilOffset: 12,
    insetX: 74,
    insetY: 92,
  },

  // 打击感
  feel: {
    hitStop: 0.055,
    shakeDecay: 4,
    shakePower: 11,
    flashDecay: 3,
    recoilDecay: 7,
    muzzleDecay: 9,
    comboPopDecay: 1.6,
    comboPopScale: 0.25,
    hitStopFlash: 0.32,
    goldenFlash: 0.5,
  },

  // 连击
  combo: {
    bonusEvery: 5,
    showFrom: 2,
  },

  // 特效
  effects: {
    max: 90,
    burstNormal: 11,
    burstGolden: 16,
    burstPowerNormal: 210,
    burstPowerGolden: 300,
    ringLife: 0.32,
    ringGrow: 420,
    popupLife: 0.75,
    popupRise: 70,
    landingDust: 5,
    landingPower: 90,
  },

  // 难度三档：新手甜头期 → 稳态变化期 → 冲刺高压期
  // 每档给 [进度, 下落速度, 生成间隔, 特殊气球占比]
  difficulty: [
    { at: 0, speed: 175, spawn: 0.62, special: 0.06 },
    { at: 0.3, speed: 222, spawn: 0.54, special: 0.084 },
    { at: 0.7, speed: 284, spawn: 0.42, special: 0.116 },
    { at: 1, speed: 330, spawn: 0.34, special: 0.14 },
  ],
  difficultySpeedJitter: 40,

  // 色板
  palette: {
    skyBands: ['#0b1430', '#111d42', '#182756', '#20326a', '#2a3f7d', '#354d8f'],
    ground: { base: '#1f4a37', mid: '#2c6a4d', edge: '#3f8f68', blade: 'rgba(90,190,140,.35)' },
    text: { primary: '#ffffff', dim: 'rgba(255,255,255,.75)', faint: 'rgba(255,255,255,.55)' },
    accent: { gold: '#ffd166', cyan: '#7efbf7', danger: '#ff6b6b', time: '#5ad2ff', timeLow: '#ff5c8a' },
    hud: 'rgba(8,14,34,.42)',
    button: { base: '#fe2c55', press: '#ff4d6d' },
    codex: { lockedFill: 'rgba(255,255,255,.12)', lockedStroke: 'rgba(255,255,255,.30)' },
  },
};

/** 按进度取难度参数：在相邻两档之间线性插值。 */
export function difficultyAt(progress) {
  const table = TUNING.difficulty;
  const p = Math.max(0, Math.min(1, progress));
  for (let i = 0; i < table.length - 1; i++) {
    const a = table[i];
    const b = table[i + 1];
    if (p <= b.at) {
      const span = b.at - a.at || 1;
      const k = (p - a.at) / span;
      return {
        speed: a.speed + (b.speed - a.speed) * k,
        spawn: a.spawn + (b.spawn - a.spawn) * k,
        special: a.special + (b.special - a.special) * k,
      };
    }
  }
  const last = table[table.length - 1];
  return { speed: last.speed, spawn: last.spawn, special: last.special };
}