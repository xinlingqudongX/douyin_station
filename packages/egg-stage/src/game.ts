// 《蛋仔主唱》共享规则、数值和画法。
// 玩法是「按节拍频率点击」：屏幕中央的节拍环按 BPM 从外向内收缩，
// 玩家在环与判定圈重合的瞬间点一下。没有移动靶子，考的是卡点。
// 蛋仔在舞台中央主唱，机械猫在侧面打拍子，失误时举牌吐槽。
// 规则和这一局的进度都放这里，Feed、详情页两个场景共用；模块只执行一次，
// 所以 Feed 玩到一半进详情页能接着这一局。这里不接输入。
import { play, stopAll, setMuted, isMuted } from './audio';
import { TUNING, difficultyAt } from './tuning';

const { stage, round, beat, health, score, feel, effects, egg, cat, lyrics, palette } = TUNING;

export const W = stage.width;
export const H = stage.height;
export const ROUND = round.duration;

const MOUTH_FRAMES = egg.mouthFrames;
const CAT_SIGNS = ['粘土！', '完了完了', '重唱！', '今天不行啊', '猫都听不下去了'];

// 背景星空：模块加载时一次性生成，避免每帧随机抖动
const STARS = [];
for (let i = 0; i < 64; i++) {
  STARS.push({
    x: Math.random() * W,
    y: Math.random() * H * 0.6,
    r: 1 + Math.random() * 2.2,
    phase: Math.random() * Math.PI * 2,
    speed: 0.6 + Math.random() * 1.5,
  });
}

// ---------------- 精灵图加载 ----------------

const imageCache = {};

function image(src) {
  let img = imageCache[src];
  if (!img) {
    img = new Image();
    img.src = src;
    imageCache[src] = img;
  }
  return img;
}

function ready(img) {
  return img.complete && img.naturalWidth > 0;
}

/** 预加载全部精灵，首屏之前就绪 */
export function preloadSprites() {
  MOUTH_FRAMES.forEach((f) => image('assets/egg-sing-' + f + '.png'));
  image('assets/cat-idle.png');
  image('assets/cat-beat.png');
  image('assets/cat-sign.png');
}

function drawSprite(ctx, src, x, y, w, h, alpha = 1) {
  const img = image(src);
  if (!ready(img)) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
  ctx.restore();
}

// ---------------- 游戏状态 ----------------

export const game = {
  state: 'ready',
  effects: [],
  // 计分
  points: 0,
  combo: 0,
  maxCombo: 0,
  hits: 0,
  perfects: 0,
  misses: 0,
  emptyTaps: 0,
  // 血量
  hp: health.max,
  // 计时与节拍
  left: ROUND,
  progress: 0,
  time: 0, // 本局累计时间（秒）
  idleTime: 0, // ready 态待机动画时钟（秒）
  beatIndex: 0, // 歌词推进用：已经过的整拍数
  beatPos: 0, // 节拍时钟（单位：拍，可小数）；相位和判定都由它推导
  judgedBeat: -1, // 最近一次命中或错拍结算的拍号
  checkedBeat: -1, // 最近一次完成漏拍结算的拍号
  // 演出
  shake: 0,
  flash: 0,
  hitStop: 0,
  eggBounce: 0,
  mouthFrame: 0,
  mouthTimer: 0,
  judgeFlash: 0,
  judgeFlashKind: 'hit',
  comboPop: 0,
  ringPulse: 0,
  // 猫举牌
  catSign: '',
  catSignLeft: 0,
  catSignIndex: 0,
  // 歌词
  lyricIndex: 0, // 当前 lyric 行
  syllableIndex: 0, // 当前音节
  // 结算
  newBest: false,
  newUnlocks: [],
};

// 两个场景共用的场地矩形（设计坐标），由 main.js 的安全区布局给出
let bounds = { left: 56, top: 196, right: W * 0.8, bottom: H * 0.75 };

export function setBounds(b) {
  if (b && b.right - b.left > 100 && b.bottom - b.top > 200) bounds = b;
}

export function getBounds() {
  return bounds;
}

/** 判定圈中心（设计坐标） */
export function judgeCenter() {
  return {
    x: (bounds.left + bounds.right) / 2,
    y: bounds.top + (bounds.bottom - bounds.top) * 0.5,
  };
}

