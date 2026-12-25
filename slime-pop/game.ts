// 《星尘果冻》共享规则、状态与画法。
// 核心物：一团琥珀金半透明胶体（星尘果冻），内部悬浮发光微粒与气泡，表面湿润高光，
// 边缘有次表面散射的透光感。主光源固定在左上，接触阴影与高光方向全画面统一。
//
// 手势（详情页）：按住挤压 / 拖动拉伸 / 快速滑动切割，三种都让"张力"上涨，张力满即爆开。
// Feed 场景只允许独立单击，所以 Feed 里点击果冻 = 一次"戳"，同样涨张力但不计连击。
// 规则与进度都在这个模块里，Feed 玩到一半进详情页能接着同一局。

import { store, vibrate } from './platform';
import * as sfx from './audio';

export type Quality = 'common' | 'rare' | 'legend' | 'egg';

export interface Point { x: number; y: number }
export interface Rect { left: number; top: number; right: number; bottom: number }
export interface Box { x: number; y: number; w: number; h: number }

export interface App {
  canvas: HTMLCanvasElement;
  box: Rect | null;
  font: string;
  dpr: number;
  vibrate(level?: 'light' | 'heavy'): void;
  invalidate(): void;
  applyDesignTransform(ctx: CanvasRenderingContext2D): void;
}

export const TOTAL_TIME = 30;
export const FEVER_COMBO = 8;
export const DESIGN_W = 720;
export const DESIGN_H = 1560;

export interface QualityInfo {
  name: string;
  hue: number;
  mult: number;
  glow: string;
  label: string;
}

export const QUALITY: Record<Quality, QualityInfo> = {
  common: { name: '琥珀', hue: 42, mult: 1, glow: '#ffd166', label: '普通' },
  rare: { name: '潮汐', hue: 192, mult: 2, glow: '#5ad2ff', label: '稀有' },
  legend: { name: '星尘', hue: 286, mult: 4, glow: '#c792ff', label: '传说' },
  egg: { name: '彩蛋', hue: 330, mult: 9, glow: '#ff7ac8', label: '隐藏' },
};

export interface Jelly {
  id: number;
  quality: Quality;
  hue: number;
  tension: number;
  squash: number;
  sx: number;
  sy: number;
  crack: number;
  wobble: number;
  wobbleV: number;
  born: number;
  holdT: number;
  lastMoveT: number;
  lastX: number;
  lastY: number;
  cutCd: number;
}

export interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; hue: number; alpha: number;
}

export interface FloatText {
  x: number; y: number; vy: number; life: number; max: number;
  text: string; color: string; size: number;
}

export type Phase = 'play' | 'choice' | 'over' | 'revive';

export interface GameState {
  phase: Phase;
  boxRef: Rect | null;
  score: number;
  combo: number;
  bestCombo: number;
  comboTimer: number;
  fever: boolean;
  feverFlash: number;
  timeLeft: number;
  jelly: Jelly | null;
  particles: Particle[];
  floats: FloatText[];
  choiceTimer: number;
  choiceUsed: number;
  reviveUsed: boolean;
  reviveTimer: number;
  shake: number;
  time: number;
  collected: Quality[];
  eggSeen: boolean;
  lastHeartbeat: number;
  lastTick: number;
  newBest: boolean;
  finalScore: number;
  burst: number;
  burstX: number;
  burstY: number;
}

export const game: GameState = {
  phase: 'play',
  boxRef: null,
  score: 0,
  combo: 0,
  bestCombo: 0,
  comboTimer: 0,
  fever: false,
  feverFlash: 0,
  timeLeft: TOTAL_TIME,
  jelly: null,
  particles: [],
  floats: [],
  choiceTimer: 0,
  choiceUsed: 0,
  reviveUsed: false,
  reviveTimer: 0,
  shake: 0,
  time: 0,
  collected: [],
  eggSeen: false,
  lastHeartbeat: 0,
  lastTick: 0,
  newBest: false,
  finalScore: 0,
  burst: 0,
  burstX: 0,
  burstY: 0,
};

// ---------------- 品质与保底 ----------------

let sinceRare = 0;
let sinceLegend = 0;
let firstRound = true;
let jellySeq = 0;

/** 概率写死：普通 62%、稀有 26%、传说 11%、隐藏 1%。
 *  保底：连续 5 次不出稀有 → 至少稀有；连续 12 次不出传说 → 必出传说。
 *  第一局第一次爆开必定是稀有以上（首局必爆）。 */
function rollQuality(): Quality {
  if (firstRound) {
    firstRound = false;
    sinceRare = 0;
    sinceLegend = 0;
    return 'rare';
  }
  if (sinceLegend >= 12) return 'legend';
  if (sinceRare >= 5) return Math.random() < 0.28 ? 'legend' : 'rare';
  const r = Math.random();
  if (r < 0.01) return 'egg';
  if (r < 0.12) return 'legend';
  if (r < 0.38) return 'rare';
  return 'common';
}

