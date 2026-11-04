import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const WS_ID = /^ws_[a-z0-9]{6,32}$/;
const LAB_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export class PathError extends Error { statusCode = 400; }

export function assertWorkspaceId(ws: string) {
  if (!WS_ID.test(ws)) throw new PathError('Invalid workspace id');
  return ws;
}
export function assertLabId(lab: string) {
  if (!LAB_ID.test(lab)) throw new PathError('Invalid lab id');
  return lab;
}

/** Host directory mounted as /workspace in the user's sandbox. */
export const homeDir = (ws: string) => path.join(config.dataDir, assertWorkspaceId(ws), 'home');
/** Service-private directory (version history) — never mounted into the sandbox. */
export const metaDir = (ws: string) => path.join(config.dataDir, assertWorkspaceId(ws), 'meta');
export const labRel = (lab: string) => `labs/${assertLabId(lab)}`;

/**
 * Resolves a user-supplied relative path inside the workspace home.
 * Rejects absolute paths, traversal and symlinks escaping the workspace.
 */
export function resolveInside(ws: string, rel: string): string {
  const root = homeDir(ws);
  const cleaned = String(rel ?? '').replace(/\\/g, '/').replace(/^\/+/, '');
  const full = path.resolve(root, cleaned);
  if (full !== root && !full.startsWith(root + path.sep)) throw new PathError('Path escapes the workspace');
  // Follow symlinks of the existing part of the path and re-check.
  let probe = full;
  while (!fs.existsSync(probe) && probe !== root) probe = path.dirname(probe);
  const real = fs.realpathSync(probe);
  const realRoot = fs.realpathSync(root);
  if (real !== realRoot && !real.startsWith(realRoot + path.sep)) throw new PathError('Path escapes the workspace');
  return full;
}

export const toRel = (ws: string, full: string) => path.relative(homeDir(ws), full).split(path.sep).join('/');

/** Folders never shown in the explorer nor versioned. */
export const IGNORED_DIRS = new Set(['.git', 'node_modules', '.venv', '__pycache__', 'dbt_packages', 'logs', '.home', '.cache']);
export const isIgnoredFile = (name: string) => /\.duckdb(\.wal)?$/.test(name) || name === '.DS_Store';