/** 当前 BPM 与节拍周期（秒） */
export function currentBeat() {
  const d = difficultyAt(game.progress);
  return { bpm: d.bpm, period: 60 / d.bpm };
}

/**
 * 节拍相位 0→1：0 是上一拍刚落，1 是下一拍要到。
 * 相位直接来自 beatPos 累加器（每帧 +dt/period），BPM 连续插值时也不会跳相位。
 */
export function beatPhase() {
  return game.beatPos % 1;
}

/** 距离最近一拍的时间差（秒，带符号：负 = 早了，正 = 晚了） */
export function beatDelta() {
  const { period } = currentBeat();
  return (game.beatPos - Math.round(game.beatPos)) * period;
}

// ---------------- 规则 ----------------

export function start() {
  game.state = 'play';
  game.points = 0;
  game.combo = 0;
  game.maxCombo = 0;
  game.hits = 0;
  game.perfects = 0;
  game.misses = 0;
  game.emptyTaps = 0;
  game.hp = health.max;
  game.left = ROUND;
  game.progress = 0;
  game.time = 0;
  game.idleTime = 0;
  game.beatIndex = 0;
  game.beatPos = 0;
  game.judgedBeat = -1;
  game.checkedBeat = -1;
  game.effects.length = 0;
  game.shake = 0;
  game.flash = 0;
  game.hitStop = 0;
  game.eggBounce = 0;
  game.mouthFrame = 0;
  game.mouthTimer = 0;
  game.judgeFlash = 0;
  game.comboPop = 0;
  game.ringPulse = 0;
  game.catSign = '';
  game.catSignLeft = 0;
  game.catSignIndex = 0;
  game.lyricIndex = 0;
  game.syllableIndex = 0;
  game.newBest = false;
  game.newUnlocks.length = 0;
  play('open', 0.7);
}

function endRound(profile) {
  game.state = 'over';
  game.newBest = game.points > (profile ? profile.best : 0);
  if (profile) profile.record(game.points);
  play('over', 0.75);
}

function addPopup(x, y, text, color, size) {
  // y0 是飘字起点，tick 里按 ease-out 曲线从 y0 上飘，不再匀速平移
  game.effects.push({ kind: 'text', x, y, y0: y, vx: 0, vy: 0, r: 0, color, text, t: 0, life: feel.popupLife, size });
}

function burst(x, y, color, count, power) {
  for (let k = 0; k < count; k++) {
    const a = (Math.PI * 2 * k) / count + Math.random() * 0.6;
    const sp = power * (0.6 + Math.random() * 0.8);
    game.effects.push({
      kind: 'bit', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
      r: 4 + Math.random() * 6, color, text: '', t: 0, life: 0.4 + Math.random() * 0.25, size: 0,
    });
  }
  game.effects.push({ kind: 'ring', x, y, vx: 0, vy: 0, r: 8, color, text: '', t: 0, life: feel.ringLife, size: 0 });
  if (game.effects.length > effects.max) game.effects.splice(0, game.effects.length - effects.max);
}

function catShout() {
  game.catSign = CAT_SIGNS[Math.min(game.catSignIndex, CAT_SIGNS.length - 1)];
  game.catSignIndex += 1;
  game.catSignLeft = cat.signLife;
}

/**
 * 玩家点了一下屏幕。
 * 判定：点击时刻与最近一拍的差值。
 *   |delta| <= perfectWindow → PERFECT
 *   |delta| <= goodWindow    → GOOD
 *   |delta| <= missWindow    → 空击（断连击，不扣分）
 *   更远                     → 完全空击（什么都不做）
 */
