// 《我是谁》共享规则、题目生成、布局和画法。
// 屏幕中央显示一只宝可梦的黑色剪影，下面 4 个名字选项，10 秒内点出正确名字。
// 一局 10 题，每题 10 秒；答对 +1 分，答错或超时显示正确答案后进入下一题。
// 规则和这一局的进度都放这里，Feed、详情页两个场景共用；模块只执行一次，
// 所以 Feed 玩到一半进详情页能接着这一局。这里不接输入。
import { play } from './audio';
import { POKEMON, padDex, type Pokemon } from './pokemon';
import type { App, Box, Point, Rect, Store } from './types';

export const TOTAL = 10; // 一局 10 题
export const PER_QUESTION = 10; // 每题 10 秒
export const OPTION_COUNT = 4; // 每题 4 个选项

export type Phase = 'ready' | 'playing' | 'reveal' | 'over';
export type Verdict = 'correct' | 'wrong' | 'timeout';

export interface Question {
  answer: Pokemon;
  options: Pokemon[];
  answerIndex: number;
}

export interface AnswerRecord {
  question: Question;
  /** 点中的选项下标，-1 表示没选（超时） */
  picked: number;
  verdict: Verdict;
}

export interface GameState {
  phase: Phase;
  questions: Question[];
  index: number;
  score: number;
  timeLeft: number;
  verdict: Verdict | null;
  /** 揭示动画已经过了多久（秒） */
  revealT: number;
  records: AnswerRecord[];
  newBest: boolean;
  paused: boolean;
}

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

export function spriteSrc(p: Pokemon, silhouette: boolean): string {
  return 'assets/pokemon/' + padDex(p.dex) + (silhouette ? '-sil.png' : '.png');
}

/** 预加载全部宝可梦的剪影和彩色图，首屏之前就绪 */
export function preloadSprites(): void {
  POKEMON.forEach((p) => {
    image(spriteSrc(p, true));
    image(spriteSrc(p, false));
  });
}

// ---------------- 游戏状态 ----------------

export const game: GameState = {
  phase: 'ready',
  questions: [],
  index: 0,
  score: 0,
  timeLeft: PER_QUESTION,
  verdict: null,
  revealT: 0,
  records: [],
  newBest: false,
  paused: false,
};

function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

/** 出一局题：每题随机抽 1 只答案 + 3 只干扰项，4 个选项随机排序 */
export function makeQuestions(): Question[] {
  const questions: Question[] = [];
  for (let i = 0; i < TOTAL; i++) {
    const answer = POKEMON[Math.floor(Math.random() * POKEMON.length)];
    const pool = POKEMON.filter((p) => p.dex !== answer.dex);
    shuffle(pool);
    const options: Pokemon[] = [answer];
    for (let k = 0; k < pool.length && options.length < OPTION_COUNT; k++) {
      options.push(pool[k]);
    }
    shuffle(options);
    questions.push({
      answer,
      options,
      answerIndex: options.findIndex((o) => o.dex === answer.dex),
    });
  }
  return questions;
}

export function start(): void {
  game.questions = makeQuestions();
  game.index = 0;
  game.score = 0;
  game.records = [];
  game.newBest = false;
  game.verdict = null;
  game.revealT = 0;
  game.phase = 'playing';
  game.timeLeft = PER_QUESTION;
}

export function current(): Question | null {
  return game.questions[game.index] ?? null;
}

/** 点中某个选项：立即判定，返回是否判定成功 */
export function pick(optionIndex: number): boolean {
  if (game.phase !== 'playing') return false;
  const q = current();
  if (!q || optionIndex < 0 || optionIndex >= q.options.length) return false;
  const correct = optionIndex === q.answerIndex;
  game.verdict = correct ? 'correct' : 'wrong';
  game.revealT = 0;
  if (correct) {
    game.score += 1;
    play('correct', 0.9);
  } else {
    play('wrong', 0.9);
  }
  game.records.push({ question: q, picked: optionIndex, verdict: game.verdict });
  game.phase = 'reveal';
  return true;
}

