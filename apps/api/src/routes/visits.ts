/**
 * Site visits: every page shown in the browser (public pages and the app) is recorded by POST /api/track, and the
 * admin "Visits" page reads them. A random id in a first-party cookie recognises a browser between visits; the
 * account is attached when the visitor is signed in. IP addresses are truncated, referrers keep only their host.
 */
import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { requireAdmin } from '../auth.js';
import { config } from '../config.js';
import { isBot, recordView, referrerHost, truncateIp } from '../services/visits.js';

const VISITOR_COOKIE = 'ldl_vid';
const VISITOR = /^[a-f0-9]{32}$/;

export function visitRoutes(app: FastifyInstance, db: Db) {
  app.post('/api/track', async (req, reply) => {
    const ua = String(req.headers['user-agent'] ?? '');
    const body = (req.body ?? {}) as { path?: unknown; referrer?: unknown };
    const path = typeof body.path === 'string' ? body.path.split(/[?#]/)[0].slice(0, 200) : '';
    if (isBot(ua) || !path.startsWith('/') || path.startsWith('/admin')) return reply.code(204).send();
    let visitor = req.cookies?.[VISITOR_COOKIE] ?? '';
    if (!VISITOR.test(visitor)) {
      visitor = crypto.randomBytes(16).toString('hex');
      reply.setCookie(VISITOR_COOKIE, visitor, { path: '/', httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, maxAge: 365 * 86400 });
    }
    const lang = String(req.headers['accept-language'] ?? '').split(',')[0].trim().slice(0, 12) || null;
    recordView(db, { visitor, userId: req.user?.id ?? null, path, referrer: referrerHost(body.referrer, req.headers.host), ip: truncateIp(req.ip), ua, lang });
    return reply.code(204).send();
  });

  /** Totals, daily curve, top pages and sources, devices, and the list of visitors over the last `days` days. */
  app.get('/api/admin/visits', { preHandler: requireAdmin }, async (req) => {
    const days = Math.min(365, Math.max(1, Number((req.query as any)?.days) || 30));
    const since = `-${days} days`;
    const W = "created_at >= datetime('now', ?)";
    const totals = db.get(`SELECT COUNT(*) views, COUNT(DISTINCT visitor_id) visitors, COUNT(DISTINCT user_id) members FROM page_views WHERE ${W}`, since);
    const today = db.get("SELECT COUNT(DISTINCT visitor_id) visitors, COUNT(*) views FROM page_views WHERE created_at >= date('now')");
    const daily = db.all(`SELECT date(created_at) day, COUNT(*) views, COUNT(DISTINCT visitor_id) visitors FROM page_views WHERE ${W} GROUP BY day ORDER BY day`, since);
    const pages = db.all(`SELECT path, COUNT(*) views, COUNT(DISTINCT visitor_id) visitors FROM page_views WHERE ${W} GROUP BY path ORDER BY views DESC LIMIT 15`, since);
    const sources = db.all(`SELECT coalesce(referrer, '') source, COUNT(DISTINCT visitor_id) visitors FROM page_views WHERE ${W} GROUP BY source ORDER BY visitors DESC LIMIT 10`, since);
    const split = (col: string) => db.all(`SELECT coalesce(${col}, 'Other') name, COUNT(DISTINCT visitor_id) visitors FROM page_views WHERE ${W} GROUP BY name ORDER BY visitors DESC`, since);
    const visitors = db.all(
      `SELECT v.visitor_id id, MIN(v.created_at) first_seen, MAX(v.created_at) last_seen, COUNT(*) views, COUNT(DISTINCT v.path) pages,
              MAX(v.user_id) user_id, u.name, u.email,
              (SELECT device || ' · ' || browser || ' · ' || os FROM page_views p WHERE p.visitor_id = v.visitor_id ORDER BY p.id DESC LIMIT 1) agent,
              (SELECT ip FROM page_views p WHERE p.visitor_id = v.visitor_id ORDER BY p.id DESC LIMIT 1) ip,
              (SELECT lang FROM page_views p WHERE p.visitor_id = v.visitor_id ORDER BY p.id DESC LIMIT 1) lang,
              (SELECT referrer FROM page_views p WHERE p.visitor_id = v.visitor_id AND referrer IS NOT NULL ORDER BY p.id LIMIT 1) source
         FROM page_views v LEFT JOIN users u ON u.id = (SELECT MAX(user_id) FROM page_views x WHERE x.visitor_id = v.visitor_id)
        WHERE v.${W} GROUP BY v.visitor_id ORDER BY last_seen DESC LIMIT 300`, since);
    return { days, totals: { ...totals, today_visitors: today?.visitors ?? 0, today_views: today?.views ?? 0 }, daily, pages, sources,
      devices: split('device'), browsers: split('browser'), systems: split('os'), visitors };
  });

  /** One visitor's path through the site, newest first. */
  app.get('/api/admin/visits/:visitor', { preHandler: requireAdmin }, async (req, reply) => {
    const { visitor } = req.params as { visitor: string };
    if (!VISITOR.test(visitor)) return reply.code(400).send({ error: 'Invalid visitor' });
    return { views: db.all('SELECT path, referrer, created_at FROM page_views WHERE visitor_id = ? ORDER BY id DESC LIMIT 300', visitor) };
  });
}