function spawn(): void {
  const quality = rollQuality();
  const info = QUALITY[quality];
  if (quality === 'rare' || quality === 'legend' || quality === 'egg') sinceRare = 0;
  else sinceRare += 1;
  if (quality === 'legend' || quality === 'egg') sinceLegend = 0;
  else sinceLegend += 1;
  if (quality === 'egg') {
    game.eggSeen = true;
    store.markEgg();
  }
  jellySeq += 1;
  game.jelly = {
    id: jellySeq,
    quality,
    hue: info.hue,
    tension: 0,
    squash: 0,
    sx: 0,
    sy: 0,
    crack: 0,
    wobble: 0,
    wobbleV: 0,
    born: game.time,
    holdT: 0,
    lastMoveT: 0,
    lastX: 0,
    lastY: 0,
    cutCd: 0,
  };
}

// ---------------- 布局 ----------------

export interface Layout {
  box: Rect;
  cx: number;
  cy: number;
  radius: number;
  topY: number;
  scoreY: number;
  comboY: number;
  ghostY: number;
  choiceY: number;
  choiceL: Box;
  choiceR: Box;
  againBtn: Box;
  copyBtn: Box;
  muteBtn: Box;
  reviveBtn: Box;
}

const FALLBACK: Rect = { left: 56, top: 196, right: DESIGN_W * 0.8, bottom: DESIGN_H * 0.75 };

export function layout(box: Rect | null): Layout {
  const b = box && box.right - box.left > 120 && box.bottom - box.top > 260 ? box : FALLBACK;
  const w = b.right - b.left;
  const h = b.bottom - b.top;
  const cx = (b.left + b.right) / 2;
  const cy = b.top + h * 0.5;
  const radius = Math.min(w * 0.33, h * 0.2);
  const btnW = (w - 24) / 2;
  return {
    box: b,
    cx,
    cy,
    radius,
    topY: b.top + 62,
    scoreY: b.top + 132,
    comboY: b.top + 196,
    ghostY: b.top + 250,
    choiceY: b.top + h * 0.74,
    choiceL: { x: b.left + 8, y: b.top + h * 0.74, w: btnW, h: 116 },
    choiceR: { x: b.left + btnW + 16, y: b.top + h * 0.74, w: btnW, h: 116 },
    againBtn: { x: b.left + 40, y: b.bottom - 150, w: w - 80, h: 124 },
    copyBtn: { x: b.left + 40, y: b.bottom - 290, w: w - 80, h: 96 },
    muteBtn: { x: b.right - 104, y: b.top + 8, w: 96, h: 96 },
    reviveBtn: { x: b.left + 60, y: b.top + h * 0.62, w: w - 120, h: 120 },
  };
}

export function inside(p: Point, r: Box): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

// ---------------- 粒子与飘字 ----------------

function addParticle(x: number, y: number, hue: number, speed: number, size: number, life: number): void {
  if (game.particles.length > 130) return;
  const a = Math.random() * Math.PI * 2;
  const v = speed * (0.35 + Math.random() * 0.9);
  game.particles.push({
    x, y,
    vx: Math.cos(a) * v,
    vy: Math.sin(a) * v - speed * 0.25,
    life, max: life,
    size: size * (0.5 + Math.random()),
    hue: hue + (Math.random() - 0.5) * 26,
    alpha: 1,
  });
}

function addFloat(x: number, y: number, text: string, color: string, size: number): void {
  if (game.floats.length > 24) game.floats.shift();
  game.floats.push({ x, y, vy: -90, life: 0.95, max: 0.95, text, color, size });
}

function burst(x: number, y: number, hue: number, count: number, speed: number): void {
  for (let i = 0; i < count; i++) addParticle(x, y, hue, speed, 9, 0.55 + Math.random() * 0.5);
}

// ---------------- 计分 ----------------

function multiplier(): number {
  const comboMult = 1 + Math.min(game.combo, 20) * 0.08;
  return comboMult * (game.fever ? 2 : 1);
}

function award(base: number, x: number, y: number, quality: Quality, label: string): void {
  const info = QUALITY[quality];
  const gain = Math.round(base * info.mult * multiplier());
  game.score += gain;
  game.collected.push(quality);
  addFloat(x, y - 40, '+' + gain, info.glow, quality === 'legend' || quality === 'egg' ? 62 : 48);
  if (label) addFloat(x, y + 30, label, 'rgba(255,255,255,.86)', 30);
}

function breakCombo(): void {
  if (game.combo > 2) sfx.comboBreak();
  game.combo = 0;
  game.comboTimer = 0;
  if (game.fever) {
    game.fever = false;
    sfx.feverOff();
  }
}

