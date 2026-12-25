// 《拯救猫猫》共享规则、数值和画法。
// 气球从上方往下掉，玩家点右侧的弓放箭；气球被打爆就掉出一只猫，猫掉出屏幕就算接到。
// 一局 10 秒，结束显示这局得到多少只猫，并按品种分开统计。
// 规则和这一局的进度都放这里，Feed、详情页两个场景共用；模块只执行一次，
// 所以 Feed 玩到一半进详情页能接着这一局。这里不接输入。
import { play } from './audio';
import type { App, Arrow, Balloon, CatKind, Effect, Kitten, Point, Rect } from './types';
import { CAT_KINDS } from './types';

export const W = 720;
export const H = 1560;
export const ROUND = 10; // 一局 10 秒

const BALLOON_R = 48; // 气球半径（设计坐标）
const KITTEN_R = 34; // 碰撞/落地半径
const KITTEN_DRAW_H = 132; // 猫精灵绘制高度（设计坐标），和气球直径（约 82~112）保持同一量级
const ARROW_SPEED = 2400;
const ARROW_LIFE = 1.4;
const MAX_BALLOONS = 14;
const MAX_ARROWS = 24;
const MAX_KITTENS = 24;
const MAX_EFFECTS = 90;

// 打击感：命中瞬间冻结这么久（秒），让「爆」有重量
const HIT_STOP = 0.055;
// 连击加成：每 5 连击多送 1 只猫
const COMBO_BONUS_EVERY = 5;

// 精灵图尺寸（与 tools/make_sprites.py 的输出一致）
const BALLOON_W = 160;
const BALLOON_H = 220;
const BALLOON_BODY_CX = 80;
const BALLOON_BODY_CY = 84;
const BALLOON_BODY_RY = 72;
const ARROW_W = 160;
const ARROW_H = 48;
const BOW_W = 192;
const BOW_H = 192;

// 原有 5 色 + 从素材图裁出来的 6 色
const BALLOON_FILES = ['rose', 'amber', 'sky', 'violet', 'mint', 'coral', 'azure', 'honey', 'lilac', 'jade', 'blush'];

// 背景星空：模块加载时一次性生成，避免每帧随机抖动
interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}
const STARS: Star[] = [];
for (let i = 0; i < 70; i++) {
  STARS.push({
    x: Math.random() * W,
    y: Math.random() * H * 0.72,
    r: 1 + Math.random() * 2.4,
    phase: Math.random() * Math.PI * 2,
    speed: 0.6 + Math.random() * 1.6,
  });
}

// 远山轮廓（设计坐标，相对场地宽度归一化）
const HILLS = [
  { y: 0.2, amp: 26, color: 'rgba(18,26,56,.55)', step: 0.11 },
  { y: 0.3, amp: 18, color: 'rgba(26,36,74,.45)', step: 0.16 },
];

// ---------------- 精灵图加载 ----------------

const imageCache: Record<string, HTMLImageElement> = {};

function image(src: string): HTMLImageElement {
  let img = imageCache[src];
  if (!img) {
    img = new Image();
    img.src = src;
    imageCache[src] = img;
  }
  return img;
}

function ready(img: HTMLImageElement): boolean {
  return img.complete && img.naturalWidth > 0;
}

/** 预加载全部精灵，首屏之前就绪 */
export function preloadSprites(): void {
  CAT_KINDS.forEach((kind) => image('assets/cat-' + kind + '.png'));
  BALLOON_FILES.forEach((name) => image('assets/balloon-' + name + '.png'));
  image('assets/arrow.png');
  image('assets/bow.png');
}

