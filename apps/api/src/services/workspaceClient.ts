/**
 * Server-to-server client for the Workspace Service. The API never executes
 * user code nor talks to Docker: it only calls the Workspace Service API
 * (create/start, stop, restart, reset, lab setup & validation) — decision D3.
 */
import crypto from 'node:crypto';
import { config } from '../config.js';
import type { Db } from '../db.js';
import { activeSession } from './analytics.js';

export class WorkspaceUnavailable extends Error {}

async function call<T>(method: string, path: string, body?: unknown, timeoutMs = 120_000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${config.workspaceInternalUrl}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-internal-secret': config.workspaceSecret },
      body: body === undefined ? (method === 'GET' ? undefined : '{}') : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new WorkspaceUnavailable(`Workspace service unreachable: ${(e as Error).message}`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any).error ?? `Workspace service error ${res.status}`);
  return data as T;
}

export function workspaceIdFor(db: Db, userId: number): string {
  const row = db.get('SELECT id FROM workspaces WHERE user_id = ?', userId);
  if (row) return row.id;
  const id = `ws_${crypto.randomBytes(9).toString('base64url').replace(/[-_]/g, 'x').toLowerCase()}`;
  db.run('INSERT INTO workspaces (id, user_id, driver) VALUES (?,?,?)', id, userId, process.env.WORKSPACE_DRIVER ?? 'auto');
  return id;
}

/** Level 3 personalisation: who the learner is, which course, which level (USER_NAME, COURSE, LEVEL). */
export function profileFor(db: Db, userId: number) {
  const u = db.get('SELECT name, email FROM users WHERE id = ?', userId);
  const s = activeSession(db, userId);
  const level = (s?.starting_point as any)?.level as string | undefined;
  return { user_name: u?.name, user_email: u?.email, course: s?.plan_name ?? 'dbt Analytics Engineer', level };
}

export interface WorkspaceStateDto {
  ws: string; state: 'running' | 'stopped' | 'not_created'; started_at?: string | null; outdated?: boolean;
  cpu_percent?: number | null; memory_bytes?: number | null; memory_limit_bytes?: number | null; last_active_at?: string | null;
}

export const workspace = {
  ensure: (ws: string, profile?: unknown) => call<{ status: string; driver: string; ide: boolean; seconds: number }>('POST', `/internal/workspaces/${ws}/ensure`, { profile }),
  stop: (ws: string) => call<{ ok: boolean }>('POST', `/internal/workspaces/${ws}/stop`),
  restart: (ws: string, profile?: unknown) => call<{ ok: boolean }>('POST', `/internal/workspaces/${ws}/restart`, { profile }),
  resetSettings: (ws: string, profile?: unknown) => call<{ ok: boolean }>('POST', `/internal/workspaces/${ws}/reset-settings`, { profile }),
  /** Deletes the environment for good: container, files and history (GDPR erasure). */
  destroy: (ws: string) => call<{ ok: boolean }>('POST', `/internal/workspaces/${ws}/destroy`),
  state: (ws: string) => call<WorkspaceStateDto>('GET', `/internal/workspaces/${ws}/state`),
  list: () => call<{ driver: string; idle_minutes: number; start: any; workspaces: WorkspaceStateDto[] }>('GET', '/internal/workspaces', undefined, 60_000),
  setupLab: (ws: string, labId: string, setup: unknown) =>
    call<{ created: boolean; path: string; log: string }>('POST', `/internal/workspaces/${ws}/labs/${labId}/setup`, { setup }, 300_000),
  resetLab: (ws: string, labId: string, setup: unknown) =>
    call<{ path: string }>('POST', `/internal/workspaces/${ws}/labs/${labId}/reset`, { setup }, 300_000),
  validate: (ws: string, labId: string, checks: unknown[]) =>
    call<{ results: { ok: boolean; label: string; message: string }[] }>('POST', `/internal/workspaces/${ws}/labs/${labId}/validate`, { checks }, 600_000),
  playgroundGraph: (ws: string, setup: unknown) =>
    call<{ tag: string; state_dir: string | null; nodes: { id: string; name: string; type: string; path: string; parents: string[] }[] }>('POST', `/internal/workspaces/${ws}/playground/graph`, { setup }, 300_000),
  playgroundLs: (ws: string, setup: unknown, selection: string) =>
    call<{ command: string; ids: string[]; messages: { level: string; text: string }[]; error: string | null }>('POST', `/internal/workspaces/${ws}/playground/ls`, { setup, selection }, 180_000),
  health: () => call<{ ok: boolean; driver: string }>('GET', '/health', undefined, 3000),
};