function bumpCombo(): void {
  game.combo += 1;
  game.comboTimer = 1.0;
  if (game.combo > game.bestCombo) game.bestCombo = game.combo;
  if (game.combo >= FEVER_COMBO && !game.fever) {
    game.fever = true;
    game.feverFlash = 1;
    sfx.feverOn();
    vibrate('heavy');
  } else {
    sfx.comboChime(game.combo);
  }
}

// ---------------- 爆开 ----------------

function explode(): void {
  const j = game.jelly;
  if (!j) return;
  const lay = layout(game.boxRef);
  const info = QUALITY[j.quality];
  const base = 10 + Math.round(j.tension * 10);
  award(base, lay.cx, lay.cy, j.quality, info.name);
  const isBig = j.quality === 'legend' || j.quality === 'egg';
  burst(lay.cx, lay.cy, j.hue, isBig ? 90 : 46, isBig ? 780 : 520);
  game.burst = 1;
  game.burstX = lay.cx;
  game.burstY = lay.cy;
  game.shake = isBig ? 18 : 9;
  sfx.pop(j.quality, game.combo);
  vibrate(isBig ? 'heavy' : 'light');
  bumpCombo();
  const isNew = store.collect(j.quality);
  if (isNew) addFloat(lay.cx, lay.cy + 120, '新图鉴 · ' + info.name, info.glow, 34);
  if (j.quality === 'egg') {
    addFloat(lay.cx, lay.cy + 170, '隐藏款 · 星尘彩蛋', '#ff7ac8', 40);
  }
  game.jelly = null;
  spawn();
}

// ---------------- 输入 ----------------

let holding = false;
let holdStart: Point | null = null;
let holdMoved = 0;
let holdLast: Point | null = null;
let holdLastT = 0;

function jellyHit(p: Point, lay: Layout): boolean {
  const dx = p.x - lay.cx;
  const dy = p.y - lay.cy;
  const r = lay.radius * 1.25;
  return dx * dx + dy * dy <= r * r;
}

/** 详情页按下：命中果冻才开始挤压/拉伸。 */
export function press(p: Point, box: Rect | null): void {
  game.boxRef = box;
  const lay = layout(box);
  if (game.phase === 'choice') {
    if (inside(p, lay.choiceL)) { choose(true); return; }
    if (inside(p, lay.choiceR)) { choose(false); return; }
    return;
  }
  if (game.phase === 'over') {
    if (inside(p, lay.againBtn)) { reset(); return; }
    if (inside(p, lay.copyBtn)) { copyScore(); return; }
    return;
  }
  if (game.phase === 'revive') {
    if (inside(p, lay.reviveBtn)) { doRevive(); return; }
    return;
  }
  if (!jellyHit(p, lay)) return;
  holding = true;
  holdStart = p;
  holdLast = p;
  holdLastT = game.time;
  holdMoved = 0;
  if (game.jelly) game.jelly.holdT = 0;
  sfx.squish(0.2);
  vibrate('light');
}

export function move(p: Point, box: Rect | null): void {
  game.boxRef = box;
  if (!holding || game.phase !== 'play' || !game.jelly) return;
  const j = game.jelly;
  if (holdLast) {
    const dx = p.x - holdLast.x;
    const dy = p.y - holdLast.y;
    const dist = Math.hypot(dx, dy);
    holdMoved += dist;
    const dt = Math.max(0.001, game.time - holdLastT);
    const speed = dist / dt;
    // 拉伸：跟随手指，张力按位移涨
    j.sx = Math.max(-0.22, Math.min(0.42, j.sx + dx * 0.0009));
    j.sy = Math.max(-0.22, Math.min(0.42, j.sy + dy * 0.0009));
    j.tension = Math.min(1, j.tension + dist * 0.00085);
    // 快速划过 = 切割
    if (speed > 820 && j.cutCd <= 0) {
      j.cutCd = 0.22;
      j.tension = Math.min(1, j.tension + 0.16);
      j.crack = Math.min(1, j.crack + 0.22);
      burst(p.x, p.y, j.hue, 10, 380);
      sfx.cut();
      vibrate('light');
    }
  }
  holdLast = p;
  holdLastT = game.time;
}

export function release(p: Point, box: Rect | null): void {
  game.boxRef = box;
  if (!holding) return;
  holding = false;
  const j = game.jelly;
  if (j) {
    // 松手余震：把当前形变转成弹簧速度
    j.wobbleV += (j.sx + j.sy) * 6;
    j.sx *= 0.4;
    j.sy *= 0.4;
  }
  if (holdMoved < 6 && j) {
    // 原地轻点：也给一点张力，保证"点下去就有反应"
    j.tension = Math.min(1, j.tension + 0.035);
    j.squash = Math.min(1, j.squash + 0.3);
  }
  holdStart = null;
  holdLast = null;
}