/** 画一张精灵图，绕 (x, y) 旋转 rot 弧度 */
function drawSprite(
  ctx: CanvasRenderingContext2D,
  src: string,
  x: number,
  y: number,
  w: number,
  h: number,
  rot = 0,
): void {
  const img = image(src);
  if (!ready(img)) return;
  if (rot === 0) {
    ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

// ---------------- 游戏状态 ----------------

export interface GameState {
  state: 'ready' | 'play' | 'over';
  cats: number;
  left: number;
  progress: number;
  spawnIn: number;
  balloons: Balloon[];
  arrows: Arrow[];
  kittens: Kitten[];
  effects: Effect[];
  bow: Point;
  recoil: number;
  muzzle: number;
  shake: number;
  newBest: boolean;
  breakdown: Record<CatKind, number>;
  // 打击感与统计
  combo: number;
  maxCombo: number;
  hits: number;
  misses: number;
  hitStop: number;
  flash: number;
  /** 连击提示的剩余显示时间 */
  comboPop: number;
  /** 全屏震动方向 */
  shakeDir: Point;
}

export const game: GameState = {
  state: 'ready',
  cats: 0,
  left: ROUND,
  progress: 0,
  spawnIn: 0,
  balloons: [],
  arrows: [],
  kittens: [],
  effects: [],
  bow: { x: 600, y: 1400 },
  recoil: 0,
  muzzle: 0,
  shake: 0,
  newBest: false,
  breakdown: { orange: 0, grey: 0, yellow: 0, purple: 0, green: 0, pink: 0 },
  combo: 0,
  maxCombo: 0,
  hits: 0,
  misses: 0,
  hitStop: 0,
  flash: 0,
  comboPop: 0,
  shakeDir: { x: 0, y: 0 },
};

// 两个场景共用的场地矩形（设计坐标），由 main.ts 的安全区布局给出
let bounds: Rect = { left: 56, top: 196, right: W * 0.8, bottom: H * 0.75 };

// 几朵慢慢飘的云，位置用设计坐标的比例
const clouds = [
  { x: 0.18, y: 0.1, s: 1.0, sp: 5 },
  { x: 0.62, y: 0.17, s: 0.72, sp: 8 },
  { x: 0.4, y: 0.27, s: 0.55, sp: 6 },
];

export function setBounds(b: Rect | null): void {
  if (b && b.right - b.left > 100 && b.bottom - b.top > 200) bounds = b;
  layoutBow();
}

export function getBounds(): Rect {
  return bounds;
}

function layoutBow(): void {
  const w = bounds.right - bounds.left;
  const h = bounds.bottom - bounds.top;
  game.bow.x = bounds.right - Math.min(74, w * 0.16);
  game.bow.y = bounds.bottom - Math.min(92, h * 0.09);
}

// ---------------- 规则 ----------------

export function start(): void {
  game.state = 'play';
  game.cats = 0;
  game.left = ROUND;
  game.progress = 0;
  game.spawnIn = 0.2;
  game.newBest = false;
  game.balloons.length = 0;
  game.arrows.length = 0;
  game.kittens.length = 0;
  game.effects.length = 0;
  game.recoil = 0;
  game.muzzle = 0;
  game.shake = 0;
  game.combo = 0;
  game.maxCombo = 0;
  game.hits = 0;
  game.misses = 0;
  game.hitStop = 0;
  game.flash = 0;
  game.comboPop = 0;
  game.breakdown = { orange: 0, grey: 0, yellow: 0, purple: 0, green: 0, pink: 0 };
  layoutBow();
}

function endRound(store: { best: number; recordBest(score: number): void } | null): void {
  game.state = 'over';
  game.newBest = game.cats > (store ? store.best : 0);
  if (store) store.recordBest(game.cats);
  game.balloons.length = 0; // 剩下的气球直接清掉，已经掉下来的猫继续落地计数
  play('over', 0.8);
}

/** 气球种类：普通 / 金色（+3 猫）/ 炸弹（-2 秒） */
type BalloonKind = 'normal' | 'golden' | 'bomb';

function spawnBalloon(): void {
  const r = BALLOON_R * (0.86 + Math.random() * 0.3);
  const x = bounds.left + r + Math.random() * Math.max(1, bounds.right - bounds.left - r * 2);
  const roll = Math.random();
  let kind: BalloonKind = 'normal';
  // 越到后面特殊气球越多
  const special = 0.06 + game.progress * 0.08;
  if (roll < special * 0.55) kind = 'golden';
  else if (roll < special) kind = 'bomb';
  game.balloons.push({
    x,
    y: bounds.top - r - 40,
    r,
    speed: 175 + game.progress * 155 + Math.random() * 40,
    sway: 26 + Math.random() * 34,
    phase: Math.random() * Math.PI * 2,
    color: Math.floor(Math.random() * BALLOON_FILES.length),
    kind,
  });
}

function addPopup(x: number, y: number, text: string, color: string, size: number): void {
  game.effects.push({
    kind: 'text',
    x,
    y,
    vx: 0,
    vy: 0,
    r: 0,
    color,
    text,
    t: 0,
    life: 0.75,
    size,
  });
}

function burst(x: number, y: number, color: string, count: number, power: number): void {
  for (let k = 0; k < count; k++) {
    const a = (Math.PI * 2 * k) / count + Math.random() * 0.6;
    const sp = power * (0.6 + Math.random() * 0.8);
    game.effects.push({
      kind: 'bit',
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 60,
      r: 4 + Math.random() * 7,
      color,
      text: '',
      t: 0,
      life: 0.45 + Math.random() * 0.25,
      size: 0,
    });
  }
  // 冲击波环
  game.effects.push({
    kind: 'ring',
    x,
    y,
    vx: 0,
    vy: 0,
    r: 8,
    color,
    text: '',
    t: 0,
    life: 0.32,
    size: 0,
  });
  if (game.effects.length > MAX_EFFECTS) game.effects.splice(0, game.effects.length - MAX_EFFECTS);
}

function popBalloon(index: number): void {
  const bl = game.balloons[index];
  if (!bl) return;
  game.balloons.splice(index, 1);

  const isGolden = bl.kind === 'golden';
  const isBomb = bl.kind === 'bomb';
  const color = isGolden ? '#ffd166' : isBomb ? '#ff6b6b' : '#ffe9a8';

  burst(bl.x, bl.y, color, isGolden ? 16 : 11, isGolden ? 300 : 210);
  game.shake = isGolden ? 1.3 : isBomb ? 1.6 : 1;
  game.shakeDir = { x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2 };
  game.hitStop = HIT_STOP;
  game.flash = isGolden ? 0.5 : 0.32;

  if (isBomb) {
    // 炸弹：扣时间，不掉猫
    game.left = Math.max(0, game.left - 2);
    game.combo = 0;
    game.misses += 1;
    addPopup(bl.x, bl.y - 10, '-2 秒', '#ff6b6b', 44);
    play('pop', 0.9);
    return;
  }

  // 猫从气球下面掉出来
  const kind = CAT_KINDS[Math.floor(Math.random() * CAT_KINDS.length)];
  game.kittens.push({
    x: bl.x,
    y: bl.y + bl.r + KITTEN_DRAW_H / 2,
    vx: (Math.random() - 0.5) * 70,
    vy: 110,
    r: KITTEN_R,
    phase: Math.random() * Math.PI * 2,
    kind,
  });
  if (game.kittens.length > MAX_KITTENS) game.kittens.shift();

  game.hits += 1;
  game.combo += 1;
  if (game.combo > game.maxCombo) game.maxCombo = game.combo;
  game.comboPop = 1;

  if (isGolden) {
    // 金色气球：额外两只猫
    for (let i = 0; i < 2; i++) {
      game.kittens.push({
        x: bl.x + (i === 0 ? -26 : 26),
        y: bl.y + bl.r + KITTEN_DRAW_H / 2 - i * 20,
        vx: (Math.random() - 0.5) * 110,
        vy: 80,
        r: KITTEN_R,
        phase: Math.random() * Math.PI * 2,
        kind: CAT_KINDS[Math.floor(Math.random() * CAT_KINDS.length)],
      });
    }
    addPopup(bl.x, bl.y - 10, '+3 猫！', '#ffd166', 46);
    play('meow', 0.95);
  } else {
    play('meow', 0.85);
  }
  play('pop', 0.7);
}

/** 放一支箭：从弓射向点击的位置。距离太近就不发射。 */
export function shoot(px: number, py: number): boolean {
  if (game.state !== 'play' || game.hitStop > 0) return false;
  const dx = px - game.bow.x;
  const dy = py - game.bow.y;
  const len = Math.hypot(dx, dy);
  if (len < 70) return false;
  game.arrows.push({
    x: game.bow.x,
    y: game.bow.y,
    px: game.bow.x,
    py: game.bow.y,
    vx: (dx / len) * ARROW_SPEED,
    vy: (dy / len) * ARROW_SPEED,
    life: 0,
  });
  if (game.arrows.length > MAX_ARROWS) game.arrows.shift();
  game.recoil = 1;
  game.muzzle = 1;
  play('arrow', 0.5);
  return true;
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function tick(dt: number, store: { best: number; recordBest(score: number): void } | null): void {
  // 打击感：命中瞬间冻结，只衰减视觉
  if (game.hitStop > 0) {
    game.hitStop = Math.max(0, game.hitStop - dt);
    game.flash = Math.max(0, game.flash - dt * 3);
    return;
  }

  game.recoil = Math.max(0, game.recoil - dt * 7);
  game.muzzle = Math.max(0, game.muzzle - dt * 9);
  game.shake = Math.max(0, game.shake - dt * 4);
  game.flash = Math.max(0, game.flash - dt * 3);
  game.comboPop = Math.max(0, game.comboPop - dt * 1.6);

  // 箭：逐段检测，速度快也不会穿过气球
  for (let i = game.arrows.length - 1; i >= 0; i--) {
    const ar = game.arrows[i];
    ar.px = ar.x;
    ar.py = ar.y;
    ar.x += ar.vx * dt;
    ar.y += ar.vy * dt;
    ar.life += dt;
    let hit = false;
    for (let j = game.balloons.length - 1; j >= 0 && !hit; j--) {
      const bl = game.balloons[j];
      const rr = bl.r + 12;
      if (Math.abs(ar.x - bl.x) > rr + 80 || Math.abs(ar.y - bl.y) > rr + 80) continue;
      if (segDist(bl.x, bl.y, ar.px, ar.py, ar.x, ar.y) <= rr) {
        popBalloon(j);
        hit = true;
      }
    }
    if (hit || ar.life > ARROW_LIFE || ar.y < bounds.top - 300 || ar.x < bounds.left - 300 || ar.x > bounds.right + 300) {
      game.arrows.splice(i, 1);
    }
  }

  // 气球下落：结算后不再生成，已经掉下来的继续掉
  for (let i = game.balloons.length - 1; i >= 0; i--) {
    const bl = game.balloons[i];
    bl.y += bl.speed * dt;
    bl.phase += dt * 2.2;
    bl.x += Math.sin(bl.phase) * bl.sway * dt;
    if (bl.y - bl.r > bounds.bottom + 80) {
      game.balloons.splice(i, 1);
      // 漏掉气球：断连击
      if (game.state === 'play' && game.combo > 0) {
        game.combo = 0;
        game.misses += 1;
        addPopup(bl.x, bounds.bottom - 40, '漏掉了', 'rgba(255,255,255,.6)', 30);
      }
    }
  }

  // 猫：重力下落，掉出屏幕底部就算接到
  for (let i = game.kittens.length - 1; i >= 0; i--) {
    const kt = game.kittens[i];
    kt.vy = Math.min(kt.vy + 1500 * dt, 900);
    kt.x += kt.vx * dt;
    kt.y += kt.vy * dt;
    kt.phase += dt * 6;
    if (kt.y + KITTEN_DRAW_H / 2 > bounds.bottom + 10) {
      game.kittens.splice(i, 1);
      game.cats += 1;
      game.breakdown[kt.kind] += 1;
      // 连击奖励：每 5 连击多送 1 只
      if (game.combo > 0 && game.combo % COMBO_BONUS_EVERY === 0) {
        game.cats += 1;
        addPopup(kt.x, bounds.bottom - 120, '连击奖励 +1', '#ffd166', 34);
      }
      game.effects.push({
        kind: 'text',
        x: kt.x,
        y: bounds.bottom - 46,
        vx: 0,
        vy: 0,
        r: 0,
        color: '#ffd166',
        text: '+1 猫',
        t: 0,
        life: 0.7,
        size: 40,
      });
      // 落地灰尘
      burst(kt.x, bounds.bottom, 'rgba(255,255,255,.35)', 5, 90);
      if (typeof dy !== 'undefined' && typeof dy.vibrateShort === 'function') dy.vibrateShort({});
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
      ef.r += 420 * dt;
    } else {
      ef.y -= 70 * dt;
    }
    if (ef.t >= ef.life) game.effects.splice(i, 1);
  }

  if (game.state !== 'play') return;
  game.left -= dt;
  game.progress = 1 - Math.max(0, game.left) / ROUND;
  if (game.left <= 0) {
    game.left = 0;
    endRound(store);
    return;
  }
  game.spawnIn -= dt;
  if (game.spawnIn <= 0 && game.balloons.length < MAX_BALLOONS) {
    spawnBalloon();
    game.spawnIn = 0.62 - game.progress * 0.28;
  }
}

/** 还有动画在跑吗？没有就停掉帧循环，等下一次输入再画。 */
export function busy(): boolean {
  return (
    game.state === 'play' ||
    game.balloons.length > 0 ||
    game.kittens.length > 0 ||
    game.arrows.length > 0 ||
    game.effects.length > 0 ||
    game.shake > 0 ||
    game.recoil > 0 ||
    game.muzzle > 0 ||
    game.hitStop > 0 ||
    game.flash > 0 ||
    game.comboPop > 0
  );
}

// ---------------- 布局和命中 ----------------

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 开始 / 再来一局按钮：放在场地中间偏下，避开右下角的弓 */
export function buttonRect(): Box {
  const w = Math.min(400, (bounds.right - bounds.left) * 0.8);
  const h = 112;
  return { x: (bounds.left + bounds.right) / 2 - w / 2, y: bounds.top + (bounds.bottom - bounds.top) * 0.6, w, h };
}

export function inside(p: Point, r: Box): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

// ---------------- 画法 ----------------

export function text(
  ctx: CanvasRenderingContext2D,
  font: string,
  str: string,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.font = size + 'px ' + font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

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

export function drawButton(
  ctx: CanvasRenderingContext2D,
  font: string,
  label: string,
  r: { x: number; y: number; w: number; h: number },
  pressed: boolean,
): void {
  const pad = pressed ? 3 : 0;
  ctx.fillStyle = '#fe2c55';
  roundRect(ctx, r.x + pad, r.y + pad, r.w - pad * 2, r.h - pad * 2, (r.h - pad * 2) / 2);
  ctx.fill();
  text(ctx, font, label, r.x + r.w / 2, r.y + r.h / 2, 46, '#fff');
}

/** 背景铺满全屏：用色带代替每帧创建渐变，安卓宿主上更稳 */
export function drawBackground(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const w = canvas.width;
  const h = canvas.height;
  const bands = ['#0b1430', '#111d42', '#182756', '#20326a', '#2a3f7d', '#354d8f'];
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, Math.floor((h * i) / bands.length), w, Math.floor(h / bands.length) + 1);
  }
}

function drawCloud(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.fillStyle = 'rgba(255,255,255,.10)';
  ctx.beginPath();
  ctx.arc(cx, cy, 34 * s, 0, Math.PI * 2);
  ctx.arc(cx + 38 * s, cy + 8 * s, 26 * s, 0, Math.PI * 2);
  ctx.arc(cx - 38 * s, cy + 10 * s, 22 * s, 0, Math.PI * 2);
  ctx.arc(cx + 8 * s, cy - 20 * s, 24 * s, 0, Math.PI * 2);
  ctx.fill();
}

/** 天空：星星、月亮、远山 */
function drawSky(ctx: CanvasRenderingContext2D): void {
  const b = bounds;
  const now = performance.now() / 1000;

  // 星星
  for (let i = 0; i < STARS.length; i++) {
    const s = STARS[i];
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(now * s.speed + s.phase));
    ctx.fillStyle = 'rgba(255,255,255,' + (0.55 * tw).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * (0.7 + tw * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }

  // 月亮 + 光晕
  const mx = b.right - 96;
  const my = b.top + 120;
  ctx.fillStyle = 'rgba(255,240,200,.05)';
  ctx.beginPath();
  ctx.arc(mx, my, 96, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,244,214,.9)';
  ctx.beginPath();
  ctx.arc(mx, my, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(240,228,196,.9)';
  ctx.beginPath();
  ctx.arc(mx + 16, my - 12, 38, 0, Math.PI * 2);
  ctx.fill();

  // 远山
  for (let i = 0; i < HILLS.length; i++) {
    const hill = HILLS[i];
    const baseY = b.top + (b.bottom - b.top) * hill.y;
    ctx.fillStyle = hill.color;
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    const step = (b.right - b.left) * hill.step;
    for (let x = 0; x <= b.right - b.left + step; x += step) {
      const h = Math.sin(x * 0.011 + i * 2.1) * hill.amp + Math.sin(x * 0.027 + i) * hill.amp * 0.4;
      ctx.lineTo(x, baseY - h);
    }
    ctx.lineTo(b.right, b.bottom);
    ctx.lineTo(0, b.bottom);
    ctx.closePath();
    ctx.fill();
  }

  // 云
  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    const drift = now * c.sp;
    const span = b.right - b.left + 240;
    const x = b.left - 120 + ((((c.x * span + drift) % span) + span) % span);
    drawCloud(ctx, x, b.top + (b.bottom - b.top) * c.y, c.s);
  }
}

/** 地面：草地 + 一条亮边 + 几丛草 */
function drawGround(ctx: CanvasRenderingContext2D): void {
  const b = bounds;
  ctx.fillStyle = '#1f4a37';
  ctx.fillRect(0, b.bottom, W, H - b.bottom);
  ctx.fillStyle = '#2c6a4d';
  ctx.fillRect(0, b.bottom, W, 26);
  ctx.fillStyle = '#3f8f68';
  ctx.fillRect(0, b.bottom - 4, W, 8);

  // 草叶
  ctx.strokeStyle = 'rgba(90,190,140,.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const x = ((i * 137) % W) + 8;
    const h = 10 + ((i * 53) % 16);
    ctx.beginPath();
    ctx.moveTo(x, b.bottom + 4);
    ctx.lineTo(x + 4, b.bottom - h);
    ctx.stroke();
  }
}

function drawBalloon(ctx: CanvasRenderingContext2D, bl: Balloon): void {
  const bob = Math.sin(bl.phase) * 4;
  const pulse = 1 + Math.sin(bl.phase * 1.7) * 0.03;
  const scale = (bl.r / BALLOON_BODY_RY) * pulse;
  const w = BALLOON_W * scale;
  const h = BALLOON_H * scale;
  const x = bl.x;
  const y = bl.y + bob;

  // 光晕：金色更亮，炸弹偏红
  const glowR = bl.r * (bl.kind === 'normal' ? 1.9 : 2.5);
  const glow = ctx.createRadialGradient(x, y, bl.r * 0.4, x, y, glowR);
  if (bl.kind === 'golden') {
    glow.addColorStop(0, 'rgba(255,209,102,.42)');
    glow.addColorStop(1, 'rgba(255,209,102,0)');
  } else if (bl.kind === 'bomb') {
    glow.addColorStop(0, 'rgba(255,90,90,.38)');
    glow.addColorStop(1, 'rgba(255,90,90,0)');
  } else {
    glow.addColorStop(0, 'rgba(255,255,255,.14)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
  }
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, glowR, 0, Math.PI * 2);
  ctx.fill();

  // 精灵里球心在 (80, 84)，把球心对齐到 (x, y)
  const img = image('assets/balloon-' + BALLOON_FILES[bl.color] + '.png');
  if (!ready(img)) return;
  ctx.drawImage(img, x - BALLOON_BODY_CX * scale, y - BALLOON_BODY_CY * scale, w, h);

  // 特殊标记
  if (bl.kind === 'golden') {
    text(ctx, 'sans-serif', '★', x, y - bl.r * 0.1, bl.r * 0.8, '#fff3c4');
  } else if (bl.kind === 'bomb') {
    text(ctx, 'sans-serif', '✖', x, y - bl.r * 0.1, bl.r * 0.8, '#2a1020');
  }
}

function drawKitten(ctx: CanvasRenderingContext2D, kt: Kitten): void {
  const img = image('assets/cat-' + kt.kind + '.png');
  if (!ready(img)) return;
  const h = KITTEN_DRAW_H;
  const w = h * (img.naturalWidth / img.naturalHeight);
  const tilt = Math.sin(kt.phase) * 0.1;
  ctx.save();
  ctx.translate(kt.x, kt.y);
  ctx.rotate(tilt);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawArrow(ctx: CanvasRenderingContext2D, ar: Arrow): void {
  const sp = Math.hypot(ar.vx, ar.vy) || 1;
  const ux = ar.vx / sp;
  const uy = ar.vy / sp;
  const rot = Math.atan2(ar.vy, ar.vx);
  // 拖尾：三个渐隐的残影
  for (let i = 3; i >= 1; i--) {
    const d = i * 26;
    ctx.globalAlpha = 0.16 * (4 - i) / 3;
    drawSprite(ctx, 'assets/arrow.png', ar.x - ux * d, ar.y - uy * d, ARROW_W * 1.15, ARROW_H * 1.15, rot);
  }
  ctx.globalAlpha = 1;
  drawSprite(ctx, 'assets/arrow.png', ar.x, ar.y, ARROW_W * 1.15, ARROW_H * 1.15, rot);
}

function drawBow(ctx: CanvasRenderingContext2D): void {
  const pull = game.recoil * 12;
  drawSprite(ctx, 'assets/bow.png', game.bow.x + pull, game.bow.y, BOW_W, BOW_H);
  if (game.muzzle > 0) {
    ctx.fillStyle = 'rgba(255,225,150,' + (game.muzzle * 0.55).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(game.bow.x - 62, game.bow.y, 30 * game.muzzle + 8, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** 抬头：时间条、剩余秒数、这局接到的猫、连击 */
function drawHud(ctx: CanvasRenderingContext2D, font: string): void {
  const b = bounds;
  const w = b.right - b.left;
  const cx = (b.left + b.right) / 2;
  const barH = 18;
  const by = b.top + 4;
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  roundRect(ctx, b.left, by, w, barH, barH / 2);
  ctx.fill();
  const ratio = Math.max(0, game.left / ROUND);
  ctx.fillStyle = ratio > 0.3 ? '#5ad2ff' : '#ff5c8a';
  roundRect(ctx, b.left, by, Math.max(barH, w * ratio), barH, barH / 2);
  ctx.fill();

  text(ctx, font, Math.ceil(game.left) + ' 秒', cx, by + 66, 52, '#fff');
  text(ctx, font, '接到 ' + game.cats + ' 只猫', cx, by + 128, 40, '#ffd166');

  // 连击：右上角，带弹跳
  if (game.combo >= 2) {
    const pop = 1 + game.comboPop * 0.25;
    ctx.save();
    ctx.translate(b.right - 8, by + 96);
    ctx.scale(pop, pop);
    text(ctx, font, '连击 x' + game.combo, 0, 0, 40, '#7efbf7');
    ctx.restore();
  }
}

/** 结算时的品种统计，一行紧凑文本（无障碍/日志用） */
export function breakdownText(): string {
  const parts = CAT_KINDS.filter((k) => game.breakdown[k] > 0).map((k) => catName(k) + ' ' + game.breakdown[k]);
  return parts.length ? parts.join(' · ') : '一只都没接到';
}

/**
 * 结算时按品种画猫：一种类型画一只猫 + 数量。
 * 一只都没接到时画一行提示。
 */
export function drawBreakdown(ctx: CanvasRenderingContext2D, font: string, cx: number, y: number): void {
  const entries = CAT_KINDS.filter((k) => game.breakdown[k] > 0);
  if (!entries.length) {
    text(ctx, font, '一只都没接到', cx, y, 32, 'rgba(255,255,255,.75)');
    return;
  }
  const cell = Math.min(120, 480 / entries.length);
  const size = Math.min(84, cell * 0.78);
  const total = entries.length * cell;
  const startX = cx - total / 2 + cell / 2;
  entries.forEach((kind, i) => {
    const x = startX + i * cell;
    const img = image('assets/cat-' + kind + '.png');
    if (ready(img)) {
      const h = size;
      const w = h * (img.naturalWidth / img.naturalHeight);
      ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
    }
    text(ctx, font, '×' + game.breakdown[kind], x, y + size / 2 + 22, 30, '#ffd166');
  });
}

function catName(kind: CatKind): string {
  switch (kind) {
    case 'orange':
      return '橘猫';
    case 'grey':
      return '灰猫';
    case 'yellow':
      return '黄猫';
    case 'purple':
      return '紫猫';
    case 'green':
      return '青猫';
    case 'pink':
      return '粉猫';
  }
}

/** 场地、天空、地面、气球、猫、箭、弓和特效 */
export function drawFrame(ctx: CanvasRenderingContext2D, font: string): void {
  drawSky(ctx);
  drawGround(ctx);

  for (let i = 0; i < game.balloons.length; i++) drawBalloon(ctx, game.balloons[i]);
  for (let i = 0; i < game.kittens.length; i++) drawKitten(ctx, game.kittens[i]);
  for (let i = 0; i < game.arrows.length; i++) drawArrow(ctx, game.arrows[i]);
  drawBow(ctx);

  for (let i = 0; i < game.effects.length; i++) {
    const ef = game.effects[i];
    const alpha = Math.max(0, 1 - ef.t / ef.life);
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
      ctx.globalAlpha = alpha;
      const grow = 1 + (1 - alpha) * 0.35;
      ctx.save();
      ctx.translate(ef.x, ef.y);
      ctx.scale(grow, grow);
      text(ctx, font, ef.text, 0, 0, ef.size || 40, ef.color);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  drawHud(ctx, font);

  // 命中闪光
  if (game.flash > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + (game.flash * 0.16).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

/** 受击抖动的位移，画之前套在变换上 */
export function shakeOffset(): Point {
  if (game.shake <= 0) return { x: 0, y: 0 };
  const s = game.shake * 11;
  return {
    x: (Math.random() - 0.5) * s + game.shakeDir.x * s * 0.35,
    y: (Math.random() - 0.5) * s + game.shakeDir.y * s * 0.35,
  };
}

/** 给场景用的宿主对象类型别名（避免循环依赖） */
export type { App };
