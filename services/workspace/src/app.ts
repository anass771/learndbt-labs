/**
 * Workspace Service — owns user workspaces: files, autosave, version history,
 * terminals and lab validation. It is the only component that executes user
 * code, always through a sandbox driver.
 *
 *  Browser  ──(signed workspace token)──►  /files, /file, /history, /terminal (WebSocket)
 *  API      ──(x-internal-secret)───────►  /internal/workspaces/:ws/...
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import websocket from '@fastify/websocket';
import { config } from './config.js';
import { getDriver, type Driver } from './drivers/index.js';
import { getVersion, listVersions, readBlob, recentChanges, recordDeletion, recordVersion, scanAndRecord, sha256 } from './history.js';
import { ownForSandbox, resetLab, setupLab } from './labs.js';
import { ensurePlayground, listSelection, SelectionError } from './playground.js';
import { assertLabId, assertWorkspaceId, homeDir, IGNORED_DIRS, isIgnoredFile, metaDir, resolveInside, toRel } from './paths.js';
import { validate } from './validator.js';
import { lastActive, touch } from './activity.js';
import { metrics } from './metrics.js';
import type { WorkspaceProfile } from './drivers/types.js';

declare module 'fastify' { interface FastifyRequest { wsId?: string } }

export function verifyToken(token: string | undefined): { uid: number; ws: string } | undefined {
  if (!token) return undefined;
  const [body, sig] = token.split('.');
  if (!body || !sig) return undefined;
  const expected = crypto.createHmac('sha256', config.secret).update(body).digest('base64url');
  const a = Buffer.from(sig); const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return undefined;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (typeof p.exp !== 'number' || p.exp < Date.now() / 1000) return undefined;
    assertWorkspaceId(p.ws);
    return { uid: p.uid, ws: p.ws };
  } catch { return undefined; }
}


interface TreeNode { name: string; path: string; type: 'file' | 'dir'; size?: number; children?: TreeNode[] }

function tree(ws: string, rel = '', depth = 0, budget = { n: 4000 }): TreeNode[] {
  const dir = resolveInside(ws, rel);
  if (!fs.existsSync(dir) || depth > 10) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => !(e.isDirectory() && IGNORED_DIRS.has(e.name)) && !isIgnoredFile(e.name) && !e.isSymbolicLink())
    .sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
  const out: TreeNode[] = [];
  for (const e of entries) {
    if (budget.n-- <= 0) break;
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push({ name: e.name, path: p, type: 'dir', children: e.name === 'target' && depth > 0 ? tree(ws, p, depth + 1, { n: 400 }) : tree(ws, p, depth + 1, budget) });
    else out.push({ name: e.name, path: p, type: 'file', size: fs.statSync(path.join(dir, e.name)).size });
  }
  return out;
}

const isBinary = (buf: Buffer) => buf.subarray(0, 8000).includes(0);

export async function buildApp(opts: { logger?: boolean; driver?: Driver } = {}) {
  const driver = opts.driver ?? (await getDriver());
  fs.mkdirSync(config.dataDir, { recursive: true });
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 2 * 1024 * 1024 });
  await app.register(websocket);

  const userAuth = async (req: FastifyRequest, reply: FastifyReply) => {
    const header = req.headers.authorization?.replace(/^Bearer /, '');
    const claims = verifyToken(header ?? (req.query as any)?.token);
    if (!claims) return reply.code(401).send({ error: 'Invalid or expired workspace token' });
    req.wsId = claims.ws;
    fs.mkdirSync(homeDir(claims.ws), { recursive: true });
    touch(claims.ws);
  };
  const internalAuth = async (req: FastifyRequest, reply: FastifyReply) => {
    const s = String(req.headers['x-internal-secret'] ?? '');
    const a = Buffer.from(s); const b = Buffer.from(config.secret);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return reply.code(401).send({ error: 'Unauthorized' });
    // Supervision calls (state, list, stop) must not count as learner activity: only the
    // handlers that reflect real usage (ensure, lab setup / validation) call touch().
    const ws = (req.params as any)?.ws;
    if (ws) assertWorkspaceId(ws);
  };

  app.get('/health', async () => ({ ok: true, driver: driver.name }));

  // ── Internal API (called by the backend) ─────────────────────
  // Lifecycle API (create / start / stop / restart / reset) — the platform's only entry point (D3).
  const profileOf = (req: FastifyRequest) => ((req.body as any)?.profile ?? undefined) as WorkspaceProfile | undefined;
  app.post('/internal/workspaces/:ws/ensure', { preHandler: internalAuth }, async (req) => {
    const { ws } = req.params as { ws: string };
    const t0 = Date.now();
    touch(ws);
    const r = await driver.ensure(ws, profileOf(req));
    return { status: r.status, driver: driver.name, ide: (await driver.info(ws)).ide, seconds: (Date.now() - t0) / 1000 };
  });
  app.post('/internal/workspaces/:ws/stop', { preHandler: internalAuth }, async (req) => {
    const { ws } = req.params as { ws: string };
    scanAndRecord(ws, 'labs');
    await driver.stop(ws);
    lastActive.delete(ws);
    return { ok: true };
  });
  app.post('/internal/workspaces/:ws/restart', { preHandler: internalAuth }, async (req) => {
    const { ws } = req.params as { ws: string };
    await driver.restart(ws, profileOf(req));
    return { ok: true };
  });
  /** "Réinitialiser" button (D13): VS Code settings back to the course defaults; files are kept. */
  app.post('/internal/workspaces/:ws/reset-settings', { preHandler: internalAuth }, async (req) => {
    const { ws } = req.params as { ws: string };
    const userDir = path.join(homeDir(ws), '.home/.local/share/code-server/User');
    if (fs.existsSync(userDir)) {
      const archive = path.join(metaDir(ws), 'archive', `vscode-settings-${Date.now()}`);
      fs.mkdirSync(path.dirname(archive), { recursive: true });
      fs.renameSync(userDir, archive);
    }
    await driver.restart(ws, profileOf(req));
    return { ok: true };
  });
  /** GDPR erasure: container, files, version history and archives are deleted. */
  app.post('/internal/workspaces/:ws/destroy', { preHandler: internalAuth }, async (req) => {
    const { ws } = req.params as { ws: string };
    await driver.destroy(ws);
    lastActive.delete(ws);
    fs.rmSync(path.join(config.dataDir, assertWorkspaceId(ws)), { recursive: true, force: true });
    return { ok: true };
  });
  app.get('/internal/workspaces/:ws/state', { preHandler: internalAuth }, async (req) => {
    const { ws } = req.params as { ws: string };
    return { ...(await driver.state(ws, true)), last_active_at: lastActive.has(ws) ? new Date(lastActive.get(ws)!).toISOString() : null };
  });
  app.get('/internal/workspaces', { preHandler: internalAuth }, async () => {
    const ids = fs.existsSync(config.dataDir) ? fs.readdirSync(config.dataDir).filter((d) => /^ws_[a-z0-9]{6,32}$/.test(d)) : [];
    const states = await Promise.all(ids.map(async (ws) => ({ ...(await driver.state(ws, true)), last_active_at: lastActive.has(ws) ? new Date(lastActive.get(ws)!).toISOString() : null })));
    return { driver: driver.name, idle_minutes: config.idleMinutes, start: metrics.startStats(), workspaces: states };
  });

  /** Prometheus metrics (D13). Enabled only when METRICS_TOKEN is set; Bearer authentication. */
  app.get('/metrics', async (req, reply) => {
    const auth = String(req.headers.authorization ?? '');
    if (!config.metricsToken || auth !== `Bearer ${config.metricsToken}`) return reply.code(404).send('Not found');
    const running = await driver.running();
    const perWorkspace = await Promise.all(running.map(async (ws) => { const s = await driver.state(ws, true); return { ws, cpu: s.cpu_percent ?? null, mem: s.memory_bytes ?? null }; }));
    reply.type('text/plain; version=0.0.4').send(metrics.render({ running: running.length, known: lastActive.size, perWorkspace }));
  });
  app.post('/internal/workspaces/:ws/labs/:lab/setup', { preHandler: internalAuth }, async (req) => {
    const { ws, lab } = req.params as { ws: string; lab: string };
    touch(ws);
    await driver.ensure(ws);
    return setupLab(driver, ws, assertLabId(lab), (req.body as any)?.setup ?? {});
  });
  app.post('/internal/workspaces/:ws/labs/:lab/reset', { preHandler: internalAuth }, async (req) => {
    const { ws, lab } = req.params as { ws: string; lab: string };
    touch(ws);
    await driver.ensure(ws);
    return resetLab(driver, ws, assertLabId(lab), (req.body as any)?.setup ?? {});
  });
  app.post('/internal/workspaces/:ws/labs/:lab/validate', { preHandler: internalAuth }, async (req) => {
    const { ws, lab } = req.params as { ws: string; lab: string };
    touch(ws);
    await driver.ensure(ws);
    scanAndRecord(ws, `labs/${assertLabId(lab)}`);
    return { results: await validate(driver, ws, lab, (req.body as any)?.checks ?? []) };
  });

  // Selection playground: real `dbt ls` on the reference project (nothing is built).
  app.post('/internal/workspaces/:ws/playground/graph', { preHandler: internalAuth }, async (req, reply) => {
    const { ws } = req.params as { ws: string };
    touch(ws);
    await driver.ensure(ws);
    try { return await ensurePlayground(driver, ws, (req.body as any)?.setup ?? {}); } catch (e) {
      if (e instanceof SelectionError) return reply.code(400).send({ error: e.message });
      throw e;
    }
  });
  app.post('/internal/workspaces/:ws/playground/ls', { preHandler: internalAuth }, async (req, reply) => {
    const { ws } = req.params as { ws: string };
    const body = (req.body as any) ?? {};
    touch(ws);
    await driver.ensure(ws);
    try { return await listSelection(driver, ws, body.setup ?? {}, String(body.selection ?? '')); } catch (e) {
      if (e instanceof SelectionError) return reply.code(400).send({ error: e.message });
      throw e;
    }
  });

  // ── Browser API (signed token) ───────────────────────────────
  app.get('/status', { preHandler: userAuth }, async (req) => {
    const info = await driver.info(req.wsId!);
    return { workspace_id: req.wsId, driver: driver.name, ...info };
  });

  app.get('/files', { preHandler: userAuth }, async (req) => ({ tree: tree(req.wsId!, String((req.query as any)?.root ?? '')) }));

  app.get('/file', { preHandler: userAuth }, async (req, reply) => {
    const rel = String((req.query as any)?.path ?? '');
    const full = resolveInside(req.wsId!, rel);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return reply.code(404).send({ error: 'File not found' });
    if (fs.statSync(full).size > config.maxFileBytes) return reply.code(413).send({ error: 'File too large to open in the editor' });
    const buf = fs.readFileSync(full);
    if (isBinary(buf)) return reply.code(415).send({ error: 'Binary file' });
    return { path: toRel(req.wsId!, full), content: buf.toString('utf8'), hash: sha256(buf), mtime: fs.statSync(full).mtimeMs };
  });

  /** Autosave endpoint. `base_hash` detects concurrent changes (e.g. made from the terminal). */
  app.put('/file', { preHandler: userAuth }, async (req, reply) => {
    const { path: rel, content, base_hash, force } = (req.body ?? {}) as { path: string; content: string; base_hash?: string; force?: boolean };
    if (typeof content !== 'string') return reply.code(400).send({ error: 'content must be a string' });
    if (Buffer.byteLength(content) > config.maxFileBytes) return reply.code(413).send({ error: 'File too large' });
    const full = resolveInside(req.wsId!, rel);
    if (fs.existsSync(full) && fs.statSync(full).isDirectory()) return reply.code(400).send({ error: 'Path is a directory' });
    if (fs.existsSync(full) && base_hash && !force) {
      const current = fs.readFileSync(full);
      if (sha256(current) !== base_hash) {
        return reply.code(409).send({ error: 'File changed on disk', current: current.toString('utf8'), hash: sha256(current) });
      }
    }
    fs.mkdirSync(path.dirname(full), { recursive: true });
    const tmp = `${full}.ldl-tmp-${process.pid}`;
    fs.writeFileSync(tmp, content);
    fs.renameSync(tmp, full);
    ownForSandbox(driver, full);
    const buf = Buffer.from(content);
    const v = recordVersion(req.wsId!, toRel(req.wsId!, full), buf, 'editor');
    return { ok: true, hash: sha256(buf), saved_at: Date.now(), version_id: v.id };
  });

  app.post('/fs', { preHandler: userAuth }, async (req, reply) => {
    const { op, path: rel, to } = (req.body ?? {}) as { op: string; path: string; to?: string };
    const full = resolveInside(req.wsId!, rel);
    if (full === homeDir(req.wsId!)) return reply.code(400).send({ error: 'Cannot modify the workspace root' });
    if (op === 'mkdir') { fs.mkdirSync(full, { recursive: true }); ownForSandbox(driver, full); return { ok: true }; }
    if (op === 'create') {
      if (fs.existsSync(full)) return reply.code(409).send({ error: 'Already exists' });
      fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, ''); ownForSandbox(driver, full);
      return { ok: true };
    }
    if (!fs.existsSync(full)) return reply.code(404).send({ error: 'Not found' });
    if (op === 'delete') {
      scanAndRecord(req.wsId!, toRel(req.wsId!, fs.statSync(full).isDirectory() ? full : path.dirname(full)));
      if (fs.statSync(full).isFile()) recordDeletion(req.wsId!, toRel(req.wsId!, full));
      fs.rmSync(full, { recursive: true, force: true });
      return { ok: true };
    }
    if (op === 'rename') {
      const dest = resolveInside(req.wsId!, String(to ?? ''));
      if (fs.existsSync(dest)) return reply.code(409).send({ error: 'Destination exists' });
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.renameSync(full, dest);
      scanAndRecord(req.wsId!, toRel(req.wsId!, fs.statSync(dest).isDirectory() ? dest : path.dirname(dest)));
      return { ok: true };
    }
    return reply.code(400).send({ error: 'Unknown operation' });
  });

  // ── Version history ──────────────────────────────────────────
  app.get('/history', { preHandler: userAuth }, async (req) => {
    const rel = (req.query as any)?.path as string | undefined;
    if (!rel) return { changes: recentChanges(req.wsId!) };
    const full = resolveInside(req.wsId!, rel);
    return { path: toRel(req.wsId!, full), versions: listVersions(req.wsId!, toRel(req.wsId!, full)) };
  });
  app.get('/history/:id', { preHandler: userAuth }, async (req, reply) => {
    const v = getVersion(req.wsId!, Number((req.params as any).id));
    if (!v) return reply.code(404).send({ error: 'Version not found' });
    return { ...v, content: readBlob(req.wsId!, v.hash).toString('utf8') };
  });
  app.post('/history/:id/restore', { preHandler: userAuth }, async (req, reply) => {
    const v = getVersion(req.wsId!, Number((req.params as any).id));
    if (!v) return reply.code(404).send({ error: 'Version not found' });
    const full = resolveInside(req.wsId!, v.path);
    const content = readBlob(req.wsId!, v.hash);
    if (fs.existsSync(full)) recordVersion(req.wsId!, v.path, fs.readFileSync(full), 'terminal');
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
    ownForSandbox(driver, full);
    recordVersion(req.wsId!, v.path, content, 'restore');
    return { ok: true, path: v.path, hash: sha256(content) };
  });

  // ── Terminal (real shell inside the sandbox) ─────────────────
  app.get('/terminal', { websocket: true }, async (socket, req) => {
    const claims = verifyToken((req.query as any)?.token);
    if (!claims) { socket.send('\r\n\x1b[31mInvalid or expired workspace token.\x1b[0m\r\n'); socket.close(); return; }
    const ws = claims.ws;
    touch(ws);
    const q = req.query as any;
    let cwd = '';
    try { cwd = toRel(ws, resolveInside(ws, String(q.cwd ?? ''))); } catch { cwd = ''; }
    let shell: Awaited<ReturnType<Driver['spawnShell']>>;
    try {
      shell = await driver.spawnShell(ws, { cwd, cols: Number(q.cols) || 100, rows: Number(q.rows) || 24 });
    } catch (e) {
      socket.send(`\r\n\x1b[31mCannot start the terminal: ${(e as Error).message}\x1b[0m\r\n`); socket.close(); return;
    }
    let scanTimer: NodeJS.Timeout | undefined;
    // After output settles, capture files changed from the terminal into the version history.
    const scheduleScan = () => { clearTimeout(scanTimer); scanTimer = setTimeout(() => { try { scanAndRecord(ws, cwd.startsWith('labs/') ? cwd.split('/').slice(0, 2).join('/') : ''); } catch { /* ignore */ } }, 4000); };
    shell.onData((d) => { if (socket.readyState === 1) socket.send(d); touch(ws); scheduleScan(); });
    shell.onExit(() => { if (socket.readyState === 1) { socket.send('\r\n\x1b[90m[session ended]\x1b[0m\r\n'); socket.close(); } });
    socket.on('message', (raw: Buffer) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'input' && typeof msg.data === 'string') shell.write(msg.data);
        else if (msg.type === 'resize') shell.resize(Math.max(20, Math.min(400, msg.cols | 0)), Math.max(5, Math.min(200, msg.rows | 0)));
        touch(ws);
      } catch { /* ignore malformed frames */ }
    });
    socket.on('close', () => { clearTimeout(scanTimer); try { shell.kill(); } catch { /* already exited */ } });
  });

  app.setErrorHandler((err: any, _req, reply) => {
    const status = err.statusCode ?? 500;
    if (status >= 500) app.log.error(err);
    reply.code(status).send({ error: err.message ?? 'Error' });
  });

  // Workspaces already running when the service (re)starts are tracked too, so they still get stopped.
  driver.running().then((ids) => ids.forEach((ws) => { if (!lastActive.has(ws)) touch(ws); })).catch(() => {});

  // Stop idle sandboxes (D6); their files stay on the persistent volume. Files edited in VS Code
  // are captured into the version history before stopping and periodically while active.
  const idleTick = async () => {
    const limit = config.idleMinutes * 60_000;
    // Any running environment is tracked, even if started outside a learner action (admin restart…).
    try { for (const ws of await driver.running()) if (!lastActive.has(ws)) touch(ws); } catch { /* docker unavailable */ }
    for (const [ws, t] of lastActive) {
      if (Date.now() - t > limit) {
        lastActive.delete(ws);
        try { scanAndRecord(ws, 'labs'); } catch { /* ignore */ }
        try { await driver.stop(ws); metrics.inc('ldl_workspace_idle_stops_total'); } catch { /* ignore */ }
      } else if (Date.now() - t < 5 * 60_000) {
        try { scanAndRecord(ws, 'labs'); } catch { /* ignore */ }
      }
    }
  };
  const idle = setInterval(idleTick, Math.min(60_000, Math.max(5_000, config.idleMinutes * 60_000 / 4)));
  idle.unref();
  app.addHook('onClose', async () => clearInterval(idle));
  return app;
}
