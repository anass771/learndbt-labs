import Fastify from 'fastify';
import { translateDeep } from './services/i18n-content.js';
import { toLang } from './i18n.js';
import cookie from '@fastify/cookie';
import { config } from './config.js';
import { Db } from './db.js';
import { SESSION_COOKIE, userFromToken } from './auth.js';
import { authRoutes } from './routes/auth.js';
import { learningRoutes } from './routes/learning.js';
import { assessmentRoutes } from './routes/assessment.js';
import { labRoutes } from './routes/labs.js';
import { adminRoutes } from './routes/admin.js';
import { visitRoutes } from './routes/visits.js';
import { practiceRoutes } from './routes/practice.js';
import { portalRoutes } from './routes/portal.js';
import { discussionRoutes } from './routes/discussions.js';
import { feedbackRoutes } from './routes/feedback.js';
import { workspace } from './services/workspaceClient.js';

export function buildApp(db: Db, opts: { logger?: boolean } = {}) {
  // TRUST_PROXY=n: the n proxies in front of the API (Caddy + nginx = 2) are trusted, so req.ip is the address that reached
  // the first proxy. Hop 0 is the closest proxy: trusting hops 0..n-1 (and not hop n) keeps an address made up by the
  // visitor in X-Forwarded-For from being taken as theirs (it would bypass the sign-in limits).
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 2 * 1024 * 1024,
    trustProxy: typeof config.trustProxy === 'number' ? ((_addr: string, hop: number) => hop < (config.trustProxy as number)) : config.trustProxy });
  app.register(cookie);
  // Accept empty JSON bodies (e.g. POST /lessons/:id/complete) instead of failing with 400.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    try { done(null, body ? JSON.parse(body as string) : {}); } catch (e) { (e as any).statusCode = 400; done(e as Error, undefined); }
  });

  // Headers for every API answer (the pages get theirs from the reverse proxy).
  app.addHook('onSend', async (_req, reply) => {
    reply.header('x-content-type-options', 'nosniff').header('referrer-policy', 'strict-origin-when-cross-origin').header('cache-control', reply.getHeader('cache-control') ?? 'no-store');
  });

  app.decorateRequest('lang', 'en');
  app.addHook('preHandler', async (req) => {
    req.user = userFromToken(db, req.cookies?.[SESSION_COOKIE]);
    // The language of the browser (header of every call), else the one of the account.
    req.lang = toLang(req.headers['x-lang'] ?? req.user?.locale);
  });

  // The course content comes back in the language of the request (translations in content/i18n).
  app.addHook('preSerialization', async (req, _reply, payload) => (req.url.startsWith('/api/') && !req.url.startsWith('/api/admin') && payload && typeof payload === 'object' ? translateDeep(payload, req.lang) : payload));

  // Basic CSRF protection for cookie-authenticated mutations: require a JSON content type
  // (cross-site HTML forms cannot send it without a CORS preflight, which we never allow).
  app.addHook('onRequest', async (req, reply) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.url.startsWith('/api/')) {
      const ct = req.headers['content-type'] ?? '';
      if (!ct.startsWith('application/json')) return reply.code(415).send({ error: 'Content-Type must be application/json' });
    }
  });

  app.get('/api/health', async () => {
    let ws: unknown = 'unreachable';
    try { ws = await workspace.health(); } catch { /* reported as unreachable */ }
    return { ok: true, workspace: ws };
  });

  app.register(async (scope) => {
    authRoutes(scope, db);
    learningRoutes(scope, db);
    assessmentRoutes(scope, db);
    labRoutes(scope, db);
    portalRoutes(scope, db);
    discussionRoutes(scope, db);
    feedbackRoutes(scope, db);
    practiceRoutes(scope, db);
    adminRoutes(scope, db);
    visitRoutes(scope, db);
  });

  app.setErrorHandler((err: any, _req, reply) => {
    const status = (err as any).statusCode ?? 500;
    if (status >= 500) app.log.error(err);
    reply.code(status).send({ error: status >= 500 ? 'Internal server error' : err.message });
  });
  return app;
}
