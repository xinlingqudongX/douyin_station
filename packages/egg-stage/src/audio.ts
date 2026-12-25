// 包内预制音效：运行时只播放现成的 MP3 文件，不做任何合成或效果处理。
// 素材来自 danzai 的蛋仔官方语音与音效，由 tools/build_egg_audio.py 离线转成
// 44.1 kHz 单声道 MP3。轮转播放、静音开关、解锁预热都走 shared 的 createAudio。
import { createAudio } from '@douyin-station/shared';

export const { unlock, play, toggleMuted, setMuted, isMuted, stopAll } = createAudio(
  {
    open: ['assets/open.mp3'],
    hit: ['assets/hit.mp3'],
    perfect: ['assets/perfect.mp3'],
    combo: ['assets/combo.mp3'],
    miss: ['assets/miss.mp3'],
    fail: ['assets/fail.mp3'],
    over: ['assets/over.mp3'],
    'sing-a': ['assets/sing-a.mp3'],
    'sing-b': ['assets/sing-b.mp3'],
    'sing-c': ['assets/sing-c.mp3'],
    // 每拍主拍音（离线预制，每 4 拍一个重拍）
    'beat-tick': ['assets/beat-tick.mp3'],
    'beat-accent': ['assets/beat-accent.mp3'],
  },
  'egg-stage.muted',
);
