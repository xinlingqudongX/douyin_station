// 统一平台封装：优先走 Doubridge SDK（全局 dy），失败逐级降级。
// 接口名以工程内 .dy/dy.d.ts 为准；d.ts 里没有的能力不编造，写 TODO 并降级。
//
// 已确认可用的 SDK 能力（.dy/dy.d.ts）：
//   dy.vibrateShort(options?) / dy.vibrateLong(options?)   —— 震动
//   dy.getSafeArea() / dy.onSafeAreaChange(cb)             —— 安全区
//   dy.onLifecycleChange(cb)                               —— 生命周期
//   dy.loadArchive() / dy.saveArchive(text)                —— 云存档
//   dy.loadFont(path) / dy.getAudioContext()               —— 字体与音频上下文
//
// 分享与复制：.dy/dy.d.ts 未提供对应接口（TODO: 以 creator.douyin.com/doubridge/sdk 为准）。
// 因此这里不调用任何未声明的 SDK 方法，分享走"截图分享"引导，复制走剪贴板降级链。

import type { LifecycleState, SafeAreaSnapshot } from './.dy/dy';

export interface SaveData {
  best: number;
  dex: Record<string, number>;
  achievements: string[];
  daily: { date: string; style: string; done: boolean };
  ghost: number;
  egg: boolean;
  muted: boolean;
}

const KEY = 'slime-pop-save-v1';

function blank(): SaveData {
  return {
    best: 0,
    dex: {},
    achievements: [],
    daily: { date: '', style: '', done: false },
    ghost: 0,
    egg: false,
    muted: false,
  };
}

/** 存档：内存 + localStorage 同步读写，云存档异步合并（读一次、变更后写回）。 */
class Store {
  data: SaveData = blank();
  private dirty = false;
  private cloudReady = false;
  private saving = false;
  private listeners: Array<() => void> = [];

  constructor() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.data = { ...blank(), ...(JSON.parse(raw) as SaveData) };
    } catch {
      /* 本地存储不可用时只用内存 */
    }
  }

  onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  private persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* 忽略：隐私模式下可能写不进去 */
    }
    this.dirty = true;
    this.emit();
    this.pushCloud();
  }

  /** 启动时读一次云档；云档与本地都有时取更"完整"的一份（最高分取大值，图鉴取并集）。 */
  async start(): Promise<void> {
    try {
      const result = await dy.loadArchive();
      if (!result.ok) return;
      this.cloudReady = true;
      if (!result.exist || !result.archive) return;
      const cloud = JSON.parse(result.archive) as Partial<SaveData>;
      const merged = blank();
      merged.best = Math.max(this.data.best, Number(cloud.best) || 0);
      merged.ghost = Math.max(this.data.ghost, Number(cloud.ghost) || 0);
      merged.egg = this.data.egg || !!cloud.egg;
      merged.muted = this.data.muted;
      merged.dex = { ...(cloud.dex || {}), ...this.data.dex };
      const a = new Set([...(cloud.achievements || []), ...this.data.achievements]);
      merged.achievements = [...a];
      merged.daily = this.data.daily.date ? this.data.daily : (cloud.daily || merged.daily);
      this.data = merged;
      this.emit();
    } catch {
      /* 云存档不可用时保持本地数据 */
    }
  }

  private async pushCloud(): Promise<void> {
    if (!this.cloudReady || this.saving || !this.dirty) return;
    this.saving = true;
    try {
      const result = await dy.saveArchive(JSON.stringify(this.data));
      if (result.ok) this.dirty = false;
    } catch {
      /* 下次变更再重试 */
    } finally {
      this.saving = false;
    }
  }

  get best(): number { return this.data.best; }

  submitScore(score: number): boolean {
    if (!Number.isSafeInteger(score) || score <= 0) return false;
    const broken = score > this.data.best;
    if (broken) this.data.best = score;
    if (score > this.data.ghost) this.data.ghost = score;
    this.persist();
    return broken;
  }

  collect(style: string): boolean {
    const before = this.data.dex[style] || 0;
    this.data.dex[style] = before + 1;
    this.persist();
    return before === 0;
  }

  has(style: string): boolean {
    return (this.data.dex[style] || 0) > 0;
  }

  unlockAchievement(id: string): boolean {
    if (this.data.achievements.includes(id)) return false;
    this.data.achievements.push(id);
    this.persist();
    return true;
  }

  markEgg(): void {
    this.data.egg = true;
    this.persist();
  }

  setMuted(muted: boolean): void {
    this.data.muted = muted;
    this.persist();
  }

  dailyFor(date: string, style: string): { style: string; done: boolean; isNew: boolean } {
    const isNew = this.data.daily.date !== date;
    if (isNew) {
      this.data.daily = { date, style, done: false };
      this.persist();
    }
    return { style: this.data.daily.style, done: this.data.daily.done, isNew };
  }

  finishDaily(): void {
    this.data.daily.done = true;
    this.persist();
  }
}

export const store = new Store();

// ---------------- 震动 ----------------
let lastVibrate = 0;

/** 分级震动：轻操作轻震、爆开重震。全部失败时静默，不影响画面。 */
export function vibrate(level: 'light' | 'heavy' = 'light'): void {
  const now = performance.now();
  if (now - lastVibrate < 60) return;
  lastVibrate = now;
  if (typeof dy !== 'undefined' && typeof dy.vibrateShort === 'function') {
    if (level === 'heavy' && typeof dy.vibrateLong === 'function') dy.vibrateLong({});
    else dy.vibrateShort({});
    return;
  }
  // 降级：浏览器振动 API（抖音容器内通常不可用，失败即静默）
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(level === 'heavy' ? 32 : 12);
  }
}

// ---------------- 安全区 ----------------
export function safeArea(): SafeAreaSnapshot | null {
  if (typeof dy === 'undefined' || typeof dy.getSafeArea !== 'function') return null;
  return dy.getSafeArea();
}

export function onSafeAreaChange(fn: (snapshot: SafeAreaSnapshot) => void): void {
  if (typeof dy === 'undefined' || typeof dy.onSafeAreaChange !== 'function') return;
  dy.onSafeAreaChange(fn);
}

// ---------------- 生命周期 ----------------
export function onLifecycle(fn: (state: LifecycleState) => void): void {
  if (typeof dy === 'undefined' || typeof dy.onLifecycleChange !== 'function') return;
  dy.onLifecycleChange(fn);
}

// ---------------- 复制 ----------------
/** 复制文案：剪贴板 → 降级为返回 false，由界面提示玩家长按选择。 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 落到下面的降级 */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

// ---------------- 分享 ----------------
/**
 * TODO: .dy/dy.d.ts 未声明分享接口，此处不调用未声明方法。
 * 抖音容器内的分享由宿主原生入口提供；互动内容内只做"截图分享"引导。
 */
export function shareHint(): string {
  return '长按画面截图，分享给朋友挑战这个分数';
}
