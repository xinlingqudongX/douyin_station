// 详情页场景：完整手势。按住挤压、拖动拉伸、快速滑动切割，三种都让张力上涨，张力满即爆开。
// 安全区内才接手势，避开左侧返回与右侧 44pt 个人主页热区；不放业务弹窗与底栏。
import {
  busy,
  move,
  press,
  release,
  render,
  update,
  type App,
  type Point,
} from '../game';
import { unlock } from '../audio';

export function createScene() {
  let app: App | null = null;

  return {
    mount(hostApp: App) {
      app = hostApp;
    },

    unmount() {
      release({ x: -9999, y: -9999 }, null);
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
      unlock();
      if (type === 'pointerdown') press(p, app.box);
      else if (type === 'pointermove') move(p, app.box);
      else release(p, app.box);
      app.invalidate();
    },

    render(ctx: CanvasRenderingContext2D) {
      if (app) render(ctx, app, 'detail');
    },
  };
}
