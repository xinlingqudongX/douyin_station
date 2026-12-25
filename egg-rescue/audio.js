// 包内预制音效：运行时只播放现成的 MP3 文件，不做任何合成或效果处理。
// 素材由 tools/build_assets.py 离线渲染成 44.1 kHz 单声道 MP3，放在 assets/ 里。
// 每个音效建几个实例轮转，连放时不会互相打断。

const FILES = {
  rescue: ['assets/rescue.mp3'],
  combo: ['assets/combo.mp3'],
  pop: ['assets/pop.mp3'],
  arrow: ['assets/arrow.mp3'],
  over: ['assets/over.mp3'],
};

const VOICES = 3;
const MUTE_KEY = 'egg-rescue.muted';

const pools = {};
let unlocked = false;
let muted = loadMuted();

function loadMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

/** 静音开关，偏好记在 localStorage，异常不影响游戏 */
export function setMuted(value) {
  muted = Boolean(value);
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    /* 存不下就不记，不影响本次静音 */
  }
}

export function isMuted() {
  return muted;
}

export function toggleMuted() {
  setMuted(!muted);
  return muted;
}

function pool(name) {
  const cached = pools[name];
  if (cached) return cached;
  const files = FILES[name];
  if (!files) return undefined;
  const variants = files.map((src) => {
    const list = [];
    for (let i = 0; i < VOICES; i++) {
      const audio = new Audio(src);
      audio.preload = 'auto';
      list.push(audio);
    }
    return list;
  });
  const created = { variants, idx: 0 };
  pools[name] = created;
  return created;
}

/** 玩家第一次点按之后再出声：容器启动时是静音的，这里只做一次预热。 */
export function unlock() {
  if (unlocked) return;
  unlocked = true;
  Object.keys(FILES).forEach((name) => {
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

export function play(name, volume) {
  if (muted) return;
  const p = pool(name);
  if (!p || p.variants.length === 0) return;
  const list = p.variants[Math.floor(Math.random() * p.variants.length)];
  if (list.length === 0) return;
  const audio = list[p.idx % list.length];
  p.idx += 1;
  try {
    audio.volume = volume == null ? 0.9 : volume;
    audio.currentTime = 0;
    const pending = audio.play();
    if (pending && typeof pending.catch === 'function') pending.catch(() => {});
  } catch {
    /* 播放失败不影响玩法 */
  }
}