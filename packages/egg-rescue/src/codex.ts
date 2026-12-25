// 六小只图鉴数据 + 跨次保留的档案（最高分、点亮过的蛋仔）。
// 名字和描述取自抖音百科世界书「角色档案」维度的官方词条（doc_id 见 danzai/世界书-六小只.md）。
// accessory 是二创换装：配色取自 danzai/t1电子头显、t2像素眼镜 的官方贴图
// （t2_xsmj_d_01/02 的紫粉 #c040a0 + 青 #40e0e0，t1_chdztx 的深色 + 青绿发光），
// 官方贴图是 3D UV 展开图不能直接贴，这里按配色重绘成 2D 像素风配饰。

export const EGGS = [
  {
    key: 'yellow',
    name: '蛋小黄',
    alias: '小黄 / 黄蛋',
    color: '#f2c14e',
    desc: '超级幸运星，总能莫名其妙捡到金币。大胃王比赛冠军，最爱吃薯片，休息时最喜欢一边看电视一边吃零食。',
    accessory: 'visor',
    accessoryY: 0.15,
  },
  {
    key: 'pink',
    name: '蛋小粉',
    alias: '小粉 / 粉蛋',
    color: '#f28fb0',
    desc: '擅长拆卸组装各类玩具，还是训狗大师和计划狂魔。隐藏小秘密是超级害怕悬疑恐怖的氛围，但会强忍不表露。',
    accessory: 'glasses',
    accessoryY: 0.13,
  },
  {
    key: 'blue',
    name: '蛋小蓝',
    alias: '小蓝 / 蓝蛋',
    color: '#5cc8d8',
    desc: '高冷的学霸，外冷内热，手里常捧一杯冰美式。擅长滑板，爱好听歌，什么都能学会就是学不会跳舞。',
    accessory: 'glasses',
    accessoryY: 0.22,
  },
  {
    key: 'green',
    name: '蛋小绿',
    alias: '小绿 / 绿蛋',
    color: '#8fc46a',
    desc: '起床困难户，学习苦手但协调能力强，还会被可爱的小动物亲近。蛋小红是她的哥哥，和蛋小粉是好闺蜜。',
    accessory: null,
  },
  {
    key: 'black',
    name: '蛋小黑',
    alias: '小黑 / 黑蛋',
    color: '#5a5f6e',
    desc: '本性善良，热衷恶作剧但经常出糗。表面装酷，私底下会偷偷踩水塘。常常在厨房捣鼓黑暗料理投喂给小黄。',
    accessory: 'visor',
    accessoryY: 0.11,
  },
  {
    key: 'red',
    name: '蛋小红',
    alias: '小红 / 红蛋',
    color: '#e04a4a',
    desc: '全能选手，什么都会做。厨艺高超，甜品做得无比美味，蛋小绿非常喜欢她做的甜品。热爱运动，非常受小动物欢迎。',
    accessory: null,
  },
];

export const EGG_KEYS = EGGS.map((e) => e.key);
const VALID = new Set(EGG_KEYS);

export function eggName(key) {
  const found = EGGS.find((e) => e.key === key);
  return found ? found.name : key;
}

/**
 * 档案：最高分 + 点亮过的蛋仔。
 * 云存档里存 { best, codex }，restore 会逐项校验，坏数据直接忽略。
 */
export function createProfile(createCloudProgress, onChange) {
  let best = 0;
  const unlocked = new Set();

  const cloud = createCloudProgress(
    () => ({ best, codex: Array.from(unlocked) }),
    (record) => {
      if (!record || typeof record !== 'object') return;
      let dirty = false;
      if (Number.isSafeInteger(record.best) && record.best > best) {
        best = record.best;
        dirty = true;
      }
      if (Array.isArray(record.codex)) {
        record.codex.forEach((key) => {
          if (typeof key === 'string' && VALID.has(key) && !unlocked.has(key)) {
            unlocked.add(key);
            dirty = true;
          }
        });
      }
      if (dirty) onChange?.();
    },
  );

  return {
    get best() {
      return best;
    },
    get codex() {
      return unlocked;
    },
    get codexCount() {
      return unlocked.size;
    },
    start: cloud.start,
    has(key) {
      return unlocked.has(key);
    },
    /** 点亮一只蛋仔，返回是不是第一次点亮 */
    unlock(key) {
      if (typeof key !== 'string' || !VALID.has(key) || unlocked.has(key)) return false;
      unlocked.add(key);
      cloud.changed();
      onChange?.();
      return true;
    },
    record(score) {
      if (!Number.isSafeInteger(score) || score <= best) return;
      best = score;
      cloud.changed();
      onChange?.();
    },
  };
}