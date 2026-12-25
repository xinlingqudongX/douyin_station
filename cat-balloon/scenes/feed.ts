// Feed 场景（按需加载）。按 container.md 的 Feed 规范：
//   - 只用独立单击：按下就放箭，连续点按可以连放；不用双击、拖动、长按
//   - 点一下马上有反馈（箭飞出去、气球爆、猫掉下来），不弹窗、不出 Toast
//   - 按钮和文字都在 app.box 里（安全区避开宿主互动列和跳转按钮）；背景铺满全屏
//   - 进详情页用宿主的跳转按钮，互动内容不放「进入详情」按钮
import {
  busy,
  buttonRect,
  drawBackground,
  drawBreakdown,
  drawButton,
  drawFrame,
  game,
  inside,
  setBounds,
  shakeOffset,
  shoot,
  start,
  text,
  tick,
} from '../balloon';
import { unlock } from '../audio';
import type { App } from '../types';

const TAP_SLOP = 22; // 手指移动超过这么多（逻辑像素）就不算点按，兼顾高刷屏滚指与上下滑翻页
const TAP_TIME = 750; // 按住超过这么久（毫秒）就不算点按，避免真机跨进程排队拉长误判

interface Press {
  id: number;
  x: number;
  y: number;
  time: number;
  btn: boolean;
}

export function createScene(): {
  mount(app: App): void;
  unmount(): void;
  onLayout(): void;
  cancelPress(): void;
  update(dt: number): boolean;
  onPointer(type: string, p: { x: number; y: number }, e: PointerEvent): void;
  render(ctx: CanvasRenderingContext2D): void;
} {
  let app: App | null = null;
  let press: Press | null = null;
  let pressBtn = false;

  return {
    mount(hostApp: App) {
      app = hostApp;
      press = null;
      pressBtn = false;
      setBounds(app.box);
    },

    unmount() {
      press = null;
      pressBtn = false;
      app = null;
    },

    onLayout() {
      press = null;
      pressBtn = false;
      setBounds(app ? app.box : null);
    },

    cancelPress() {
      press = null;
      pressBtn = false;
    },

    update(dt: number) {
      tick(dt, app ? app.store : null);
      return busy();
    },

    // 只认点按：游戏中按下瞬间（~22ms）就放箭，反馈最快；放箭没有副作用，
    // 所以上下滑翻页时误触也不会影响分数。按钮走完整的点按判定，避免滑动误触发。
    onPointer(type: string, p: { x: number; y: number }, e: PointerEvent) {
      if (!app) return;
      if (type === 'pointerdown') {
        unlock();
        if (game.state !== 'play') {
          if (!press || e.timeStamp - press.time > TAP_TIME) {
            const hitBtn = Boolean(app.box) && inside(p, buttonRect());
            press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, btn: hitBtn };
            pressBtn = hitBtn;
            if (pressBtn) app.invalidate();
          }
          return;
        }
        if (app.box && p.x >= app.box.left && p.x <= app.box.right && p.y >= app.box.top && p.y <= app.box.bottom) {
          if (shoot(p.x, p.y)) {
            app.vibrate();
            app.invalidate();
          }
        }
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP;
      if (
        type === 'pointerup' &&
        !moved &&
        e.timeStamp - press.time <= TAP_TIME &&
        game.state !== 'play' &&
        (press.btn || inside(p, buttonRect()))
      ) {
        start();
        app.invalidate();
      }
      if (type === 'pointerup' || type === 'pointercancel' || moved) {
        const hadBtn = pressBtn;
        press = null;
        pressBtn = false;
        if (hadBtn) app.invalidate();
      }
    },

    render(ctx: CanvasRenderingContext2D) {
      if (!app) return;
      drawBackground(ctx, app.canvas);
      if (!app.box) return;
      setBounds(app.box);
      app.applyDesignTransform(ctx);
      const sh = shakeOffset();
      ctx.translate(sh.x, sh.y);
      drawFrame(ctx, app.font);

      const b = buttonRect();
      const cx = (app.box.left + app.box.right) / 2;
      if (game.state === 'ready') {
        text(ctx, app.font, '拯救猫猫', cx, b.y - 300, 62, '#fff');
        text(ctx, app.font, '点一下放箭，射爆气球', cx, b.y - 216, 34, 'rgba(255,255,255,.9)');
        text(ctx, app.font, '猫掉出屏幕就算接到 · 10 秒一局', cx, b.y - 166, 32, 'rgba(255,255,255,.72)');
        text(ctx, app.font, '金色气球 +3 猫 · 炸弹 -2 秒', cx, b.y - 118, 30, '#ffd166');
        drawButton(ctx, app.font, '开始', b, pressBtn);
      } else if (game.state === 'over') {
        text(ctx, app.font, (game.newBest ? '新纪录！得到 ' : '得到 ') + game.cats + ' 只猫', cx, b.y - 300, 46, '#ffd166');
        drawBreakdown(ctx, app.font, cx, b.y - 208);
        text(ctx, app.font, '命中 ' + game.hits + ' · 最高连击 ' + game.maxCombo, cx, b.y - 120, 30, 'rgba(255,255,255,.8)');
        text(ctx, app.font, '最高 ' + app.store.best + ' 只', cx, b.y - 64, 32, 'rgba(255,255,255,.8)');
        drawButton(ctx, app.font, '再来一局', b, pressBtn);
      }
    },
  };
}
