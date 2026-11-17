/**
 * Docker driver — one hardened container per workspace, running VS Code (code-server).
 *
 * Isolation (D4, D14): non-root user, all capabilities dropped, no-new-privileges,
 * read-only root filesystem, NO network at all (a learner's container cannot reach another one:
 * VS Code runs without a password and is only reachable through a Unix socket in a folder
 * mounted in this container alone), memory / CPU / PID quotas. Only the workspace's own folder
 * is mounted (at /workspace).
 * Lifecycle (D6): stopped after inactivity, files persist on the volume (D7),
 * restarted on demand; a container built from an outdated image is re-created at
 * its next start so image updates reach everyone (D9).
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import pty from 'node-pty';
import { config } from '../config.js';
import { metrics } from '../metrics.js';
import { assertWorkspaceId, homeDir, resolveInside, toRel } from '../paths.js';
import { type IdeTarget, waitForIde } from '../ide-target.js';
import { type Driver, type ExecOptions, type ExecResult, profileEnv, SANDBOX_ENV, type WorkspaceProfile, type WorkspaceState } from './types.js';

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

export const ideSocketDir = (ws: string) => path.join(config.socketDir, assertWorkspaceId(ws));
export const ideSocketPath = (ws: string) => path.join(ideSocketDir(ws), 'ide.sock');
/** Where the socket folder appears inside the container. */
const IDE_MOUNT = '/run/ide';

/**
 * Arguments of `docker run` for one workspace. Pure (no Docker call) so the isolation rules can be tested:
 * no network, no published port, only this workspace's folder and its own socket folder are mounted.
 */
export function buildRunArgs(ws: string, profile?: WorkspaceProfile): string[] {
  return [
    'run', '-d', '--name', name(ws), '--hostname', 'lab',
    '--user', `${SANDBOX_UID}:${SANDBOX_UID}`,
    '--network', 'none',
    '--memory', config.limits.memory, '--memory-reservation', config.limits.memoryReservation,
    '--cpus', config.limits.cpus, '--pids-limit', config.limits.pids,
    '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
    '--read-only', '--tmpfs', '/tmp:rw,size=256m',
    '-v', `${homeDir(ws)}:/workspace`, '-w', '/workspace',
    '-v', `${ideSocketDir(ws)}:${IDE_MOUNT}`,
    '--label', 'learndbt.workspace=' + ws,
    ...envArgs({ ...profileEnv(profile, config.idleMinutes), IDE_SOCKET: `${IDE_MOUNT}/ide.sock` }), config.image,
  ];
}

function containerCwd(ws: string, rel?: string) {
  const full = resolveInside(ws, rel ?? '');
  return path.posix.join('/workspace', toRel(ws, full));
}

const toBytes = (s: string) => {
  const m = s.trim().match(/^([\d.]+)\s*([KMGT]?i?B)$/i);
  if (!m) return null;
  const mult: Record<string, number> = { b: 1, kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12 };
  return Math.round(Number(m[1]) * (mult[m[2].toLowerCase()] ?? 1));
};

export class DockerDriver implements Driver {
  readonly name = 'docker' as const;
  private starting = new Map<string, Promise<{ status: 'running' | 'started' | 'created' }>>();
  /** One `docker stats` call for all containers, shared for 5 s (supervision page, /metrics). */
  private statsCache: { at: number; data: Promise<Map<string, { cpu: number; mem: number | null; limit: number | null }>> } | null = null;

  private allStats() {
    if (this.statsCache && Date.now() - this.statsCache.at < 5000) return this.statsCache.data;
    const data = docker(['stats', '--no-stream', '--format', '{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}'], 20_000).then((r) => {
      const m = new Map<string, { cpu: number; mem: number | null; limit: number | null }>();
      for (const line of r.stdout.split('\n')) {
        const [n, cpu, mem] = line.trim().split('|');
        if (!n || !n.startsWith('ldl-')) continue;
        const [used, limit] = (mem ?? '').split('/');
        m.set(n, { cpu: Number((cpu ?? '').replace('%', '')) || 0, mem: used ? toBytes(used) : null, limit: limit ? toBytes(limit) : null });
      }
      return m;
    });
    this.statsCache = { at: Date.now(), data };
    return data;
  }

  async ensure(ws: string, profile?: WorkspaceProfile) {
    const pending = this.starting.get(ws);
    if (pending) return pending;
    const p = this.doEnsure(ws, profile).finally(() => this.starting.delete(ws));
    this.starting.set(ws, p);
    return p;
  }

  private async imageId() {
    return (await docker(['image', 'inspect', '-f', '{{.Id}}', config.image])).stdout.trim();
  }