export function tap(profile) {
  if (game.state !== 'play' || game.hitStop > 0) return false;
  const { period } = currentBeat();
  const beatNo = Math.round(game.beatPos);
  const delta = (game.beatPos - beatNo) * period;
  const abs = Math.abs(delta);
  const jc = judgeCenter();

  // 这一拍已经判过了（命中 / 错拍 / 已结算漏拍）：不再计分也不重复计数。
  // 同一个判定窗里连点只算一次，防止连点刷分。
  if (beatNo <= game.checkedBeat || beatNo === game.judgedBeat) {
    game.judgeFlash = 0.12;
    game.judgeFlashKind = 'empty';
    return false;
  }

  if (abs > beat.missWindow) {
    // 完全不在拍上：只给一点视觉反馈，不扣分也不计数（外层翻页误触不能扣分）
    game.judgeFlash = 0.1;
    game.judgeFlashKind = 'empty';
    return false;
  }

  const perfect = abs <= beat.perfectWindow;
  const good = abs <= beat.goodWindow;

  if (!good) {
    // 在拍附近但偏得远：断连击 + 扣血 + 计数
    // 这一拍也随之结算，之后不再按漏拍重复扣
    game.judgedBeat = beatNo;
    game.combo = 0;
    game.emptyTaps += 1;
    game.hp = Math.max(0, game.hp - health.missDamage);
    game.judgeFlash = 1;
    game.judgeFlashKind = 'miss';
    game.shake = 0.7;
    addPopup(jc.x, jc.y - beat.judgeRadius - 40, delta < 0 ? '早了' : '晚了', palette.note.danger, 32);
    play('miss', 0.6);
    if (game.emptyTaps % 3 === 0) catShout();
    if (game.hp <= 0 || game.emptyTaps >= health.maxMiss) {
      play('fail', 0.8);
      endRound(profile);
    }
    return false;
  }

  game.judgedBeat = beatNo;
  game.hits += 1;
  if (perfect) game.perfects += 1;
  game.combo += 1;
  if (game.combo > game.maxCombo) game.maxCombo = game.combo;
  game.comboPop = 1;
  game.ringPulse = 1;

  const gain = (perfect ? score.perfect : score.hit) + Math.min(game.combo, 40) * score.comboBonus;
  game.points += gain;
  game.hp = Math.min(health.max, game.hp + (perfect ? health.perfectHeal : health.hitHeal));
  game.eggBounce = 1;
  game.judgeFlash = 1;
  game.judgeFlashKind = perfect ? 'perfect' : 'hit';
  game.shake = perfect ? 1.1 : 0.7;
  game.flash = perfect ? 0.34 : 0.2;
  // 顿帧只给 PERFECT；GOOD 仍有闪白/回弹/微震/粒子/飘字/音效 5 层反馈
  game.hitStop = perfect ? feel.hitStop : 0;

  const color = perfect ? palette.judge.perfect : palette.judge.pulse;
  burst(jc.x, jc.y, color, perfect ? effects.perfectParticles : effects.hitParticles, effects.particlePower);
  addPopup(jc.x, jc.y - beat.judgeRadius - 56, perfect ? 'PERFECT' : 'GOOD', color, perfect ? 46 : 38);
  if (game.combo >= 2 && game.combo % score.comboMilestone === 0) {
    addPopup(jc.x, jc.y - beat.judgeRadius - 140, '连击 x' + game.combo, palette.note.normal, 42);
    play('combo', 0.8);
  }
  // 连击越高，命中音效音高越高（playbackRate 1 → 1.35，封顶）
  const pitch = 1 + Math.min(feel.hitPitchMax, Math.max(0, game.combo - 1) * feel.hitPitchStep);
  play(perfect ? 'perfect' : 'hit', perfect ? 0.85 : 0.7, pitch);
  return true;
}

