// 《我是谁》共享类型定义。

/** 设计坐标下的矩形（安全区布局用） */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Point {
  x: number;
  y: number;
}

/** 设计坐标下的盒子（按钮、进度条等） */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** main.ts 传给场景的宿主对象 */
export interface App {
  title: string;
  W: number;
  H: number;
  canvas: HTMLCanvasElement;
  store: Store;
  dpr: number;
  font: string;
  box: Rect | null;
  invalidate(): void;
  applyDesignTransform(ctx: CanvasRenderingContext2D): void;
  vibrate(): void;
}

export interface Store {
  best: number;
  recordBest(score: number): void;
}
