import express from 'express';
import fs from 'node:fs';
import { assetQueries, type AssetRow } from '../db.js';

export const assetsRouter = express.Router();

assetsRouter.get('/assets/:id', (req, res) => {
  const asset = assetQueries.byId.get(req.params.id) as AssetRow | undefined;
  if (!asset || !fs.existsSync(asset.file_path)) {
    res.status(404).json({ error: '图片不存在' });
    return;
  }
  res.setHeader('Content-Type', asset.mime);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader(
    'Content-Disposition',
    `${req.query.download ? 'attachment' : 'inline'}; filename="${encodeURIComponent(asset.filename)}"`
  );
  fs.createReadStream(asset.file_path).pipe(res);
});