export function tick(dt, profile) {
  // ready 态待机动画：节拍环演示收拢 + 口型慢速切换（不出声）
  if (game.state === 'ready') {
    game.idleTime += dt;
    const { period } = currentBeat();
    game.beatPos = (game.beatPos + dt / period) % 1;
    game.mouthTimer += dt;
    if (game.mouthTimer >= egg.mouthInterval) {
      game.mouthTimer = 0;
      game.mouthFrame = (game.mouthFrame + 1) % MOUTH_FRAMES.length;
    }
  }

  // 节拍时钟与倒计时不受顿帧影响：顿帧只冻演出，不冻节拍
  if (game.state === 'play') {
    game.time += dt;
    game.left -= dt;
    game.progress = 1 - Math.max(0, game.left) / ROUND;

    const { period } = currentBeat();
    game.beatPos += dt / period;

    // 漏拍结算：一拍过了「晚判窗口」还没被点过，才算漏拍。
    // judgedBeat 记的是被点过的拍号，所以提前点击的连击不会被跨拍清零。
    const lateBeats = beat.goodWindow / period;
    const due = Math.floor(game.beatPos - lateBeats);
    while (game.checkedBeat < due) {
      game.checkedBeat += 1;
      if (game.checkedBeat !== game.judgedBeat) {
        game.combo = 0;
        game.misses += 1;
        if (game.misses % 4 === 0) catShout();
      }
    }

    // 每跨过一个整拍：打主拍音（每 4 拍一个重拍）+ 歌词往前走一个音节
    const idx = Math.floor(game.beatPos);
    if (idx > game.beatIndex) {
      const stepped = idx - game.beatIndex;
      for (let s = 0; s < stepped; s++) {
        const beatNo = game.beatIndex + s + 1;
        const accented = beatNo % 4 === 0;
        play(accented ? 'beat-accent' : 'beat-tick', accented ? beat.accentVolume : beat.tickVolume);
        game.syllableIndex += 1;
        const line = lyrics.lines[game.lyricIndex];
        if (game.syllableIndex >= line.length) {
          game.syllableIndex = 0;
          game.lyricIndex = (game.lyricIndex + 1) % lyrics.lines.length;
        }
      }
      game.beatIndex = idx;
    }
  }

  if (game.hitStop > 0) {
    game.hitStop = Math.max(0, game.hitStop - dt);
    game.flash = Math.max(0, game.flash - dt * feel.flashDecay);
    return;
  }

  game.shake = Math.max(0, game.shake - dt * feel.shakeDecay);
  game.flash = Math.max(0, game.flash - dt * feel.flashDecay);
  game.eggBounce = Math.max(0, game.eggBounce - dt * feel.eggBounceDecay);
  game.judgeFlash = Math.max(0, game.judgeFlash - dt * 4.5);
  game.comboPop = Math.max(0, game.comboPop - dt * 1.6);
  game.ringPulse = Math.max(0, game.ringPulse - dt * 3);
  if (game.catSignLeft > 0) {
    game.catSignLeft -= dt;
    if (game.catSignLeft <= 0) game.catSign = '';
  }

  // 口型：按固定间隔切换，切换时播一条蛋仔语音当歌声
  if (game.state === 'play') {
    game.mouthTimer += dt;
    if (game.mouthTimer >= egg.mouthInterval) {
      game.mouthTimer = 0;
      game.mouthFrame = (game.mouthFrame + 1) % MOUTH_FRAMES.length;
      play('sing-' + MOUTH_FRAMES[game.mouthFrame], egg.singVolume);
    }
  }

  // 特效
  for (let i = game.effects.length - 1; i >= 0; i--) {
    const ef = game.effects[i];
    ef.t += dt;
    if (ef.kind === 'bit') {
      ef.vy += 900 * dt;
      ef.x += ef.vx * dt;
      ef.y += ef.vy * dt;
    } else if (ef.kind === 'ring') {
      ef.r += feel.ringGrow * dt;
    } else {
      // 飘字：ease-out 上飘（1 - (1-p)^3），前快后慢停住
      const p = Math.min(1, ef.t / ef.life);
      const ease = 1 - Math.pow(1 - p, 3);
      ef.y = ef.y0 - feel.popupRise * ease;
    }
    if (ef.t >= ef.life) game.effects.splice(i, 1);
  }

  if (game.state !== 'play') return;

  if (game.left <= 0) {
    game.left = 0;
    endRound(profile);
  }
}

/** 还有动画在跑吗？没有就停掉帧循环，等下一次输入再画。 */
export function busy() {
  return (
    game.state === 'ready' ||
    game.state === 'play' ||
    game.effects.length > 0 ||
    game.shake > 0 ||
    game.eggBounce > 0 ||
    game.judgeFlash > 0 ||
    game.comboPop > 0 ||
    game.catSignLeft > 0
  );
}

// ---------------- 布局和命中 ----------------

