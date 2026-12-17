export type AspectRatio = '1:1' | '4:3' | '3:4' | '16:9' | '9:16';
export type Quality = 'standard' | 'hd';
export type TaskStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled';

export interface Asset {
  id: string;
  url: string;
  filename: string;
  width: number;
  height: number;
  bytes: number;
  createdAt: number;
}

export interface Task {
  id: string;
  prompt: string;
  negativePrompt: string;
  aspectRatio: AspectRatio;
  quality: Quality;
  count: number;
  seed: number | null;
  status: TaskStatus;
  progress: number;
  note: string;
  error: string;
  provider: string;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  durationMs: number | null;
  inputs: Asset[];
  outputs: Asset[];
}

export interface ProviderMeta {
  name: string;
  mode: 'mock' | 'live';
  label: string;
  model: string;
  concurrency: number;
  endpoint: string | null;
}

export interface Meta {
  provider: ProviderMeta;
  limits: { maxUploadMb: number; maxInputs: number; maxCount: number };
  presets: string[];
  stats: { total: number; succeeded: number; failed: number; running: number };
}

export const ASPECT_OPTIONS: { value: AspectRatio; label: string; ratio: number }[] = [
  { value: '1:1', label: '1:1', ratio: 1 },
  { value: '4:3', label: '4:3', ratio: 4 / 3 },
  { value: '3:4', label: '3:4', ratio: 3 / 4 },
  { value: '16:9', label: '16:9', ratio: 16 / 9 },
  { value: '9:16', label: '9:16', ratio: 9 / 16 }
];

export const STATUS_TEXT: Record<TaskStatus, string> = {
  queued: '排队中',
  running: '生成中',
  succeeded: '已完成',
  failed: '失败',
  canceled: '已取消'
};
