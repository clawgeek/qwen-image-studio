import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { nanoid } from 'nanoid';
import { config } from './config.js';
import { assetQueries, type AssetRow } from './db.js';

const extFromMime = (mime: string) =>
  ({ 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' })[mime] ?? '.png';

export type StoredAsset = AssetRow;

const persist = async (opts: {
  buffer: Buffer;
  role: 'input' | 'output';
  filename: string;
  dir: string;
}): Promise<StoredAsset> => {
  const id = nanoid(12);
  const meta = await sharp(opts.buffer).metadata();
  const mime = meta.format === 'jpeg' ? 'image/jpeg' : meta.format === 'webp' ? 'image/webp' : 'image/png';
  // 统一转成 sRGB PNG，避免 CMYK / 旋转信息导致模型侧读取异常
  const normalized = await sharp(opts.buffer)
    .rotate()
    .toColourspace('srgb')
    .png({ compressionLevel: 9, palette: true, quality: 92 })
    .toBuffer();
  const normalizedMeta = await sharp(normalized).metadata();
  const filePath = path.join(opts.dir, `${id}${extFromMime('image/png')}`);
  await fs.writeFile(filePath, normalized);

  const asset: StoredAsset = {
    id,
    role: opts.role,
    filename: opts.filename,
    mime: 'image/png',
    width: normalizedMeta.width ?? meta.width ?? 0,
    height: normalizedMeta.height ?? meta.height ?? 0,
    bytes: normalized.length,
    file_path: filePath,
    created_at: Date.now()
  };
  assetQueries.insert.run(asset);
  return asset;
};

export const saveInput = (buffer: Buffer, filename: string) =>
  persist({ buffer, role: 'input', filename, dir: config.inputDir });

export const saveOutput = (buffer: Buffer, filename: string) =>
  persist({ buffer, role: 'output', filename, dir: config.outputDir });

export const readAssetFile = (asset: AssetRow) => fs.readFile(asset.file_path);

export const assetToDataUrl = async (asset: AssetRow) => {
  const file = await readAssetFile(asset);
  return `data:${asset.mime};base64,${file.toString('base64')}`;
};

export const assetUrl = (asset: AssetRow) => `/api/assets/${asset.id}`;
