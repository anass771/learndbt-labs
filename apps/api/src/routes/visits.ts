/**
 * Site visits: every page shown in the browser (public pages and the app) is recorded by POST /api/track, and the
 * admin "Visits" page reads them. A random id in a first-party cookie recognises a browser between visits; the
 * account is attached when the visitor is signed in (also to the pages they saw before signing in). IP addresses are
 * truncated, the country comes from a local database, referrers keep only their host.
 */
import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { requireAdmin } from '../auth.js';
import { config } from '../config.js';
import { countryOf, isBot, isPrivateIp, recordView, referrerHost, refreshCountries, truncateIp } from '../services/visits.js';

const VISITOR_COOKIE = 'ldl_vid';
const VISITOR = /^[a-f0-9]{32}$/;
const SESSION_GAP = 30 * 60;          // a new visit starts after 30 minutes without a page
const LAST_PAGE_SECONDS = 30;         // time counted for the last page of a visit (no next page to measure it)

interface View { visitor_id: string; user_id: number | null; path: string; referrer: string | null; ip: string | null; device: string; browser: string; os: string; lang: string | null; country: string | null; screen: string | null; created_at: string }

const secondsOf = (iso: string) => Date.parse(iso.replace(' ', 'T') + 'Z') / 1000;

/** Titles of the course pages (lessons, chapters, labs) for readable paths. */
function pageTitles(db: Db) {
  const titles = new Map<string, string>();
  for (const [table, prefix] of [['lessons', '/app/lessons/'], ['modules', '/app/modules/'], ['labs', '/app/labs/']] as const) {
    for (const r of db.all<{ id: string; title: string }>(`SELECT id, title FROM ${table}`)) titles.set(prefix + r.id, r.title);
  }
  return (path: string) => titles.get(path) ?? titles.get(path.replace(/\/review$/, '')) ?? null;
}