  private async doEnsure(ws: string, profile?: WorkspaceProfile): Promise<{ status: 'running' | 'started' | 'created' }> {
    const home = homeDir(ws);
    fs.mkdirSync(path.join(home, '.home'), { recursive: true });
    try { fs.chownSync(home, SANDBOX_UID, SANDBOX_UID); fs.chownSync(path.join(home, '.home'), SANDBOX_UID, SANDBOX_UID); } catch { /* not root: rely on permissions */ }
    this.prepareSocketDir(ws);
    const t0 = Date.now();
    const state = await docker(['inspect', '-f', '{{.State.Running}} {{.Image}} {{.HostConfig.NetworkMode}}', name(ws)]);
    if (state.code === 0) {
      const [running, image, network] = state.stdout.trim().split(' ');
      // A container created before the isolation (on the shared network, without its VS Code socket) is re-created, even
      // while running: otherwise its VS Code stays unreachable until it stops. Files are kept (they live on the volume).
      if (network !== 'none') {
        await docker(['rm', '-f', name(ws)]);
        metrics.inc('ldl_workspace_recreated_total');
      } else if (running === 'true') return { status: 'running' };
      // Stopped: re-create from the latest image if it changed (D9), otherwise just start.
      else if (image !== (await this.imageId())) {
        await docker(['rm', '-f', name(ws)]);
        metrics.inc('ldl_workspace_recreated_total');
      } else {
        this.clearSocket(ws);
        const r = await docker(['start', name(ws)]);
        if (r.code !== 0) throw new Error(`Cannot start workspace container: ${r.stderr}`);
        await this.waitReady(ws, t0);
        metrics.inc('ldl_workspace_starts_total');
        return { status: 'started' };
      }
    }
    this.clearSocket(ws);
    const r = await docker(buildRunArgs(ws, profile));
    if (r.code !== 0) throw new Error(`Cannot create workspace container: ${r.stderr}`);
    await this.waitReady(ws, t0);
    metrics.inc('ldl_workspace_creations_total');
    return { status: 'created' };
  }

  /** The folder that holds this workspace's VS Code socket: created for this workspace only, owned by the sandbox user. */
  private prepareSocketDir(ws: string) {
    const dir = ideSocketDir(ws);
    fs.mkdirSync(dir, { recursive: true, mode: 0o755 });
    try { fs.chownSync(dir, SANDBOX_UID, SANDBOX_UID); } catch { /* not root: rely on permissions */ }
  }

  /**
   * Removes a socket left by a previous run. Only right before the container (re)starts: removing the socket of a
   * running VS Code would cut it off (it keeps listening on a file nobody can open any more).
   */
  private clearSocket(ws: string) {
    fs.rmSync(ideSocketPath(ws), { force: true });
  }

  /** Waits until VS Code answers (critère d'acceptation n°1 : < 30 s) and records the duration. */
  private async waitReady(ws: string, t0: number) {
    const target = await this.ideTarget(ws);
    if (!target) return;
    const ok = await waitForIde(target, config.ideReadyTimeout);
    if (ok) metrics.observeStart((Date.now() - t0) / 1000);
    else metrics.inc('ldl_workspace_start_timeouts_total');
  }

  async ideTarget(ws: string): Promise<IdeTarget> {
    return { socketPath: ideSocketPath(ws) };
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

  async stop(ws: string) {
    const r = await docker(['stop', '-t', '5', name(ws)]);
    if (r.code === 0) metrics.inc('ldl_workspace_stops_total');
  }

  async destroy(ws: string) {
    await docker(['rm', '-f', name(ws)]);
    fs.rmSync(ideSocketDir(ws), { recursive: true, force: true });
  }

  async restart(ws: string, profile?: WorkspaceProfile) {
    await docker(['rm', '-f', name(ws)]);
    await this.ensure(ws, profile);
  }

  async state(ws: string, withStats = false): Promise<WorkspaceState> {
    const r = await docker(['inspect', '-f', '{{.State.Running}}|{{.State.StartedAt}}|{{.Image}}', name(ws)]);
    if (r.code !== 0) return { ws, state: 'not_created' };
    const [running, startedAt, image] = r.stdout.trim().split('|');
    const out: WorkspaceState = { ws, state: running === 'true' ? 'running' : 'stopped', started_at: startedAt, image, outdated: image !== (await this.imageId()) };
    if (withStats && out.state === 'running') {
      const s = (await this.allStats()).get(name(ws));
      out.cpu_percent = s?.cpu ?? null;
      out.memory_bytes = s?.mem ?? null;
      out.memory_limit_bytes = s?.limit ?? null;
    }
    return out;
  }

  async running() {
    const r = await docker(['ps', '--filter', 'label=learndbt.workspace', '--format', '{{.Label "learndbt.workspace"}}']);
    return r.stdout.split('\n').map((s) => s.trim()).filter(Boolean);
  }

  async info(ws: string) {
    const s = await docker(['inspect', '-f', '{{.State.Status}}', name(ws)]);
    return { status: s.code === 0 ? s.stdout.trim() : 'not_created', environment: 'dbt Lab Workspace', image: config.image, ide: true };
  }
}
