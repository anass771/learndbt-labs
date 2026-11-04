import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { json } from '../db.js';
import { createSession, destroySession, hashPassword, requireUser, SESSION_COOKIE, setSessionCookie, verifyPassword } from '../auth.js';
import { activeSession } from '../services/analytics.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function authRoutes(app: FastifyInstance, db: Db) {
  const publicUser = (u: any) => ({
    id: u.id, email: u.email, name: u.name, role: u.role, settings: json.parse(u.settings, {}),
    has_session: !!activeSession(db, u.id),
  });

  app.post('/api/auth/register', async (req, reply) => {
    const { email, name, password } = (req.body ?? {}) as Record<string, string>;
    if (!email || !EMAIL.test(email)) return reply.code(400).send({ error: 'A valid email is required' });
    if (!name || name.trim().length < 2) return reply.code(400).send({ error: 'Name must have at least 2 characters' });
    if (!password || password.length < 8) return reply.code(400).send({ error: 'Password must have at least 8 characters' });
    const normalized = email.trim().toLowerCase();
    if (db.get('SELECT id FROM users WHERE email = ?', normalized)) return reply.code(409).send({ error: 'An account already exists with this email' });
    const r = db.run('INSERT INTO users (email, name, password_hash) VALUES (?,?,?)', normalized, name.trim(), hashPassword(password));
    const user = db.get('SELECT * FROM users WHERE id = ?', Number(r.lastInsertRowid))!;
    setSessionCookie(reply, createSession(db, user.id));
    return { user: publicUser(user) };
  });

  app.post('/api/auth/login', async (req, reply) => {
    const { email, password } = (req.body ?? {}) as Record<string, string>;
    const user = email ? db.get('SELECT * FROM users WHERE email = ?', email.trim().toLowerCase()) : undefined;
    if (!user || !password || !verifyPassword(password, user.password_hash)) return reply.code(401).send({ error: 'Invalid email or password' });
    db.run("UPDATE users SET last_seen_at = datetime('now') WHERE id = ?", user.id);
    setSessionCookie(reply, createSession(db, user.id));
    return { user: publicUser(user) };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    destroySession(db, req.cookies[SESSION_COOKIE]);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/auth/me', { preHandler: requireUser }, async (req) => {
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
}
