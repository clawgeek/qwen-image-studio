import { config } from '../config.js';
import { ASPECT_SIZES, ProviderError, type EditInput, type EditOutput, type ImageProvider } from './types.js';

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('任务已取消'));
    };
    if (signal?.aborted) {
      clearTimeout(timer);
      reject(new Error('任务已取消'));
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });

type AnyRecord = Record<string, unknown>;

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : value ? [value] : []);

const pickString = (source: AnyRecord, keys: string[]) => {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value) return value;
  }
  return '';
};

/** 从各种可能的返回结构里抽出图片（base64 或 URL） */
const extractImages = (payload: unknown): { base64?: string; url?: string }[] => {
  const result: { base64?: string; url?: string }[] = [];
  const walk = (node: unknown, depth = 0) => {
    if (!node || depth > 4) return;
    if (Array.isArray(node)) {
      node.forEach((item) => walk(item, depth + 1));
      return;
    }
    if (typeof node !== 'object') return;
    const record = node as AnyRecord;
    const b64 = pickString(record, ['b64_json', 'base64', 'image_base64', 'imageBase64']);
    const url = pickString(record, ['url', 'image_url', 'imageUrl', 'image']);
    if (b64) result.push({ base64: b64 });
    else if (url && (url.startsWith('http') || url.startsWith('data:'))) result.push({ url });
    else {
      for (const key of ['data', 'images', 'output', 'result', 'results', 'outputs']) {
        if (record[key]) walk(record[key], depth + 1);
      }
    }
  };
  walk(payload);
  // 去重
  const seen = new Set<string>();
  return result.filter((item) => {
    const key = item.base64?.slice(0, 64) ?? item.url ?? '';
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const download = async (url: string, signal?: AbortSignal) => {
  if (url.startsWith('data:')) {
    const [, base64] = url.split(',');
    return { buffer: Buffer.from(base64, 'base64'), mime: 'image/png' };
  }
  const response = await fetch(url, { signal });
  if (!response.ok) throw new ProviderError(`下载生成结果失败（HTTP ${response.status}）`);
  return {
    buffer: Buffer.from(await response.arrayBuffer()),
    mime: response.headers.get('content-type') ?? 'image/png'
  };
};

export class AIStudioProvider implements ImageProvider {
  readonly name = 'aistudio';

  private headers(json = false) {
    return {
      Authorization: `Bearer ${config.aistudio.token}`,
      ...(json ? { 'Content-Type': 'application/json' } : {})
    };
  }

  private size(input: EditInput) {
    const base = ASPECT_SIZES[input.aspectRatio];
    const factor = input.quality === 'hd' ? 1 : 0.8;
    const round = (value: number) => Math.round((value * factor) / 16) * 16;
    return { width: round(base.width), height: round(base.height) };
  }

  private assertConfigured() {
    if (!config.aistudio.token || !config.aistudio.baseUrl) {
      throw new ProviderError(
        'AI Studio 未配置：请在 .env 中填写 AISTUDIO_TOKEN 与 AISTUDIO_BASE_URL（部署 Qwen-Image-Edit-2511 在线服务后获取）'
      );
    }
  }

  async edit(input: EditInput): Promise<EditOutput> {
    this.assertConfigured();
    input.onProgress?.(6, '提交推理请求');
    return config.aistudio.protocol === 'task' ? this.editAsync(input) : this.editSync(input);
  }

  /** 同步协议：一次请求直接返回图片（OpenAI images/edits 风格） */
  private async editSync(input: EditInput): Promise<EditOutput> {
    const { width, height } = this.size(input);
    const form = new FormData();
    form.append('model', config.aistudio.model);
    form.append('prompt', input.prompt);
    if (input.negativePrompt) form.append('negative_prompt', input.negativePrompt);
    form.append('n', String(input.count));
    form.append('size', `${width}x${height}`);
    form.append('response_format', 'b64_json');
    if (input.seed !== undefined) form.append('seed', String(input.seed));
    if (input.quality === 'hd') form.append('num_inference_steps', '50');

    input.images.forEach((image, index) => {
      const ext = image.mime === 'image/jpeg' ? 'jpg' : image.mime === 'image/webp' ? 'webp' : 'png';
      form.append(
        input.images.length > 1 ? 'image[]' : 'image',
        new Blob([new Uint8Array(image.buffer)], { type: image.mime }),
        `input-${index + 1}.${ext}`
      );
    });

    const controller = new AbortController();
    const abort = () => controller.abort();
    input.signal?.addEventListener('abort', abort, { once: true });

    try {
      input.onProgress?.(18, '模型推理中');
      const response = await fetch(`${config.aistudio.baseUrl}${config.aistudio.path}`, {
        method: 'POST',
        headers: this.headers(),
        body: form,
        signal: controller.signal
      });

      if (!response.ok) {
        const detail = (await response.text()).slice(0, 500);
        throw new ProviderError(`AI Studio 返回错误（HTTP ${response.status}）`, detail);
      }

      input.onProgress?.(74, '拉取生成结果');
      const payload = await response.json();
      const found = extractImages(payload);
      if (!found.length) {
        throw new ProviderError('AI Studio 响应中没有解析到图片，请检查接口协议配置', JSON.stringify(payload).slice(0, 400));
      }

      const images: EditOutput['images'] = [];
      for (const item of found.slice(0, input.count)) {
        if (item.base64) {
          const clean = item.base64.includes(',') ? item.base64.split(',')[1] : item.base64;
          images.push({ buffer: Buffer.from(clean, 'base64'), mime: 'image/png' });
        } else if (item.url) {
          images.push(await download(item.url, controller.signal));
        }
      }
      input.onProgress?.(92, '保存结果');
      return { images, providerTaskId: pickString(payload as AnyRecord, ['id', 'task_id', 'request_id']) };
    } finally {
      input.signal?.removeEventListener('abort', abort);
    }
  }

  /** 异步协议：提交任务拿到 task_id，再轮询进度和结果 */
  private async editAsync(input: EditInput): Promise<EditOutput> {
    const { width, height } = this.size(input);
    const images = await Promise.all(
      input.images.map(async (image) => `data:${image.mime};base64,${image.buffer.toString('base64')}`)
    );

    const response = await fetch(`${config.aistudio.baseUrl}${config.aistudio.path}`, {
      method: 'POST',
      headers: this.headers(true),
      body: JSON.stringify({
        model: config.aistudio.model,
        prompt: input.prompt,
        negative_prompt: input.negativePrompt || ' ',
        images,
        n: input.count,
        size: `${width}x${height}`,
        seed: input.seed,
        num_inference_steps: input.quality === 'hd' ? 50 : 40
      }),
      signal: input.signal
    });

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      throw new ProviderError(`AI Studio 提交任务失败（HTTP ${response.status}）`, detail);
    }

    const payload = (await response.json()) as AnyRecord;
    const taskId =
      pickString(payload, ['task_id', 'id', 'taskId']) ||
      pickString((payload.data ?? {}) as AnyRecord, ['task_id', 'id', 'taskId']);
    if (!taskId) throw new ProviderError('AI Studio 未返回 task_id，请检查 AISTUDIO_PROTOCOL 配置');

    input.onProgress?.(14, '任务已提交，排队中');
    const deadline = Date.now() + 8 * 60 * 1000;

    while (Date.now() < deadline) {
      await sleep(1500, input.signal);
      const polled = await fetch(`${config.aistudio.baseUrl}${config.aistudio.pollPath}/${taskId}`, {
        headers: this.headers(),
        signal: input.signal
      });
      if (!polled.ok) throw new ProviderError(`查询任务失败（HTTP ${polled.status}）`);
      const status = (await polled.json()) as AnyRecord;
      const state = (pickString(status, ['status', 'state']) || '').toLowerCase();
      const progress = Number(status.progress ?? (status.data as AnyRecord | undefined)?.progress ?? 0);
      input.onProgress?.(Math.min(90, Math.max(16, Math.round(progress || 30))), state === 'running' ? '扩散去噪中' : '排队中');

      if (['failed', 'error', 'canceled', 'cancelled'].includes(state)) {
        throw new ProviderError(pickString(status, ['error', 'message', 'msg']) || '模型推理失败');
      }
      if (['succeeded', 'success', 'completed', 'finished', 'done'].includes(state)) {
        const found = extractImages(status);
        if (!found.length) throw new ProviderError('任务已完成但没有返回图片');
        const images2: EditOutput['images'] = [];
        for (const item of found.slice(0, input.count)) {
          if (item.base64) {
            const clean = item.base64.includes(',') ? item.base64.split(',')[1] : item.base64;
            images2.push({ buffer: Buffer.from(clean, 'base64'), mime: 'image/png' });
          } else if (item.url) {
            images2.push(await download(item.url, input.signal));
          }
        }
        input.onProgress?.(94, '保存结果');
        return { images: images2, providerTaskId: taskId };
      }
    }
    throw new ProviderError('推理超时（超过 8 分钟）');
  }
}
