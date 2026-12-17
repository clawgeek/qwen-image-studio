import type { Asset, AspectRatio, Meta, Quality, Task } from './types';

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`/api${path}`, init);
  const text = await response.text();
  const payload = text ? JSON.parse(text) : {};
  if (!response.ok) throw new Error(payload.error ?? `请求失败（${response.status}）`);
  return payload as T;
};

export const api = {
  meta: () => request<Meta>('/meta'),

  upload: async (files: File[]): Promise<Asset[]> => {
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    const data = await request<{ assets: Asset[] }>('/uploads', { method: 'POST', body: form });
    return data.assets;
  },

  createTask: (payload: {
    prompt: string;
    negativePrompt: string;
    inputAssetIds: string[];
    aspectRatio: AspectRatio;
    quality: Quality;
    count: number;
    seed: number | null;
  }) =>
    request<{ task: Task }>('/tasks', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    }),

  tasks: (limit = 60) => request<{ tasks: Task[] }>(`/tasks?limit=${limit}`),

  task: (id: string) => request<{ task: Task }>(`/tasks/${id}`),

  cancel: (id: string) => request<{ ok: boolean }>(`/tasks/${id}/cancel`, { method: 'POST' }),

  retry: (id: string) => request<{ task: Task }>(`/tasks/${id}/retry`, { method: 'POST' }),

  remove: (id: string) => request<{ ok: boolean }>(`/tasks/${id}`, { method: 'DELETE' })
};

export const downloadAsset = async (asset: Asset, name: string) => {
  const response = await fetch(`${asset.url}?download=1`);
  const blob = await response.blob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
};
