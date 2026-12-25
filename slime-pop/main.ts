// 《星尘果冻》入口：画布、安全区、生命周期、场景切换与首屏就绪。
// Feed 与详情页是同一个互动内容实例，共用 game.ts 里的一份进度。
import { createScene as createFeedScene } from './scenes/feed';
import { store, onSafeAreaChange, onLifecycle, safeArea, vibrate } from './platform';
import * as sfx from './audio';
import { DESIGN_H, DESIGN_W, reset, type App, type Rect } from './game';
import type { LifecycleState, SafeAreaSnapshot } from './.dy/dy';

const ready = dy.deferFeedReady();

const W = DESIGN_W;
const H = DESIGN_H;
const MIN_HIT = 88;
const FALLBACK: Rect = { left: 56, top: 196, right: W * 0.8, bottom: H * 0.75 };

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);

interface View { dpr: number; scale: number; ox: number; oy: number }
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

applyCanvasSize();
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
let snapshot: SafeAreaSnapshot | null = safeArea();
let box: Rect | null = layoutBox();
const font = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,sans-serif';

function toDesign(x: number, y: number): { x: number; y: number } {
  return { x: (x * view.dpr - view.ox) / view.scale, y: (y * view.dpr - view.oy) / view.scale };
}

function pointerToDesign(e: PointerEvent): { x: number; y: number } | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const ux = (e.clientX - rect.left) / rect.width;
  const uy = (e.clientY - rect.top) / rect.height;
  return { x: (ux * canvas.width - view.ox) / view.scale, y: (uy * canvas.height - view.oy) / view.scale };
}

function designRect(r: { left: number; top: number; right: number; bottom: number }): Rect {
  const a = toDesign(r.left, r.top);
  const b = toDesign(r.right, r.bottom);
  return { left: a.x, top: a.y, right: b.x, bottom: b.y };
}

function usable(r: Rect): boolean {
  return r.right - r.left >= MIN_HIT * 2 && r.bottom - r.top >= MIN_HIT * 3;
}

/** 能放按钮和文字的最大矩形：在 safeArea 里，避开每一块 avoidAreas；放不下时返回 null。 */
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

const app: App = {
  canvas,
  get box() { return box; },
  font,
  get dpr() { return view.dpr || 1; },
  vibrate,
  invalidate,
  applyDesignTransform(target: CanvasRenderingContext2D) {
    target.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  },
};

type Scene = ReturnType<typeof createFeedScene>;
const loaded: Record<string, () => Scene> = { feed: createFeedScene };
let active: Scene | null = null;
let activeName = '';
let wanted = '';
let switching: Promise<void> | null = null;
let loadFailed = false;
let readyCalled = false;
let paused = true;
let last = 0;
let frameId: number | null = null;

function render(): void {
  if (paused) return;
  if (active) active.render(ctx);
  else {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0a0714';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (wanted !== 'detail' || activeName === wanted || !box) return;
  app.applyDesignTransform(ctx);
  ctx.fillStyle = '#0a0714';
  ctx.fillRect(box.left, box.bottom - MIN_HIT, box.right - box.left, MIN_HIT);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '28px ' + font;
  ctx.fillText(loadFailed ? '详情加载失败，点此重试' : '正在加载详情…', (box.left + box.right) / 2, box.bottom - MIN_HIT / 2);
}

function markReady(): void {
  if (readyCalled || paused || !active || activeName !== wanted || !box) return;
  readyCalled = true;
  ready();
  setTimeout(() => { void store.start(); }, 0);
}

function switchScene(name: string): void {
  if (name !== wanted) {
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
  switching = import('./scenes/detail')
    .then((mod) => mod.createScene)
    .then((createScene) => { loaded[name] = createScene; })
    .catch((err) => {
      console.warn('[scene] 加载失败', name, err);
      if (wanted === name) { loadFailed = true; invalidate(); }
    })
    .then(() => { switching = null; switchScene(wanted); });
}

function relayout(sizeChanged: boolean): void {
  const nextBox = layoutBox();
  const sameBox =
    nextBox === box ||
    (nextBox && box && nextBox.left === box.left && nextBox.top === box.top &&
      nextBox.right === box.right && nextBox.bottom === box.bottom);
  if (!sizeChanged && sameBox) return;
  box = nextBox;
  if (active && typeof active.onLayout === 'function') active.onLayout();
  render();
  markReady();
}

function resize(): void {
  const sizeChanged = applyCanvasSize();
  snapshot = safeArea();
  relayout(sizeChanged);
}

(['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const).forEach((type) => {
  canvas.addEventListener(type, (e: PointerEvent) => {
    e.preventDefault();
    const point = pointerToDesign(e);
    if (paused || !point) return;
    if (loadFailed && wanted === 'detail' && box && type === 'pointerup' &&
      point.x >= box.left && point.x <= box.right && point.y >= box.bottom - MIN_HIT && point.y <= box.bottom) {
      loadFailed = false;
      switchScene(wanted);
      invalidate();
      return;
    }
    if (active && activeName === wanted) {
      active.onPointer(type, point);
      if (type !== 'pointermove') invalidate();
    }
  }, { passive: false });
});

// 防滚动、防双击缩放、防长按选中、防下拉刷新
['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach((type) => {
  document.addEventListener(type, (e) => { e.preventDefault(); }, { passive: false });
});
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('resize', resize);

onSafeAreaChange((next) => { snapshot = next; relayout(applyCanvasSize()); });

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
  const animating = active?.update && active.update(dt) !== false;
  render();
  markReady();
  if (animating && frameId === null) frameId = requestAnimationFrame(frame);
}

// 启动：先摆好第一局，再等宿主切场景
reset();
if (typeof dy.setPreferredFramesPerSecond === 'function') dy.setPreferredFramesPerSecond(60);
onLifecycle((state: LifecycleState) => {
  paused = !state.visible;
  if (paused) {
    sfx.setMuted(true);
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    return;
  }
  sfx.setMuted(store.data.muted);
  switchScene(state.scene ?? 'feed');
  invalidate();
});
sfx.setMuted(store.data.muted);
