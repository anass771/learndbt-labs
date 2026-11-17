import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(here, '../../..');

/** Environment variable, treating empty strings (docker compose defaults) as unset. */
const env = (k: string) => (process.env[k] && process.env[k]!.trim() !== '' ? process.env[k]!.trim() : undefined);

export const config = {
  port: Number(process.env.API_PORT ?? 4000),
  host: process.env.API_HOST ?? '127.0.0.1',
  dbPath: process.env.DATABASE_PATH ?? path.join(repoRoot, '.data/learndbt.sqlite'),
  contentDir: process.env.CONTENT_DIR ?? path.join(repoRoot, 'content'),
  sessionDays: Number(process.env.SESSION_DAYS ?? 14),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  /** Proxies in front of the API (Caddy + nginx = 2): the real client IP is read from X-Forwarded-For. 'false' when the API is reached directly. */
  trustProxy: ((v) => (v === 'true' ? true : /^\d+$/.test(v ?? '') ? Number(v) : false))(process.env.TRUST_PROXY),
  /** Base URL of the workspace service, reached server-to-server. */
  workspaceInternalUrl: process.env.WORKSPACE_INTERNAL_URL ?? 'http://127.0.0.1:4100',
  /** Base URL the browser uses to reach the workspace service (proxied by Vite in dev). */
  workspacePublicUrl: process.env.WORKSPACE_PUBLIC_URL ?? '/ws-api',
  /** Base URL the browser uses for VS Code (reverse proxy of the Workspace Service, port 4101). */
  idePublicUrl: process.env.IDE_PUBLIC_URL ?? '/ide',
  /** Shared secret used to sign workspace access tokens and authenticate internal calls. */
  workspaceSecret: process.env.WORKSPACE_SECRET ?? 'dev-only-change-me',
  seedDemo: process.env.SEED_DEMO !== 'false',
  /** Public URL of the platform, used in email links. */
  publicUrl: (env('PUBLIC_URL') ?? (env('DOMAIN') ? `https://${env('DOMAIN')}` : 'http://127.0.0.1:5173')).replace(/\/$/, ''),
  smtp: {
    host: env('SMTP_HOST') ?? '',
    port: Number(env('SMTP_PORT') ?? 465),
    /** Implicit TLS (port 465). Set SMTP_SECURE=false for STARTTLS on 587. */
    secure: env('SMTP_SECURE') ? env('SMTP_SECURE') === 'true' : Number(env('SMTP_PORT') ?? 465) === 465,
    user: env('SMTP_USER') ?? '',
    password: env('SMTP_PASSWORD') ?? '',
  },
  mailFrom: env('MAIL_FROM') ?? (env('SMTP_USER') ? `LearnDBT Labs <${env('SMTP_USER')}>` : 'LearnDBT Labs <noreply@localhost>'),
  mailReplyTo: env('MAIL_REPLY_TO') ?? '',
  /** Receives "new access request" notifications. */
  adminNotifyEmail: env('ADMIN_NOTIFY_EMAIL') ?? '',
};
