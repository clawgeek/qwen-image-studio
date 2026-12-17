import express from 'express';
import multer from 'multer';
import { z } from 'zod';
import { nanoid } from 'nanoid';
import { config } from '../config.js';
import { taskQueries, linkQueries, assetQueries, stats, type AssetRow, type TaskRow } from '../db.js';
import { queue } from '../queue.js';
import { assetUrl } from '../storage.js';

export const tasksRouter = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 3 }
});

/** 参考图上传 */
tasksRouter.post('/uploads', upload.array('files', 3), async (req, res) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (!files.length) {
    res.status(400).json({ error: '请至少选择一张图片' });
    return;
  }
  const { saveInput } = await import('../storage.js');
  const assets: AssetRow[] = [];
  for (const file of files) {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.mimetype)) {
      res.status(400).json({ error: `不支持的格式：${file.originalname}` });
      return;
    }
    assets.push(await saveInput(file.buffer, file.originalname));
  }
  res.json({ assets: assets.map(serializeAsset) });
});

const createSchema = z.object({
  prompt: z.string().trim().min(1, '请输入编辑指令').max(2000),
  negativePrompt: z.string().max(1000).optional().default(''),
  inputAssetIds: z.array(z.string().min(1)).min(1).max(3),
  aspectRatio: z.enum(['1:1', '4:3', '3:4', '16:9', '9:16']).default('1:1'),
  quality: z.enum(['standard', 'hd']).default('standard'),
  count: z.number().int().min(1).max(4).default(1),
  seed: z.number().int().min(0).max(2 ** 31 - 1).nullable().optional()
});

/** 创建编辑任务 */
tasksRouter.post('/tasks', (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? '参数不合法' });
    return;
  }
  const body = parsed.data;
  const assets = body.inputAssetIds.map((id) => assetQueries.byId.get(id) as AssetRow | undefined);
  if (assets.some((asset) => !asset)) {
    res.status(400).json({ error: '参考图不存在或已过期，请重新上传' });
    return;
  }

  const now = Date.now();
  const task: TaskRow = {
    id: nanoid(10),
    prompt: body.prompt,
    negative_prompt: body.negativePrompt ?? '',
    aspect_ratio: body.aspectRatio,
    quality: body.quality,
    count: body.count,
    seed: body.seed ?? null,
    status: 'queued',
    progress: 0,
    note: '排队中',
    error: '',
    provider: config.provider,
    provider_task_id: '',
    created_at: now,
    started_at: null,
    finished_at: null
  };
  taskQueries.insert.run(task);
  assets.forEach((asset, index) => linkQueries.insert.run(task.id, (asset as AssetRow).id, 'input', index));
  queue.enqueue(task.id);
  res.status(201).json({ task: serializeTask(task) });
});

tasksRouter.get('/tasks', (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50) || 50, 100);
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const rows = (status
    ? taskQueries.listByStatus.all(status, limit)
    : taskQueries.list.all(limit)) as TaskRow[];
  res.json({ tasks: rows.map(serializeTask), stats: { ...stats(), ...queue.stats() } });
});

tasksRouter.get('/tasks/:id', (req, res) => {
  const task = taskQueries.byId.get(req.params.id) as TaskRow | undefined;
  if (!task) {
    res.status(404).json({ error: '任务不存在' });
    return;
  }
  res.json({ task: serializeTask(task) });
});

tasksRouter.post('/tasks/:id/cancel', (req, res) => {
  const ok = queue.cancel(req.params.id);
  res.json({ ok });
});

tasksRouter.post('/tasks/:id/retry', (req, res) => {
  const task = taskQueries.byId.get(req.params.id) as TaskRow | undefined;
  if (!task) {
    res.status(404).json({ error: '任务不存在' });
    return;
  }
  taskQueries.setStatus.run('queued', 0, null, task.id);
  queue.enqueue(task.id);
  res.json({ task: serializeTask(taskQueries.byId.get(task.id) as TaskRow) });
});

tasksRouter.delete('/tasks/:id', (req, res) => {
  const task = taskQueries.byId.get(req.params.id) as TaskRow | undefined;
  if (!task) {
    res.json({ ok: true });
    return;
  }
  if (task.status === 'running') queue.cancel(task.id);
  taskQueries.remove.run(task.id);
  res.json({ ok: true });
});

const serializeAsset = (asset: AssetRow) => ({
  id: asset.id,
  url: assetUrl(asset),
  filename: asset.filename,
  width: asset.width,
  height: asset.height,
  bytes: asset.bytes,
  createdAt: asset.created_at
});

const serializeTask = (task: TaskRow) => ({
  id: task.id,
  prompt: task.prompt,
  negativePrompt: task.negative_prompt,
  aspectRatio: task.aspect_ratio,
  quality: task.quality,
  count: task.count,
  seed: task.seed,
  status: task.status,
  progress: task.progress,
  note: task.note,
  error: task.error,
  provider: task.provider,
  createdAt: task.created_at,
  startedAt: task.started_at,
  finishedAt: task.finished_at,
  durationMs: task.started_at && task.finished_at ? task.finished_at - task.started_at : null,
  inputs: (linkQueries.assets.all(task.id, 'input') as AssetRow[]).map(serializeAsset),
  outputs: (linkQueries.assets.all(task.id, 'output') as AssetRow[]).map(serializeAsset)
});