/** Feed 场景专用：只允许独立单击。点中果冻 = 一次"戳"，涨少量张力，不计连击。 */
export function tapFeed(p: Point, box: Rect | null): void {
  game.boxRef = box;
  const lay = layout(box);
  if (!game.jelly || !jellyHit(p, lay)) return;
  const j = game.jelly;
  j.tension = Math.min(1, j.tension + 0.09);
  j.squash = Math.min(1, j.squash + 0.55);
  j.wobbleV += 3.2;
  burst(p.x, p.y, j.hue, 6, 260);
  sfx.squish(0.5);
  vibrate('light');
  if (j.tension >= 1) explode();
}

// ---------------- 贪心抉择 / 续命 ----------------

export function choose(safe: boolean): void {
  if (game.phase !== 'choice') return;
  game.phase = 'play';
  game.choiceTimer = 0;
  if (safe) {
    // 见好就收：立刻按当前张力结算，但连击不清零
    if (game.jelly) game.jelly.tension = Math.max(game.jelly.tension, 0.55);
    explode();
    addFloat(layout(game.boxRef).cx, layout(game.boxRef).cy + 190, '稳稳收下', '#3ddc84', 36);
  } else {
    // 继续冲：连击不清零，张力直接拉满，但下一局连击窗口更短
    if (game.jelly) game.jelly.tension = 1;
    explode();
    addFloat(layout(game.boxRef).cx, layout(game.boxRef).cy + 190, '双倍冲刺！', '#ffd166', 38);
  }
  sfx.choice(false);
}

function maybeChoice(): void {
  if (game.choiceUsed >= 2 || game.phase !== 'play' || !game.jelly) return;
  if (game.jelly.tension < 0.7) return;
  game.phase = 'choice';
  game.choiceUsed += 1;
  game.choiceTimer = 3.2;
  sfx.choice(true);
}

function doRevive(): void {
  if (game.reviveUsed) return;
  game.reviveUsed = true;
  game.phase = 'play';
  game.timeLeft = 3;
  game.reviveTimer = 0;
  sfx.revive();
  vibrate('heavy');
  addFloat(layout(game.boxRef).cx, layout(game.boxRef).cy, '加时 3 秒！', '#3ddc84', 46);
}

// ---------------- 结束 ----------------

function finish(): void {
  if (game.phase === 'over') return;
  game.phase = 'over';
  game.finalScore = game.score;
  game.newBest = store.submitScore(game.score);
  if (game.combo >= 12) store.unlockAchievement('combo12');
  if (game.score >= 1200) store.unlockAchievement('score1200');
  if (game.collected.length >= 20) store.unlockAchievement('collect20');
  if (game.eggSeen) store.unlockAchievement('egg');
  sfx.achievement();
}

// ---------------- 更新 ----------------

export function update(dt: number, box: Rect | null): void {
  game.boxRef = box;
  game.time += dt;
  game.shake = Math.max(0, game.shake - dt * 60);
  game.feverFlash = Math.max(0, game.feverFlash - dt * 1.6);
  game.burst = Math.max(0, game.burst - dt * 2.4);
  updateParticles(dt);

  if (game.phase === 'over') return;

  if (game.phase === 'revive') {
    game.reviveTimer += dt;
    return;
  }

  if (game.phase === 'choice') {
    game.choiceTimer -= dt;
    if (game.choiceTimer <= 0) choose(true);
    return;
  }

  game.timeLeft -= dt;
  if (game.timeLeft <= 5 && game.timeLeft > 0) {
    if (game.time - game.lastHeartbeat > 0.85) {
      game.lastHeartbeat = game.time;
      sfx.heartbeat(true);
    }
  }
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    if (!game.reviveUsed) {
      game.phase = 'revive';
      game.reviveTimer = 0;
      sfx.choice(true);
      return;
    }
    finish();
    return;
  }

  if (game.comboTimer > 0) {
    game.comboTimer -= dt;
    if (game.comboTimer <= 0) breakCombo();
  }

  const j = game.jelly;
  if (j) {
    j.cutCd = Math.max(0, j.cutCd - dt);
    if (holding) {
      j.holdT += dt;
      // 按住挤压：张力缓慢上涨，压扁量跟随按住时长
      j.tension = Math.min(1, j.tension + dt * 0.2);
      j.squash = Math.min(1, j.squash + dt * 1.6);
      if (j.holdT > 0.28 && game.time - j.lastMoveT > 0.28) {
        j.lastMoveT = game.time;
        sfx.squish(Math.min(1, j.tension));
      }
    } else {
      j.squash = Math.max(0, j.squash - dt * 2.4);
    }
    // 拉伸回弹
    j.sx += (0 - j.sx) * Math.min(1, dt * 6);
    j.sy += (0 - j.sy) * Math.min(1, dt * 6);
    // 余震弹簧
    j.wobbleV += -j.wobble * 42 * dt;
    j.wobbleV *= Math.max(0, 1 - dt * 5.2);
    j.wobble += j.wobbleV * dt;
    j.crack = Math.max(j.tension * 0.9, j.crack - dt * 0.35);
    if (j.tension >= 1) explode();
    else maybeChoice();
  }
}

