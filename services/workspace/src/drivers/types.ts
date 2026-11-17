import type { IPty } from 'node-pty';
import type { IdeTarget } from '../ide-target.js';
import { promptName } from '../prompt.js';

export interface ExecResult { code: number; stdout: string; stderr: string; timedOut: boolean }

export interface ExecOptions {
  /** Working directory relative to the workspace home (/workspace in the sandbox). */
  cwd?: string;
  timeoutMs?: number;
  env?: Record<string, string>;
}

/** Level 3 personalisation, injected as environment variables (USER_NAME, COURSE, LEVEL). */
export interface WorkspaceProfile { user_name?: string; user_email?: string; course?: string; level?: string }

export interface WorkspaceState {
  ws: string;
  state: 'running' | 'stopped' | 'not_created';
  started_at?: string | null;
  image?: string;
  outdated?: boolean;
  cpu_percent?: number | null;
  memory_bytes?: number | null;
  memory_limit_bytes?: number | null;
}

/**
 * A sandbox driver runs user environments for one workspace (create, start, stop, exec, IDE).
 * - docker: one hardened container per workspace running VS Code (production / POC).
 * - local:  host processes inside the workspace folder (development only — no isolation).
 * The platform never talks to a driver directly: it calls the Workspace Service API (decision D3),
 * so the engine can be replaced (Kubernetes, Coder…) without touching the platform.
 */
export interface Driver {
  readonly name: 'docker' | 'local';
  /** Create (first time) or start the environment. */
  ensure(ws: string, profile?: WorkspaceProfile): Promise<{ status: 'running' | 'started' | 'created' }>;
  exec(ws: string, command: string, opts?: ExecOptions): Promise<ExecResult>;
  spawnShell(ws: string, opts: { cwd?: string; cols: number; rows: number }): Promise<IPty>;
  stop(ws: string): Promise<void>;
  /** Remove the runtime (container / process). Files are deleted by the caller. */
  destroy(ws: string): Promise<void>;
  /** Re-create the runtime from the current image, keeping the user's files and settings. */
  restart(ws: string, profile?: WorkspaceProfile): Promise<void>;
  /** Where VS Code answers for this workspace (null if the driver cannot serve an IDE). */
  ideTarget(ws: string): Promise<IdeTarget | null>;
  state(ws: string, withStats?: boolean): Promise<WorkspaceState>;
  /** Workspaces currently running (used to resume idle tracking after a service restart). */
  running(): Promise<string[]>;
  info(ws: string): Promise<{ status: string; environment: string; image?: string; ide: boolean }>;
}

export const SANDBOX_ENV = {
  DBT_PROFILES_DIR: '.',
  DBT_SEND_ANONYMOUS_USAGE_STATS: 'False',
  DO_NOT_TRACK: '1',
  PYTHONDONTWRITEBYTECODE: '1',
  GIT_AUTHOR_NAME: 'Learner',
  GIT_AUTHOR_EMAIL: 'learner@learndbt.local',
  GIT_COMMITTER_NAME: 'Learner',
  GIT_COMMITTER_EMAIL: 'learner@learndbt.local',
  // Same default branch everywhere (git >= 2.31 reads config from the environment).
  GIT_CONFIG_COUNT: '2',
  GIT_CONFIG_KEY_0: 'init.defaultBranch',
  GIT_CONFIG_VALUE_0: 'main',
  GIT_CONFIG_KEY_1: 'advice.detachedHead',
  GIT_CONFIG_VALUE_1: 'false',
  TERM: 'xterm-256color',
  LANG: 'C.UTF-8',
};

export function profileEnv(p: WorkspaceProfile = {}, idleMinutes: number): Record<string, string> {
  const env: Record<string, string> = { IDLE_STOP_MINUTES: String(idleMinutes) };
  if (p.user_name) { env.USER_NAME = p.user_name; env.PROMPT_NAME = promptName(p.user_name); env.GIT_AUTHOR_NAME = p.user_name; env.GIT_COMMITTER_NAME = p.user_name; }
  if (p.user_email) { env.USER_EMAIL = p.user_email; env.GIT_AUTHOR_EMAIL = p.user_email; env.GIT_COMMITTER_EMAIL = p.user_email; }
  if (p.course) env.COURSE = p.course;
  if (p.level) env.LEVEL = p.level;
  return env;
}
