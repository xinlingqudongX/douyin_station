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

const TAP_SLOP = 22;
const TAP_TIME = 750;

export function createScene() {
  let app = null;
  let press = null;
  let pressBtn = false;
  let aimId = null;
  let aim = null;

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

    update(dt) {
      tick(dt, app ? app.store.profile : null);
      return busy() || aim !== null;
    },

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
        // 详情页冷启动：第一下直接开局
        if (game.state === 'ready') {
          start();
          app.invalidate();
        }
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

      const box = app.box;
      const font = app.font;
      const cx = (box.left + box.right) / 2;
      const H = box.bottom - box.top;
      const profile = app.store.profile;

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
      if (game.state === 'ready') {
        drawDemo(ctx, font);
        text(ctx, font, '拯救蛋仔', cx, box.top + H * 0.07, 64, '#fff');
        text(ctx, font, '蛋仔岛的派对气球失控了', cx, box.top + H * 0.125, 32, 'rgba(255,255,255,.88)');
        text(ctx, font, '六小只被带上了天，点一下救他们回来', cx, box.top + H * 0.17, 28, 'rgba(255,255,255,.66)');
        text(ctx, font, '按住拖动可以瞄准 · 救到过的蛋仔会点亮图鉴', cx, box.top + H * 0.215, 26, 'rgba(255,255,255,.5)');
        drawCodex(ctx, font, cx, box.top + H * 0.72, profile, 112);
        text(ctx, font, '图鉴 ' + (profile ? profile.codexCount : 0) + ' / ' + EGGS.length, cx, box.top + H * 0.83, 30, 'rgba(255,255,255,.75)');
      } else if (game.state === 'over') {
        const rank = rankFor(game.eggs);
        text(ctx, font, (game.newBest ? '新纪录！救到 ' : '救到 ') + game.eggs + ' 只蛋仔', cx, box.top + H * 0.08, 48, '#ffd166');
        text(ctx, font, rank.title, cx, box.top + H * 0.135, 34, rank.color);
        text(ctx, font, '命中 ' + game.hits + ' · 最高连击 ' + game.maxCombo + ' · 最高 ' + app.store.best + ' 只', cx, box.top + H * 0.185, 28, 'rgba(255,255,255,.85)');
        drawCodex(ctx, font, cx, box.top + H * 0.31, profile, 112);
        text(ctx, font, '图鉴 ' + (profile ? profile.codexCount : 0) + ' / ' + EGGS.length + ' · 点亮的蛋仔会留到下次', cx, box.top + H * 0.43, 28, 'rgba(255,255,255,.85)');
        text(ctx, font, '被救出的蛋仔会记得你', cx, box.top + H * 0.475, 26, 'rgba(255,255,255,.55)');
        drawBreakdown(ctx, font, cx, box.top + H * 0.55);
        if (game.newUnlocks.length) {
          const fresh = EGGS.find((e) => e.key === game.newUnlocks[0]);
          text(ctx, font, '新点亮：' + (fresh ? fresh.name + '（' + fresh.alias + '）' : ''), cx, box.top + H * 0.7, 30, '#7efbf7');
          if (fresh) {
            app.drawFittedText(ctx, fresh.desc, cx, box.top + H * 0.775, box.right - box.left - 40, 92, {
              fontSize: 26,
              minFontSize: 20,
              fontFamily: font,
              lineHeight: 1.3,
              maxLines: 3,
            });
          }
        }
        drawButton(ctx, font, '再来一局', b, pressBtn);
      }
    },
  };
}
