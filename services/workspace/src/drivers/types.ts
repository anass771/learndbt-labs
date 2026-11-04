import type { IPty } from 'node-pty';

export interface ExecResult { code: number; stdout: string; stderr: string; timedOut: boolean }

export interface ExecOptions {
  /** Working directory relative to the workspace home (/workspace in the sandbox). */
  cwd?: string;
  timeoutMs?: number;
  env?: Record<string, string>;
}

/**
 * A sandbox driver runs user commands for one workspace.
 * - docker: one hardened container per workspace (production).
 * - local:  host processes inside the workspace folder (development only — no isolation).
 */
export interface Driver {
  readonly name: 'docker' | 'local';
  ensure(ws: string): Promise<{ status: 'running' | 'started' }>;
  exec(ws: string, command: string, opts?: ExecOptions): Promise<ExecResult>;
  spawnShell(ws: string, opts: { cwd?: string; cols: number; rows: number }): Promise<IPty>;
  stop(ws: string): Promise<void>;
  info(ws: string): Promise<{ status: string; environment: string; image?: string }>;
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
