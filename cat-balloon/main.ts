/// <reference path="./.dy/dy.d.ts" />
// 《拯救猫猫》：按互动内容容器规范（container.md）做的双场景 Canvas 2D 工程。
//   - Feed 页（scenes/feed.ts）和详情页（scenes/detail.ts）是同一个互动内容实例，共用画布和这一局的进度
//   - Feed 首屏上报后预加载详情分包，切到详情才读取并挂载
//   - 生命周期只用 dy.onLifecycleChange：注册时同步拿到当前场景，之后切页、切后台、回前台都走它
//   - 布局按 dy.getSafeArea() 的快照：在 safeArea 里、避开 avoidAreas；dy.onSafeAreaChange 到了就重排
//   - 同步初始化时先拿 dy.deferFeedReady() 的 ready，首个场景画出来、点按接好后调用它
// 通过全局 dy 使用已接入的能力（接口见 .dy/dy.d.ts）；文字绘制在画布上，中文字体随包提供（fonts/）。

import { createBestScore } from './cloud-progress';
import { pointerToCanvasUV } from './pointer-coordinates';
import { createScene as createFeedScene } from './scenes/feed';
import { preloadSprites } from './balloon';
import type { App, Rect, Store } from './types';
import type { LifecycleState, SafeAreaSnapshot } from './.dy/dy';

const ready = dy.deferFeedReady();

const TITLE = '拯救猫猫';
const W = 720;
const H = 1560;
const MIN_HIT = 88;
// 没有宿主快照时的保守留边（设计坐标，container.md「安全区」）
const FALLBACK: Rect = { left: 56, top: 196, right: W * 0.8, bottom: H * 0.75 };

// ---------------- 画布和坐标 ----------------
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);

interface View {
  dpr: number;
  scale: number;
  ox: number;
  oy: number;
}

const view: View = { dpr: 0, scale: 1, ox: 0, oy: 0 };

function applyCanvasSize(): boolean {
  const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
  const nextW = Math.max(1, Math.round(window.innerWidth * nextDpr));
  const nextH = Math.max(1, Math.round(window.innerHeight * nextDpr));
  if (view.dpr === nextDpr && canvas.width === nextW && canvas.height === nextH) return false;
  view.dpr = nextDpr;
  if (canvas.width !== nextW) canvas.width = nextW;
  if (canvas.height !== nextH) canvas.height = nextH;
  view.scale = Math.min(canvas.width / W, canvas.height / H);
  view.ox = (canvas.width - W * view.scale) / 2;
  view.oy = (canvas.height - H * view.scale) / 2;
  return true;
}

// 先确定主画布尺寸再取 2D 上下文，避免首屏重复重建底层 RenderBuffer。
applyCanvasSize();
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
let snapshot: SafeAreaSnapshot | null = dy.getSafeArea();
let box: Rect | null = layoutBox();
let font = 'sans-serif';

// 逻辑像素（安全区快照）换成设计坐标 720×1560
function toDesign(x: number, y: number): { x: number; y: number } {
  return { x: (x * view.dpr - view.ox) / view.scale, y: (y * view.dpr - view.oy) / view.scale };
}

function pointerToDesign(e: PointerEvent): { x: number; y: number } | null {
  const point = pointerToCanvasUV(e, canvas);
  if (!point) return null;
  return { x: (point.x * canvas.width - view.ox) / view.scale, y: (point.y * canvas.height - view.oy) / view.scale };
}

function designRect(rect: { left: number; top: number; right: number; bottom: number }): Rect {
  const a = toDesign(rect.left, rect.top);
  const b = toDesign(rect.right, rect.bottom);
  return { left: a.x, top: a.y, right: b.x, bottom: b.y };
}

function usable(rect: Rect): boolean {
  return rect.right - rect.left >= MIN_HIT * 2 && rect.bottom - rect.top >= MIN_HIT * 3;
}