function timeout(): void {
  const q = current();
  if (!q) return;
  game.verdict = 'timeout';
  game.revealT = 0;
  play('timeout', 0.9);
  game.records.push({ question: q, picked: -1, verdict: 'timeout' });
  game.phase = 'reveal';
}

function revealHold(): number {
  return game.verdict === 'correct' ? 0.7 : 1.2;
}

function next(store: Store | null): void {
  game.index += 1;
  game.verdict = null;
  game.revealT = 0;
  if (game.index >= TOTAL) {
    game.phase = 'over';
    game.newBest = game.score > (store ? store.best : 0);
    if (store) store.recordBest(game.score);
    play('over', 0.8);
    return;
  }
  game.phase = 'playing';
  game.timeLeft = PER_QUESTION;
}

export function tick(dt: number, store: Store | null): void {
  if (game.paused) return;
  if (game.phase === 'playing') {
    game.timeLeft -= dt;
    if (game.timeLeft <= 0) {
      game.timeLeft = 0;
      timeout();
    }
    return;
  }
  if (game.phase === 'reveal') {
    game.revealT += dt;
    if (game.revealT >= revealHold()) next(store);
  }
}

/** 还有动画在跑吗？没有就停掉帧循环，等下一次输入再画。 */
export function busy(): boolean {
  return game.phase === 'playing' || game.phase === 'reveal';
}

export function pause(): void {
  game.paused = true;
}

export function resume(): void {
  game.paused = false;
}

// ---------------- 布局和命中 ----------------

export interface Layout {
  box: Rect;
  bar: Box;
  timeY: number;
  metaY: number;
  silhouette: { cx: number; cy: number; w: number; h: number };
  buttons: Box[];
  startBtn: Box;
  againBtn: Box;
  gridTop: number;
}

const DEFAULT_BOX: Rect = { left: 56, top: 196, right: 720 * 0.8, bottom: 1560 * 0.75 };

export function layout(box: Rect | null): Layout {
  const b = box && box.right - box.left > 100 && box.bottom - box.top > 200 ? box : DEFAULT_BOX;
  const w = b.right - b.left;
  const h = b.bottom - b.top;
  const pad = Math.min(28, w * 0.05);
  const bar: Box = { x: b.left + pad, y: b.top + 8, w: w - pad * 2, h: 16 };
  const timeY = bar.y + 66;
  const metaY = bar.y + 122;
  const silhouetteW = Math.min(300, w * 0.62);
  const silhouetteCY = b.top + h * 0.3;
  const gridTop = b.top + h * 0.5;
  const gridBottom = b.bottom - 14;
  const gap = 18;
  const btnW = (w - pad * 2 - gap) / 2;
  const btnH = (gridBottom - gridTop - gap) / 2;
  const buttons: Box[] = [];
  for (let i = 0; i < OPTION_COUNT; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    buttons.push({
      x: b.left + pad + col * (btnW + gap),
      y: gridTop + row * (btnH + gap),
      w: btnW,
      h: btnH,
    });
  }
  const wide = Math.min(340, w * 0.72);
  const startBtn: Box = {
    x: (b.left + b.right) / 2 - wide / 2,
    y: b.top + h * 0.6,
    w: wide,
    h: 108,
  };
  return {
    box: b,
    bar,
    timeY,
    metaY,
    silhouette: { cx: (b.left + b.right) / 2, cy: silhouetteCY, w: silhouetteW, h: silhouetteW },
    buttons,
    startBtn,
    againBtn: { x: startBtn.x, y: b.bottom - 122, w: startBtn.w, h: 108 },
    gridTop,
  };
}

export function inside(p: Point, r: Box): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

