// 云存档封装。同一玩家、同一作品的互动内容实例共用一份云档。
// restore 先校验整份数据，再与本局合并；坏数据直接忽略，不影响游戏。

/** 云档读写的最小接口（由作品传入 dy 的实现，便于测试与降级） */
export interface ArchiveApi {
  saveArchive(text: string): Promise<{ ok: boolean; message?: string }>;
  loadArchive(): Promise<{ ok: boolean; message?: string; exist: boolean; archive?: string }>;
}

export interface CloudProgress {
  /** 首次进入时尝试恢复；失败只打日志，不抛异常 */
  start(): Promise<void>;
  /** 数据变了就排队保存（3 秒节流 + 指数退避重试） */
  changed(): void;
}

/**
 * 云存档。snapshot 返回要存的对象，restore 负责把读到的数据合并回内存。
 * 保存失败会自动重试，重试间隔从 3 秒开始指数退避，上限 60 秒。
 */
export function createCloudProgress<T>(
  api: ArchiveApi,
  snapshot: () => T,
  restore: (record: unknown) => void,
): CloudProgress {
  const interval = 3000;
  let loaded = false;
  let loading = false;
  let saving = false;
  let dirty = false;
  let nextRead = 0;
  let nextWrite = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let retryDelay = interval;
  let savedText: string | null = null;

  function schedule(): void {
    if (!loaded || !dirty || saving || timer !== null) return;
    timer = setTimeout(save, Math.max(0, nextWrite - performance.now()));
  }

  async function save(): Promise<void> {
    timer = null;
    saving = true;
    try {
      const text = JSON.stringify(snapshot());
      if (text !== savedText) {
        const result = await api.saveArchive(text);
        if (!result.ok) throw new Error(result.message || 'save failed');
        savedText = text;
        nextWrite = performance.now() + interval;
      }
      // 请求在途时玩家仍可继续操作，只确认已提交的那份快照
      dirty = JSON.stringify(snapshot()) !== savedText;
      retryDelay = interval;
    } catch (error) {
      console.warn('[云存档] 保存失败，将重试', error);
      nextWrite = performance.now() + retryDelay;
      retryDelay = Math.min(60000, retryDelay * 2);
    } finally {
      saving = false;
      schedule();
    }
  }

  async function start(): Promise<void> {
    if (loaded || loading || performance.now() < nextRead) return;
    loading = true;
    try {
      const result = await api.loadArchive();
      if (!result.ok) throw new Error(result.message || 'load failed');
      if (result.exist && result.archive) {
        restore(JSON.parse(result.archive));
        savedText = result.archive;
      }
      loaded = true;
      schedule();
    } catch (error) {
      console.warn('[云存档] 暂时无法恢复进度', error);
    } finally {
      nextRead = performance.now() + interval;
      loading = false;
    }
  }

  function changed(): void {
    dirty = true;
    if (loaded) schedule();
    else void start();
  }

  return { start, changed };
}

/**
 * 最高分档案。云档返回前完成的一局也能合并进来。
 * onRestore 在云档把最高分抬高时回调（用于重绘）。
 */
export interface BestScore {
  readonly best: number;
  start(): Promise<void>;
  record(score: number): void;
}

export function createBestScore(api: ArchiveApi, onRestore?: () => void): BestScore {
  let best = 0;
  const cloud = createCloudProgress<{ best: number }>(
    api,
    () => ({ best }),
    (record) => {
      const r = record as { best?: unknown } | null;
      if (!r || !Number.isSafeInteger(r.best) || (r.best as number) < 0) return;
      if ((r.best as number) > best) {
        best = r.best as number;
        onRestore?.();
      }
    },
  );
  return {
    get best() {
      return best;
    },
    start: cloud.start,
    record(score: number) {
      if (!Number.isSafeInteger(score) || score <= best) return;
      best = score;
      cloud.changed();
    },
  };
}