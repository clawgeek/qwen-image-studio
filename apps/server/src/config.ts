import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const num = (value: string | undefined, fallback: number) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

// 默认把运行数据放在仓库根目录的 data/，与启动目录无关
const dataDir = path.resolve(process.cwd(), process.env.DATA_DIR ?? '../../data');
fs.mkdirSync(path.join(dataDir, 'inputs'), { recursive: true });
fs.mkdirSync(path.join(dataDir, 'outputs'), { recursive: true });

export const config = {
  port: num(process.env.PORT, 8787),
  dataDir,
  inputDir: path.join(dataDir, 'inputs'),
  outputDir: path.join(dataDir, 'outputs'),
  dbFile: path.join(dataDir, 'studio.db'),
  maxUploadMb: num(process.env.MAX_UPLOAD_MB, 12),
  concurrency: num(process.env.QUEUE_CONCURRENCY, 1),
  provider: (process.env.PROVIDER ?? 'mock').toLowerCase(),
  aistudio: {
    token: process.env.AISTUDIO_TOKEN ?? '',
    baseUrl: (process.env.AISTUDIO_BASE_URL ?? '').replace(/\/+$/, ''),
    path: process.env.AISTUDIO_PATH ?? '/v1/images/edits',
    pollPath: process.env.AISTUDIO_POLL_PATH ?? '/v1/tasks',
    protocol: (process.env.AISTUDIO_PROTOCOL ?? 'openai-images') as 'openai-images' | 'task',
    model: process.env.AISTUDIO_MODEL ?? 'Qwen/Qwen-Image-Edit-2511'
  }
};

export type AppConfig = typeof config;
