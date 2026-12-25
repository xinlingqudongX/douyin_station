// Feed 场景（按需加载）。按 container.md 的 Feed 规范：
//   - 只用独立单击：按下就判定选项，反馈最快；开始和再来一局走完整点按判定，
//     避免上下滑翻页时误触发
//   - 不弹窗、不出 Toast，反馈直接画在画布里
//   - 按钮和文字都在 app.box 里（安全区避开宿主互动列和跳转按钮）；背景铺满全屏
//   - 进详情页用宿主的跳转按钮，互动内容不放「进入详情」按钮
import {
  busy,
  drawFrame,
  game,
  hitOption,
  inside,
  layout,
  pause,
  pick,
  resume,
  start,
  tick,
} from '../game';
import { unlock } from '../audio';
import type { App, Point } from '../types';

const TAP_SLOP = 22; // 手指移动超过这么多（逻辑像素）就不算点按
const TAP_TIME = 750; // 按住超过这么久（毫秒）就不算点按

type Btn = 'start' | 'again' | null;

interface Press {
  id: number;
  x: number;
  y: number;
  time: number;
  btn: Btn;
}

export function createScene(): {
  mount(app: App): void;
  unmount(): void;
  onLayout(): void;
  cancelPress(): void;
  update(dt: number): boolean;
  onPointer(type: string, p: Point, e: PointerEvent): void;
  render(ctx: CanvasRenderingContext2D): void;
} {
  let app: App | null = null;
  let press: Press | null = null;
  let pressBtn: Btn = null;

  function lay() {
    return layout(app ? app.box : null);
  }

  return {
    mount(hostApp: App) {
      app = hostApp;
      press = null;
      pressBtn = null;
      resume();
    },

    unmount() {
      press = null;
      pressBtn = null;
      app = null;
      // 切到详情页时暂停计时，回来接着这一局
      pause();
    },

    onLayout() {
      press = null;
      pressBtn = null;
    },

    cancelPress() {
      press = null;
      if (pressBtn) {
        pressBtn = null;
        if (app) app.invalidate();
      }
    },

    update(dt: number) {
      tick(dt, app ? app.store : null);
      return busy();
    },

    onPointer(type: string, p: Point, e: PointerEvent) {
      if (!app) return;
      if (type === 'pointerdown') {
        unlock();
        if (game.phase === 'playing') {
          const idx = hitOption(p, lay());
          if (idx >= 0 && pick(idx)) {
            app.vibrate();
            app.invalidate();
          }
          return;
        }
        if (!press || e.timeStamp - press.time > TAP_TIME) {
          const l = lay();
          let btn: Btn = null;
          if (game.phase === 'ready' && inside(p, l.startBtn)) btn = 'start';
          else if (game.phase === 'over' && inside(p, l.againBtn)) btn = 'again';
          press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, btn };
          pressBtn = btn;
          if (btn) app.invalidate();
        }
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP;
      if (type === 'pointerup' && !moved && e.timeStamp - press.time <= TAP_TIME && press.btn) {
        start();
        app.invalidate();
      }
      if (type === 'pointerup' || type === 'pointercancel' || moved) {
        const had = pressBtn;
        press = null;
        pressBtn = null;
        if (had) app.invalidate();
      }
    },

    render(ctx: CanvasRenderingContext2D) {
      if (!app) return;
      drawFrame(ctx, app, false, pressBtn !== null);
    },
  };
}
