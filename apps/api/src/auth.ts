import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from './db.js';
import { config } from './config.js';

export const SESSION_COOKIE = 'ldl_session';

const SCRYPT = { N: 16384, r: 8, p: 1 } as const;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, SCRYPT);
  return ['scrypt', salt.toString('base64'), hash.toString('base64')].join('$');
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltB64, hashB64] = stored.split('$');
  if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = crypto.scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length, SCRYPT);
  return crypto.timingSafeEqual(expected, actual);
}

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export function createSession(db: Db, userId: number): string {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + config.sessionDays * 86400_000).toISOString();
  db.run('INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?,?,?)', sha256(token), userId, expires);
  return token;
}

export function destroySession(db: Db, token: string | undefined) {
  if (token) db.run('DELETE FROM auth_sessions WHERE token_hash = ?', sha256(token));
}

export type Role = 'learner' | 'trainer' | 'admin';
export type AccountStatus = 'pending' | 'active' | 'rejected' | 'suspended';
export interface AuthUser { id: number; email: string; name: string; role: Role; status: AccountStatus; settings: string; locale?: string }

export function userFromToken(db: Db, token: string | undefined): AuthUser | undefined {
  if (!token) return undefined;
  return db.get<AuthUser>(
    `SELECT u.id, u.email, u.name, u.role, u.status, u.settings, u.locale FROM auth_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`, sha256(token), new Date().toISOString());
}

export function setSessionCookie(reply: FastifyReply, token: string) {
  reply.setCookie(SESSION_COOKIE, token, {
    path: '/', httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, maxAge: config.sessionDays * 86400,
  });
}

declare module 'fastify' {
  interface FastifyRequest { user?: AuthUser; lang: 'en' | 'fr' }
}

/** Signed in, whatever the account status (status page, logout, own data export / deletion). */
export const requireAuth = async (req: FastifyRequest, reply: FastifyReply) => {
  if (!req.user) return reply.code(401).send({ error: 'Authentication required' });
};

const inactive = (reply: FastifyReply, status: AccountStatus) =>
  reply.code(403).send({ error: status === 'pending' ? 'Your account is awaiting approval' : status === 'rejected' ? 'Your access request was not approved' : 'Your account is suspended', code: 'ACCOUNT_' + status.toUpperCase() });

/** Signed in AND approved: required by every learning feature (and by VS Code environments). */
export const requireUser = async (req: FastifyRequest, reply: FastifyReply) => {
  if (!req.user) return reply.code(401).send({ error: 'Authentication required' });
  if (req.user.status !== 'active') return inactive(reply, req.user.status);
};

export const requireAdmin = async (req: FastifyRequest, reply: FastifyReply) => {
  if (!req.user) return reply.code(401).send({ error: 'Authentication required' });
  if (req.user.status !== 'active') return inactive(reply, req.user.status);
  if (req.user.role !== 'admin') return reply.code(403).send({ error: 'Admin only' });
};

/** Trainers and admins: can follow learners and open their environment (requirement E8). */
export const requireStaff = async (req: FastifyRequest, reply: FastifyReply) => {
  if (!req.user) return reply.code(401).send({ error: 'Authentication required' });
  if (req.user.status !== 'active') return inactive(reply, req.user.status);
  if (req.user.role !== 'admin' && req.user.role !== 'trainer') return reply.code(403).send({ error: 'Trainers and admins only' });
};

/** HMAC-signed, short-lived token the browser presents to the workspace service. */
export function signWorkspaceToken(payload: { uid: number; ws: string }, ttlSeconds = 3600): string {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds })).toString('base64url');
  const sig = crypto.createHmac('sha256', config.workspaceSecret).update(body).digest('base64url');
  return `${body}.${sig}`;
}