// layoutBox 是能放按钮和文字的最大矩形：在 safeArea 里，避开每一块 avoidAreas；放不下时为 null
function layoutBox(): Rect | null {
  if (!snapshot) return FALLBACK;
  const safe = designRect(snapshot.safeArea);
  let candidates: Rect[] = [
    { left: Math.max(0, safe.left), top: Math.max(0, safe.top), right: Math.min(W, safe.right), bottom: Math.min(H, safe.bottom) },
  ];
  snapshot.avoidAreas.forEach((raw) => {
    const avoid = designRect(raw);
    candidates = candidates
      .flatMap((r) => {
        const left = Math.max(r.left, avoid.left);
        const top = Math.max(r.top, avoid.top);
        const right = Math.min(r.right, avoid.right);
        const bottom = Math.min(r.bottom, avoid.bottom);
        if (left >= right || top >= bottom) return [r];
        return [
          { left: r.left, top: r.top, right: left, bottom: r.bottom },
          { left: right, top: r.top, right: r.right, bottom: r.bottom },
          { left: r.left, top: r.top, right: r.right, bottom: top },
          { left: r.left, top: bottom, right: r.right, bottom: r.bottom },
        ];
      })
      .filter(usable);
  });
  return candidates.reduce<Rect | null>((best, r) => {
    return !best || (r.right - r.left) * (r.bottom - r.top) > (best.right - best.left) * (best.bottom - best.top) ? r : best;
  }, null);
}

// ---------------- 共享状态（Feed 和详情页共用） ----------------
const highScore = createBestScore(invalidate);
const store: Store = {
  get best() {
    return highScore.best;
  },
  recordBest: highScore.record,
};

let lastVibrateAt = 0;

const app: App = {
  title: TITLE,
  W,
  H,
  canvas,
  store,
  get dpr() {
    return view.dpr || 1;
  },
  get font() {
    return font;
  },
  get box() {
    return box;
  },
  invalidate,
  applyDesignTransform(target: CanvasRenderingContext2D) {
    target.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  },
  vibrate() {
    if (typeof dy.vibrateShort !== 'function') return;
    const now = performance.now();
    // 节流震动 IPC，避免高频连点/拖动塞满宿主 Binder 队列。
    if (now - lastVibrateAt < 70) return;
    lastVibrateAt = now;
    dy.vibrateShort({});
  },
};

// ---------------- 场景按需加载和切换 ----------------
function loadDetailModule(): Promise<typeof import('./scenes/detail')> {
  return import('./scenes/detail');
}

type Scene = ReturnType<typeof createFeedScene>;

const loaded: Record<string, () => Scene> = { feed: createFeedScene };
let active: Scene | null = null;
let activeName = '';
let wanted = '';
let switching: Promise<void> | null = null;
let loadFailed = false;
let readyCalled = false;
let detailPreloaded = false;
let paused = true;
let last = 0;
let frameId: number | null = null;

function prefetchDetailIfFeed(): void {
  if (detailPreloaded || paused || activeName !== 'feed' || wanted !== 'feed') return;
  detailPreloaded = true;
  loadDetailModule().catch((err) => {
    detailPreloaded = false;
    console.warn('[scene] 详情分包预加载失败', err);
  });
}

