// 《蛋仔主唱》全部可调参数。
// 玩法是「按节拍频率点击」：屏幕中央的节拍环按固定 BPM 收缩，
// 玩家在环与判定圈重合的瞬间点一下。不是打地鼠，没有移动靶子。

export const TUNING = {
  stage: {
    width: 720,
    height: 1560,
  },

  // 一局
  round: {
    duration: 45,
  },

  // 节拍
  beat: {
    bpm: 100, // 每分钟节拍数，100 BPM = 每 0.6 秒一拍
    // 判定容差（秒）：点击时刻与最近节拍时刻的差
    perfectWindow: 0.075,
    goodWindow: 0.15,
    // 超过这么多算空击（不扣分，只断连击）
    missWindow: 0.3,
    // 判定圈半径（设计坐标）
    judgeRadius: 150,
    // 脉冲圈起始半径
    spawnRadius: 380,
    // 判定圈线宽
    judgeLineWidth: 6,
  },

  // 难度三档：[进度, BPM, 每拍需要的点击数, 干扰拍占比]
  difficulty: [
    { at: 0, bpm: 96, taps: 1, offbeat: 0 },
    { at: 0.3, bpm: 112, taps: 1, offbeat: 0.12 },
    { at: 0.7, bpm: 128, taps: 2, offbeat: 0.18 },
    { at: 1, bpm: 140, taps: 2, offbeat: 0.24 },
  ],

  // 血量：漏拍只断连击不扣血（否则玩家不点也会死，节奏游戏不该这样），
  // 只有「点错了」（空击）才扣血
  health: {
    max: 100,
    missDamage: 8,
    hitHeal: 2.5,
    perfectHeal: 5,
    maxMiss: 16,
  },

  // 计分
  score: {
    hit: 12,
    perfect: 26,
    comboBonus: 3,
    comboMilestone: 8,
  },

  // 演出
  feel: {
    hitStop: 0.045,
    shakePower: 9,
    shakeDecay: 5,
    flashDecay: 4.5,
    eggBounce: 0.2,
    eggBounceDecay: 6,
    ringLife: 0.3,
    ringGrow: 520,
    popupLife: 0.7,
    judgeFlashLife: 0.22,
  },

  effects: {
    max: 120,
    hitParticles: 10,
    perfectParticles: 18,
    particlePower: 280,
  },

  // 蛋仔
  egg: {
    drawHeight: 360,
    mouthFrames: ['a', 'b', 'c'],
    // 口型切换间隔（秒）。原来 0.34s 太密，听起来吵
    mouthInterval: 0.85,
    // 唱歌语音音量
    singVolume: 0.55,
  },

  // 机械猫
  cat: {
    drawHeight: 300,
    signLife: 1.8,
    idleY: 0.62,
    // 猫在场地里的水平位置比例（0 = 左边缘，1 = 右边缘）
    xRatio: 0.16,
  },

  // 歌词
  lyrics: {
    // 每行歌词的音节数，按节拍逐字亮起
    lines: ['蛋仔岛上的派对', '气球飞上了天', '点一下救他们回来', '喵喵喵 唱起来'],
    // 每个音节持续几拍
    beatsPerSyllable: 1,
  },

  // 色板
  palette: {
    skyBands: ['#0a0f2a', '#0f1640', '#141d52', '#1a2666', '#213078', '#2a3c8c'],
    stage: { floor: '#0c0820', edge: 'rgba(126,251,247,.55)' },
    judge: { ring: '#7efbf7', ringDim: 'rgba(126,251,247,.35)', pulse: '#ffd166', perfect: '#ffffff' },
    note: { normal: '#7efbf7', golden: '#ffd166', danger: '#ff6b6b' },
    text: { primary: '#ffffff', dim: 'rgba(255,255,255,.78)', faint: 'rgba(255,255,255,.55)' },
    lyric: { idle: 'rgba(255,255,255,.35)', active: '#ffd166', done: 'rgba(126,251,247,.85)' },
    cat: { sign: '#fef3c7', signText: '#3b2a12' },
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
        bpm: a.bpm + (b.bpm - a.bpm) * k,
        taps: Math.round(a.taps + (b.taps - a.taps) * k),
        offbeat: a.offbeat + (b.offbeat - a.offbeat) * k,
      };
    }
  }
  const last = table[table.length - 1];
  return { bpm: last.bpm, taps: last.taps, offbeat: last.offbeat };
}