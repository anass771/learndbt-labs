import crypto from 'node:crypto';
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
  // Follow symlinks of the existing part of the path and re-check. A dangling symlink counts as existing (lstat): its
  // target cannot be resolved, so it is refused — otherwise writing to it would create a file wherever it points.
  let probe = full;
  while (!lexists(probe) && probe !== root) probe = path.dirname(probe);
  let real: string;
  try { real = fs.realpathSync(probe); } catch { throw new PathError('Path escapes the workspace'); }
  if (!isInside(real, fs.realpathSync(root))) throw new PathError('Path escapes the workspace');
  return full;
}

const lexists = (p: string) => { try { fs.lstatSync(p); return true; } catch { return false; } };
const isInside = (p: string, root: string) => p === root || p.startsWith(root + path.sep);

/*
 * Reading and writing learners' files. The service runs as root and the learner controls their folder from the
 * terminal (symlinks, renames): a path checked by resolveInside can be swapped for a symlink before it is used.
 * So files are opened without following a final symlink (O_NOFOLLOW), the real location of the OPEN file is checked
 * (/proc/self/fd, which also catches a parent folder swapped for a symlink), and only then read or written.
 */
const { O_RDONLY, O_WRONLY, O_CREAT, O_EXCL, O_NOFOLLOW } = fs.constants;

/** Real path of an open file descriptor (Linux); elsewhere (development) the path itself, resolved. */
function realOfFd(fd: number, fallback: string) {
  try { return fs.readlinkSync(`/proc/self/fd/${fd}`); } catch { return fs.realpathSync(fallback); }
}

function openChecked(ws: string, full: string, flags: number, mode?: number) {
  let fd: number;
  try { fd = fs.openSync(full, flags | O_NOFOLLOW, mode); } catch (e: any) {
    if (e?.code === 'ELOOP' || e?.code === 'EMLINK') throw new PathError('Symbolic links are not followed');
    throw e;
  }
  const real = realOfFd(fd, full);
  if (!isInside(real, fs.realpathSync(homeDir(ws)))) {
    fs.closeSync(fd);
    if (flags & O_CREAT) fs.rmSync(real, { force: true });   // the empty file this call just created (O_EXCL)
    throw new PathError('Path escapes the workspace');
  }
  return fd;
}

/** Reads a learner's file (never through a symlink, never outside the workspace). */
export function readInside(ws: string, full: string): Buffer {
  const fd = openChecked(ws, full, O_RDONLY);
  try {
    if (!fs.fstatSync(fd).isFile()) throw new PathError('Not a file');
    return fs.readFileSync(fd);
  } finally { fs.closeSync(fd); }
}

/**
 * Writes a learner's file: content goes to a new temporary file (random name, created exclusively, so a symlink
 * planted by the learner is never followed), checked, then renamed over the target (a rename replaces a symlink
 * instead of following it).
 */
export function writeInside(ws: string, full: string, content: string | Buffer, mode?: number) {
  // Keep the permissions of the file being replaced (an executable script stays executable).
  if (mode === undefined) { try { const st = fs.lstatSync(full); mode = st.isFile() ? st.mode & 0o777 : 0o644; } catch { mode = 0o644; } }
  const tmp = path.join(path.dirname(full), `.ldl-tmp-${crypto.randomBytes(8).toString('hex')}`);
  const fd = openChecked(ws, tmp, O_WRONLY | O_CREAT | O_EXCL, mode);
  try { fs.writeFileSync(fd, content); } finally { fs.closeSync(fd); }
  try { fs.renameSync(tmp, full); } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
}

/** Creates an empty file; fails if anything (a file, a symlink) already has that name. */
export function createInside(ws: string, full: string) {
  fs.closeSync(openChecked(ws, full, O_WRONLY | O_CREAT | O_EXCL, 0o644));
}

/** mkdir -p, then checks the folder really is inside the workspace (a parent swapped for a symlink is refused). */
export function mkdirInside(ws: string, dir: string) {
  fs.mkdirSync(dir, { recursive: true });
  if (fs.lstatSync(dir).isSymbolicLink() || !isInside(fs.realpathSync(dir), fs.realpathSync(homeDir(ws)))) throw new PathError('Path escapes the workspace');
}

/** Copies a trusted folder (course content) into the workspace, with the same checks as writeInside. */
export function copyInside(ws: string, src: string, dest: string) {
  mkdirInside(ws, dest);
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, e.name), to = path.join(dest, e.name);
    if (e.isDirectory()) copyInside(ws, from, to);
    else if (e.isFile()) writeInside(ws, to, fs.readFileSync(from), fs.statSync(from).mode & 0o755);
  }
}

export const toRel = (ws: string, full: string) => path.relative(homeDir(ws), full).split(path.sep).join('/');

/** Folders never shown in the explorer nor versioned. */
export const IGNORED_DIRS = new Set(['.git', 'node_modules', '.venv', '__pycache__', 'dbt_packages', 'logs', '.home', '.cache']);
export const isIgnoredFile = (name: string) => /\.duckdb(\.wal)?$/.test(name) || name === '.DS_Store';
