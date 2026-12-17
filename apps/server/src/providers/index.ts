import { config } from '../config.js';
import { AIStudioProvider } from './aistudio.js';
import { MockProvider } from './mock.js';
import type { ImageProvider } from './types.js';

export const provider: ImageProvider =
  config.provider === 'aistudio' ? new AIStudioProvider() : new MockProvider();

export const providerMeta = {
  name: provider.name,
  mode: provider.name === 'mock' ? 'mock' : 'live',
  label: provider.name === 'mock' ? '本地模拟推理' : 'AI Studio 星河社区',
  model: config.provider === 'aistudio' ? config.aistudio.model : 'Qwen/Qwen-Image-Edit-2511',
  concurrency: config.concurrency,
  endpoint: config.provider === 'aistudio' ? `${config.aistudio.baseUrl}${config.aistudio.path}` : null
};
