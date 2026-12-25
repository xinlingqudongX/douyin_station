// 详情页场景：宿主切到详情页才挂载。从 Feed 进来是同一个互动内容实例，接着这一局；
// 从详情页冷启动时从「开始」玩起。按 container.md 的详情页规范：
//   - 安全区里可以拖动，但本玩法只认点按，拖动不产生额外操作
//   - 场地在 app.box 里，box 外起手的触点不接（那里是宿主的返回、个人主页手势和右下角音乐开关）
//   - 不放业务弹窗、Toast、Tips、底栏、Tab 栏；反馈直接画在画布里
import {
  busy,
  buttonRect,
  drawBackground,
  drawButton,
  drawDemo,
  drawFrame,
  game,
  inside,
  muteRect,
  rankFor,
  setBounds,
  shakeOffset,
  start,
  tap,
  text,
  tick,
} from '../game.js';
import { toggleMuted, unlock } from '../audio.js';

const TAP_SLOP = 22;
const TAP_TIME = 750;

export function createScene() {
  let app = null;
  let press = null;
  let pressBtn = false;

  function inBox(p) {
    const box = app ? app.box : null;
    if (!box) return false;
    return p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom;
  }

  return {
    mount(hostApp) {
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

    update(dt) {
      tick(dt, app ? app.store.profile : null);
      return busy();
    },

    onPointer(type, p, e) {
      if (!app) return;
      if (type === 'pointerdown') {
        unlock();
        if (inside(p, muteRect())) {
          toggleMuted();
          app.invalidate();
          return;
        }
        if (game.state === 'over') {
          if (!press || e.timeStamp - press.time > TAP_TIME) {
            const hitBtn = Boolean(app.box) && inside(p, buttonRect());
            press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, btn: hitBtn };
            pressBtn = hitBtn;
            if (pressBtn) app.invalidate();
          }
          return;
        }
        if (!inBox(p)) return;
        if (game.state === 'ready') {
          start();
          app.invalidate();
        }
        if (tap(app.store.profile)) {
          app.vibrate();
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
        game.state === 'over' &&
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

    render(ctx) {
      if (!app) return;
      drawBackground(ctx, app.canvas);
      if (!app.box) return;
      setBounds(app.box);
      app.applyDesignTransform(ctx);
      const sh = shakeOffset();
      ctx.translate(sh.x, sh.y);

      const box = app.box;
      const cx = (box.left + box.right) / 2;
      const H = box.bottom - box.top;
      const profile = app.store.profile;

      if (game.state === 'ready') {
        drawDemo(ctx, app.font);
        text(ctx, app.font, '蛋仔主唱', cx, box.top + H * 0.06, 64, '#fff');
        text(ctx, app.font, '蛋仔在台上唱，机械猫在等拍子', cx, box.top + H * 0.115, 32, 'rgba(255,255,255,.88)');
        text(ctx, app.font, '节拍圈收到判定点时点一下', cx, box.top + H * 0.16, 28, 'rgba(255,255,255,.66)');
        text(ctx, app.font, '越卡越准分越高，漏拍猫会举牌', cx, box.top + H * 0.2, 26, 'rgba(255,255,255,.5)');
      } else if (game.state === 'over') {
        drawFrame(ctx, app.font);
        const rank = rankFor(game.points, game.maxCombo);
        text(ctx, app.font, (game.newBest ? '新纪录！' : '') + game.points + ' 分', cx, box.top + H * 0.08, 52, '#ffd166');
        text(ctx, app.font, rank.title, cx, box.top + H * 0.14, 36, rank.color);
        text(ctx, app.font, '命中 ' + game.hits + ' · 完美 ' + game.perfects, cx, box.top + H * 0.2, 30, 'rgba(255,255,255,.85)');
        text(ctx, app.font, '最高连击 ' + game.maxCombo + ' · 漏掉 ' + game.misses + ' 个', cx, box.top + H * 0.25, 28, 'rgba(255,255,255,.7)');
        text(ctx, app.font, '最高 ' + app.store.best + ' 分', cx, box.top + H * 0.3, 28, 'rgba(255,255,255,.6)');
        drawButton(ctx, app.font, '再来一次', buttonRect(), pressBtn);
      } else {
        drawFrame(ctx, app.font);
      }
    },
  };
}