/** 命中选项下标，没命中返回 -1 */
export function hitOption(p: Point, lay: Layout): number {
  for (let i = 0; i < lay.buttons.length; i++) {
    if (inside(p, lay.buttons[i])) return i;
  }
  return -1;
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

/** 背景铺满全屏：用色带代替每帧创建渐变，安卓宿主上更稳 */
export function drawBackground(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const w = canvas.width;
  const h = canvas.height;
  const bands = ['#141026', '#1b1636', '#241d47', '#2e2559'];
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, Math.floor((h * i) / bands.length), w, Math.floor(h / bands.length) + 1);
  }
}

/** 按可用宽度收缩字号，保证名字完整显示 */
function fitSize(ctx: CanvasRenderingContext2D, font: string, str: string, maxW: number, size: number): number {
  let s = size;
  while (s > 24) {
    ctx.font = s + 'px ' + font;
    if (ctx.measureText(str).width <= maxW) break;
    s -= 2;
  }
  return s;
}

function drawSprite(
  ctx: CanvasRenderingContext2D,
  src: string,
  cx: number,
  cy: number,
  w: number,
): number {
  const img = image(src);
  if (!ready(img)) return 0;
  const scale = w / img.naturalWidth;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  return h;
}

function drawCheck(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.strokeStyle = '#3ddc84';
  ctx.lineWidth = Math.max(4, s * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.5, y);
  ctx.lineTo(x - s * 0.12, y + s * 0.38);
  ctx.lineTo(x + s * 0.52, y - s * 0.4);
  ctx.stroke();
}

function drawCross(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.strokeStyle = '#ff5c72';
  ctx.lineWidth = Math.max(4, s * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.4, y - s * 0.4);
  ctx.lineTo(x + s * 0.4, y + s * 0.4);
  ctx.moveTo(x + s * 0.4, y - s * 0.4);
  ctx.lineTo(x - s * 0.4, y + s * 0.4);
  ctx.stroke();
}

/** 顶部：倒计时进度条、剩余秒数、题号和得分 */
function drawHud(ctx: CanvasRenderingContext2D, font: string, lay: Layout): void {
  const bar = lay.bar;
  const ratio = Math.max(0, Math.min(1, game.timeLeft / PER_QUESTION));
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  roundRect(ctx, bar.x, bar.y, bar.w, bar.h, bar.h / 2);
  ctx.fill();
  ctx.fillStyle = ratio > 0.3 ? '#5ad2ff' : '#ff5c8a';
  roundRect(ctx, bar.x, bar.y, Math.max(bar.h, bar.w * ratio), bar.h, bar.h / 2);
  ctx.fill();

  const cx = (lay.box.left + lay.box.right) / 2;
  const seconds = Math.ceil(game.timeLeft);
  text(ctx, font, seconds + ' 秒', cx, lay.timeY, 46, ratio > 0.3 ? '#ffffff' : '#ff8fa8');
  text(
    ctx,
    font,
    '第 ' + (game.index + 1) + ' / ' + TOTAL + ' 题 · 答对 ' + game.score,
    cx,
    lay.metaY,
    30,
    'rgba(255,255,255,.78)',
  );
}

function drawSilhouette(ctx: CanvasRenderingContext2D, lay: Layout, q: Question): void {
  const s = lay.silhouette;
  const reveal = game.phase === 'reveal' ? Math.min(1, game.revealT / 0.22) : 0;
  drawSprite(ctx, spriteSrc(q.answer, true), s.cx, s.cy, s.w);
  if (reveal > 0) {
    ctx.globalAlpha = reveal;
    drawSprite(ctx, spriteSrc(q.answer, false), s.cx, s.cy, s.w);
    ctx.globalAlpha = 1;
  }
}

