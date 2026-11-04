/**
 * Server-to-server client for the Workspace Service. The API never executes
 * user code: it only asks the isolated workspace service to provision, set up
 * lab folders and run validations.
 */
import crypto from 'node:crypto';
import { config } from '../config.js';
import type { Db } from '../db.js';

export class WorkspaceUnavailable extends Error {}

async function call<T>(method: string, path: string, body?: unknown, timeoutMs = 120_000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${config.workspaceInternalUrl}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-internal-secret': config.workspaceSecret },
      body: body === undefined ? undefined : JSON.stringify(body),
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

export const workspace = {
  ensure: (ws: string) => call<{ status: string; driver: string }>('POST', `/internal/workspaces/${ws}/ensure`, {}),
  setupLab: (ws: string, labId: string, setup: unknown) =>
    call<{ created: boolean; path: string; log: string }>('POST', `/internal/workspaces/${ws}/labs/${labId}/setup`, { setup }, 300_000),
  resetLab: (ws: string, labId: string, setup: unknown) =>
    call<{ path: string }>('POST', `/internal/workspaces/${ws}/labs/${labId}/reset`, { setup }, 300_000),
  validate: (ws: string, labId: string, checks: unknown[]) =>
    call<{ results: { ok: boolean; label: string; message: string }[] }>('POST', `/internal/workspaces/${ws}/labs/${labId}/validate`, { checks }, 600_000),
  health: () => call<{ ok: boolean; driver: string }>('GET', '/health', undefined, 3000),
};
