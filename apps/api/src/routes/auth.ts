import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { json } from '../db.js';
import { createSession, destroySession, hashPassword, requireAuth, requireUser, SESSION_COOKIE, setSessionCookie, verifyPassword } from '../auth.js';
import { config } from '../config.js';
import { activeSession } from '../services/analytics.js';
import { allow, clearKey, count } from '../services/rate-limit.js';
import { audit } from '../services/audit.js';
import { enqueueEmail, toLocale } from '../services/mailer.js';
import { deleteUserData, exportUserData } from '../services/privacy.js';
import { accountAllowed, createResetToken, ipAllowed, RESET_MINUTES, resetLink, resetTokenValid, useResetToken } from '../services/password-reset.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A real scrypt hash of a random value: compared against when the address is unknown. */
const DUMMY_HASH = hashPassword(Math.random().toString(36));

export function authRoutes(app: FastifyInstance, db: Db) {
  const publicUser = (u: any) => ({
    id: u.id, email: u.email, name: u.name, role: u.role, settings: json.parse(u.settings, {}),
    status: u.status, status_reason: u.status === 'rejected' || u.status === 'suspended' ? u.status_reason ?? null : null,
    locale: u.locale ?? 'en', company: u.company ?? null, job_title: u.job_title ?? null, created_at: u.created_at,
    has_session: !!activeSession(db, u.id),
  });
  const clip = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

  app.post('/api/auth/register', async (req, reply) => {
    if (!allow(`register:${req.ip}`, 20, 3600_000)) return reply.code(429).send({ error: 'Too many requests. Please try again later.' });
    const body = (req.body ?? {}) as Record<string, any>;
    const { email, name, password } = body as Record<string, string>;
    if (!email || !EMAIL.test(email)) return reply.code(400).send({ error: 'A valid email is required' });
    if (!name || name.trim().length < 2) return reply.code(400).send({ error: 'Name must have at least 2 characters' });
    if (!password || password.length < 8) return reply.code(400).send({ error: 'Password must have at least 8 characters' });
    if (body.consent !== true) return reply.code(400).send({ error: 'Please accept the privacy notice to create an account' });
    const normalized = email.trim().toLowerCase();
    if (db.get('SELECT id FROM users WHERE email = ?', normalized)) return reply.code(409).send({ error: 'An account already exists with this email' });
    const locale = toLocale(body.locale);
    // Every new account waits for an administrator's approval before using the platform.
    const r = db.run(
      `INSERT INTO users (email, name, password_hash, status, company, job_title, motivation, locale, consent_at) VALUES (?,?,?,'pending',?,?,?,?, datetime('now'))`,
      normalized, name.trim().slice(0, 120), hashPassword(password), clip(body.company, 120), clip(body.job_title, 120), clip(body.motivation, 2000), locale);
    const user = db.get('SELECT * FROM users WHERE id = ?', Number(r.lastInsertRowid))!;
    audit(db, { id: user.id, email: user.email }, 'account.requested', { id: user.id, email: user.email });
    enqueueEmail(db, user.email, 'request_received', locale, { name: user.name });
    if (config.adminNotifyEmail) {
      enqueueEmail(db, config.adminNotifyEmail, 'admin_new_request', 'fr', {
        name: user.name, email: user.email, company: user.company, job_title: user.job_title, motivation: user.motivation, locale,
      });
    }
    setSessionCookie(reply, createSession(db, user.id));
    return { user: publicUser(user) };
  });

  app.post('/api/auth/login', async (req, reply) => {
    const { email, password } = (req.body ?? {}) as Record<string, string>;
    const mail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    // Failed attempts are limited per account and per address (a success never counts): 10 per 15 minutes per account, 60 per IP.
    if (count(`login:ip:${req.ip}`, 900_000) >= 60 || (mail && count(`login:mail:${mail}`, 900_000) >= 10)) return reply.code(429).send({ error: 'Too many sign-in attempts. Please wait a few minutes.' });
    const user = mail ? db.get('SELECT * FROM users WHERE email = ?', mail) : undefined;
    // The password is always hashed, even for an unknown address, so the answer time does not reveal which accounts exist.
    const ok = verifyPassword(typeof password === 'string' ? password : '', user?.password_hash ?? DUMMY_HASH);
    if (!user || !password || !ok) {
      allow(`login:ip:${req.ip}`, 1e9, 900_000); if (mail) allow(`login:mail:${mail}`, 1e9, 900_000);
      return reply.code(401).send({ error: 'Invalid email or password' });
    }
    clearKey(`login:mail:${mail}`);
    db.run("UPDATE users SET last_seen_at = datetime('now') WHERE id = ?", user.id);
    setSessionCookie(reply, createSession(db, user.id));
    return { user: publicUser(user) };
  });

  /** Asks for a reset link. The answer is the same whether or not the account exists, so nobody can list accounts. */
  app.post('/api/auth/forgot', async (req) => {
    const { email } = (req.body ?? {}) as Record<string, string>;
    const user = email && EMAIL.test(email) ? db.get('SELECT id, name, email, locale FROM users WHERE email = ?', email.trim().toLowerCase()) : undefined;
    if (user && ipAllowed(req.ip) && accountAllowed(db, user.id)) {
      const token = createResetToken(db, user.id);
      enqueueEmail(db, user.email, 'password_reset', toLocale(user.locale), { name: user.name, link: resetLink(token), minutes: RESET_MINUTES });
      audit(db, { id: user.id, email: user.email }, 'password.reset_requested', { id: user.id, email: user.email });
    }
    return { ok: true };
  });

  app.get('/api/auth/reset-check', async (req) => ({ valid: resetTokenValid(db, String((req.query as any)?.token ?? '')) }));

  app.post('/api/auth/reset', async (req, reply) => {
    const { token, password } = (req.body ?? {}) as Record<string, string>;
    if (!password || password.length < 8) return reply.code(400).send({ error: 'Password must have at least 8 characters' });
    const user = useResetToken(db, String(token ?? ''), password);
    if (!user) return reply.code(400).send({ error: 'This reset link is invalid or has expired' });
    audit(db, { id: user.id, email: user.email }, 'password.reset', { id: user.id, email: user.email });
    return { ok: true };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    destroySession(db, req.cookies[SESSION_COOKIE]);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  /** nginx auth_request for the lesson videos: only a signed-in, active learner may stream them. */
  app.get('/api/auth/check', { preHandler: requireUser }, async (_req, reply) => reply.code(204).send());

  app.get('/api/auth/me', { preHandler: requireAuth }, async (req) => {
    const u = db.get('SELECT * FROM users WHERE id = ?', req.user!.id);
    return { user: publicUser(u) };
  });

  app.patch('/api/me', { preHandler: requireUser }, async (req, reply) => {
    const body = (req.body ?? {}) as { name?: string; settings?: Record<string, unknown>; current_password?: string; new_password?: string };
    const u = db.get('SELECT * FROM users WHERE id = ?', req.user!.id)!;
    if (body.name !== undefined) {
      if (body.name.trim().length < 2) return reply.code(400).send({ error: 'Name too short' });
      db.run('UPDATE users SET name = ? WHERE id = ?', body.name.trim(), u.id);
    }
    if (body.settings) {
      const merged = { ...json.parse(u.settings, {}), ...body.settings };
      db.run('UPDATE users SET settings = ? WHERE id = ?', json.str(merged), u.id);
    }
    if (body.new_password) {
      if (!body.current_password || !verifyPassword(body.current_password, u.password_hash)) return reply.code(400).send({ error: 'Current password is incorrect' });
      if (body.new_password.length < 8) return reply.code(400).send({ error: 'Password must have at least 8 characters' });
      db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(body.new_password), u.id);
    }
    return { user: publicUser(db.get('SELECT * FROM users WHERE id = ?', u.id)) };
  });

  /** Language of the emails, editable whatever the account status. */
  app.put('/api/me/locale', { preHandler: requireAuth }, async (req) => {
    const locale = toLocale((req.body as any)?.locale);
    db.run('UPDATE users SET locale = ? WHERE id = ?', locale, req.user!.id);
    return { locale };
  });

  // ── GDPR: data portability and right to erasure ─────────────
  app.get('/api/me/export', { preHandler: requireAuth }, async (req, reply) => {
    const data = exportUserData(db, req.user!.id);
    audit(db, { id: req.user!.id, email: req.user!.email }, 'data.exported', { id: req.user!.id });
    reply.header('content-disposition', 'attachment; filename="learndbt-labs-my-data.json"');
    return data;
  });

  app.post('/api/me/delete', { preHandler: requireAuth }, async (req, reply) => {
    const { password } = (req.body ?? {}) as { password?: string };
    const u = db.get('SELECT * FROM users WHERE id = ?', req.user!.id)!;
    if (!password || !verifyPassword(password, u.password_hash)) return reply.code(400).send({ error: 'Password is incorrect' });
    if (u.role === 'admin' && Number(db.get("SELECT count(*) n FROM users WHERE role = 'admin' AND status = 'active'")!.n) <= 1) {
      return reply.code(400).send({ error: 'You are the last administrator: promote another admin first' });
    }
    audit(db, { id: u.id, email: u.email }, 'account.deleted_by_user', { id: u.id, email: u.email });
    const r = await deleteUserData(db, u.id);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true, ...r };
  });
}
