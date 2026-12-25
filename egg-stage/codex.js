// 《蛋仔主唱》跨次保留的档案：最高分。
// 云存档里存 { best }，restore 会校验，坏数据直接忽略。

/**
 * 档案：最高分。
 * @param createCloudProgress cloud-progress.js 的 createCloudProgress
 * @param onChange 数据变化时重绘
 */
export function createProfile(createCloudProgress, onChange) {
  let best = 0;

  const cloud = createCloudProgress(
    () => ({ best }),
    (record) => {
      if (!record || typeof record !== 'object') return;
      if (Number.isSafeInteger(record.best) && record.best > best) {
        best = record.best;
        onChange?.();
      }
    },
  );

  return {
    get best() {
      return best;
    },
    start: cloud.start,
    record(points) {
      if (!Number.isSafeInteger(points) || points <= best) return;
      best = points;
      cloud.changed();
      onChange?.();
    },
  };
}