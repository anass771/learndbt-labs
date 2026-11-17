import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const serviceRoot = path.resolve(here, '..');
export const repoRoot = path.resolve(serviceRoot, '../..');

export const config = {
  port: Number(process.env.WORKSPACE_PORT ?? 4100),
  host: process.env.WORKSPACE_HOST ?? '127.0.0.1',
  /** Root folder holding one persistent directory per workspace. */
  dataDir: process.env.WORKSPACE_DATA_DIR ?? path.join(repoRoot, '.data/workspaces'),
  contentDir: process.env.CONTENT_DIR ?? path.join(repoRoot, 'content'),
  secret: process.env.WORKSPACE_SECRET ?? 'dev-only-change-me',
  /** docker = one isolated container per user (production). local = host processes (development only, NOT isolated). */
  driver: (process.env.WORKSPACE_DRIVER ?? 'auto') as 'docker' | 'local' | 'auto',
  image: process.env.WORKSPACE_IMAGE ?? 'learndbt-workspace:latest',
  /** Container limits (docker driver). */
  limits: {
    memory: process.env.WORKSPACE_MEMORY ?? '1g',
    cpus: process.env.WORKSPACE_CPUS ?? '1',
    pids: process.env.WORKSPACE_PIDS ?? '256',
    /** Lower bound of the RAM really reserved per workspace (Docker soft limit). */
    memoryReservation: process.env.WORKSPACE_MEMORY_RESERVATION ?? '256m',
  },
  /**
   * Folder holding one sub-folder per workspace with the Unix socket of its VS Code. A workspace container mounts only its own
   * sub-folder and has no network: nothing else can reach another learner's VS Code. Must be the same path on the host and
   * inside the Workspace Service container (the Docker daemon resolves the mounts).
   */
  socketDir: process.env.WORKSPACE_SOCKET_DIR ?? path.join(path.dirname(process.env.WORKSPACE_DATA_DIR ?? path.join(repoRoot, '.data/workspaces')), 'sockets'),
  /** Port of the VS Code (code-server) reverse proxy: /ide/<workspace>/… */
  idePort: Number(process.env.IDE_PORT ?? 4101),
  ideHost: process.env.IDE_HOST ?? process.env.WORKSPACE_HOST ?? '127.0.0.1',
  /** Max seconds to wait for VS Code to answer after a (re)start. */
  ideReadyTimeout: Number(process.env.IDE_READY_TIMEOUT ?? 45),
  /** Bearer token for GET /metrics (Prometheus). Metrics are disabled when empty. */
  metricsToken: process.env.METRICS_TOKEN ?? '',
  /** Defaults & start script used by the local driver (inside the image they live in /opt). */
  imageDir: path.join(repoRoot, 'infra/workspace-image'),
  /** Stop idle containers after this many minutes. Files persist on the volume. */
  idleMinutes: Number(process.env.WORKSPACE_IDLE_MINUTES ?? 30),
  /** Local driver: extra PATH entries (e.g. a virtualenv bin folder that contains dbt). */
  localPath: process.env.WORKSPACE_LOCAL_PATH ?? '',
  sandboxBin: path.join(serviceRoot, 'sandbox-bin'),
  /** Per-file version history: minimum seconds between two versions of the same file (coalescing). */
  versionCoalesceSeconds: Number(process.env.WORKSPACE_VERSION_COALESCE ?? 20),
  maxFileBytes: 1024 * 1024,
};
