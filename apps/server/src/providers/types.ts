export type AspectRatio = '1:1' | '4:3' | '3:4' | '16:9' | '9:16';
export type Quality = 'standard' | 'hd';

export type EditInput = {
  images: { buffer: Buffer; mime: string }[];
  prompt: string;
  negativePrompt: string;
  aspectRatio: AspectRatio;
  quality: Quality;
  count: number;
  seed?: number;
  onProgress?: (progress: number, note?: string) => void;
  signal?: AbortSignal;
};

export type EditOutput = {
  images: { buffer: Buffer; mime: string }[];
  providerTaskId?: string;
};

export interface ImageProvider {
  readonly name: string;
  edit(input: EditInput): Promise<EditOutput>;
}

export const ASPECT_SIZES: Record<AspectRatio, { width: number; height: number }> = {
  '1:1': { width: 1328, height: 1328 },
  '4:3': { width: 1472, height: 1104 },
  '3:4': { width: 1104, height: 1472 },
  '16:9': { width: 1664, height: 936 },
  '9:16': { width: 936, height: 1664 }
};

export class ProviderError extends Error {
  constructor(message: string, readonly detail?: string) {
    super(message);
    this.name = 'ProviderError';
  }
}