export function buttonRect() {
  const w = Math.min(400, (bounds.right - bounds.left) * 0.8);
  const h = 112;
  return { x: (bounds.left + bounds.right) / 2 - w / 2, y: bounds.bottom - h - 36, w, h };
}

export function inside(p, r) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

export function muteRect() {
  const size = 88;
  return { x: bounds.right - size - 8, y: bounds.top + 10, w: size, h: size };
}

// ---------------- 画法 ----------------

export function text(ctx, font, str, x, y, size, color) {
  ctx.fillStyle = color;
  ctx.font = size + 'px ' + font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function drawButton(ctx, font, label, r, pressed) {
  const scale = pressed ? 0.96 : 1;
  const dy = pressed ? 4 : 0;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2 + dy;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = pressed ? '#ff4d6d' : '#fe2c55';
  roundRect(ctx, -r.w / 2, -r.h / 2, r.w, r.h, r.h / 2);
  ctx.fill();
  ctx.restore();
  text(ctx, font, label, cx, cy, 46, palette.text.primary);
}

export function drawBackground(ctx, canvas) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const w = canvas.width;
  const h = canvas.height;
  const bands = palette.skyBands;
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, Math.floor((h * i) / bands.length), w, Math.floor(h / bands.length) + 1);
  }
}

// 聚光柱预渲染纹理：只建一次渐变，之后每帧 drawImage，避免每帧 createLinearGradient
let beamCache: HTMLCanvasElement | null = null;
function beamTexture(): HTMLCanvasElement | null {
  if (beamCache) return beamCache;
  const bw = 184;
  const bh = 260;
  const c = document.createElement('canvas');
  c.width = bw;
  c.height = bh;
  const g = c.getContext('2d');
  if (g) {
    g.beginPath();
    g.moveTo(bw / 2 - 16, 0);
    g.lineTo(bw / 2 + 16, 0);
    g.lineTo(bw, bh);
    g.lineTo(0, bh);
    g.closePath();
    const grad = g.createLinearGradient(0, 0, 0, bh);
    grad.addColorStop(0, 'rgba(126,251,247,0)');
    grad.addColorStop(1, 'rgba(126,251,247,.09)');
    g.fillStyle = grad;
    g.fill();
  }
  beamCache = c;
  return c;
}

