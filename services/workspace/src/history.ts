/**
 * Workspace version history (independent from the learner's own Git repositories).
 *
 * Every save from the editor — and every change detected after terminal activity —
 * records a version: content is stored once per SHA-256 (content-addressed blobs),
 * and a per-workspace SQLite index keeps (path, hash, source, time). Rapid edits
 * are coalesced so autosave does not create one version per keystroke.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';
import { homeDir, IGNORED_DIRS, isIgnoredFile, metaDir, readInside, resolveInside } from './paths.js';

const dbs = new Map<string, DatabaseSync>();

function store(ws: string) {
  let db = dbs.get(ws);
  if (!db) {
    const dir = metaDir(ws);
    fs.mkdirSync(path.join(dir, 'blobs'), { recursive: true });
    db = new DatabaseSync(path.join(dir, 'history.sqlite'));
    db.exec(`PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT NOT NULL, hash TEXT NOT NULL, size INTEGER NOT NULL,
        source TEXT NOT NULL, created_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS idx_versions_path ON versions(path, id);`);
    dbs.set(ws, db);
  }
  return db;
}

export const sha256 = (buf: Buffer | string) => crypto.createHash('sha256').update(buf).digest('hex');

function writeBlob(ws: string, hash: string, content: Buffer) {
  const file = path.join(metaDir(ws), 'blobs', hash.slice(0, 2), hash);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
}

export function readBlob(ws: string, hash: string): Buffer {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error('Invalid hash');
  return fs.readFileSync(path.join(metaDir(ws), 'blobs', hash.slice(0, 2), hash));
}

/** Records a version of `rel` unless identical to the latest one. Coalesces bursts of saves. */
export function recordVersion(ws: string, rel: string, content: Buffer, source: 'editor' | 'terminal' | 'restore' | 'setup') {
  const db = store(ws);
  const hash = sha256(content);
  const last = db.prepare('SELECT * FROM versions WHERE path = ? ORDER BY id DESC LIMIT 1').get(rel) as any;
  if (last && last.hash === hash && !last.deleted) return { recorded: false, id: last.id };
  writeBlob(ws, hash, content);
  const now = Date.now();
  const prev = last ? (db.prepare('SELECT count(*) n FROM versions WHERE path = ?').get(rel) as any).n : 0;
  // Coalesce consecutive editor saves within the window: replace the latest editor version
  // (but always keep at least the first version of a file and every non-editor version).
  if (last && source === 'editor' && last.source === 'editor' && prev > 1 && now - last.created_at < config.versionCoalesceSeconds * 1000) {
    db.prepare('UPDATE versions SET hash = ?, size = ?, created_at = ? WHERE id = ?').run(hash, content.length, now, last.id);
    return { recorded: true, id: last.id };
  }
  const r = db.prepare('INSERT INTO versions (path, hash, size, source, created_at) VALUES (?,?,?,?,?)').run(rel, hash, content.length, source, now);
  return { recorded: true, id: Number(r.lastInsertRowid) };
}

export function recordDeletion(ws: string, rel: string) {
  const db = store(ws);
  const last = db.prepare('SELECT * FROM versions WHERE path = ? ORDER BY id DESC LIMIT 1').get(rel) as any;
  if (!last || last.deleted) return;
  db.prepare('INSERT INTO versions (path, hash, size, source, created_at, deleted) VALUES (?,?,?,?,?,1)').run(rel, last.hash, 0, 'editor', Date.now());
}

export function listVersions(ws: string, rel: string) {
  return store(ws).prepare('SELECT id, hash, size, source, created_at, deleted FROM versions WHERE path = ? ORDER BY id DESC LIMIT 200').all(rel) as any[];
}

export function getVersion(ws: string, id: number) {
  return store(ws).prepare('SELECT * FROM versions WHERE id = ?').get(id) as any;
}

export function recentChanges(ws: string, limit = 50) {
  return store(ws).prepare('SELECT id, path, size, source, created_at, deleted FROM versions ORDER BY id DESC LIMIT ?').all(limit) as any[];
}

/** Scans a folder and records versions for files changed outside the editor (terminal, dbt, git…). */
export function scanAndRecord(ws: string, relRoot = '') {
  // relRoot can come from the learner (a lab folder they may have replaced with a symlink): checked like any path.
  let root: string;
  try { root = resolveInside(ws, relRoot); } catch { return 0; }
  if (!fs.existsSync(root) || fs.lstatSync(root).isSymbolicLink()) return 0;
  let changed = 0;
  const walk = (dir: string, depth: number) => {
    if (depth > 8) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isSymbolicLink()) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (IGNORED_DIRS.has(e.name) || e.name === 'target') continue;
        walk(full, depth + 1);
      } else if (e.isFile() && !isIgnoredFile(e.name)) {
        const st = fs.statSync(full);
        if (st.size > 512 * 1024) continue;
        const rel = path.relative(homeDir(ws), full).split(path.sep).join('/');
        let buf: Buffer;
        try { buf = readInside(ws, full); } catch { continue; }   // swapped for a symlink meanwhile: skipped
        if (recordVersion(ws, rel, buf, 'terminal').recorded) changed++;
      }
    }
  };
  walk(root, 0);
  return changed;
}
