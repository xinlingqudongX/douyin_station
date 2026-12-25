// Feed 场景：只用独立单击。点中果冻 = 一次"戳"，压扁回弹 + 粒子 + 音效，不弹窗、不计数连击。
// 进详情页用宿主平台侧主按钮，互动内容内不放"进入详情"按钮。
import { busy, render, tapFeed, update, type App, type Point } from '../game';
import { unlock } from '../audio';

export function createScene() {
  let app: App | null = null;

  return {
    mount(hostApp: App) {
      app = hostApp;
    },

    unmount() {
      app = null;
    },

    onLayout() {
      /* 布局由 render 每帧按 app.box 计算 */
    },

    update(dt: number) {
      update(dt, app ? app.box : null);
      return busy();
    },

    onPointer(type: string, p: Point) {
      if (!app) return;
      if (type !== 'pointerdown') return;
      unlock();
      tapFeed(p, app.box);
      app.invalidate();
    },

    render(ctx: CanvasRenderingContext2D) {
      if (app) render(ctx, app, 'feed');
    },
  };
}
