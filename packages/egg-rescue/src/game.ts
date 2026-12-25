// 《拯救蛋仔》共享规则、数值和画法。
// 蛋仔挂在气球下面往上飘，玩家点一下放箭；气球被打爆，蛋仔掉回岛上就算救到。
// 一局 10 秒，结束显示这局救到几只，并按六小只分开统计、点亮图鉴。
// 规则和这一局的进度都放这里，Feed、详情页两个场景共用；模块只执行一次，
// 所以 Feed 玩到一半进详情页能接着这一局。这里不接输入。
import { play, isMuted } from './audio';
import { EGGS, EGG_KEYS, eggName } from './codex';
import { TUNING, difficultyAt } from './tuning';

const { stage, round, balloon, egg, arrow, bow, feel, combo, effects } = TUNING;

export const W = stage.width;
export const H = stage.height;
export const ROUND = round.duration;

const BALLOON_R = balloon.radius;
const EGG_R = egg.radius;
const EGG_DRAW_H = egg.drawHeight;
const EGG_HANG_GAP = egg.hangGap;
const ARROW_SPEED = arrow.speed;
const ARROW_LIFE = arrow.life;
const MAX_BALLOONS = balloon.max;
const MAX_ARROWS = arrow.max;
const MAX_EGGS = egg.max;
const MAX_EFFECTS = effects.max;

// 打击感：命中瞬间冻结这么久（秒），让「爆」有重量
const HIT_STOP = feel.hitStop;
// 连击加成：每 5 连击多送 1 只蛋仔
const COMBO_BONUS_EVERY = combo.bonusEvery;

// 精灵图尺寸（与 cat-balloon/tools 输出的气球图一致）
const BALLOON_W = 160;
const BALLOON_H = 220;
const BALLOON_BODY_CX = 80;
const BALLOON_BODY_CY = 84;
const BALLOON_BODY_RY = 72;
const ARROW_W = 160;
const ARROW_H = 48;
const BOW_W = 192;
const BOW_H = 192;

const BALLOON_FILES = ['rose', 'amber', 'sky', 'violet', 'mint', 'coral', 'azure', 'honey', 'lilac', 'jade', 'blush'];

// 每种气球的主色。爆开时碎片用这个颜色，看起来是「那只气球碎了」而不是通用黄点
const BALLOON_TINTS = ['#e04a7a', '#e0a020', '#3a7ad0', '#8a5ad0', '#3aa060', '#e06060', '#4090d0', '#e0c040', '#b080e0', '#70b050', '#e080a0'];

// 背景星空：模块加载时一次性生成，避免每帧随机抖动
const STARS = [];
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
  EGG_KEYS.forEach((key) => image('assets/egg-' + key + '.png'));
  BALLOON_FILES.forEach((name) => image('assets/balloon-' + name + '.png'));
  image('assets/arrow.png');
  image('assets/bow.png');
}

