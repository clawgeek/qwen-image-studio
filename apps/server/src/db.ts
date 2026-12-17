import Database from 'better-sqlite3';
import { config } from './config.js';

export const db = new Database(config.dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS assets (
  id          TEXT PRIMARY KEY,
  role        TEXT NOT NULL CHECK (role IN ('input','output')),
  filename    TEXT NOT NULL,
  mime        TEXT NOT NULL,
  width       INTEGER NOT NULL DEFAULT 0,
  height      INTEGER NOT NULL DEFAULT 0,
  bytes       INTEGER NOT NULL DEFAULT 0,
  file_path   TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id               TEXT PRIMARY KEY,
  prompt           TEXT NOT NULL,
  negative_prompt  TEXT NOT NULL DEFAULT '',
  aspect_ratio     TEXT NOT NULL,
  quality          TEXT NOT NULL,
  count            INTEGER NOT NULL,
  seed             INTEGER,
  status           TEXT NOT NULL,
  progress         INTEGER NOT NULL DEFAULT 0,
  note             TEXT NOT NULL DEFAULT '',
  error            TEXT NOT NULL DEFAULT '',
  provider         TEXT NOT NULL,
  provider_task_id TEXT NOT NULL DEFAULT '',
  created_at       INTEGER NOT NULL,
  started_at       INTEGER,
  finished_at      INTEGER
);

CREATE TABLE IF NOT EXISTS task_assets (
  task_id  TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  kind     TEXT NOT NULL CHECK (kind IN ('input','output')),
  position INTEGER NOT NULL,
  PRIMARY KEY (task_id, asset_id, kind)
);

CREATE INDEX IF NOT EXISTS idx_tasks_created ON tasks(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
`);

export type AssetRow = {
  id: string;
  role: 'input' | 'output';
  filename: string;
  mime: string;
  width: number;
  height: number;
  bytes: number;
  file_path: string;
  created_at: number;
};

export type TaskRow = {
  id: string;
  prompt: string;
  negative_prompt: string;
  aspect_ratio: string;
  quality: string;
  count: number;
  seed: number | null;
  status: string;
  progress: number;
  note: string;
  error: string;
  provider: string;
  provider_task_id: string;
  created_at: number;
  started_at: number | null;
  finished_at: number | null;
};

export const assetQueries = {
  insert: db.prepare(`
    INSERT INTO assets (id, role, filename, mime, width, height, bytes, file_path, created_at)
    VALUES (@id, @role, @filename, @mime, @width, @height, @bytes, @file_path, @created_at)
  `),
  byId: db.prepare('SELECT * FROM assets WHERE id = ?'),
  all: db.prepare('SELECT * FROM assets ORDER BY created_at DESC')
};

export const taskQueries = {
  insert: db.prepare(`
    INSERT INTO tasks (id, prompt, negative_prompt, aspect_ratio, quality, count, seed, status, progress, note, error, provider, provider_task_id, created_at, started_at, finished_at)
    VALUES (@id, @prompt, @negative_prompt, @aspect_ratio, @quality, @count, @seed, @status, @progress, @note, @error, @provider, @provider_task_id, @created_at, @started_at, @finished_at)
  `),
  byId: db.prepare('SELECT * FROM tasks WHERE id = ?'),
  list: db.prepare('SELECT * FROM tasks ORDER BY created_at DESC LIMIT ?'),
  listByStatus: db.prepare('SELECT * FROM tasks WHERE status = ? ORDER BY created_at DESC LIMIT ?'),
  active: db.prepare("SELECT * FROM tasks WHERE status IN ('queued','running') ORDER BY created_at ASC"),
  setStatus: db.prepare(
    'UPDATE tasks SET status = ?, progress = ?, started_at = COALESCE(started_at, ?) WHERE id = ?'
  ),
  setProgress: db.prepare('UPDATE tasks SET progress = ?, note = ? WHERE id = ?'),
  finish: db.prepare(
    'UPDATE tasks SET status = ?, error = ?, progress = ?, finished_at = ? WHERE id = ?'
  ),
  setProviderTask: db.prepare('UPDATE tasks SET provider_task_id = ? WHERE id = ?'),
  remove: db.prepare('DELETE FROM tasks WHERE id = ?')
};

export const linkQueries = {
  insert: db.prepare(`
    INSERT OR REPLACE INTO task_assets (task_id, asset_id, kind, position) VALUES (?, ?, ?, ?)
  `),
  assets: db.prepare(`
    SELECT a.* FROM task_assets t JOIN assets a ON a.id = t.asset_id
    WHERE t.task_id = ? AND t.kind = ? ORDER BY t.position ASC
  `),
  assetsFull: db.prepare(`
    SELECT a.* FROM task_assets t JOIN assets a ON a.id = t.asset_id
    WHERE t.task_id = ? ORDER BY t.kind DESC, t.position ASC
  `)
};

export const stats = () => {
  const row = db
    .prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'succeeded' THEN 1 ELSE 0 END) AS succeeded,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
        SUM(CASE WHEN status IN ('queued','running') THEN 1 ELSE 0 END) AS running
      FROM tasks
    `)
    .get() as { total: number; succeeded: number | null; failed: number | null; running: number | null };
  return {
    total: row.total ?? 0,
    succeeded: row.succeeded ?? 0,
    failed: row.failed ?? 0,
    running: row.running ?? 0
  };
};
