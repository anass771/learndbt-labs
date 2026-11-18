/**
 * Reverse proxy to each learner's VS Code (code-server): /ide/<workspace>/…
 *
 * - code-server runs with --auth none, reachable ONLY through this proxy (which authenticates every request and
 *   WebSocket): in production through a Unix socket in a folder mounted in that workspace's container alone, the
 *   container having no network. A learner therefore cannot reach another learner's VS Code.
 * - Entry point /ide/<ws>/__open?token=…&folder=… validates the short-lived token signed
 *   by the platform, sets an HttpOnly cookie scoped to /ide/<ws>/, starts the workspace
 *   if needed and redirects into VS Code.
 * - A stopped (idle) workspace is woken up transparently on the next request.
 */
import http from 'node:http';
import type { Duplex } from 'node:stream';
import httpProxy from 'http-proxy';
import { touch } from './activity.js';
import { verifyToken } from './app.js';
import type { Driver } from './drivers/types.js';
import { metrics } from './metrics.js';
import { homeDir } from './paths.js';
import { ideHealthy, proxyTarget } from './ide-target.js';

const PATH_RE = /^\/ide\/(ws_[a-z0-9]{6,32})(\/.*)?$/;
const COOKIE = 'ldl_ide';
const TOKEN_TTL = 12 * 3600;

function cookieToken(req: http.IncomingMessage) {
  const m = (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  return m ? decodeURIComponent(m.slice(COOKIE.length + 1)) : undefined;
}

/** Messages can come from Docker or an exception: escaped before going into the HTML page. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const page = (title: string, body: string, refresh = false) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${refresh ? '<meta http-equiv="refresh" content="3">' : ''}<title>${esc(title)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0e1f;color:#d7dbf5;font:15px/1.6 system-ui,sans-serif}main{max-width:460px;text-align:center;padding:24px}h1{font-size:19px;margin:0 0 8px}p{color:#8189b0}</style></head>
<body><main><h1>${esc(title)}</h1><p>${esc(body)}</p></main></body></html>`;

export function createIdeProxy(driver: Driver) {
  const proxy = httpProxy.createProxyServer({ ws: true, xfwd: true, proxyTimeout: 0 });
  proxy.on('error', (err, req, res) => {
    metrics.inc('ldl_ide_proxy_errors_total');
    if (res && 'writeHead' in res && !res.headersSent) {
      (res as http.ServerResponse).writeHead(502, { 'content-type': 'text/html; charset=utf-8' });
      (res as http.ServerResponse).end(page('Votre environnement redémarre…', 'Reconnexion automatique dans quelques secondes.', true));
    } else if (res && 'destroy' in res) (res as Duplex).destroy();
  });

  /** Returns the upstream, starting the workspace if it was stopped for inactivity. */
  async function target(ws: string) {
    let t = await driver.ideTarget(ws);
    const alive = t ? await ideHealthy(t, 1500) : false;
    if (!alive) {
      await driver.ensure(ws);
      t = await driver.ideTarget(ws);
    }
    if (!t) throw new Error('VS Code is not available for this workspace');
    return proxyTarget(t);
  }

  function authorize(req: http.IncomingMessage, ws: string) {
    const claims = verifyToken(cookieToken(req));
    return !!claims && claims.ws === ws;
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const m = url.pathname.match(PATH_RE);
    if (!m) { res.writeHead(404).end('Not found'); return; }
    const ws = m[1];
    const rest = m[2] ?? '/';

    if (rest === '/__open') {
      const claims = verifyToken(url.searchParams.get('token') ?? undefined);
      if (!claims || claims.ws !== ws) {
        res.writeHead(401, { 'content-type': 'text/html; charset=utf-8' }).end(page('Lien expiré', 'Rouvrez VS Code depuis la plateforme LearnDBT Labs.'));
        return;
      }
      const secure = req.headers['x-forwarded-proto'] === 'https';
      const cookie = `${COOKIE}=${encodeURIComponent(url.searchParams.get('token')!)}; Path=/ide/${ws}/; HttpOnly; SameSite=Lax; Max-Age=${TOKEN_TTL}${secure ? '; Secure' : ''}`;
      try {
        await driver.ensure(ws);
      } catch (e) {
        res.writeHead(503, { 'content-type': 'text/html; charset=utf-8' }).end(page('Démarrage impossible', String((e as Error).message)));
        return;
      }
      touch(ws);
      metrics.inc('ldl_ide_sessions_total');
      // Folder relative to the workspace root (e.g. labs/lab-testing); never an arbitrary host path.
      const rel = (url.searchParams.get('folder') ?? '').replace(/\\/g, '/').split('/').filter((p) => p && p !== '.' && p !== '..').join('/');
      const root = driver.name === 'docker' ? '/workspace' : homeDir(ws);
      const folder = rel ? `${root}/${rel}` : root;
      res.writeHead(302, { 'set-cookie': cookie, location: `/ide/${ws}/?folder=${encodeURIComponent(folder)}`, 'cache-control': 'no-store' }).end();
      return;
    }

    if (!authorize(req, ws)) {
      res.writeHead(401, { 'content-type': 'text/html; charset=utf-8' }).end(page('Session expirée', 'Rouvrez VS Code depuis la plateforme LearnDBT Labs.'));
      return;
    }
    touch(ws);
    try {
      const upstream = await target(ws);
      req.url = rest + (url.search ?? '');
      proxy.web(req, res, { target: upstream });
    } catch (e) {
      res.writeHead(503, { 'content-type': 'text/html; charset=utf-8' }).end(page('Votre environnement démarre…', 'Cette page se rafraîchit automatiquement.', true));
    }
  });

  server.on('upgrade', async (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const m = url.pathname.match(PATH_RE);
    if (!m || !authorize(req, m[1])) { socket.destroy(); return; }
    const ws = m[1];
    try {
      const upstream = await target(ws);
      req.url = (m[2] ?? '/') + (url.search ?? '');
      let last = 0;
      socket.on('data', () => { const now = Date.now(); if (now - last > 15_000) { last = now; touch(ws); } });
      proxy.ws(req, socket, head, { target: upstream });
    } catch {
      socket.destroy();
    }
  });

  return server;
}
