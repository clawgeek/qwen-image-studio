import { EventEmitter } from 'node:events';
import { linkQueries, taskQueries, type AssetRow, type TaskRow } from './db.js';
import { provider } from './providers/index.js';
import { ProviderError, type AspectRatio, type Quality } from './providers/types.js';
import { readAssetFile, saveOutput } from './storage.js';
import { config } from './config.js';

export const bus = new EventEmitter();
bus.setMaxListeners(50);

const abortControllers = new Map<string, AbortController>();
const cancelRequested = new Set<string>();
const inFlight = new Set<string>();
let active = 0;

const emit = (taskId: string, status: string, extra: Record<string, unknown> = {}) => {
  bus.emit('task', { id: taskId, status, ...extra });
};

const updateProgress = (taskId: string, progress: number, note: string) => {
  const row = taskQueries.byId.get(taskId) as TaskRow | undefined;
  if (!row || row.status !== 'running') return;
  if (Math.abs(progress - row.progress) < 1 && note === row.note) return;
  taskQueries.setProgress.run(progress, note, taskId);
  emit(taskId, 'running', { progress, note });
};

const runTask = async (taskId: string) => {
  const task = taskQueries.byId.get(taskId) as TaskRow | undefined;
  if (!task || task.status !== 'queued') return;

  const controller = new AbortController();
  abortControllers.set(taskId, controller);
  taskQueries.setStatus.run('running', 3, Date.now(), taskId);
  emit(taskId, 'running', { progress: 3, note: '准备参考图' });

  try {
    const inputAssets = linkQueries.assets.all(taskId, 'input') as AssetRow[];
    const images = await Promise.all(
      inputAssets.map(async (asset) => ({ buffer: await readAssetFile(asset), mime: asset.mime }))
    );
    if (!images.length) throw new ProviderError('缺少参考图');

    const result = await provider.edit({
      images,
      prompt: task.prompt,
      negativePrompt: task.negative_prompt,
      aspectRatio: task.aspect_ratio as AspectRatio,
      quality: task.quality as Quality,
      count: task.count,
      seed: task.seed ?? undefined,
      signal: controller.signal,
      onProgress: (progress, note) => updateProgress(taskId, progress, note ?? '')
    });

    if (cancelRequested.has(taskId)) throw new Error('任务已取消');

    for (let index = 0; index < result.images.length; index += 1) {
      const image = result.images[index];
      const asset = await saveOutput(image.buffer, `${taskId}-${index + 1}.png`);
      linkQueries.insert.run(taskId, asset.id, 'output', index);
    }
    if (result.providerTaskId) taskQueries.setProviderTask.run(result.providerTaskId, taskId);
    taskQueries.finish.run('succeeded', '', 100, Date.now(), taskId);
    emit(taskId, 'succeeded', { progress: 100 });
  } catch (error) {
    const cancelled = cancelRequested.has(taskId);
    const message =
      error instanceof ProviderError
        ? `${error.message}${error.detail ? `：${error.detail}` : ''}`
        : error instanceof Error
          ? error.message
          : '未知错误';
    taskQueries.finish.run(cancelled ? 'canceled' : 'failed', message.slice(0, 600), 100, Date.now(), taskId);
    emit(taskId, cancelled ? 'canceled' : 'failed', { error: message });
  } finally {
    abortControllers.delete(taskId);
    cancelRequested.delete(taskId);
    inFlight.delete(taskId);
  }
};

const pump = () => {
  while (active < config.concurrency) {
    const next = (taskQueries.listByStatus.all('queued', 20) as TaskRow[]).find((task) => !inFlight.has(task.id));
    if (!next) return;
    inFlight.add(next.id);
    active += 1;
    void runTask(next.id).finally(() => {
      active -= 1;
      setImmediate(pump);
    });
  }
};

export const queue = {
  enqueue: (taskId: string) => {
    emit(taskId, 'queued', { progress: 0 });
    setImmediate(pump);
  },
  cancel: (taskId: string) => {
    const task = taskQueries.byId.get(taskId) as TaskRow | undefined;
    if (!task) return false;
    if (task.status === 'queued') {
      taskQueries.finish.run('canceled', '用户取消', 100, Date.now(), taskId);
      emit(taskId, 'canceled');
      return true;
    }
    if (task.status === 'running') {
      cancelRequested.add(taskId);
      abortControllers.get(taskId)?.abort();
      return true;
    }
    return false;
  },
  /** 服务重启后，把中断的 running 任务标记失败，继续处理排队任务 */
  recover: () => {
    (taskQueries.active.all() as TaskRow[]).forEach((row) => {
      if (row.status === 'running') {
        taskQueries.finish.run('failed', '服务重启，任务中断', 100, Date.now(), row.id);
        emit(row.id, 'failed', { error: '服务重启，任务中断' });
      }
    });
    pump();
  },
  stats: () => ({ active, concurrency: config.concurrency })
};