function render(): void {
  if (paused) return;
  if (active) {
    active.render(ctx);
  } else {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#101218';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (wanted !== 'detail' || activeName === wanted || !box) return;
  app.applyDesignTransform(ctx);
  ctx.fillStyle = '#101218';
  ctx.fillRect(box.left, box.bottom - MIN_HIT, box.right - box.left, MIN_HIT);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '28px ' + font;
  ctx.fillText(loadFailed ? '详情加载失败，点此重试' : '正在加载详情…', (box.left + box.right) / 2, box.bottom - MIN_HIT / 2);
}

// 首个场景画出来、点按接好、有地方放按钮时调用 ready，只调一次
function markReady(): void {
  if (readyCalled || paused || !active || activeName !== wanted || !box) return;
  readyCalled = true;
  ready();
  setTimeout(() => {
    void highScore.start();
    prefetchDetailIfFeed();
    loadFont().catch((err) => console.warn('[font] 中文字体加载失败', err));
  }, 0);
}

// switchScene 切到 name：加载中又来了切换时，加载完再切到最后要的那个
function switchScene(name: string): void {
  if (name !== wanted) {
    active?.cancelPress?.();
    loadFailed = false;
    invalidate();
  }
  wanted = name;
  if (switching || name === activeName || loadFailed) return;
  const factory = loaded[name];
  if (factory) {
    if (active) active.unmount();
    active = factory();
    activeName = name;
    active.mount(app);
    render();
    markReady();
    invalidate();
    return;
  }
  switching = loadDetailModule()
    .then((mod) => mod.createScene)
    .then((createScene) => {
      loaded[name] = createScene;
    })
    .catch((err) => {
      console.warn('[scene] 加载失败', name, err);
      if (wanted === name) {
        loadFailed = true;
        invalidate();
      }
    })
    .then(() => {
      switching = null;
      switchScene(wanted);
    });
}

function relayout(sizeChanged: boolean): void {
  const nextBox = layoutBox();
  const sameBox =
    nextBox === box ||
    (nextBox &&
      box &&
      nextBox.left === box.left &&
      nextBox.top === box.top &&
      nextBox.right === box.right &&
      nextBox.bottom === box.bottom);
  if (!sizeChanged && sameBox) return;
  box = nextBox;
  if (active && typeof active.onLayout === 'function') active.onLayout();
  render();
  markReady();
}

function resize(): void {
  const sizeChanged = applyCanvasSize();
  snapshot = dy.getSafeArea();
  relayout(sizeChanged);
}

// ---------------- 输入：只交给当前场景 ----------------
(['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const).forEach((type) => {
  canvas.addEventListener(type, (e: PointerEvent) => {
    const point = pointerToDesign(e);
    if (paused || !point) return;
    if (
      loadFailed &&
      wanted === 'detail' &&
      box &&
      type === 'pointerup' &&
      point.x >= box.left &&
      point.x <= box.right &&
      point.y >= box.bottom - MIN_HIT &&
      point.y <= box.bottom
    ) {
      loadFailed = false;
      switchScene(wanted);
      invalidate();
    } else if (active && activeName === wanted) {
      active.onPointer(type, point, e);
      // 场景在静止态（update 返回 false）停掉 RAF 后，非 move 输入保底唤醒一次重绘。
      if (type !== 'pointermove') invalidate();
    }
  });
});
window.addEventListener('resize', resize);
dy.onSafeAreaChange((next) => {
  snapshot = next;
  relayout(applyCanvasSize());
});

function invalidate(): void {
  if (paused || frameId !== null) return;
  last = performance.now();
  frameId = requestAnimationFrame(frame);
}

function frame(now: number): void {
  frameId = null;
  if (paused) return;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  // update 返回 false 时场景已静止，等下一次输入或状态变化再画。
  const animating = active?.update && active.update(dt) !== false;
  render();
  markReady();
  if (animating && frameId === null) frameId = requestAnimationFrame(frame);
}

async function loadFont(): Promise<void> {
  const path = 'fonts/NotoSansSC-Subset.ttf';
  let family: string | null = dy.loadFont?.(path) ?? null;
  if (!family && typeof FontFace === 'function' && document.fonts) {
    const face = await new FontFace('GameFont', 'url(' + path + ')').load();
    // FontFaceSet.add 在部分 TS DOM 声明里缺失，运行时是标准 API
    (document.fonts as unknown as { add(f: FontFace): void }).add(face);
    family = face.family;
  }
  if (family) {
    font = JSON.stringify(family) + ', sans-serif';
    invalidate();
  }
}

// ---------------- 启动 ----------------
preloadSprites();
if (typeof dy.setPreferredFramesPerSecond === 'function') dy.setPreferredFramesPerSecond(60);
dy.onLifecycleChange((state: LifecycleState) => {
  paused = !state.visible;
  if (paused) {
    active?.cancelPress?.();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    return;
  }
  if (state.type === 'show') void highScore.start();
  switchScene(state.scene ?? 'feed');
  if (readyCalled && state.type === 'show') setTimeout(prefetchDetailIfFeed, 0);
  invalidate();
});
