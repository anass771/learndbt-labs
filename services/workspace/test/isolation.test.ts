/**
 * Isolation between learners: no network and no shared mount between workspace containers, VS Code reached only through
 * the proxy (signed token for that very workspace) over a Unix socket.
 * The Docker command itself is not run (no daemon in CI): its arguments are checked, and the proxy runs for real
 * against two fake "VS Code" servers listening on Unix sockets.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ldl-iso-'));
process.env.WORKSPACE_DATA_DIR = path.join(tmp, 'workspaces');
process.env.WORKSPACE_SOCKET_DIR = path.join(tmp, 'sockets');
process.env.WORKSPACE_SECRET = 'isolation-secret';
process.env.IDE_READY_TIMEOUT = '1';
// A fake `docker` on the PATH: `inspect` answers what FAKE_INSPECT says, every call is written to a log.
const bin = path.join(tmp, 'bin');
fs.mkdirSync(bin, { recursive: true });
const dockerLog = path.join(tmp, 'docker.log');
fs.writeFileSync(path.join(bin, 'docker'), `#!/bin/sh\necho "$*" >> "${dockerLog}"\nif [ "$1" = inspect ]; then echo "$FAKE_INSPECT"; fi\nif [ "$1" = image ]; then echo img1; fi\nexit 0\n`, { mode: 0o755 });
process.env.PATH = `${bin}:${process.env.PATH}`;

const { buildRunArgs, DockerDriver, ideSocketDir, ideSocketPath } = await import('../src/drivers/docker.js');
const { createIdeProxy } = await import('../src/ide-proxy.js');
const { config } = await import('../src/config.js');

const A = 'ws_aaaaaa111111';
const B = 'ws_bbbbbb222222';

const sign = (ws: string, secret = config.secret, exp = Math.floor(Date.now() / 1000) + 600) => {
  const body = Buffer.from(JSON.stringify({ uid: 1, ws, exp })).toString('base64url');
  return `${body}.${crypto.createHmac('sha256', secret).update(body).digest('base64url')}`;
};
const volumes = (args: string[]) => args.flatMap((a, i) => (args[i - 1] === '-v' ? [a] : []));
const flag = (args: string[], name: string) => args[args.indexOf(name) + 1];

describe('workspace container', () => {
  it('has no network, no published port, no Docker socket, and no extra privilege', () => {
    const args = buildRunArgs(A);
    assert.equal(flag(args, '--network'), 'none', 'a learner container cannot reach any other container');
    assert.ok(!args.includes('-p') && !args.includes('--publish') && !args.includes('-P'), 'no published port');
    assert.ok(!args.join(' ').includes('docker.sock'));
    assert.ok(!args.includes('--privileged'));
    assert.equal(flag(args, '--cap-drop'), 'ALL');
    assert.equal(flag(args, '--security-opt'), 'no-new-privileges');
    assert.ok(args.includes('--read-only'));
    assert.equal(flag(args, '--user'), '1000:1000', 'not root');
  });

  it('mounts only its own files and its own VS Code socket folder', () => {
    const v = volumes(buildRunArgs(A));
    assert.equal(v.length, 2);
    assert.ok(v.includes(`${path.join(config.dataDir, A, 'home')}:/workspace`));
    assert.ok(v.includes(`${ideSocketDir(A)}:/run/ide`));
    assert.ok(buildRunArgs(A).includes(`IDE_SOCKET=/run/ide/ide.sock`));
  });

  it('shares nothing with another learner', () => {
    const a = volumes(buildRunArgs(A)); const b = volumes(buildRunArgs(B));
    assert.ok(a.every((m) => !b.includes(m)), 'no common mount');
    assert.notEqual(ideSocketPath(A), ideSocketPath(B));
    assert.ok(!ideSocketDir(A).startsWith(ideSocketDir(B)) && !ideSocketDir(B).startsWith(ideSocketDir(A)));
    assert.throws(() => ideSocketDir('../../etc'), 'a workspace id cannot climb out of the socket folder');
    assert.throws(() => buildRunArgs('ws_x/../../y'));
  });
});

describe('VS Code proxy over Unix sockets', () => {
  const upstreams: http.Server[] = [];
  let proxy: http.Server; let port = 0;

  const fakeIde = (ws: string) => new Promise<void>((resolve) => {
    fs.mkdirSync(ideSocketDir(ws), { recursive: true });
    const s = http.createServer((req, res) => res.end(req.url === '/healthz' ? 'ok' : `VS Code of ${ws}`));
    s.on('upgrade', (_req, socket) => { socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\nsocket-of-${ws}`); });
    s.listen(ideSocketPath(ws), () => resolve());
    upstreams.push(s);
  });

  before(async () => {
    await fakeIde(A); await fakeIde(B);
    const driver: any = { name: 'docker', ideTarget: async (ws: string) => ({ socketPath: ideSocketPath(ws) }), ensure: async () => ({ status: 'running' }) };
    proxy = createIdeProxy(driver);
    await new Promise<void>((r) => proxy.listen(0, '127.0.0.1', () => r()));
    port = (proxy.address() as AddressInfo).port;
  });
  after(() => { proxy.closeAllConnections(); proxy.close(); upstreams.forEach((s) => { s.closeAllConnections(); s.close(); }); });

  const get = (ws: string, cookie?: string) => new Promise<{ status: number; body: string }>((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: `/ide/${ws}/`, headers: cookie ? { cookie: `ldl_ide=${encodeURIComponent(cookie)}` } : {} }, (res) => {
      let body = ''; res.on('data', (c) => { body += c; }); res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    }).on('error', reject);
  });

  it('serves a learner their own VS Code, through the Unix socket', async () => {
    const r = await get(A, sign(A));
    assert.equal(r.status, 200);
    assert.equal(r.body, `VS Code of ${A}`);
  });

  it("never serves another learner's VS Code: a token is valid for its own workspace only", async () => {
    assert.equal((await get(B, sign(A))).status, 401);
    assert.equal((await get(A, sign(B))).status, 401);
  });

  it('refuses a missing, forged or expired token', async () => {
    assert.equal((await get(A)).status, 401);
    assert.equal((await get(A, sign(A, 'another-secret'))).status, 401);
    assert.equal((await get(A, sign(A, config.secret, Math.floor(Date.now() / 1000) - 10))).status, 401);
  });

  const upgrade = (ws: string, cookie: string) => new Promise<{ ok: boolean; data: string }>((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, path: `/ide/${ws}/stable`, headers: { connection: 'Upgrade', upgrade: 'websocket', cookie: `ldl_ide=${encodeURIComponent(cookie)}` } });
    const done = (ok: boolean, data = '') => resolve({ ok, data });
    req.on('upgrade', (_res, socket, head) => { let d = head.toString(); socket.on('data', (c) => { d += c; }); setTimeout(() => { socket.destroy(); done(true, d); }, 200); });
    req.on('error', () => done(false)); req.on('response', () => done(false));
    req.on('socket', (s) => s.on('close', () => done(false)));
    req.end();
  });

  it('proxies the WebSocket of the right workspace only', async () => {
    const ok = await upgrade(A, sign(A));
    assert.ok(ok.ok && ok.data.includes(`socket-of-${A}`), ok.data);
    const denied = await upgrade(B, sign(A));
    assert.equal(denied.ok, false, 'a token for another workspace cannot open this WebSocket');
  });
});

describe('starting a workspace (docker driver)', () => {
  const C = 'ws_cccccc333333';
  const calls = () => (fs.existsSync(dockerLog) ? fs.readFileSync(dockerLog, 'utf8').trim().split('\n') : []);
  it('leaves the VS Code socket of a running workspace alone', async () => {
    fs.rmSync(dockerLog, { force: true });
    fs.mkdirSync(ideSocketDir(C), { recursive: true });
    fs.writeFileSync(ideSocketPath(C), '');
    process.env.FAKE_INSPECT = 'true img1 none';
    assert.deepEqual(await new DockerDriver().ensure(C), { status: 'running' });
    assert.ok(fs.existsSync(ideSocketPath(C)), 'removing it would cut the learner off from VS Code');
    assert.ok(!calls().some((c) => c.startsWith('run') || c.startsWith('rm')));
  });
  it('re-creates a container from before the isolation (shared network), even while it runs', async () => {
    fs.rmSync(dockerLog, { force: true });
    process.env.FAKE_INSPECT = 'true img1 ldl-sandbox';
    assert.deepEqual(await new DockerDriver().ensure(C), { status: 'created' });
    const log = calls();
    assert.ok(log.some((c) => c.startsWith(`rm -f ldl-${C}`)), 'the old container is removed (files stay on the volume)');
    assert.ok(log.some((c) => c.startsWith('run') && c.includes('--network none')), 'and created again without network');
  });
});

describe('terminal prompt', async () => {
  const { promptName, promptPs1 } = await import('../src/prompt.js');
  const { profileEnv } = await import('../src/drivers/types.js');
  it("shows the learner's name, without accents, spaces or symbols", () => {
    assert.equal(promptName('Léa Martin'), 'lea-martin');
    assert.equal(promptName("José-Éric  O'Neil"), 'jose-eric-o-neil');
    assert.equal(promptName('Anass'), 'anass');
    assert.equal(promptName(''), 'learner');
    assert.equal(promptName(undefined), 'learner');
    assert.equal(promptName('!!!'), 'learner');
    assert.ok(promptName('A'.repeat(80)).length <= 24);
    assert.match(promptPs1('Léa Martin'), /lea-martin@lab/);
  });
  it('is sent to the workspace with the profile (PROMPT_NAME)', () => {
    assert.equal(profileEnv({ user_name: 'Léa Martin' }, 30).PROMPT_NAME, 'lea-martin');
    assert.equal(profileEnv({}, 30).PROMPT_NAME, undefined, 'without a name the shell falls back to "learner"');
  });
});