function drawOptions(ctx: CanvasRenderingContext2D, font: string, lay: Layout, q: Question): void {
  const reveal = game.phase === 'reveal';
  for (let i = 0; i < q.options.length; i++) {
    const b = lay.buttons[i];
    if (!b) continue;
    const opt = q.options[i];
    const isAnswer = i === q.answerIndex;
    const picked = reveal && game.verdict !== 'timeout' && game.records.length > 0
      ? game.records[game.records.length - 1].picked === i
      : false;
    let fill = 'rgba(255,255,255,.10)';
    let stroke = 'rgba(255,255,255,.28)';
    if (reveal && isAnswer) {
      fill = 'rgba(61,220,132,.22)';
      stroke = '#3ddc84';
    } else if (reveal && picked) {
      fill = 'rgba(255,92,114,.22)';
      stroke = '#ff5c72';
    } else if (reveal) {
      fill = 'rgba(255,255,255,.04)';
      stroke = 'rgba(255,255,255,.12)';
    }
    ctx.fillStyle = fill;
    roundRect(ctx, b.x, b.y, b.w, b.h, 22);
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = reveal && (isAnswer || picked) ? 4 : 2;
    roundRect(ctx, b.x, b.y, b.w, b.h, 22);
    ctx.stroke();

    const size = fitSize(ctx, font, opt.name, b.w - 28, 40);
    text(ctx, font, opt.name, b.x + b.w / 2, b.y + b.h / 2, size, reveal && !isAnswer && !picked ? 'rgba(255,255,255,.5)' : '#fff');
    if (reveal && isAnswer) drawCheck(ctx, b.x + b.w - 34, b.y + 34, 30);
    if (reveal && picked && !isAnswer) drawCross(ctx, b.x + b.w - 34, b.y + 34, 30);
  }
}

function verdictText(): string {
  if (game.verdict === 'correct') return '答对了！';
  if (game.verdict === 'wrong') return '答错了';
  return '时间到';
}

function verdictColor(): string {
  if (game.verdict === 'correct') return '#3ddc84';
  if (game.verdict === 'wrong') return '#ff5c72';
  return '#ffb020';
}

/** 详情页在揭示后额外显示的图鉴信息 */
export function drawDexInfo(ctx: CanvasRenderingContext2D, font: string, lay: Layout, q: Question): void {
  if (game.phase !== 'reveal') return;
  const y = lay.silhouette.cy + lay.silhouette.w * 0.56;
  text(ctx, font, '图鉴 #' + padDex(q.answer.dex) + ' · ' + q.answer.name, (lay.box.left + lay.box.right) / 2, y, 34, '#ffd166');
  const hint = q.answer.hint;
  const size = fitSize(ctx, font, hint, lay.box.right - lay.box.left - 60, 30);
  text(ctx, font, hint, (lay.box.left + lay.box.right) / 2, y + 48, size, 'rgba(255,255,255,.8)');
}

export function drawPlay(
  ctx: CanvasRenderingContext2D,
  font: string,
  lay: Layout,
  withDex: boolean,
): void {
  const q = current();
  drawHud(ctx, font, lay);
  if (!q) return;
  drawSilhouette(ctx, lay, q);
  if (game.phase === 'reveal') {
    const cx = (lay.box.left + lay.box.right) / 2;
    text(ctx, font, verdictText(), cx, lay.silhouette.cy - lay.silhouette.w * 0.62, 46, verdictColor());
    if (game.verdict !== 'correct' && !withDex) {
      text(ctx, font, '正确答案：' + q.answer.name, cx, lay.silhouette.cy + lay.silhouette.w * 0.56, 36, '#ffd166');
    }
    if (withDex) drawDexInfo(ctx, font, lay, q);
  }
  drawOptions(ctx, font, lay, q);
}

function drawButton(
  ctx: CanvasRenderingContext2D,
  font: string,
  label: string,
  r: Box,
  pressed: boolean,
): void {
  const pad = pressed ? 3 : 0;
  ctx.fillStyle = '#fe2c55';
  roundRect(ctx, r.x + pad, r.y + pad, r.w - pad * 2, r.h - pad * 2, (r.h - pad * 2) / 2);
  ctx.fill();
  text(ctx, font, label, r.x + r.w / 2, r.y + r.h / 2, 44, '#fff');
}

