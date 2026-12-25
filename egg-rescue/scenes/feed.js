// Feed 页（按需加载）。按 container.md 的 Feed 规范：
//   - 只用独立单击：按下就放箭，连续点按可以连射；不用双击、拖动、长按
//   - 点一下马上有反馈（箭飞出去、气球爆、蛋仔掉下来），不弹窗、不出 Toast
//   - 按钮和文字都在 app.box 里（安全区避开宿主互动列和跳转按钮）；背景铺满全屏
//   - 进详情页用宿主的跳转按钮，互动内容不放「进入详情」按钮
import {
  busy,
  buttonRect,
  drawBackground,
  drawBreakdown,
  drawButton,
  drawCodex,
  drawDemo,
  drawFrame,
  game,
  inside,
  muteRect,
  rankFor,
  setBounds,
  shakeOffset,
  shoot,
  start,
  text,
  tick,
} from '../game.js';
import { toggleMuted, unlock } from '../audio.js';
import { EGGS } from '../codex.js';

const TAP_SLOP = 22; // 手指移动超过这么多（逻辑像素）就不算点按，兼顾高刷屏滚指与上下滑翻页
const TAP_TIME = 750; // 按住超过这么久（毫秒）就不算点按，避免真机跨进程排队拉长误判

export function createScene() {
  let app = null;
  let press = null; // over 态正在按的手指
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

    // 只认点按：playing 时按下瞬间（~22ms）就放箭，反馈最快；放箭没有副作用，
    // 所以上下滑翻页时误触也不会影响分数。结算态的按钮走完整点按判定，避免滑动误触发。
    onPointer(type, p, e) {
      if (!app) return;
      if (type === 'pointerdown') {
        unlock();
        // 静音按钮优先：任何状态下都能切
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
        // ready 态第一下就直接开局并出箭：外层零等待，三秒内必有反馈
        if (game.state === 'ready') {
          start();
          app.invalidate();
        }
        if (shoot(p.x, p.y)) {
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
      drawFrame(ctx, app.font);

      const b = buttonRect();
      const box = app.box;
      const cx = (box.left + box.right) / 2;
      const H = box.bottom - box.top;
      const profile = app.store.profile;

      if (game.state === 'ready') {
        drawDemo(ctx, app.font);
        text(ctx, app.font, '拯救蛋仔', cx, box.top + H * 0.08, 62, '#fff');
        text(ctx, app.font, '蛋仔岛的派对气球失控了', cx, box.top + H * 0.135, 30, 'rgba(255,255,255,.85)');
        text(ctx, app.font, '六小只被带上了天，点一下救他们回来', cx, box.top + H * 0.185, 28, 'rgba(255,255,255,.62)');
        text(ctx, app.font, '点进去能点亮 ' + EGGS.length + ' 只蛋仔图鉴', cx, box.bottom - 56, 30, 'rgba(255,255,255,.6)');
      } else if (game.state === 'over') {
        const rank = rankFor(game.eggs);
        text(ctx, app.font, (game.newBest ? '新纪录！救到 ' : '救到 ') + game.eggs + ' 只蛋仔', cx, box.top + H * 0.09, 44, '#ffd166');
        text(ctx, app.font, rank.title, cx, box.top + H * 0.155, 34, rank.color);
        drawBreakdown(ctx, app.font, cx, box.top + H * 0.26);
        text(ctx, app.font, '命中 ' + game.hits + ' · 最高连击 ' + game.maxCombo, cx, box.top + H * 0.35, 28, 'rgba(255,255,255,.85)');
        drawCodex(ctx, app.font, cx, box.top + H * 0.48, profile, 88);
        text(ctx, app.font, '图鉴 ' + (profile ? profile.codexCount : 0) + ' / ' + EGGS.length + ' · 最高 ' + app.store.best + ' 只', cx, box.top + H * 0.6, 28, 'rgba(255,255,255,.85)');
        text(ctx, app.font, '被救出的蛋仔会记得你', cx, box.top + H * 0.66, 26, 'rgba(255,255,255,.55)');
        drawButton(ctx, app.font, '再来一局', b, pressBtn);
      }
    },
  };
}
