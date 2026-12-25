// 包内预制音效轮转播放。运行时只播放现成的 MP3 文件，不做任何合成或效果处理。
// 每个音效建几个实例轮转，连放时不会互相打断。
//
// 用法（每个作品在自己的 audio.ts 里实例化一次）：
//   import { createAudio } from '@douyin-station/shared';
//   export const { unlock, play, toggleMuted, isMuted, stopAll } =
//     createAudio({ hit: ['assets/hit.mp3'], ... }, 'my-game.muted');

/** 音效名 -> 包内 MP3 路径列表（同名的多条会随机选一条） */
export type AudioFiles = Record<string, readonly string[]>;

export interface AudioController {
  /** 玩家第一次点按后调用，预热所有实例（容器启动时是静音的） */
  unlock(): void;
  /** 播放一个音效，volume 0–1，rate 为播放速率（1 = 原调，0.5–2 之间钳制） */
  play(name: string, volume?: number, rate?: number): void;
  /** 切换静音，返回切换后的状态；静音时会立刻停掉所有正在播放的实例 */
  toggleMuted(): boolean;
  setMuted(value: boolean): void;
  isMuted(): boolean;
  /** 立刻停掉所有实例 */
  stopAll(): void;
}

const VOICES = 3;

interface Pool {
  variants: HTMLAudioElement[][];
  idx: number;
}

export function createAudio(files: AudioFiles, muteKey: string): AudioController {
  const pools: Record<string, Pool> = {};
  let unlocked = false;
  let muted = loadMuted();

  function loadMuted(): boolean {
    try {
      return localStorage.getItem(muteKey) === '1';
    } catch {
      return false;
    }
  }

  function persistMuted(): void {
    try {
      localStorage.setItem(muteKey, muted ? '1' : '0');
    } catch {
      /* 存不下就不记，不影响本次静音 */
    }
  }

  function pool(name: string): Pool | undefined {
    const cached = pools[name];
    if (cached) return cached;
    const list = files[name];
    if (!list) return undefined;
    const variants = list.map((src) => {
      const voices: HTMLAudioElement[] = [];
      for (let i = 0; i < VOICES; i++) {
        const audio = new Audio(src);
        audio.preload = 'auto';
        voices.push(audio);
      }
      return voices;
    });
    const created: Pool = { variants, idx: 0 };
    pools[name] = created;
    return created;
  }

  function stopAll(): void {
    Object.keys(pools).forEach((name) => {
      const p = pools[name];
      if (!p) return;
      p.variants.forEach((list) => {
        list.forEach((audio) => {
          try {
            audio.pause();
            audio.currentTime = 0;
          } catch {
            /* 停不下来就随它 */
          }
        });
      });
    });
  }

  function unlock(): void {
    if (unlocked) return;
    unlocked = true;
    Object.keys(files).forEach((name) => {
      const p = pool(name);
      if (!p) return;
      p.variants.forEach((list) => {
        list.forEach((audio) => {
          try {
            audio.volume = 0.001;
            const pending = audio.play();
            if (pending && typeof pending.then === 'function') {
              pending.then(
                () => {
                  audio.pause();
                  audio.currentTime = 0;
                },
                () => {},
              );
            }
          } catch {
            /* 预热失败不影响后续播放 */
          }
        });
      });
    });
  }

  function play(name: string, volume?: number, rate?: number): void {
    if (muted) return;
    const p = pool(name);
    if (!p || p.variants.length === 0) return;
    const list = p.variants[Math.floor(Math.random() * p.variants.length)];
    if (list.length === 0) return;
    const audio = list[p.idx % list.length];
    p.idx += 1;
    try {
      audio.volume = volume == null ? 0.9 : volume;
      audio.playbackRate = rate == null ? 1 : Math.max(0.5, Math.min(2, rate));
      audio.currentTime = 0;
      const pending = audio.play();
      if (pending && typeof pending.catch === 'function') pending.catch(() => {});
    } catch {
      /* 播放失败不影响玩法 */
    }
  }

  function setMuted(value: boolean): void {
    muted = Boolean(value);
    persistMuted();
    if (muted) stopAll();
  }

  return {
    unlock,
    play,
    stopAll,
    setMuted,
    isMuted: () => muted,
    toggleMuted() {
      setMuted(!muted);
      return muted;
    },
  };
}
