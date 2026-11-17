/**
 * Local driver — DEVELOPMENT ONLY.
 * Runs commands as host processes inside the workspace folder. Paths are confined
 * by the file API, but shell commands are NOT isolated: never expose this driver
 * to untrusted users. Production uses the docker driver.
 * If `code-server` is on the PATH (WORKSPACE_LOCAL_PATH), each workspace also gets a
 * VS Code process started with the same start.sh as the container image.
 */
import { type ChildProcess, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import pty from 'node-pty';
import { config } from '../config.js';
import { metrics } from '../metrics.js';
import { homeDir, metaDir, resolveInside } from '../paths.js';
import { waitForIde } from '../ide-target.js';
import { promptPs1 } from '../prompt.js';
import { type Driver, type ExecOptions, type ExecResult, profileEnv, SANDBOX_ENV, type WorkspaceProfile, type WorkspaceState } from './types.js';

const PATH = () => [config.sandboxBin, ...config.localPath.split(':').filter(Boolean), process.env.PATH ?? ''].join(':');

function env(ws: string, extra: Record<string, string> = {}) {
  const home = path.join(homeDir(ws), '.home');
  fs.mkdirSync(home, { recursive: true });
  return { PATH: PATH(), HOME: home, USER: 'learner', SHELL: '/bin/bash', ...SANDBOX_ENV, WORKSPACE_ROOT: homeDir(ws), ...extra };
}

const hasCodeServer = () => PATH().split(':').some((d) => d && fs.existsSync(path.join(d, 'code-server')));

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => { const port = (srv.address() as net.AddressInfo).port; srv.close(() => resolve(port)); });
    srv.on('error', reject);
  });
}

export class LocalDriver implements Driver {
  readonly name = 'local' as const;
  private ides = new Map<string, { proc: ChildProcess; port: number; startedAt: string }>();
  private starting = new Map<string, Promise<{ status: 'running' | 'started' | 'created' }>>();
  /** Name of the learner per workspace (shown in the terminal prompt). */
  private names = new Map<string, string>();

  async ensure(ws: string, profile?: WorkspaceProfile) {
    fs.mkdirSync(homeDir(ws), { recursive: true });
    if (profile?.user_name) this.names.set(ws, profile.user_name);
    if (!hasCodeServer() || this.ides.has(ws)) return { status: 'running' as const };
    const pending = this.starting.get(ws);
    if (pending) return pending;
    const p = this.startIde(ws, profile).finally(() => this.starting.delete(ws));
    this.starting.set(ws, p);
    return p;
  }

  private async startIde(ws: string, profile?: WorkspaceProfile) {
    const t0 = Date.now();
    const port = await freePort();
    const dir = config.imageDir;
    const proc = spawn('bash', [path.join(dir, 'start.sh')], {
      env: {
        ...env(ws, profileEnv(profile, config.idleMinutes)),
        WORKSPACE_DIR: homeDir(ws), DEFAULTS_DIR: path.join(dir, 'defaults'),
        EXTENSIONS_DIR: path.join(homeDir(ws), '..', 'extensions'), IDE_BIND: `127.0.0.1:${port}`,
      },
      stdio: 'ignore',
    });
    this.ides.set(ws, { proc, port, startedAt: new Date().toISOString() });
    proc.on('exit', () => { if (this.ides.get(ws)?.proc === proc) this.ides.delete(ws); });
    if (await waitForIde({ host: '127.0.0.1', port }, config.ideReadyTimeout)) metrics.observeStart((Date.now() - t0) / 1000);
    metrics.inc('ldl_workspace_starts_total');
    return { status: 'started' as const };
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
    // A login shell would reset the prompt (/etc/profile): a small rc file sets it, so the terminal shows the learner's name.
    const rc = path.join(metaDir(ws), 'prompt.rc');
    fs.mkdirSync(path.dirname(rc), { recursive: true });
    fs.writeFileSync(rc, `PS1='${promptPs1(this.names.get(ws))}'\nPROMPT_COMMAND=''\nalias ll='ls -la'\n`);
    return pty.spawn('bash', ['--noprofile', '--rcfile', rc, '-i'], {
      name: 'xterm-256color', cols: opts.cols, rows: opts.rows, cwd, env: env(ws),
    });
  }

  async stop(ws: string) {
    const ide = this.ides.get(ws);
    if (ide) { ide.proc.kill('SIGTERM'); this.ides.delete(ws); metrics.inc('ldl_workspace_stops_total'); }
  }

  async destroy(ws: string) { await this.stop(ws); }

  async restart(ws: string, profile?: WorkspaceProfile) { await this.stop(ws); await this.ensure(ws, profile); }

  async ideTarget(ws: string) {
    const ide = this.ides.get(ws);
    return ide ? { host: '127.0.0.1', port: ide.port } : null;
  }

  async state(ws: string): Promise<WorkspaceState> {
    const ide = this.ides.get(ws);
    if (ide) return { ws, state: 'running', started_at: ide.startedAt, image: 'local', outdated: false };
    return { ws, state: fs.existsSync(homeDir(ws)) ? 'stopped' : 'not_created' };
  }

  async running() { return [...this.ides.keys()]; }

  async info() {
    return { status: 'running', environment: 'dbt Lab Workspace (local dev driver)', ide: hasCodeServer() };
  }
}
