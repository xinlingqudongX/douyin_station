// 运行时只播放包内预制 MP3（由 tools/make_sfx.py 离线烘焙，44.1 kHz 单声道）。
// 平台禁止运行时合成，所以这里不创建 OscillatorNode / AudioBuffer / 滤波器。
// 首次触摸预热一次；不支持音频时静默降级，画面与震动不受影响。

const SFX: Record<string, string[]> = {
  squish: ['assets/sfx/squish.mp3'],
  cut: ['assets/sfx/cut.mp3'],
  comboBreak: ['assets/sfx/combo_break.mp3'],
  heartbeat: ['assets/sfx/heartbeat.mp3'],
  fever: ['assets/sfx/fever.mp3'],
  feverOff: ['assets/sfx/fever_off.mp3'],
  revive: ['assets/sfx/revive.mp3'],
  choice: ['assets/sfx/choice.mp3'],
  choicePick: ['assets/sfx/choice_pick.mp3'],
  achievement: ['assets/sfx/achievement.mp3'],
  popCommon: ['assets/sfx/pop_common.mp3'],
  popRare: ['assets/sfx/pop_rare.mp3'],
  popLegend: ['assets/sfx/pop_legend.mp3'],
  popEgg: ['assets/sfx/pop_egg.mp3'],
};

const CHIME: string[][] = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ['assets/sfx/chime' + i + '.mp3']);

const VOICES = 2;
const pools: Record<string, HTMLAudioElement[]> = {};
const cursor: Record<string, number> = {};
let unlocked = false;
let muted = false;

function pool(key: string, files: string[]): HTMLAudioElement[] {
  const cached = pools[key];
  if (cached) return cached;
  const list: HTMLAudioElement[] = [];
  for (const src of files) {
    for (let i = 0; i < VOICES; i++) {
      const audio = new Audio(src);
      audio.preload = 'auto';
      list.push(audio);
    }
  }
  pools[key] = list;
  return list;
}

function playFiles(key: string, files: string[] | undefined, volume: number): void {
  if (muted || !files || files.length === 0) return;
  const list = pool(key, files);
  if (list.length === 0) return;
  const i = cursor[key] || 0;
  cursor[key] = (i + 1) % list.length;
  const audio = list[i];
  try {
    audio.volume = volume;
    audio.currentTime = 0;
    const pending = audio.play();
    if (pending && typeof pending.catch === 'function') pending.catch(() => {});
  } catch {
    /* 播放失败不影响玩法 */
  }
}

function play(key: string, volume = 0.85): void {
  playFiles(key, SFX[key], volume);
}

/** 玩家第一次点按之后再出声：容器启动时是静音的，这里只做一次预热。 */
export function unlock(): void {
  if (unlocked) return;
  unlocked = true;
  for (const key of Object.keys(SFX)) {
    const list = pool(key, SFX[key]);
    for (const audio of list) {
      try {
        audio.volume = 0.001;
        const pending = audio.play();
        if (pending && typeof pending.then === 'function') {
          pending.then(
            () => { audio.pause(); audio.currentTime = 0; },
            () => {},
          );
        }
      } catch {
        /* 预热失败不影响后续播放 */
      }
    }
  }
}

export function setMuted(value: boolean): void {
  muted = value;
}

export function audioReady(): boolean {
  return unlocked;
}

// ---------------- 具体音效 ----------------

/** 按住挤压：越压越沉。 */
export function squish(depth: number): void {
  play('squish', 0.5 + Math.max(0, Math.min(1, depth)) * 0.3);
}

/** 爆开：按品质选不同亮度的预制音。 */
export function pop(quality: 'common' | 'rare' | 'legend' | 'egg', combo: number): void {
  const key = quality === 'egg' ? 'popEgg' : quality === 'legend' ? 'popLegend' : quality === 'rare' ? 'popRare' : 'popCommon';
  play(key, 0.7 + Math.min(combo, 20) * 0.012);
}

/** 滑动切割。 */
export function cut(): void {
  play('cut', 0.7);
}

/** 连击节点：8 个递进音高，按连击数选。 */
export function comboChime(combo: number): void {
  const i = Math.min(CHIME.length - 1, Math.max(0, combo - 1));
  playFiles('chime' + i, CHIME[i], 0.6);
}

export function comboBreak(): void {
  play('comboBreak', 0.6);
}

export function heartbeat(urgent: boolean): void {
  play('heartbeat', urgent ? 0.9 : 0.7);
}

export function feverOn(): void {
  play('fever', 0.8);
}

export function feverOff(): void {
  play('feverOff', 0.6);
}

export function revive(): void {
  play('revive', 0.8);
}

export function choice(open: boolean): void {
  play(open ? 'choice' : 'choicePick', 0.7);
}

export function achievement(): void {
  play('achievement', 0.75);
}