function drawSprite(ctx, src, x, y, w, h, rot = 0) {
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

// 二创配饰：配色取自 danzai/t1电子头显、t2像素眼镜 的官方贴图，
// 官方图是 3D UV 展开图不能直接贴，这里按配色重绘成 2D 像素风
function drawAccessory(ctx, kind, h, w, offsetY) {
  // 每只蛋仔的 pose 构图不同，脸的高度用 codex 里的 accessoryY 单独校准
  const cy = -h * (offsetY || 0.12);
  if (kind === 'glasses') {
    // 像素眼镜：紫粉镜框 + 青色镜片高光
    const lensW = w * 0.27;
    const lensH = h * 0.105;
    const gap = w * 0.055;
    ctx.fillStyle = '#c040a0';
    ctx.fillRect(-lensW - gap / 2, cy - lensH / 2, lensW, lensH);
    ctx.fillRect(gap / 2, cy - lensH / 2, lensW, lensH);
    ctx.fillRect(-gap / 2, cy - lensH * 0.14, gap, lensH * 0.28);
    ctx.fillStyle = '#40e0e0';
    ctx.fillRect(-lensW + 3, cy - lensH / 2 + 3, lensW * 0.42, lensH * 0.26);
    ctx.fillRect(gap / 2 + 3, cy - lensH / 2 + 3, lensW * 0.36, lensH * 0.24);
  } else if (kind === 'visor') {
    // 电子头显：深色横条 + 青绿发光边
    const vw = w * 0.64;
    const vh = h * 0.125;
    ctx.fillStyle = '#2a2a3a';
    ctx.fillRect(-vw / 2, cy - vh / 2, vw, vh);
    ctx.fillStyle = '#40e0c0';
    ctx.fillRect(-vw / 2 + 4, cy - vh / 2 + 4, vw - 8, 3);
    ctx.fillRect(-vw / 2 + 4, cy + vh / 2 - 7, vw - 8, 3);
    ctx.fillStyle = 'rgba(64,224,192,.32)';
    ctx.fillRect(-vw * 0.32, cy - vh * 0.16, vw * 0.26, vh * 0.32);
  }
}

/** 画一只蛋仔，h 是绘制高度，rot 是倾斜弧度，options.alpha 用来画未点亮的灰影 */
function drawEgg(ctx, key, x, y, h, rot = 0, options: { alpha?: number } = {}) {
  const img = image('assets/egg-' + key + '.png');
  if (!ready(img)) return;
  const alpha = options.alpha == null ? 1 : options.alpha;
  const w = h * (img.naturalWidth / img.naturalHeight);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  if (alpha > 0.5) {
    const egg = EGGS.find((e) => e.key === key);
    if (egg && egg.accessory) drawAccessory(ctx, egg.accessory, h, w, egg.accessoryY);
  }
  ctx.restore();
}

// ---------------- 游戏状态 ----------------

export const game = {
  state: 'ready',
  eggs: 0,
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
  breakdown: {},
  // 打击感与统计
  combo: 0,
  maxCombo: 0,
  hits: 0,
  misses: 0,
  hitStop: 0,
  flash: 0,
  comboPop: 0,
  shakeDir: { x: 0, y: 0 },
  /** 本局新点亮的蛋仔（结算时提示） */
  newUnlocks: [],
  /** 蛋仔求助飘字的计时器 */
  sosTimer: 0,
  /** ready 态的展示气球 */
  demo: { x: 360, y: 760, phase: 0 },
};

EGG_KEYS.forEach((key) => {
  game.breakdown[key] = 0;
});

// 两个场景共用的场地矩形（设计坐标），由 main.js 的安全区布局给出
let bounds = { left: 56, top: 196, right: W * 0.8, bottom: H * 0.75 };

// 几朵慢慢飘的云，位置用设计坐标的比例
const clouds = [
  { x: 0.18, y: 0.1, s: 1.0, sp: 5 },
  { x: 0.62, y: 0.17, s: 0.72, sp: 8 },
  { x: 0.4, y: 0.27, s: 0.55, sp: 6 },
];

export function setBounds(b) {
  if (b && b.right - b.left > 100 && b.bottom - b.top > 200) bounds = b;
  layoutBow();
  layoutDemo();
}

export function getBounds() {
  return bounds;
}

function layoutBow() {
  const w = bounds.right - bounds.left;
  const h = bounds.bottom - bounds.top;
  game.bow.x = bounds.right - Math.min(74, w * 0.16);
  game.bow.y = bounds.bottom - Math.min(92, h * 0.09);
}

function layoutDemo() {
  const cx = (bounds.left + bounds.right) / 2;
  game.demo.x = cx;
  game.demo.y = bounds.top + (bounds.bottom - bounds.top) * 0.36;
}

// ---------------- 规则 ----------------

export function start() {
  game.state = 'play';
  game.eggs = 0;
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
  game.newUnlocks.length = 0;
  game.sosTimer = 1.2;
  EGG_KEYS.forEach((key) => {
    game.breakdown[key] = 0;
  });
  layoutBow();
}

function endRound(profile) {
  game.state = 'over';
  game.newBest = game.eggs > (profile ? profile.best : 0);
  if (profile) profile.record(game.eggs);
  game.balloons.length = 0; // 剩下的气球直接清掉，已经掉下来的蛋仔继续落地计数
  play('over', 0.8);
}

/** 气球种类：普通 / 金色（+3 蛋仔）/ 炸弹（-2 秒） */
function spawnBalloon() {
  const d = difficultyAt(game.progress);
  const r = BALLOON_R * (balloon.radiusJitter[0] + Math.random() * (balloon.radiusJitter[1] - balloon.radiusJitter[0]));
  const x = bounds.left + r + Math.random() * Math.max(1, bounds.right - bounds.left - r * 2);
  const roll = Math.random();
  let kind = 'normal';
  // 越到后面特殊气球越多（难度表里的 special 列）
  const special = d.special;
  if (roll < special * 0.55) kind = 'golden';
  else if (roll < special) kind = 'bomb';
  game.balloons.push({
    x,
    y: bounds.top - r - 40,
    r,
    speed: d.speed + Math.random() * TUNING.difficultySpeedJitter,
    sway: balloon.swayMin + Math.random() * (balloon.swayMax - balloon.swayMin),
    phase: Math.random() * Math.PI * 2,
    color: Math.floor(Math.random() * BALLOON_FILES.length),
    kind,
    // 挂在下面的蛋仔：金色气球挂稀有的，炸弹不挂
    eggKey: kind === 'bomb' ? null : EGG_KEYS[Math.floor(Math.random() * EGG_KEYS.length)],
  });
}

function addPopup(x, y, text, color, size) {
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

function burst(x, y, color, count, power) {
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

/** 蛋仔从气球下面掉出来的起始位置 */
function hangY(bl) {
  return bl.y + bl.r + EGG_DRAW_H / 2 - EGG_HANG_GAP;
}

function dropEgg(x, y, key) {
  game.kittens.push({
    x,
    y,
    vx: (Math.random() - 0.5) * egg.horizontalJitter,
    vy: egg.initialFallSpeed,
    r: EGG_R,
    phase: Math.random() * Math.PI * 2,
    kind: key,
  });
  if (game.kittens.length > MAX_EGGS) game.kittens.shift();
}

function popBalloon(index) {
  const bl = game.balloons[index];
  if (!bl) return;
  game.balloons.splice(index, 1);

  const isGolden = bl.kind === 'golden';
  const isBomb = bl.kind === 'bomb';
  const color = isGolden ? TUNING.palette.accent.gold : isBomb ? TUNING.palette.accent.danger : BALLOON_TINTS[bl.color] || '#ffe9a8';

  // 气球皮：缩放 + 淡出，替代原来的瞬移消失
  game.effects.push({
    kind: 'pop',
    x: bl.x,
    y: bl.y,
    vx: 0,
    vy: 0,
    r: bl.r,
    color: bl.color,
    text: '',
    t: 0,
    life: 0.2,
    size: 0,
    balloonKind: bl.kind,
  });

  burst(bl.x, bl.y, color, isGolden ? effects.burstGolden : effects.burstNormal, isGolden ? effects.burstPowerGolden : effects.burstPowerNormal);
  game.shake = isGolden ? 1.3 : isBomb ? 1.6 : 1;
  game.shakeDir = { x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2 };
  game.hitStop = HIT_STOP;
  game.flash = isGolden ? feel.goldenFlash : feel.hitStopFlash;

  if (isBomb) {
    // 炸弹：扣时间，不掉蛋仔
    game.left = Math.max(0, game.left - 2);
    game.combo = 0;
    game.misses += 1;
    addPopup(bl.x, bl.y - 10, '-2 秒', '#ff6b6b', 44);
    play('pop', 0.9);
    return;
  }

  // 蛋仔从气球下面掉出来
  const key = bl.eggKey || EGG_KEYS[Math.floor(Math.random() * EGG_KEYS.length)];
  dropEgg(bl.x, hangY(bl), key);

  game.hits += 1;
  game.combo += 1;
  if (game.combo > game.maxCombo) game.maxCombo = game.combo;
  game.comboPop = 1;

  if (isGolden) {
    // 金色气球：多掉一只（总共 2 只）。原来一次掉 3 只，同屏蛋仔容易堆成一片
    dropEgg(bl.x + 30, hangY(bl) - 18, EGG_KEYS[Math.floor(Math.random() * EGG_KEYS.length)]);
    addPopup(bl.x, bl.y, '+2 只', TUNING.palette.accent.cyan, 44);
    play('combo', 0.9);
  } else {
    play('rescue', 0.85);
  }
  play('pop', 0.7);
}

/** 放一支箭：从弓射向点击的位置。距离太近就不发射。 */
export function shoot(px, py) {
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

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function tick(dt, profile) {
  // 打击感：命中瞬间冻结，只衰减视觉
  if (game.hitStop > 0) {
    game.hitStop = Math.max(0, game.hitStop - dt);
    game.flash = Math.max(0, game.flash - dt * 3);
    return;
  }

  game.recoil = Math.max(0, game.recoil - dt * feel.recoilDecay);
  game.muzzle = Math.max(0, game.muzzle - dt * feel.muzzleDecay);
  game.shake = Math.max(0, game.shake - dt * feel.shakeDecay);
  game.flash = Math.max(0, game.flash - dt * feel.flashDecay);
  game.comboPop = Math.max(0, game.comboPop - dt * feel.comboPopDecay);
  game.demo.phase += dt * 1.6;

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

  // 蛋仔：重力下落，掉出屏幕底部就算救到
  for (let i = game.kittens.length - 1; i >= 0; i--) {
    const kt = game.kittens[i];
    kt.vy = Math.min(kt.vy + egg.gravity * dt, egg.maxFallSpeed);
    kt.x += kt.vx * dt;
    kt.y += kt.vy * dt;
    kt.phase += dt * 6;
    if (kt.y + EGG_DRAW_H / 2 > bounds.bottom + 10) {
      game.kittens.splice(i, 1);
      game.eggs += 1;
      game.breakdown[kt.kind] = (game.breakdown[kt.kind] || 0) + 1;
      // 蛋仔被救后的感谢，让玩家感到「是我救的」
      addPopup(kt.x, kt.y - 56, '谢谢你！', TUNING.palette.accent.gold, 30);
      // 图鉴：第一次救到这只蛋仔时点亮
      if (profile && profile.unlock(kt.kind)) {
        game.newUnlocks.push(kt.kind);
        addPopup(kt.x, bounds.bottom - 150, '图鉴点亮 · ' + eggName(kt.kind), '#7efbf7', 34);
      }
      // 连击奖励：每 5 连击多送 1 只
      if (game.combo > 0 && game.combo % COMBO_BONUS_EVERY === 0) {
        game.eggs += 1;
        addPopup(kt.x, bounds.bottom - 120, '连击奖励 +1', '#ffd166', 34);
        play('combo', 0.9);
      }
      game.effects.push({
        kind: 'text',
        x: kt.x,
        y: bounds.bottom - 46,
        vx: 0,
        vy: 0,
        r: 0,
        color: '#ffd166',
        text: '+1 只',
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

  // 蛋仔主动求助：挂着蛋仔的气球往下飘时，偶尔喊一声，让玩家知道「蛋仔才是主体」
  game.sosTimer -= dt;
  if (game.sosTimer <= 0) {
    game.sosTimer = 1.8 + Math.random() * 1.6;
    const hanging = game.balloons.filter((b) => b.eggKey);
    if (hanging.length) {
      const bl = hanging[Math.floor(Math.random() * hanging.length)];
      addPopup(bl.x, hangY(bl) - 52, '救救我！', TUNING.palette.accent.cyan, 30);
    }
  }

  game.left -= dt;
  game.progress = 1 - Math.max(0, game.left) / ROUND;
  if (game.left <= 0) {
    game.left = 0;
    endRound(profile);
    return;
  }
  game.spawnIn -= dt;
  if (game.spawnIn <= 0 && game.balloons.length < MAX_BALLOONS) {
    spawnBalloon();
    game.spawnIn = difficultyAt(game.progress).spawn;
  }
}

/** 还有动画在跑吗？没有就停掉帧循环，等下一次输入再画。 */
export function busy() {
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

/** 开始 / 再来一局按钮：贴场地底部居中，避开右下角的弓 */
export function buttonRect() {
  const w = Math.min(400, (bounds.right - bounds.left) * 0.8);
  const h = 112;
  return { x: (bounds.left + bounds.right) / 2 - w / 2, y: bounds.bottom - h - 36, w, h };
}

export function inside(p, r) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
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
  // 按下：整体缩到 0.96 并下沉 4px，抬手回弹
  const scale = pressed ? 0.96 : 1;
  const dy = pressed ? 4 : 0;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2 + dy;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = pressed ? TUNING.palette.button.press : TUNING.palette.button.base;
  roundRect(ctx, -r.w / 2, -r.h / 2, r.w, r.h, r.h / 2);
  ctx.fill();
  ctx.restore();
  text(ctx, font, label, cx, cy, 46, TUNING.palette.text.primary);
}

/** 背景铺满全屏：用色带代替每帧创建渐变，安卓宿主上更稳 */
export function drawBackground(ctx, canvas) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const w = canvas.width;
  const h = canvas.height;
  const bands = ['#0b1430', '#111d42', '#182756', '#20326a', '#2a3f7d', '#354d8f'];
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, Math.floor((h * i) / bands.length), w, Math.floor(h / bands.length) + 1);
  }
}

function drawCloud(ctx, cx, cy, s) {
  ctx.fillStyle = 'rgba(255,255,255,.10)';
  ctx.beginPath();
  ctx.arc(cx, cy, 34 * s, 0, Math.PI * 2);
  ctx.arc(cx + 38 * s, cy + 8 * s, 26 * s, 0, Math.PI * 2);
  ctx.arc(cx - 38 * s, cy + 10 * s, 22 * s, 0, Math.PI * 2);
  ctx.arc(cx + 8 * s, cy - 20 * s, 24 * s, 0, Math.PI * 2);
  ctx.fill();
}

/** 蛋仔岛的摩天轮剪影：一眼看出这是蛋仔岛 */
function drawFerrisWheel(ctx, cx, cy, r) {
  ctx.save();
  ctx.strokeStyle = 'rgba(140,190,255,.20)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }
  // 座舱
  ctx.fillStyle = 'rgba(160,205,255,.30)';
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // 支架
  ctx.strokeStyle = 'rgba(140,190,255,.16)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy + r * 1.5);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx + r * 0.55, cy + r * 1.5);
  ctx.stroke();
  ctx.restore();
}

// 暗角：预渲染一次，每帧 drawImage，给画面加景深
let vignetteCache = null;

function vignette() {
  if (vignetteCache) return vignetteCache;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  g.globalAlpha = 1;
  const grad = g.createRadialGradient(size / 2, size / 2, size * 0.22, size / 2, size / 2, size * 0.72);
  grad.addColorStop(0, 'rgba(4,8,24,0)');
  grad.addColorStop(1, 'rgba(4,8,24,.55)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  vignetteCache = c;
  return c;
}

// 网点纹理：预渲染一张 48×48 的圆点图，用 pattern 平铺，给背景加一层印刷质感
let halftoneCache = null;
let halftonePattern = null;

function halftone() {
  if (halftoneCache) return halftoneCache;
  const size = 48;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  g.globalAlpha = 1;
  g.fillStyle = 'rgba(255,255,255,.045)';
  g.beginPath();
  g.arc(size / 2, size / 2, 2.4, 0, Math.PI * 2);
  g.fill();
  halftoneCache = c;
  return c;
}

function drawHalftone(ctx) {
  if (!halftonePattern) halftonePattern = ctx.createPattern(halftone(), 'repeat');
  if (!halftonePattern) return;
  ctx.fillStyle = halftonePattern;
  ctx.fillRect(0, 0, W, H);
}

/** 天空：星星、月亮、远山、摩天轮 */
function drawSky(ctx) {
  const b = bounds;
  const now = performance.now() / 1000;
  ctx.globalAlpha = 1;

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

  // 摩天轮：放在左侧远景，不挡玩法
  drawFerrisWheel(ctx, b.left + (b.right - b.left) * 0.2, b.top + (b.bottom - b.top) * 0.42, 92);

  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    const drift = now * c.sp;
    const span = b.right - b.left + 240;
    const x = b.left - 120 + ((((c.x * span + drift) % span) + span) % span);
    drawCloud(ctx, x, b.top + (b.bottom - b.top) * c.y, c.s);
  }

  // 网点纹理叠在天空最上层，给背景加印刷质感
  drawHalftone(ctx);
}

/** 地面：草地 + 一条亮边 + 几丛草 */
function drawGround(ctx) {
  const b = bounds;
  ctx.fillStyle = '#1f4a37';
  ctx.fillRect(0, b.bottom, W, H - b.bottom);
  ctx.fillStyle = '#2c6a4d';
  ctx.fillRect(0, b.bottom, W, 26);
  ctx.fillStyle = '#3f8f68';
  ctx.fillRect(0, b.bottom - 4, W, 8);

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

// 光晕预渲染：三种各一张 256×256 离屏画布，绘制时只做 drawImage，
// 避免每帧 createRadialGradient（安卓宿主跨帧缓存渐变容易出残影，也加重 GC）
const glowCache = {};

function glowSprite(kind) {
  const cached = glowCache[kind];
  if (cached) return cached;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  const half = size / 2;
  const grad = g.createRadialGradient(half, half, size * 0.08, half, half, half);
  if (kind === 'golden') {
    grad.addColorStop(0, 'rgba(255,209,102,.42)');
    grad.addColorStop(1, 'rgba(255,209,102,0)');
  } else if (kind === 'bomb') {
    grad.addColorStop(0, 'rgba(255,90,90,.38)');
    grad.addColorStop(1, 'rgba(255,90,90,0)');
  } else {
    grad.addColorStop(0, 'rgba(255,255,255,.14)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  glowCache[kind] = canvas;
  return canvas;
}

// 四角星：蛋仔岛风格的高光装饰，属于二创元素
function drawStar(ctx, cx, cy, spikes, outer, inner) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outer);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outer, cy + Math.sin(rot) * outer);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * inner, cy + Math.sin(rot) * inner);
    rot += step;
  }
  ctx.closePath();
  ctx.fill();
}

// 气球皮残影：爆开瞬间按原尺寸画一次，交给调用方做缩放和淡出
function drawBalloonSprite(ctx, color, x, y, r, alpha) {
  const scale = r / BALLOON_BODY_RY;
  const img = image('assets/balloon-' + BALLOON_FILES[color] + '.png');
  if (!ready(img)) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x - BALLOON_BODY_CX * scale, y - BALLOON_BODY_CY * scale, BALLOON_W * scale, BALLOON_H * scale);
  ctx.restore();
}

function drawBalloon(ctx, bl) {
  const bob = Math.sin(bl.phase) * 4;
  const pulse = 1 + Math.sin(bl.phase * 1.7) * 0.03;
  const scale = (bl.r / BALLOON_BODY_RY) * pulse;
  const w = BALLOON_W * scale;
  const h = BALLOON_H * scale;
  const x = bl.x;
  const y = bl.y + bob;

  // 挂在下面的蛋仔：先画，让气球压住头顶一点
  if (bl.eggKey) {
    const sway = Math.sin(bl.phase * 1.3) * 0.08;
    drawEgg(ctx, bl.eggKey, x, hangY(bl) + bob, EGG_DRAW_H, sway);
  }

  // 光晕：金色更亮，炸弹偏红。预渲染成离屏画布，避免每帧新建渐变对象
  const glowR = bl.r * (bl.kind === 'normal' ? 1.9 : 2.5);
  const glow = glowSprite(bl.kind);
  if (glow) ctx.drawImage(glow, x - glowR, y - glowR, glowR * 2, glowR * 2);

  // 精灵里球心在 (80, 84)，把球心对齐到 (x, y)
  const img = image('assets/balloon-' + BALLOON_FILES[bl.color] + '.png');
  if (!ready(img)) return;
  ctx.drawImage(img, x - BALLOON_BODY_CX * scale, y - BALLOON_BODY_CY * scale, w, h);

  if (bl.kind === 'golden') {
    text(ctx, 'sans-serif', '★', x, y - bl.r * 0.1, bl.r * 0.8, '#fff3c4');
  } else if (bl.kind === 'bomb') {
    text(ctx, 'sans-serif', '✖', x, y - bl.r * 0.1, bl.r * 0.8, '#2a1020');
  }

  // 二创高光：气球左上角一颗四角星，让官方气球素材不再与官号画面一致
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#ffffff';
  drawStar(ctx, x - bl.r * 0.34, y - bl.r * 0.4, 4, bl.r * 0.22, bl.r * 0.075);
  ctx.restore();
}

function drawFallingEgg(ctx, kt) {
  const tilt = Math.sin(kt.phase) * 0.1;
  drawEgg(ctx, kt.kind, kt.x, kt.y, EGG_DRAW_H, tilt);
}

function drawArrow(ctx, ar) {
  const sp = Math.hypot(ar.vx, ar.vy) || 1;
  const ux = ar.vx / sp;
  const uy = ar.vy / sp;
  const rot = Math.atan2(ar.vy, ar.vx);
  for (let i = 3; i >= 1; i--) {
    const d = i * 26;
    ctx.globalAlpha = (0.16 * (4 - i)) / 3;
    drawSprite(ctx, 'assets/arrow.png', ar.x - ux * d, ar.y - uy * d, ARROW_W * 1.15, ARROW_H * 1.15, rot);
  }
  ctx.globalAlpha = 1;
  drawSprite(ctx, 'assets/arrow.png', ar.x, ar.y, ARROW_W * 1.15, ARROW_H * 1.15, rot);
}

function drawBow(ctx) {
  const pull = game.recoil * 12;
  drawSprite(ctx, 'assets/bow.png', game.bow.x + pull, game.bow.y, BOW_W, BOW_H);
  if (game.muzzle > 0) {
    ctx.fillStyle = 'rgba(255,225,150,' + (game.muzzle * 0.55).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(game.bow.x - 62, game.bow.y, 30 * game.muzzle + 8, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** 静音按钮：场地右上角，和左侧 HUD 底板并排不重叠 */
export function muteRect() {
  const size = 88;
  return { x: bounds.right - size - 8, y: bounds.top + 10, w: size, h: size };
}

export function drawMuteButton(ctx, font) {
  const r = muteRect();
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const muted = isMuted();
  ctx.fillStyle = muted ? 'rgba(60,20,34,.62)' : 'rgba(8,14,34,.5)';
  ctx.beginPath();
  ctx.arc(cx, cy, r.w / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = muted ? 'rgba(255,107,107,.7)' : 'rgba(126,251,247,.45)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 喇叭
  ctx.fillStyle = muted ? 'rgba(255,255,255,.72)' : '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx - 20, cy - 9);
  ctx.lineTo(cx - 9, cy - 9);
  ctx.lineTo(cx + 3, cy - 21);
  ctx.lineTo(cx + 3, cy + 21);
  ctx.lineTo(cx - 9, cy + 9);
  ctx.lineTo(cx - 20, cy + 9);
  ctx.closePath();
  ctx.fill();

  if (muted) {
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

/** 抬头：时间条、剩余秒数、这局救到的蛋仔、连击。只在游戏进行中画，
 *  否则会和 Feed / 详情页顶部的标题、副标题叠在一起。 */
function drawHud(ctx, font) {
  if (game.state !== 'play') return;
  const b = bounds;
  const w = b.right - b.left;
  const barH = 18;
  const by = b.top + 4;
  const hudW = w - 104; // 右侧留给静音按钮
  const hudCx = b.left + hudW / 2;
  // 半透明底板：气球飘到顶部时文字仍然看得清
  ctx.fillStyle = TUNING.palette.hud;
  roundRect(ctx, b.left, by - 10, hudW, 178, 24);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  roundRect(ctx, b.left + 10, by, hudW - 20, barH, barH / 2);
  ctx.fill();
  const ratio = Math.max(0, game.left / ROUND);
  ctx.fillStyle = ratio > 0.3 ? TUNING.palette.accent.time : TUNING.palette.accent.timeLow;
  roundRect(ctx, b.left + 10, by, Math.max(barH, (hudW - 20) * ratio), barH, barH / 2);
  ctx.fill();

  text(ctx, font, Math.ceil(game.left) + ' 秒', hudCx, by + 60, 52, TUNING.palette.text.primary);
  text(ctx, font, '救到 ' + game.eggs + ' 只蛋仔', hudCx, by + 116, 38, TUNING.palette.accent.gold);

  if (game.combo >= combo.showFrom) {
    const pop = 1 + game.comboPop * feel.comboPopScale;
    ctx.save();
    ctx.translate(hudCx, by + 164);
    ctx.scale(pop, pop);
    text(ctx, font, '连击 x' + game.combo, 0, 0, 40, TUNING.palette.accent.cyan);
    ctx.restore();
  }
}

/** ready 态：一只蛋仔挂在气球下轻轻晃，点一下就开打 */
export function drawDemo(ctx, font) {
  const d = game.demo;
  const bob = Math.sin(d.phase) * 10;
  const bl = { x: d.x, y: d.y + bob, r: BALLOON_R * 1.5, phase: d.phase, kind: 'normal', color: 0, eggKey: 'yellow' };
  drawBalloon(ctx, bl);
  text(ctx, font, '点一下，射爆气球', d.x, d.y + 300, 40, 'rgba(255,255,255,.92)');
  text(ctx, font, '蛋仔掉回岛上就算救到', d.x, d.y + 356, 32, 'rgba(255,255,255,.7)');
}

/** 结算评价档位：给「差一只就满连击」的不服气留个抓手 */
export function rankFor(eggs) {
  if (eggs >= 12) return { title: '六小只全员救援', color: '#7efbf7' };
  if (eggs >= 8) return { title: '蛋仔守护者', color: '#ffd166' };
  if (eggs >= 4) return { title: '渐入佳境', color: '#ffffff' };
  return { title: '手忙脚乱', color: 'rgba(255,255,255,.7)' };
}

/** 结算时的品种统计，一行紧凑文本（无障碍/日志用） */
export function breakdownText() {
  const parts = EGGS.filter((e) => game.breakdown[e.key] > 0).map((e) => e.name + ' ' + game.breakdown[e.key]);
  return parts.length ? parts.join(' · ') : '一只都没救到';
}

/**
 * 结算图鉴：六只蛋仔排一行，点亮的画彩色 + 名字，没点亮的画暗盘 + 问号。
 * 未点亮也要看得见格子，否则玩家不知道有东西可收集。
 */
export function drawCodex(ctx, font, cx, y, profile, cellW) {
  const cell = cellW || Math.min(112, 480 / EGGS.length);
  const size = Math.min(84, cell * 0.72);
  const total = EGGS.length * cell;
  const startX = cx - total / 2 + cell / 2;
  EGGS.forEach((egg, i) => {
    const x = startX + i * cell;
    const got = profile ? profile.has(egg.key) : false;
    if (got) {
      drawEgg(ctx, egg.key, x, y, size);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      ctx.beginPath();
      ctx.arc(x, y, size * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.30)';
      ctx.lineWidth = 3;
      ctx.stroke();
      text(ctx, font, '？', x, y, size * 0.62, 'rgba(255,255,255,.88)');
    }
    text(ctx, font, got ? egg.name : '未点亮', x, y + size / 2 + 24, 26, got ? egg.color : 'rgba(255,255,255,.55)');
  });
}

/** 本局各品种数量（详情页结算用） */
export function drawBreakdown(ctx, font, cx, y) {
  const entries = EGGS.filter((e) => game.breakdown[e.key] > 0);
  if (!entries.length) {
    text(ctx, font, '一只都没救到', cx, y, 32, 'rgba(255,255,255,.75)');
    return;
  }
  const cell = Math.min(120, 480 / entries.length);
  const size = Math.min(84, cell * 0.78);
  const total = entries.length * cell;
  const startX = cx - total / 2 + cell / 2;
  entries.forEach((egg, i) => {
    const x = startX + i * cell;
    drawEgg(ctx, egg.key, x, y, size);
    text(ctx, font, '×' + game.breakdown[egg.key], x, y + size / 2 + 22, 30, '#ffd166');
  });
}

/** 场地、天空、地面、气球、蛋仔、箭、弓和特效 */
export function drawFrame(ctx, font) {
  drawSky(ctx);
  drawGround(ctx);
  const vg = vignette();
  if (vg) ctx.drawImage(vg, 0, 0, W, H);

  for (let i = 0; i < game.balloons.length; i++) drawBalloon(ctx, game.balloons[i]);
  for (let i = 0; i < game.kittens.length; i++) drawFallingEgg(ctx, game.kittens[i]);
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
    } else if (ef.kind === 'pop') {
      // 气球皮：先放大再淡出，替掉原来的瞬移消失
      const k = Math.min(1, ef.t / ef.life);
      drawBalloonSprite(ctx, ef.color, ef.x, ef.y, ef.r * (1 + k * 0.55), 1 - k);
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
  drawMuteButton(ctx, font);

  if (game.flash > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + (game.flash * 0.16).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

/** 受击抖动的位移，画之前套在变换上 */
export function shakeOffset() {
  if (game.shake <= 0) return { x: 0, y: 0 };
  const s = game.shake * feel.shakePower;
  return {
    x: (Math.random() - 0.5) * s + game.shakeDir.x * s * 0.35,
    y: (Math.random() - 0.5) * s + game.shakeDir.y * s * 0.35,
  };
}