/** Visits (sessions), time spent and the pages of one visitor's views, in time order. */
function summarise(views: View[]) {
  let visits = 0, seconds = 0, prev = 0;
  for (const v of views) {
    const t = secondsOf(v.created_at);
    if (!prev || t - prev > SESSION_GAP) { visits++; if (prev) seconds += LAST_PAGE_SECONDS; } else seconds += t - prev;
    prev = t;
  }
  if (views.length) seconds += LAST_PAGE_SECONDS;
  const count = new Map<string, number>();
  for (const v of views) count.set(v.path, (count.get(v.path) ?? 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([path, n]) => ({ path, views: n }));
  return { visits, seconds, top, pages: count.size };
}

export function visitRoutes(app: FastifyInstance, db: Db) {
  refreshCountries(db, 'dbip-country');
  app.post('/api/track', async (req, reply) => {
    const ua = String(req.headers['user-agent'] ?? '');
    const body = (req.body ?? {}) as { path?: unknown; referrer?: unknown; screen?: unknown };
    const path = typeof body.path === 'string' ? body.path.split(/[?#]/)[0].slice(0, 200) : '';
    if (isBot(ua) || !path.startsWith('/') || path.startsWith('/admin')) return reply.code(204).send();
    let visitor = req.cookies?.[VISITOR_COOKIE] ?? '';
    if (!VISITOR.test(visitor)) {
      visitor = crypto.randomBytes(16).toString('hex');
      reply.setCookie(VISITOR_COOKIE, visitor, { path: '/', httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, maxAge: 365 * 86400 });
    }
    const lang = String(req.headers['accept-language'] ?? '').split(',')[0].trim().slice(0, 12) || null;
    const screen = typeof body.screen === 'string' && /^\d{2,5}x\d{2,5}$/.test(body.screen) ? body.screen : null;
    recordView(db, { visitor, userId: req.user?.id ?? null, path, referrer: referrerHost(body.referrer, req.headers.host), ip: truncateIp(req.ip), ua, lang, country: countryOf(req.ip), screen });
    return reply.code(204).send();
  });

  /** Totals, daily curve, pages, sources, countries, devices, and every visitor with their details, over `days` days. */
  app.get('/api/admin/visits', { preHandler: requireAdmin }, async (req) => {
    const days = Math.min(365, Math.max(1, Number((req.query as any)?.days) || 30));
    const rows = db.all<View>(`SELECT visitor_id, user_id, path, referrer, ip, device, browser, os, lang, country, screen, created_at
      FROM page_views WHERE created_at >= datetime('now', ?) ORDER BY id LIMIT 200000`, `-${days} days`);
    const title = pageTitles(db);
    const byVisitor = new Map<string, View[]>();
    for (const r of rows) (byVisitor.get(r.visitor_id) ?? byVisitor.set(r.visitor_id, []).get(r.visitor_id)!).push(r);
    const userIds = [...new Set(rows.map((r) => r.user_id).filter(Boolean))] as number[];
    const users = new Map(userIds.length ? db.all<any>(`SELECT id, name, email, company, job_title, status, role, created_at, last_seen_at,
        (SELECT name FROM cohorts c WHERE c.id = users.cohort_id) cohort FROM users WHERE id IN (${userIds.map(() => '?').join(',')})`, ...userIds).map((u) => [u.id, u]) : []);

    const visitors = [...byVisitor.entries()].map(([id, views]) => {
      const last = views[views.length - 1], first = views[0];
      const uid = views.reduce<number | null>((a, v) => v.user_id ?? a, null);
      const s = summarise(views);
      return {
        id, user: uid ? users.get(uid) ?? null : null, first_seen: first.created_at, last_seen: last.created_at, views: views.length, ...s,
        top: s.top.map((p) => ({ ...p, title: title(p.path) })),
        landing: { path: first.path, title: title(first.path) }, exit: { path: last.path, title: title(last.path) },
        country: last.country, ip: last.ip, lang: last.lang, screen: last.screen, device: last.device, browser: last.browser, os: last.os,
        source: views.find((v) => v.referrer)?.referrer ?? null,
        paths: [...new Set(views.map((v) => v.path))].slice(0, 100), internal: isPrivateIp(last.ip),
      };
    }).sort((a, b) => b.last_seen.localeCompare(a.last_seen));

    const tally = (key: (v: (typeof visitors)[number]) => string | null) => {
      const m = new Map<string, number>();
      for (const v of visitors) { const k = key(v) ?? ''; m.set(k, (m.get(k) ?? 0) + 1); }
      return [...m.entries()].map(([name, n]) => ({ name, visitors: n })).sort((a, b) => b.visitors - a.visitors);
    };
    const pageCount = new Map<string, { views: number; visitors: Set<string> }>();
    for (const r of rows) { const p = pageCount.get(r.path) ?? { views: 0, visitors: new Set() }; p.views++; p.visitors.add(r.visitor_id); pageCount.set(r.path, p); }
    const daily = new Map<string, { views: number; visitors: Set<string> }>();
    for (const r of rows) { const d = r.created_at.slice(0, 10); const x = daily.get(d) ?? { views: 0, visitors: new Set() }; x.views++; x.visitors.add(r.visitor_id); daily.set(d, x); }
    const today = new Date().toISOString().slice(0, 10);
    const totalSeconds = visitors.reduce((a, v) => a + v.seconds, 0);

    return {
      days,
      totals: {
        visitors: visitors.length, views: rows.length, visits: visitors.reduce((a, v) => a + v.visits, 0),
        members: visitors.filter((v) => v.user).length, countries: tally((v) => v.country).filter((c) => c.name).length,
        internal: visitors.filter((v) => v.internal).length,
        avg_seconds: visitors.length ? Math.round(totalSeconds / visitors.length) : 0,
        today_visitors: daily.get(today)?.visitors.size ?? 0, today_views: daily.get(today)?.views ?? 0,
      },
      daily: [...daily.entries()].map(([day, x]) => ({ day, views: x.views, visitors: x.visitors.size })),
      pages: [...pageCount.entries()].map(([path, p]) => ({ path, title: title(path), views: p.views, visitors: p.visitors.size })).sort((a, b) => b.views - a.views).slice(0, 20),
      sources: tally((v) => v.source).slice(0, 10), languages: tally((v) => v.lang),
      countries: tally((v) => v.country),
      devices: tally((v) => v.device), browsers: tally((v) => v.browser), systems: tally((v) => v.os),
      visitors: visitors.slice(0, 500),
    };
  });

  /** One visitor's path through the site, newest first, with page titles. */
  app.get('/api/admin/visits/:visitor', { preHandler: requireAdmin }, async (req, reply) => {
    const { visitor } = req.params as { visitor: string };
    if (!VISITOR.test(visitor)) return reply.code(400).send({ error: 'Invalid visitor' });
    const title = pageTitles(db);
    const views = db.all<{ path: string; referrer: string | null; created_at: string }>('SELECT path, referrer, created_at FROM page_views WHERE visitor_id = ? ORDER BY id DESC LIMIT 500', visitor);
    return { views: views.map((v) => ({ ...v, title: title(v.path) })) };
  });
}
