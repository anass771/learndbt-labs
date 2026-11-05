import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(here, '../../..');

export const config = {
  port: Number(process.env.API_PORT ?? 4000),
  host: process.env.API_HOST ?? '127.0.0.1',
  dbPath: process.env.DATABASE_PATH ?? path.join(repoRoot, '.data/learndbt.sqlite'),
  contentDir: process.env.CONTENT_DIR ?? path.join(repoRoot, 'content'),
  sessionDays: Number(process.env.SESSION_DAYS ?? 14),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  /** Base URL of the workspace service, reached server-to-server. */
  workspaceInternalUrl: process.env.WORKSPACE_INTERNAL_URL ?? 'http://127.0.0.1:4100',
  /** Base URL the browser uses to reach the workspace service (proxied by Vite in dev). */
  workspacePublicUrl: process.env.WORKSPACE_PUBLIC_URL ?? '/ws-api',
  /** Base URL the browser uses for VS Code (reverse proxy of the Workspace Service, port 4101). */
  idePublicUrl: process.env.IDE_PUBLIC_URL ?? '/ide',
  /** Shared secret used to sign workspace access tokens and authenticate internal calls. */
  workspaceSecret: process.env.WORKSPACE_SECRET ?? 'dev-only-change-me',
  seedDemo: process.env.SEED_DEMO !== 'false',
};