function updateParticles(dt: number): void {
  const list = game.particles;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) { list.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 620 * dt;
    p.vx *= Math.max(0, 1 - dt * 1.4);
    p.alpha = Math.max(0, p.life / p.max);
  }
  const fl = game.floats;
  for (let i = fl.length - 1; i >= 0; i--) {
    const f = fl[i];
    f.life -= dt;
    if (f.life <= 0) { fl.splice(i, 1); continue; }
    f.y += f.vy * dt;
    f.vy *= Math.max(0, 1 - dt * 2.2);
  }
}

export function busy(): boolean {
  return game.phase !== 'over' || game.particles.length > 0 || game.floats.length > 0;
}

// ---------------- 绘制 ----------------

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawBackground(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, t: number): void {
  const w = canvas.width;
  const h = canvas.height;
  const g = ctx.createLinearGradient(0, 0, w * 0.35, h);
  g.addColorStop(0, '#0e0a1e');
  g.addColorStop(0.48, '#151038');
  g.addColorStop(1, '#07040e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // 漂移光斑：背景层，虚化降饱和，衬托主体
  for (let i = 0; i < 5; i++) {
    const px = (Math.sin(t * 0.13 + i * 1.7) * 0.5 + 0.5) * w;
    const py = (Math.cos(t * 0.09 + i * 2.3) * 0.5 + 0.5) * h;
    const r = w * (0.3 + i * 0.06);
    const rg = ctx.createRadialGradient(px, py, 0, px, py, r);
    rg.addColorStop(0, 'hsla(' + (258 + i * 24) + ', 68%, 62%, 0.10)');
    rg.addColorStop(1, 'hsla(' + (258 + i * 24) + ', 68%, 62%, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }
}

function drawJelly(ctx: CanvasRenderingContext2D, j: Jelly, cx: number, cy: number, r: number, t: number): void {
  const info = QUALITY[j.quality];
  const hue = j.quality === 'egg' ? (t * 70) % 360 : j.hue;
  const wob = Math.sin(t * 15) * j.wobble;
  const sx = 1 + j.sx - j.squash * 0.26 + wob * 0.03;
  const sy = 1 + j.sy + j.squash * 0.4 - wob * 0.03;
  const breathe = 1 + Math.sin(t * 1.7) * 0.012;

  // 接触阴影（先画，位于主体下方）
  ctx.save();
  ctx.translate(cx, cy + r * 0.92);
  ctx.scale(1, 0.3);
  const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.15);
  sh.addColorStop(0, 'rgba(0,0,0,0.5)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(sx * breathe, sy * breathe);
  ctx.rotate(wob * 0.05);

  // 主体：多层径向渐变，左上亮、右下暗
  const body = ctx.createRadialGradient(-r * 0.36, -r * 0.42, r * 0.06, 0, 0, r * 1.18);
  body.addColorStop(0, 'hsla(' + (hue + 6) + ', 96%, 82%, 0.98)');
  body.addColorStop(0.42, 'hsla(' + hue + ', 90%, 64%, 0.95)');
  body.addColorStop(0.82, 'hsla(' + (hue + 10) + ', 82%, 48%, 0.93)');
  body.addColorStop(1, 'hsla(' + (hue + 18) + ', 76%, 34%, 0.9)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();

  // 次表面散射：边缘透光
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const rim = ctx.createRadialGradient(0, 0, r * 0.66, 0, 0, r * 1.02);
  rim.addColorStop(0, 'hsla(' + (hue + 24) + ', 100%, 82%, 0)');
  rim.addColorStop(0.72, 'hsla(' + (hue + 24) + ', 100%, 82%, 0.16)');
  rim.addColorStop(1, 'hsla(' + (hue + 34) + ', 100%, 88%, 0.55)');
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 内部气泡与悬浮微粒（被胶体折射，偏亮）
  // 注意：平台不支持 ctx.clip()，所以把气泡位置约束在椭圆内，而不是靠裁切。
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const a = i * 2.399 + t * 0.25;
    const rr = r * (0.16 + (i % 4) * 0.13);
    const bx = Math.cos(a) * rr;
    const by = Math.sin(a * 1.3) * rr * 0.72;
    const br = r * (0.03 + (i % 3) * 0.018);
    const bg = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, 0, bx, by, br);
    bg.addColorStop(0, 'rgba(255,255,255,0.55)');
    bg.addColorStop(0.6, 'hsla(' + (hue + 30) + ', 100%, 92%, 0.22)');
    bg.addColorStop(1, 'hsla(' + (hue + 30) + ', 100%, 92%, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  // 星尘微粒
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const a = i * 1.9 + t * (0.4 + i * 0.03);
    const rr = r * (0.2 + (i % 5) * 0.11);
    const px = Math.cos(a) * rr;
    const py = Math.sin(a * 0.8 + i) * rr * 0.68;
    const s = r * (0.012 + (i % 3) * 0.008);
    ctx.fillStyle = 'hsla(' + (hue + 40) + ', 100%, 96%, ' + (0.35 + 0.3 * Math.sin(t * 3 + i)) + ')';
    ctx.beginPath();
    ctx.arc(px, py, s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 高光：左上主高光 + 右上小反光
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const hi = ctx.createRadialGradient(-r * 0.38, -r * 0.46, 0, -r * 0.38, -r * 0.46, r * 0.5);
  hi.addColorStop(0, 'rgba(255,255,255,0.72)');
  hi.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  hi.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hi;
  ctx.beginPath();
  ctx.ellipse(-r * 0.38, -r * 0.46, r * 0.42, r * 0.3, -0.5, 0, Math.PI * 2);
  ctx.fill();
  const hi2 = ctx.createRadialGradient(r * 0.42, -r * 0.18, 0, r * 0.42, -r * 0.18, r * 0.2);
  hi2.addColorStop(0, 'rgba(255,255,255,0.4)');
  hi2.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hi2;
  ctx.beginPath();
  ctx.arc(r * 0.42, -r * 0.18, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 裂纹：张力越高越明显
  if (j.crack > 0.12) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.18 + j.crack * 0.5) + ')';
    ctx.lineWidth = Math.max(2, r * 0.018);
    ctx.lineCap = 'round';
    const n = 3 + Math.floor(j.crack * 4);
    for (let i = 0; i < n; i++) {
      const a = i * 2.1 + 0.4;
      const len = r * (0.35 + j.crack * 0.5);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.12, Math.sin(a) * r * 0.12);
      ctx.lineTo(Math.cos(a + 0.25) * len * 0.6, Math.sin(a + 0.25) * len * 0.6);
      ctx.lineTo(Math.cos(a - 0.1) * len, Math.sin(a - 0.1) * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 张力环
  if (j.tension > 0.02) {
    ctx.save();
    ctx.strokeStyle = 'hsla(' + (hue + 30) + ', 100%, 88%, ' + (0.25 + j.tension * 0.5) + ')';
    ctx.lineWidth = Math.max(3, r * 0.03);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * j.tension);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of game.particles) {
    ctx.fillStyle = 'hsla(' + p.hue + ', 100%, 78%, ' + (p.alpha * 0.85) + ')';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * p.alpha, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFloats(ctx: CanvasRenderingContext2D, font: string): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of game.floats) {
    const a = Math.min(1, f.life / f.max * 1.6);
    ctx.globalAlpha = a;
    ctx.font = '600 ' + f.size + 'px ' + font;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}

function drawHud(ctx: CanvasRenderingContext2D, lay: Layout, font: string, box: Rect): void {
  const w = box.right - box.left;
  // 倒计时条
  const ratio = Math.max(0, Math.min(1, game.timeLeft / TOTAL_TIME));
  const barH = 14;
  const barY = lay.topY - 34;
  // 用不透明深色做底槽，避免"半透明填充后接渐变"在原生 2D 宿主上继承透明度
  ctx.fillStyle = '#1d1838';
  roundRect(ctx, box.left + 8, barY, w - 16, barH, barH / 2);
  ctx.fill();
  const urgent = game.timeLeft <= 5;
  const grad = ctx.createLinearGradient(box.left, 0, box.right, 0);
  if (urgent) {
    grad.addColorStop(0, '#ff5c72');
    grad.addColorStop(1, '#ffb020');
  } else {
    grad.addColorStop(0, '#5ad2ff');
    grad.addColorStop(1, '#3ddc84');
  }
  ctx.fillStyle = grad;
  roundRect(ctx, box.left + 8, barY, Math.max(barH, (w - 16) * ratio), barH, barH / 2);
  ctx.fill();

  // 倒计时数字（最后 5 秒放大）
  const secs = Math.ceil(game.timeLeft);
  const scale = urgent ? 1 + 0.18 * Math.abs(Math.sin(game.time * 6)) : 1;
  ctx.save();
  ctx.translate((box.left + box.right) / 2, lay.topY);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 64px ' + font;
  ctx.fillStyle = urgent ? '#ff8fa8' : '#ffffff';
  ctx.fillText(secs + 's', 0, 0);
  ctx.restore();

  // 分数
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 52px ' + font;
  ctx.fillStyle = '#ffd166';
  ctx.fillText(String(game.score), (box.left + box.right) / 2, lay.scoreY);
  ctx.font = '400 24px ' + font;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText('最高 ' + store.best, (box.left + box.right) / 2, lay.scoreY + 40);

  // 连击
  if (game.combo > 1) {
    const pulse = 1 + Math.min(0.3, game.combo * 0.02) * Math.abs(Math.sin(game.time * 8));
    ctx.save();
    ctx.translate((box.left + box.right) / 2, lay.comboY);
    ctx.scale(pulse, pulse);
    ctx.font = '700 44px ' + font;
    ctx.fillStyle = game.fever ? '#ffd166' : '#5ad2ff';
    ctx.fillText(game.combo + ' 连击', 0, 0);
    ctx.restore();
    if (game.fever) {
      ctx.font = '600 26px ' + font;
      ctx.fillStyle = '#ffd166';
      ctx.fillText('狂热 ×2', (box.left + box.right) / 2, lay.comboY + 40);
    }
  }

  // 幽灵纪录线：还差多少追上自己
  if (store.ghost > 0 && game.score < store.ghost) {
    ctx.font = '400 24px ' + font;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('还差 ' + (store.ghost - game.score) + ' 追上自己的纪录', (box.left + box.right) / 2, lay.ghostY);
  }
}

function drawButton(ctx: CanvasRenderingContext2D, r: Box, label: string, font: string, fill: string, sub?: string): void {
  // 先铺一层不透明深色底，再叠渐变：渐变首色标可能带 alpha，
  // 直接填充会让原生 2D 宿主继承上一次的全局透明度，导致按钮发虚。
  ctx.fillStyle = '#1a1533';
  roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2);
  ctx.fill();
  const g = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  g.addColorStop(0, fill);
  g.addColorStop(1, 'rgba(255,255,255,0.06)');
  ctx.fillStyle = g;
  roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 40px ' + font;
  ctx.fillStyle = '#fff';
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + (sub ? -14 : 0));
  if (sub) {
    ctx.font = '400 24px ' + font;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(sub, r.x + r.w / 2, r.y + r.h / 2 + 26);
  }
}

function drawChoice(ctx: CanvasRenderingContext2D, lay: Layout, font: string): void {
  ctx.save();
  ctx.fillStyle = 'rgba(8,5,16,0.55)';
  ctx.fillRect(lay.box.left, lay.box.top, lay.box.right - lay.box.left, lay.box.bottom - lay.box.top);
  ctx.textAlign = 'center';
  ctx.font = '600 34px ' + font;
  ctx.fillStyle = '#ffd166';
  ctx.fillText('见好就收，还是继续冲？', lay.cx, lay.choiceY - 40);
  ctx.restore();
  drawButton(ctx, lay.choiceL, '收手拿稳', font, 'rgba(61,220,132,0.35)', '连击不清零');
  drawButton(ctx, lay.choiceR, '继续冲双倍', font, 'rgba(255,209,102,0.35)', '张力直接拉满');
}

function drawOver(ctx: CanvasRenderingContext2D, lay: Layout, font: string): void {
  const box = lay.box;
  const w = box.right - box.left;
  ctx.save();
  ctx.fillStyle = 'rgba(8,5,16,0.72)';
  ctx.fillRect(box.left, box.top, w, box.bottom - box.top);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 30px ' + font;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText(game.newBest ? '新纪录' : '本局得分', lay.cx, box.top + 70);
  ctx.font = '700 96px ' + font;
  ctx.fillStyle = game.newBest ? '#ffd166' : '#ffffff';
  ctx.fillText(String(game.finalScore), lay.cx, box.top + 160);
  ctx.font = '400 28px ' + font;
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText('最高 ' + store.best + ' · 最高连击 ' + game.bestCombo, lay.cx, box.top + 226);

  // 图鉴收集
  const counts: Record<string, number> = {};
  for (const q of game.collected) counts[q] = (counts[q] || 0) + 1;
  ctx.font = '600 28px ' + font;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('本局收集', lay.cx, box.top + 288);
  const keys: Quality[] = ['common', 'rare', 'legend', 'egg'];
  const cellW = (w - 80) / 4;
  for (let i = 0; i < keys.length; i++) {
    const q = keys[i];
    const info = QUALITY[q];
    const x = box.left + 40 + cellW * i + cellW / 2;
    const y = box.top + 350;
    const got = (counts[q] || 0) > 0;
    ctx.save();
    // 用不透明纯色 + 描边代替渐变：避免渐变第二色标带 alpha 时继承上一次填充的透明度
    ctx.fillStyle = got ? 'hsl(' + info.hue + ', 72%, 54%)' : '#2a2444';
    ctx.beginPath();
    ctx.ellipse(x, y, 34, 31, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = got ? info.glow : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    ctx.font = '400 22px ' + font;
    ctx.fillStyle = got ? info.glow : 'rgba(255,255,255,0.4)';
    ctx.fillText(info.name, x, y + 56);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText('×' + (counts[q] || 0), x, y + 84);
  }

  // 成就提示
  const ach = store.data.achievements;
  if (ach.length > 0) {
    ctx.font = '400 24px ' + font;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('已解锁成就 ' + ach.length + ' 项', lay.cx, box.top + 480);
  }
  ctx.restore();

  drawButton(ctx, lay.copyBtn, '复制挑战文案', font, 'rgba(90,210,255,0.28)');
  drawButton(ctx, lay.againBtn, '再来一局', font, 'rgba(255,92,114,0.4)', '立刻重开，无加载');
}

function drawRevive(ctx: CanvasRenderingContext2D, lay: Layout, font: string): void {
  ctx.save();
  ctx.fillStyle = 'rgba(8,5,16,0.6)';
  ctx.fillRect(lay.box.left, lay.box.top, lay.box.right - lay.box.left, lay.box.bottom - lay.box.top);
  ctx.textAlign = 'center';
  ctx.font = '700 56px ' + font;
  ctx.fillStyle = '#ffd166';
  ctx.fillText('差一点！', lay.cx, lay.box.top + 120);
  ctx.font = '400 28px ' + font;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('点一下，加时 3 秒继续冲', lay.cx, lay.box.top + 186);
  ctx.restore();
  drawButton(ctx, lay.reviveBtn, '续命 +3 秒', font, 'rgba(61,220,132,0.4)');
}

export function render(ctx: CanvasRenderingContext2D, app: App, mode: 'feed' | 'detail'): void {
  const canvas = app.canvas;
  drawBackground(ctx, canvas, game.time);
  if (!app.box) return;
  app.applyDesignTransform(ctx);
  const lay = layout(app.box);

  // 屏幕震动
  ctx.save();
  if (game.shake > 0.4) {
    ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
  }

  // 果冻
  if (game.jelly) {
    drawJelly(ctx, game.jelly, lay.cx, lay.cy, lay.radius, game.time);
  }

  // 爆开冲击波
  if (game.burst > 0) {
    const k = 1 - game.burst;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,255,255,' + (game.burst * 0.5) + ')';
    ctx.lineWidth = 6 * game.burst;
    ctx.beginPath();
    ctx.arc(game.burstX, game.burstY, lay.radius * (1 + k * 1.6), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawParticles(ctx);

  if (mode === 'detail') {
    drawHud(ctx, lay, app.font, app.box);
    if (game.phase === 'choice') drawChoice(ctx, lay, app.font);
    if (game.phase === 'revive') drawRevive(ctx, lay, app.font);
    if (game.phase === 'over') drawOver(ctx, lay, app.font);
  } else {
    // Feed：只画一句轻提示，不弹面板
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '400 30px ' + app.font;
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.fillText('点一下果冻，戳破它', lay.cx, lay.cy + lay.radius * 1.55);
  }

  drawFloats(ctx, app.font);
  ctx.restore();
}

// ---------------- 生命周期 ----------------

export function reset(): void {
  game.phase = 'play';
  game.score = 0;
  game.combo = 0;
  game.bestCombo = 0;
  game.comboTimer = 0;
  game.fever = false;
  game.feverFlash = 0;
  game.timeLeft = TOTAL_TIME;
  game.particles.length = 0;
  game.floats.length = 0;
  game.choiceUsed = 0;
  game.choiceTimer = 0;
  game.reviveUsed = false;
  game.reviveTimer = 0;
  game.collected.length = 0;
  game.newBest = false;
  game.finalScore = 0;
  game.burst = 0;
  game.shake = 0;
  holding = false;
  holdStart = null;
  holdLast = null;
  spawn();
}

export function pauseHold(): void {
  holding = false;
  holdStart = null;
  holdLast = null;
}

export function isHolding(): boolean {
  return holding;
}

export function dailyLabel(date: string): string {
  const d = new Date(date + 'T00:00:00');
  return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日限定';
}

export function challengeText(): string {
  return '我在《星尘果冻》戳出 ' + game.finalScore + ' 分，最高连击 ' + game.bestCombo +
    '，你能超过我吗？打开抖音搜「星尘果冻」来挑战。';
}

export function copyScore(): void {
  const text = challengeText();
  void import('./platform').then((m) => m.copyText(text));
}