export function drawReady(ctx: CanvasRenderingContext2D, font: string, lay: Layout, pressed: boolean): void {
  const cx = (lay.box.left + lay.box.right) / 2;
  text(ctx, font, '我是谁', cx, lay.box.top + (lay.box.bottom - lay.box.top) * 0.26, 68, '#ffd166');
  text(ctx, font, '看剪影猜宝可梦', cx, lay.box.top + (lay.box.bottom - lay.box.top) * 0.36, 34, 'rgba(255,255,255,.86)');
  text(ctx, font, '一局 ' + TOTAL + ' 题 · 每题 ' + PER_QUESTION + ' 秒', cx, lay.box.top + (lay.box.bottom - lay.box.top) * 0.42, 30, 'rgba(255,255,255,.7)');
  drawButton(ctx, font, '开始挑战', lay.startBtn, pressed);
}

function wrongRecords(): AnswerRecord[] {
  return game.records.filter((r) => r.verdict !== 'correct');
}

export function drawOver(ctx: CanvasRenderingContext2D, font: string, lay: Layout, best: number, pressed: boolean): void {
  const cx = (lay.box.left + lay.box.right) / 2;
  const top = lay.box.top;
  text(ctx, font, (game.newBest ? '新纪录！' : '') + '答对 ' + game.score + ' / ' + TOTAL, cx, top + 56, 52, '#ffd166');
  text(ctx, font, '最高 ' + best + ' 分', cx, top + 112, 32, 'rgba(255,255,255,.82)');

  const wrong = wrongRecords();
  if (wrong.length === 0) {
    text(ctx, font, '全对！太厉害了', cx, top + 190, 40, '#3ddc84');
    drawButton(ctx, font, '再来一局', lay.againBtn, pressed);
    return;
  }
  text(ctx, font, '答错的题', cx, top + 168, 30, 'rgba(255,255,255,.72)');

  const cols = 3;
  const gap = 14;
  const areaW = lay.box.right - lay.box.left;
  const cellW = (areaW - gap * (cols - 1)) / cols;
  const cellH = Math.min(150, (lay.againBtn.y - (top + 196) - gap * 2) / 3);
  const listTop = top + 196;
  for (let i = 0; i < wrong.length && i < 9; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = lay.box.left + col * (cellW + gap);
    const y = listTop + row * (cellH + gap);
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    roundRect(ctx, x, y, cellW, cellH, 16);
    ctx.fill();
    const imgW = Math.min(cellW * 0.56, cellH * 0.52);
    drawSprite(ctx, spriteSrc(wrong[i].question.answer, true), x + cellW / 2, y + cellH * 0.36, imgW);
    const size = fitSize(ctx, font, wrong[i].question.answer.name, cellW - 12, 28);
    text(ctx, font, wrong[i].question.answer.name, x + cellW / 2, y + cellH - 22, size, '#fff');
  }
  if (wrong.length > 9) {
    text(ctx, font, '还有 ' + (wrong.length - 9) + ' 题', cx, listTop + 3 * (cellH + gap) - 8, 26, 'rgba(255,255,255,.7)');
  }
  drawButton(ctx, font, '再来一局', lay.againBtn, pressed);
}

/** 主绘制入口：按阶段画对应画面 */
export function drawFrame(ctx: CanvasRenderingContext2D, app: App, withDex: boolean, pressed: boolean): void {
  drawBackground(ctx, app.canvas);
  if (!app.box) return;
  app.applyDesignTransform(ctx);
  const lay = layout(app.box);
  if (game.phase === 'ready') {
    drawReady(ctx, app.font, lay, pressed);
  } else if (game.phase === 'over') {
    drawOver(ctx, app.font, lay, app.store.best, pressed);
  } else {
    drawPlay(ctx, app.font, lay, withDex);
  }
}
