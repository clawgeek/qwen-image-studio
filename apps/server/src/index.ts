import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { stats } from './db.js';
import { assetsRouter } from './routes/assets.js';
import { tasksRouter } from './routes/tasks.js';
import { bus, queue } from './queue.js';
import { providerMeta } from './providers/index.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, uptime: Math.round(process.uptime()), ...queue.stats() });
});

app.get('/api/meta', (_req, res) => {
  res.json({
    provider: providerMeta,
    limits: { maxUploadMb: config.maxUploadMb, maxInputs: 3, maxCount: 4 },
    presets: [
      '把背景换成赛博朋克夜景，霓虹灯反射在地面',
      '把主体材质换成白色大理石，保留原有构图',
      '生成同一产品的正面视角图，保持标识一致',
      '在产品图上添加工程制图辅助线并标注尺寸',
      '增强光影质感，模拟影棚柔光箱布光',
      '把两张人像合成为一张合影，保持各自长相不变'
    ],
    stats: stats()
  });
});

app.use('/api', assetsRouter);
app.use('/api', tasksRouter);

/** SSE：任务状态实时推送，前端兜底仍可轮询 */
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (payload: unknown) => res.write(`data: ${JSON.stringify(payload)}\n\n`);
  send({ type: 'hello', at: Date.now() });
  const listener = (payload: unknown) => send({ type: 'task', ...(payload as object) });
  bus.on('task', listener);
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    bus.off('task', listener);
  });
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(__dirname, '../../web/dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist, { index: false, maxAge: '7d' }));
  app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(webDist, 'index.html')));
}

app.use((err: Error & { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = err.status ?? 500;
  res.status(status).json({ error: err.message || '服务异常' });
});

app.listen(config.port, () => {
  queue.recover();
  console.log(`[studio] http://localhost:${config.port}  provider=${providerMeta.label}`);
});
