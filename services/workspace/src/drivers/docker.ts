/**
 * Docker driver — one hardened container per workspace.
 *
 * Isolation: non-root user, all capabilities dropped, no-new-privileges, read-only
 * root filesystem, no network by default, memory / CPU / PID limits. Only the
 * workspace's own folder is mounted (at /workspace). Containers are stopped when
 * idle; files persist on the host volume so a session resumes days later.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import pty from 'node-pty';
import { config } from '../config.js';
import { assertWorkspaceId, homeDir, resolveInside, toRel } from '../paths.js';
import { type Driver, type ExecOptions, type ExecResult, SANDBOX_ENV } from './types.js';

const SANDBOX_UID = 1000;

function docker(args: string[], timeoutMs = 60_000): Promise<ExecResult> {
  return new Promise((resolve) => {
    execFile('docker', args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      const e = err as (NodeJS.ErrnoException & { code?: number | string; killed?: boolean }) | null;
      resolve({ code: e ? (typeof e.code === 'number' ? e.code : 1) : 0, stdout: String(stdout), stderr: String(stderr), timedOut: !!e?.killed });
    });
  });
}

export async function dockerAvailable(): Promise<boolean> {
  const r = await docker(['image', 'inspect', config.image, '--format', '{{.Id}}'], 10_000);
  return r.code === 0;
}

const name = (ws: string) => `ldl-${assertWorkspaceId(ws)}`;
const envArgs = (extra: Record<string, string> = {}) =>
  Object.entries({ ...SANDBOX_ENV, HOME: '/workspace/.home', ...extra }).flatMap(([k, v]) => ['-e', `${k}=${v}`]);

function containerCwd(ws: string, rel?: string) {
  const full = resolveInside(ws, rel ?? '');
  return path.posix.join('/workspace', toRel(ws, full));
}

export class DockerDriver implements Driver {
  readonly name = 'docker' as const;
  private starting = new Map<string, Promise<{ status: 'running' | 'started' }>>();

  async ensure(ws: string) {
    const pending = this.starting.get(ws);
    if (pending) return pending;
    const p = this.doEnsure(ws).finally(() => this.starting.delete(ws));
    this.starting.set(ws, p);
    return p;
  }

  private async doEnsure(ws: string): Promise<{ status: 'running' | 'started' }> {
    const home = homeDir(ws);
    fs.mkdirSync(path.join(home, '.home'), { recursive: true });
    try { fs.chownSync(home, SANDBOX_UID, SANDBOX_UID); fs.chownSync(path.join(home, '.home'), SANDBOX_UID, SANDBOX_UID); } catch { /* not root: rely on permissions */ }
    const state = await docker(['inspect', '-f', '{{.State.Running}}', name(ws)]);
    if (state.code === 0 && state.stdout.trim() === 'true') return { status: 'running' };
    if (state.code === 0) {
      const r = await docker(['start', name(ws)]);
      if (r.code !== 0) throw new Error(`Cannot start workspace container: ${r.stderr}`);
      return { status: 'started' };
    }
    const r = await docker([
      'run', '-d', '--name', name(ws), '--hostname', 'lab',
      '--user', `${SANDBOX_UID}:${SANDBOX_UID}`,
      '--network', config.limits.network,
      '--memory', config.limits.memory, '--cpus', config.limits.cpus, '--pids-limit', config.limits.pids,
      '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
      '--read-only', '--tmpfs', '/tmp:rw,size=256m',
      '-v', `${home}:/workspace`, '-w', '/workspace',
      '--label', 'learndbt.workspace=' + ws,
      ...envArgs(), config.image, 'sleep', 'infinity',
    ]);
    if (r.code !== 0) throw new Error(`Cannot create workspace container: ${r.stderr}`);
    return { status: 'started' };
  }

  async exec(ws: string, command: string, opts: ExecOptions = {}): Promise<ExecResult> {
    await this.ensure(ws);
    return docker(['exec', '-i', '-w', containerCwd(ws, opts.cwd), ...envArgs(opts.env), name(ws), 'bash', '-c', command], opts.timeoutMs ?? 120_000);
  }

  async spawnShell(ws: string, opts: { cwd?: string; cols: number; rows: number }) {
    await this.ensure(ws);
    fs.mkdirSync(resolveInside(ws, opts.cwd ?? ''), { recursive: true });
    return pty.spawn('docker', ['exec', '-it', '-w', containerCwd(ws, opts.cwd), ...envArgs({ COLUMNS: String(opts.cols), LINES: String(opts.rows) }), name(ws), 'bash', '--login'], {
      name: 'xterm-256color', cols: opts.cols, rows: opts.rows, env: process.env as Record<string, string>,
    });
  }

  async stop(ws: string) { await docker(['stop', '-t', '5', name(ws)]); }

  async info(ws: string) {
    const s = await docker(['inspect', '-f', '{{.State.Status}}', name(ws)]);
    return { status: s.code === 0 ? s.stdout.trim() : 'not_created', environment: 'dbt Lab Workspace', image: config.image };
  }
}
