/**
 * Local driver — DEVELOPMENT ONLY.
 * Runs commands as host processes inside the workspace folder. Paths are confined
 * by the file API, but shell commands are NOT isolated: never expose this driver
 * to untrusted users. Production uses the docker driver.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import pty from 'node-pty';
import { config } from '../config.js';
import { homeDir, resolveInside } from '../paths.js';
import { type Driver, type ExecOptions, type ExecResult, SANDBOX_ENV } from './types.js';

function env(ws: string, extra: Record<string, string> = {}) {
  const home = path.join(homeDir(ws), '.home');
  fs.mkdirSync(home, { recursive: true });
  const PATH = [config.sandboxBin, ...config.localPath.split(':').filter(Boolean), process.env.PATH ?? ''].join(':');
  return { PATH, HOME: home, USER: 'learner', SHELL: '/bin/bash', ...SANDBOX_ENV, WORKSPACE_ROOT: homeDir(ws), ...extra };
}

export class LocalDriver implements Driver {
  readonly name = 'local' as const;

  async ensure(ws: string) {
    fs.mkdirSync(homeDir(ws), { recursive: true });
    return { status: 'running' as const };
  }

  exec(ws: string, command: string, opts: ExecOptions = {}): Promise<ExecResult> {
    const cwd = resolveInside(ws, opts.cwd ?? '');
    return new Promise((resolve) => {
      const child = spawn('bash', ['-c', command], { cwd, env: env(ws, opts.env), detached: true });
      let stdout = ''; let stderr = ''; let timedOut = false;
      const cap = (s: string, d: Buffer) => (s.length > 200_000 ? s : s + d.toString());
      child.stdout.on('data', (d) => { stdout = cap(stdout, d); });
      child.stderr.on('data', (d) => { stderr = cap(stderr, d); });
      const timer = setTimeout(() => { timedOut = true; try { process.kill(-child.pid!, 'SIGKILL'); } catch { /* already gone */ } }, opts.timeoutMs ?? 120_000);
      child.on('close', (code) => { clearTimeout(timer); resolve({ code: code ?? 1, stdout, stderr, timedOut }); });
    });
  }

  async spawnShell(ws: string, opts: { cwd?: string; cols: number; rows: number }) {
    const cwd = resolveInside(ws, opts.cwd ?? '');
    fs.mkdirSync(cwd, { recursive: true });
    const e = env(ws);
    return pty.spawn('bash', ['--login'], {
      name: 'xterm-256color', cols: opts.cols, rows: opts.rows, cwd,
      env: { ...e, PS1: '\\[\\e[38;5;111m\\]learner\\[\\e[0m\\]:\\[\\e[38;5;150m\\]\\W\\[\\e[0m\\]$ ' },
    });
  }

  async stop() { /* nothing to stop: processes end with their terminal */ }

  async info() {
    return { status: 'running', environment: 'dbt Lab Workspace (local dev driver)' };
  }
}