// 暗角预渲染：一次性径向渐变，低分辨率拉伸
let vignetteCache: HTMLCanvasElement | null = null;
function vignetteTexture(): HTMLCanvasElement | null {
  if (vignetteCache) return vignetteCache;
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 780;
  const g = c.getContext('2d');
  if (g) {
    const rgba = 'rgba(3,5,22,';
    const grd = g.createRadialGradient(180, 330, 100, 180, 390, 540);
    grd.addColorStop(0, rgba + '0)');
    grd.addColorStop(0.65, rgba + '0.10)');
    grd.addColorStop(1, rgba + '0.42)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 360, 780);
  }
  vignetteCache = c;
  return c;
}

/** 舞台：星空、地板、灯球、聚光柱、频谱 */
function drawStage(ctx) {
  const b = bounds;
  const now = performance.now() / 1000;
  const jc = judgeCenter();

  // 星空（低亮度闪烁，营造景深）
  for (let i = 0; i < STARS.length; i++) {
    const s = STARS[i];
    ctx.globalAlpha = Math.max(0.06, 0.28 + 0.3 * Math.sin(now * s.speed + s.phase));
    ctx.fillStyle = '#cfe9ff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 聚光柱（缓存纹理，按高度拉伸）
  const beam = beamTexture();
  if (beam) {
    for (let i = 0; i < 3; i++) {
      const cx = b.left + (b.right - b.left) * (0.28 + i * 0.22);
      ctx.drawImage(beam, cx - 92, b.top, 184, Math.max(1, jc.y + 120 - b.top));
    }
  }

  // 灯球
  const spin = now * (0.5 + game.combo * 0.06);
  const bx = (b.left + b.right) / 2;
  const by = b.top + 92;
  ctx.strokeStyle = 'rgba(255,255,255,.16)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(bx, by, 44, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = spin + (Math.PI * 2 * i) / 8;
    ctx.fillStyle = i % 2 ? 'rgba(255,209,102,.7)' : 'rgba(126,251,247,.7)';
    ctx.beginPath();
    ctx.arc(bx + Math.cos(a) * 44, by + Math.sin(a) * 44, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // 地板
  ctx.fillStyle = palette.stage.floor;
  ctx.fillRect(0, jc.y + 150, W, H - jc.y - 150);
  // 地砖透视网格（低对比，给舞台纵深）
  const floorTop = jc.y + 150;
  ctx.strokeStyle = 'rgba(126,251,247,.08)';
  ctx.lineWidth = 2;
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(jc.x + i * 18, floorTop);
    ctx.lineTo(jc.x + i * 150, H);
    ctx.stroke();
  }
  for (let j = 0; j < 5; j++) {
    const t = (j + 1) / 5;
    const y = floorTop + (H - floorTop) * t * t;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.fillStyle = palette.stage.edge;
  ctx.fillRect(0, jc.y + 146, W, 5);

  // 频谱
  const bars = 28;
  for (let i = 0; i < bars; i++) {
    const hgt = 8 + Math.abs(Math.sin(now * 3 + i * 0.7)) * (24 + game.combo * 2);
    const x = b.left + ((b.right - b.left) * i) / bars;
    ctx.fillStyle = i % 2 ? 'rgba(126,251,247,.26)' : 'rgba(255,209,102,.24)';
    ctx.fillRect(x, jc.y + 150 - hgt, (b.right - b.left) / bars - 4, hgt);
  }

  // 暗角压边（在舞台层之后、角色之前）
  const vig = vignetteTexture();
  if (vig) ctx.drawImage(vig, 0, 0, W, H);
}

/** 节拍环：外圈收缩到判定圈，重合时点击 */
function drawBeatRing(ctx) {
  const jc = judgeCenter();
  const phase = beatPhase();
  const pulseR = beat.spawnRadius - (beat.spawnRadius - beat.judgeRadius) * phase;

  // 判定圈
  ctx.strokeStyle = palette.judge.ringDim;
  ctx.lineWidth = beat.judgeLineWidth;
  ctx.beginPath();
  ctx.arc(jc.x, jc.y, beat.judgeRadius, 0, Math.PI * 2);
  ctx.stroke();

  // 收缩中的脉冲圈
  const alpha = 0.35 + phase * 0.55;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = game.ringPulse > 0 ? palette.judge.perfect : palette.judge.pulse;
  ctx.lineWidth = 5 + game.ringPulse * 8;
  ctx.beginPath();
  ctx.arc(jc.x, jc.y, pulseR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 命中闪光
  if (game.judgeFlash > 0) {
    ctx.globalAlpha = game.judgeFlash * 0.35;
    ctx.fillStyle = game.judgeFlashKind === 'perfect' ? palette.judge.perfect : palette.judge.ring;
    ctx.beginPath();
    ctx.arc(jc.x, jc.y, beat.judgeRadius * (1 + (1 - game.judgeFlash) * 0.25), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // 中心提示：距离下一拍还有多久（仅 playing 显示，ready 演示时不显示秒数）
  if (game.state === 'play') {
    const { period } = currentBeat();
    const remain = (1 - phase) * period;
    text(ctx, 'sans-serif', remain.toFixed(2) + 's', jc.x, jc.y + beat.judgeRadius + 46, 30, palette.text.faint);
  }
}

/** 歌词：当前行逐字亮起 */
function drawLyrics(ctx, font) {
  const b = bounds;
  const line = lyrics.lines[game.lyricIndex];
  const y = b.top + 190;
  const size = 40;
  const total = line.length;
  const startX = (b.left + b.right) / 2 - ((total - 1) * size * 1.05) / 2;
  for (let i = 0; i < total; i++) {
    const active = i === game.syllableIndex;
    const done = i < game.syllableIndex;
    const color = active ? palette.lyric.active : done ? palette.lyric.done : palette.lyric.idle;
    const scale = active ? 1.18 : 1;
    ctx.save();
    ctx.translate(startX + i * size * 1.05, y);
    ctx.scale(scale, scale);
    text(ctx, font, line[i], 0, 0, size, color);
    ctx.restore();
  }
  // 下一行预览
  const next = lyrics.lines[(game.lyricIndex + 1) % lyrics.lines.length];
  text(ctx, font, next, (b.left + b.right) / 2, y + 62, 26, 'rgba(255,255,255,.28)');
}

/** 舞台中央的蛋仔主唱 */
function drawSinger(ctx) {
  const jc = judgeCenter();
  const frame = MOUTH_FRAMES[game.mouthFrame];
  const bounce = 1 + game.eggBounce * feel.eggBounce * 0.5;
  const h = egg.drawHeight * bounce;
  const w = h * 0.92;
  const cx = jc.x;
  // ready 待机时蛋仔轻轻呼吸起伏，让标题屏不死板
  const bob = game.state === 'ready' ? Math.sin(game.idleTime * 2.6) * 5 : 0;
  const cy = jc.y + beat.judgeRadius + 60 + h / 2 + bob;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.32);
  ctx.fillStyle = 'rgba(126,251,247,.16)';
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.44, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawSprite(ctx, 'assets/egg-sing-' + frame + '.png', cx, cy, w, h);

  // 麦克风
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,.5)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(cx + w * 0.22, cy + h * 0.02);
  ctx.lineTo(cx + w * 0.3, cy - h * 0.16);
  ctx.stroke();
  ctx.fillStyle = '#2a2a3a';
  ctx.beginPath();
  ctx.arc(cx + w * 0.31, cy - h * 0.19, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 侧面打拍子的机械猫；失误时举牌 */
function drawCat(ctx, font) {
  const b = bounds;
  const jc = judgeCenter();
  const h = cat.drawHeight;
  const w = h * 0.98;
  const cx = b.left + (b.right - b.left) * cat.xRatio;
  const cy = b.top + (jc.y - b.top) * cat.idleY + 120;

  const sway = Math.sin(performance.now() / 260) * 0.04;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(sway);
  // 脚下软影，让机械猫有落地的体积感
  ctx.save();
  ctx.translate(0, h * 0.43);
  ctx.scale(1, 0.3);
  ctx.fillStyle = 'rgba(2,4,16,.42)';
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.33, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // 打拍子时用挥棒的帧，平时用待机帧
  const beat = Math.sin(performance.now() / 420) > 0;
  drawSprite(ctx, beat ? 'assets/cat-beat.png' : 'assets/cat-idle.png', 0, 0, w, h);
  ctx.restore();

  if (game.catSign) {
    const alpha = Math.min(1, game.catSignLeft / 0.3);
    const bw = 200;
    const bh = 88;
    const bx = cx + w * 0.42;
    const by = cy - h * 0.36;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = palette.cat.sign;
    roundRect(ctx, bx - bw / 2, by - bh / 2, bw, bh, 12);
    ctx.fill();
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(bx - 5, by + bh / 2, 10, 46);
    text(ctx, font, game.catSign, bx, by, 30, palette.cat.signText);
    ctx.restore();
  }
}

function drawEffects(ctx, font) {
  for (let i = 0; i < game.effects.length; i++) {
    const ef = game.effects[i];
    const p = Math.min(1, ef.t / ef.life);
    const alpha = Math.max(0, 1 - p);
    if (ef.kind === 'bit') {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = ef.color;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, ef.r * (0.35 + alpha * 0.65), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (ef.kind === 'ring') {
      ctx.globalAlpha = alpha * 0.8;
      ctx.strokeStyle = ef.color;
      ctx.lineWidth = 6 * alpha + 1;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, ef.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      // 飘字：前 18% 弹出放大到 1.12，之后回落到 1；60% 后开始淡出
      const textAlpha = p < 0.6 ? 1 : Math.max(0, 1 - (p - 0.6) / 0.4);
      const grow = p < 0.18 ? 0.82 + (p / 0.18) * 0.3 : 1.12 - ((p - 0.18) / 0.82) * 0.12;
      ctx.globalAlpha = textAlpha;
      ctx.save();
      ctx.translate(ef.x, ef.y);
      ctx.scale(grow, grow);
      text(ctx, font, ef.text, 0, 0, ef.size || 40, ef.color);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}

/** 抬头：分数、连击、血条、剩余时间、静音 */
function drawHud(ctx, font) {
  if (game.state !== 'play') return;
  const b = bounds;
  const w = b.right - b.left;
  const hudW = w - 104;
  const cx = b.left + hudW / 2;
  const by = b.top + 4;

  ctx.fillStyle = 'rgba(8,14,34,.42)';
  roundRect(ctx, b.left, by - 10, hudW, 132, 24);
  ctx.fill();

  text(ctx, font, String(game.points), cx, by + 50, 54, palette.text.primary);
  // 连击数字命中时短促弹一下（comboPop 1 → 0）
  const comboScale = 1 + game.comboPop * 0.16;
  ctx.save();
  ctx.translate(cx, by + 104);
  ctx.scale(comboScale, comboScale);
  text(ctx, font, '连击 x' + game.combo, 0, 0, 32, palette.note.normal);
  ctx.restore();

  const barW = hudW - 40;
  const barX = b.left + 20;
  const barY = by + 122;
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  roundRect(ctx, barX, barY, barW, 12, 6);
  ctx.fill();
  const ratio = Math.max(0, game.hp / health.max);
  ctx.fillStyle = ratio > 0.35 ? palette.note.normal : palette.note.danger;
  roundRect(ctx, barX, barY, Math.max(12, barW * ratio), 12, 6);
  ctx.fill();

  text(ctx, font, Math.ceil(game.left) + 's', b.left + hudW - 30, by + 50, 32, palette.text.dim);
}

export function drawMuteButton(ctx, font) {
  const r = muteRect();
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const off = isMuted();
  ctx.fillStyle = off ? 'rgba(60,20,34,.62)' : 'rgba(8,14,34,.5)';
  ctx.beginPath();
  ctx.arc(cx, cy, r.w / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = off ? 'rgba(255,107,107,.7)' : 'rgba(126,251,247,.45)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = off ? 'rgba(255,255,255,.7)' : '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx - 20, cy - 9);
  ctx.lineTo(cx - 9, cy - 9);
  ctx.lineTo(cx + 3, cy - 21);
  ctx.lineTo(cx + 3, cy + 21);
  ctx.lineTo(cx - 9, cy + 9);
  ctx.lineTo(cx - 20, cy + 9);
  ctx.closePath();
  ctx.fill();
  if (off) {
    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + 13, cy - 13);
    ctx.lineTo(cx + 31, cy + 13);
    ctx.stroke();
    ctx.lineCap = 'butt';
  } else {
    ctx.strokeStyle = '#7efbf7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx + 4, cy, 15, -0.95, 0.95);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 4, cy, 24, -0.85, 0.85);
    ctx.stroke();
  }
}

/** ready 态：蛋仔在舞台上待机，猫在旁边打拍子 */
export function drawDemo(ctx, font) {
  const b = bounds;
  drawStage(ctx);
  drawBeatRing(ctx);
  drawSinger(ctx);
  drawCat(ctx, font);
  drawLyrics(ctx, font);
  text(ctx, font, '跟着节拍点一下', (b.left + b.right) / 2, judgeCenter().y + beat.judgeRadius + 120, 36, palette.text.dim);
}

/** 场地、舞台、节拍环、蛋仔、猫和特效 */
export function drawFrame(ctx, font) {
  drawStage(ctx);
  drawBeatRing(ctx);
  drawLyrics(ctx, font);
  drawSinger(ctx);
  drawCat(ctx, font);
  drawEffects(ctx, font);
  drawHud(ctx, font);
  drawMuteButton(ctx, font);

  if (game.flash > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + (game.flash * 0.14).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

export function shakeOffset() {
  if (game.shake <= 0) return { x: 0, y: 0 };
  const s = game.shake * feel.shakePower;
  return { x: (Math.random() - 0.5) * s, y: (Math.random() - 0.5) * s };
}

export function rankFor(points, maxCombo) {
  if (points >= 1200) return { title: '蛋仔岛主唱', color: '#ffd166' };
  if (points >= 700) return { title: '舞台常客', color: '#7efbf7' };
  if (points >= 300) return { title: '勉强能听', color: '#ffffff' };
  return { title: '猫都听困了', color: 'rgba(255,255,255,.7)' };
}

export { setMuted, isMuted, stopAll };
