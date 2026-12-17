import sharp from 'sharp';
import { ASPECT_SIZES, type EditInput, type EditOutput, type ImageProvider } from './types.js';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 稳定的提示词指纹，用来让同一提示词产出一致的“编辑效果” */
const hashPrompt = (prompt: string) => {
  let hash = 2166136261;
  for (let i = 0; i < prompt.length; i += 1) {
    hash ^= prompt.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
};

const gradientSvg = (width: number, height: number, hue: number) => `
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="glow" cx="0.28" cy="0.18" r="0.85">
      <stop offset="0%" stop-color="hsl(${hue},95%,78%)" stop-opacity="0.42"/>
      <stop offset="55%" stop-color="hsl(${hue},85%,60%)" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="hsl(${hue},60%,20%)" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="vignette" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000000" stop-opacity="0.06"/>
      <stop offset="72%" stop-color="#000000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.30"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#glow)"/>
  <rect width="100%" height="100%" fill="url(#vignette)"/>
</svg>`;

const roundedMask = (width: number, height: number) => `
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${width}" height="${height}" rx="${Math.round(Math.min(width, height) * 0.06)}" ry="${Math.round(
    Math.min(width, height) * 0.06
  )}" fill="#fff"/>
</svg>`;

export class MockProvider implements ImageProvider {
  readonly name = 'mock';

  async edit(input: EditInput): Promise<EditOutput> {
    const { width, height } = ASPECT_SIZES[input.aspectRatio];
    const seed = input.seed ?? hashPrompt(input.prompt + input.count);
    const hue = hashPrompt(input.prompt) % 360;
    const images: EditOutput['images'] = [];

    const steps = [12, 26, 41, 57, 71, 86, 94];
    for (let index = 0; index < steps.length; index += 1) {
      await sleep(220 + ((seed + index * 37) % 260));
      if (input.signal?.aborted) throw new Error('任务已取消');
      input.onProgress?.(steps[index], index < 3 ? '解析参考图' : index < 6 ? '扩散去噪中' : '细节修复');
    }

    const primary = input.images[0];
    const secondary = input.images[1];
    const tertiary = input.images[2];

    for (let i = 0; i < input.count; i += 1) {
      const shift = (i * 24 + (seed % 40)) % 360;
      let pipeline = sharp(primary.buffer)
        .rotate()
        .resize({ width, height, fit: 'cover', position: 'attention' })
        .modulate({
          brightness: 1 + (i % 2 === 0 ? 0.04 : -0.02),
          saturation: input.quality === 'hd' ? 1.2 : 1.1,
          hue: (hue % 60) + shift
        })
        .linear(1.04, -4);

      const overlays: sharp.OverlayOptions[] = [];
      if (secondary) {
        const insetW = Math.round(width * 0.34);
        const insetH = Math.round(height * 0.34);
        const inset = await sharp(secondary.buffer)
          .rotate()
          .resize({ width: insetW, height: insetH, fit: 'cover', position: 'attention' })
          .png()
          .toBuffer();
        const mask = await sharp(Buffer.from(roundedMask(insetW, insetH))).png().toBuffer();
        const framed = await sharp({
          create: { width: insetW + 12, height: insetH + 12, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0.92 } }
        })
          .composite([{ input: inset, left: 6, top: 6 }])
          .png()
          .toBuffer();
        overlays.push({ input: framed, left: Math.round(width * 0.06), top: Math.round(height * 0.06) });
        void mask;
      }
      if (tertiary) {
        const insetW = Math.round(width * 0.22);
        const insetH = Math.round(height * 0.22);
        const inset = await sharp(tertiary.buffer)
          .rotate()
          .resize({ width: insetW, height: insetH, fit: 'cover', position: 'attention' })
          .png()
          .toBuffer();
        overlays.push({
          input: await sharp({
            create: { width: insetW + 10, height: insetH + 10, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0.9 } }
          })
            .composite([{ input: inset, left: 5, top: 5 }])
            .png()
            .toBuffer(),
          left: Math.round(width * 0.06) + Math.round(width * 0.34) + 24,
          top: Math.round(height * 0.06)
        });
      }

      pipeline = pipeline.composite([...overlays, { input: Buffer.from(gradientSvg(width, height, hue + shift)), top: 0, left: 0 }]);

      const buffer = await pipeline.png({ compressionLevel: 9 }).toBuffer();
      images.push({ buffer, mime: 'image/png' });
    }

    return { images, providerTaskId: `mock-${seed}-${Date.now()}` };
  }
}
