// 《拯救猫猫》共享类型定义。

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

/** 猫的六个品种（按毛色命名，对应 assets/cat-*.png） */
export type CatKind = 'orange' | 'grey' | 'yellow' | 'purple' | 'green' | 'pink';

export const CAT_KINDS: readonly CatKind[] = ['orange', 'grey', 'yellow', 'purple', 'green', 'pink'];

export const CAT_NAMES: Record<CatKind, string> = {
  orange: '橘猫',
  grey: '灰猫',
  yellow: '黄猫',
  purple: '紫猫',
  green: '青猫',
  pink: '粉猫',
};

export interface Balloon {
  x: number;
  y: number;
  r: number;
  speed: number;
  sway: number;
  phase: number;
  /** 气球配色下标，对应 assets/balloon-*.png */
  color: number;
  /** 普通 / 金色（+3 猫）/ 炸弹（-2 秒） */
  kind: 'normal' | 'golden' | 'bomb';
}

export interface Arrow {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
}

export interface Kitten {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  kind: CatKind;
}

export interface Effect {
  kind: 'bit' | 'text' | 'ring';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  text: string;
  t: number;
  life: number;
  /** 文字特效的字号 */
  size: number;
}

/** main.js 传给场景的宿主对象 */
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
