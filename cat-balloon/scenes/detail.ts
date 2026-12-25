// 详情页场景：宿主切到详情页才挂载。从 Feed 进来是同一个互动内容实例，接着这一局；
// 从详情页冷启动时从「开始」玩起。按 container.md 的详情页规范：
//   - 安全区里可以拖动：按住拖动会拉出一条瞄准线，松手前随时改方向
//   - 场地在 app.box 里，box 外起手的触点不接（那里是宿主的返回、个人主页手势和右下角音乐开关）
//   - 不放业务弹窗、Toast、Tips、底栏、Tab 栏；反馈直接画在画布里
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
import type { App, Point } from '../types';

const TAP_SLOP = 22;
const TAP_TIME = 750;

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
  onPointer(type: string, p: Point, e: PointerEvent): void;
  render(ctx: CanvasRenderingContext2D): void;
} {
  let app: App | null = null;
  let press: Press | null = null;
  let pressBtn = false;
  let aimId: number | null = null;
  let aim: Point | null = null;

  function inBox(p: Point): boolean {
    const box = app ? app.box : null;
    if (!box) return false;
    return p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom;
  }

  return {
    mount(hostApp: App) {
      app = hostApp;
      press = null;
      pressBtn = false;
      aimId = null;
      aim = null;
      setBounds(app.box);
    },

    // 切回 Feed 时清掉进行中的触点与瞄准线
    unmount() {
      press = null;
      pressBtn = false;
      aimId = null;
      aim = null;
      app = null;
    },

    onLayout() {
      press = null;
      pressBtn = false;
      aimId = null;
      aim = null;
      setBounds(app ? app.box : null);
    },

    cancelPress() {
      press = null;
      pressBtn = false;
      aimId = null;
      aim = null;
    },

    update(dt: number) {
      tick(dt, app ? app.store : null);
      return busy() || aim !== null;
    },

    onPointer(type: string, p: Point, e: PointerEvent) {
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
        if (!app.box || !inBox(p)) return;
        // 新按下直接接管 aimId，防止宿主手势截断丢 pointercancel 后锁死瞄准
        aimId = e.pointerId;
        aim = { x: p.x, y: p.y };
        if (shoot(p.x, p.y)) app.vibrate();
        app.invalidate();
        return;
      }
      if (e.pointerId === aimId) {
        if (type === 'pointermove') {
          aim = { x: p.x, y: p.y };
          app.invalidate();
        } else {
          aimId = null;
          aim = null;
          app.invalidate();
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

      // 瞄准线：从弓到手指，只在按住拖动时出现
      if (aim && game.state === 'play') {
        const bow = game.bow;
        const dx = aim.x - bow.x;
        const dy = aim.y - bow.y;
        const len = Math.hypot(dx, dy) || 1;
        ctx.save();
        ctx.setLineDash([16, 14]);
        ctx.strokeStyle = 'rgba(255,255,255,.55)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(bow.x, bow.y);
        ctx.lineTo(bow.x + (dx / len) * 260, bow.y + (dy / len) * 260);
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,.8)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(aim.x, aim.y, 22, 0, Math.PI * 2);
        ctx.stroke();
      }

      const b = buttonRect();
      const cx = (app.box.left + app.box.right) / 2;
      if (game.state === 'ready') {
        text(ctx, app.font, '拯救猫猫', cx, b.y - 300, 62, '#fff');
        text(ctx, app.font, '点一下放箭，按住拖动可以瞄准', cx, b.y - 216, 34, 'rgba(255,255,255,.9)');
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
