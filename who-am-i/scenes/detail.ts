// 详情页场景：宿主切到详情页才挂载。从 Feed 进来是同一个互动内容实例，接着这一局；
// 从详情页冷启动时从「开始挑战」玩起。按 container.md 的详情页规范：
//   - 玩法和 Feed 一致，只用点按；额外显示图鉴编号和名字释义（答完后）
//   - 场地在 app.box 里，box 外起手的触点不接（那里是宿主的返回、个人主页手势）
//   - 不放业务弹窗、Toast、Tips、底栏、Tab 栏；反馈直接画在画布里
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

const TAP_SLOP = 22;
const TAP_TIME = 750;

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
      drawFrame(ctx, app, true, pressBtn !== null);
    },
  };
}
