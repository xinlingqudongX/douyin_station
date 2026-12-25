// 包内预制音效：运行时只播放现成的 MP3 文件，不做任何合成或效果处理。
// 素材由 tools/egg_build_assets.py 离线渲染成 44.1 kHz 单声道 MP3。
// 轮转播放、静音开关、解锁预热都走 shared 的 createAudio。
import { createAudio } from '@douyin-station/shared';

export const { unlock, play, toggleMuted, isMuted, stopAll } = createAudio(
  {
    rescue: ['assets/rescue.mp3'],
    combo: ['assets/combo.mp3'],
    pop: ['assets/pop.mp3'],
    arrow: ['assets/arrow.mp3'],
    over: ['assets/over.mp3'],
  },
  'egg-rescue.muted',
);