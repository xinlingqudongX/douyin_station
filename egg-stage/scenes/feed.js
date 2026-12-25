// Feed 页（按需加载）。按 container.md 的 Feed 规范：
//   - 只用独立单击：按下就判定，连续点按可以连击；不用双击、拖动、长按
//   - 点一下马上有反馈（方块爆、蛋仔弹跳、音符飘出），不弹窗、不出 Toast
//   - 按钮和文字都在 app.box 里（安全区避开宿主互动列和跳转按钮）；背景铺满全屏
//   - 进详情页用宿主的跳转按钮，互动内容不放「进入详情」按钮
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

    // 只认点按：playing 时按下瞬间（~22ms）就判定，反馈最快；
    // 空击不扣分，所以上下滑翻页时误触也不会影响成绩。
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
        // ready 态第一下直接开局并判定：外层零等待，三秒内必有反馈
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
      try {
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
          text(ctx, app.font, '蛋仔主唱', cx, box.top + H * 0.07, 62, '#fff');
          text(ctx, app.font, '蛋仔在台上唱，猫在等拍子', cx, box.top + H * 0.125, 30, 'rgba(255,255,255,.85)');
          text(ctx, app.font, '圈收到判定点时点一下', cx, box.top + H * 0.17, 28, 'rgba(255,255,255,.62)');
          text(ctx, app.font, '点进去能看完整舞台', cx, box.bottom - 56, 30, 'rgba(255,255,255,.6)');
        } else if (game.state === 'over') {
          drawFrame(ctx, app.font);
          const rank = rankFor(game.points, game.maxCombo);
          text(ctx, app.font, (game.newBest ? '新纪录！' : '') + game.points + ' 分', cx, box.top + H * 0.1, 48, '#ffd166');
          text(ctx, app.font, rank.title, cx, box.top + H * 0.16, 34, rank.color);
          text(ctx, app.font, '命中 ' + game.hits + ' · 完美 ' + game.perfects + ' · 最高连击 ' + game.maxCombo, cx, box.top + H * 0.22, 28, 'rgba(255,255,255,.85)');
          text(ctx, app.font, '最高 ' + app.store.best + ' 分', cx, box.top + H * 0.27, 28, 'rgba(255,255,255,.7)');
          drawButton(ctx, app.font, '再来一次', buttonRect(), pressBtn);
        } else {
          drawFrame(ctx, app.font);
        }
      } catch (err) {
        // 真机上渲染异常时把错误画出来，避免整屏黑掉却看不到原因
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#1a0a12';
        ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
        ctx.fillStyle = '#ff6b6b';
        ctx.font = '28px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('RENDER ERROR', 24, 120);
        ctx.fillStyle = '#ffffff';
        ctx.font = '22px sans-serif';
        ctx.fillText(String(err && err.message).slice(0, 60), 24, 170);
        ctx.fillText(String((err && err.stack) || '').slice(0, 120), 24, 210);
      }
    },
  };
}