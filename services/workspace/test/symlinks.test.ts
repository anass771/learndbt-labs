/**
 * A learner controls their folder from the terminal (ln -s, renames) while the service, running as root, reads and
 * writes files there for them. None of these requests may read or write anything outside the workspace.
 * Each test plants what a learner could plant, then calls the service through its real HTTP routes.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ldl-sym-'));
process.env.WORKSPACE_DATA_DIR = path.join(tmp, 'data');
process.env.WORKSPACE_SECRET = 'symlink-secret';
process.env.WORKSPACE_DRIVER = 'local';

const { buildApp } = await import('../src/app.js');
const { homeDir } = await import('../src/paths.js');
const { config } = await import('../src/config.js');

const WS = 'ws_symlink0001';
const home = homeDir(WS);
const outside = path.join(tmp, 'OUTSIDE');           // stands for /usr/local/bin, /app… on the server
const secretFile = path.join(outside, 'secret.txt');   // stands for /proc/self/environ (WORKSPACE_SECRET)

const token = (() => {
  const body = Buffer.from(JSON.stringify({ uid: 1, ws: WS, exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url');
  return `${body}.${crypto.createHmac('sha256', config.secret).update(body).digest('base64url')}`;
})();

let app: Awaited<ReturnType<typeof buildApp>>;
const call = (method: 'GET' | 'PUT' | 'POST', url: string, payload?: unknown) =>
  app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(payload ? { payload: payload as any } : {}) });
const internal = (url: string, payload: unknown) =>
  app.inject({ method: 'POST', url, headers: { 'x-internal-secret': config.secret }, payload: payload as any });
const outsideFiles = () => fs.readdirSync(outside).filter((f) => f !== 'secret.txt').sort();

before(async () => {
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(secretFile, 'WORKSPACE_SECRET=top-secret');
  app = await buildApp({});
});
after(async () => { await app.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

describe('learner symlinks: nothing is written outside the workspace', () => {
  it('saving a file in the editor ignores a symlink planted under any temporary name', async () => {
    // The old temporary name was predictable (<file>.ldl-tmp-<pid>): plant it for every likely pid.
    for (let pid = 1; pid <= 64; pid++) fs.symlinkSync(path.join(outside, `save-${pid}`), path.join(home, `notes.txt.ldl-tmp-${pid}`));
    fs.symlinkSync(path.join(outside, 'save-own'), path.join(home, `notes.txt.ldl-tmp-${process.pid}`));
    const r = await call('PUT', '/file', { path: 'notes.txt', content: 'ATTACKER CONTENT' });
    assert.equal(r.statusCode, 200);
    assert.deepEqual(outsideFiles(), [], 'nothing written outside');
    assert.equal(fs.readFileSync(path.join(home, 'notes.txt'), 'utf8'), 'ATTACKER CONTENT', 'the file itself is saved normally');
  });

  it('saving onto a dangling symlink is refused', async () => {
    fs.symlinkSync(path.join(outside, 'via-dangling'), path.join(home, 'dangling.txt'));
    const r = await call('PUT', '/file', { path: 'dangling.txt', content: 'x' });
    assert.equal(r.statusCode, 400);
    assert.deepEqual(outsideFiles(), []);
  });

  it('"New file" on a dangling symlink creates nothing outside', async () => {
    fs.symlinkSync(path.join(outside, 'created'), path.join(home, 'x.txt'));
    const r = await call('POST', '/fs', { op: 'create', path: 'x.txt' });
    assert.equal(r.statusCode, 400);
    assert.deepEqual(outsideFiles(), []);
  });

  it('"New folder" through a symlinked folder is refused', async () => {
    fs.symlinkSync(outside, path.join(home, 'linkdir'));
    const r = await call('POST', '/fs', { op: 'mkdir', path: 'linkdir/sub' });
    assert.equal(r.statusCode, 400);
    assert.deepEqual(outsideFiles(), []);
  });

  it('restoring a version onto a dangling symlink writes nothing outside', async () => {
    const saved = await call('PUT', '/file', { path: 'restore-me.txt', content: 'VERSION CONTENT' });
    const versionId = saved.json().version_id;
    fs.rmSync(path.join(home, 'restore-me.txt'));
    fs.symlinkSync(path.join(outside, 'restored'), path.join(home, 'restore-me.txt'));
    const r = await call('POST', `/history/${versionId}/restore`);
    assert.equal(r.statusCode, 400);
    assert.deepEqual(outsideFiles(), []);
  });

  it('setting a lab up in a folder replaced by a dangling symlink is refused', async () => {
    fs.mkdirSync(path.join(home, 'labs'), { recursive: true });
    fs.symlinkSync(path.join(outside, 'lab-folder'), path.join(home, 'labs', 'lab-c00-workspace-tour'));
    const r = await internal(`/internal/workspaces/${WS}/labs/lab-c00-workspace-tour/setup`, { setup: { files: { 'README.md': 'hello' } } });
    assert.equal(r.statusCode, 400);
    assert.deepEqual(outsideFiles(), []);
  });
});

describe('learner symlinks: nothing outside the workspace is read', () => {
  it('opening a symlink to a server file in the editor is refused', async () => {
    fs.symlinkSync(secretFile, path.join(home, 'environ.txt'));
    const r = await call('GET', '/file?path=environ.txt');
    assert.equal(r.statusCode, 400);
    assert.ok(!r.body.includes('top-secret'));
  });

  it('a lab folder replaced by a symlink is not copied into the version history', async () => {
    fs.mkdirSync(path.join(home, 'labs'), { recursive: true });
    fs.symlinkSync(outside, path.join(home, 'labs', 'lab-c01-grain-dag'));
    await internal(`/internal/workspaces/${WS}/labs/lab-c01-grain-dag/validate`, { checks: [] });
    const changes = (await call('GET', '/history')).json().changes as { path: string }[];
    assert.ok(!changes.some((c) => c.path.includes('secret')), 'the server file did not enter the history');
  });
});

describe('normal use still works', () => {
  it('saves, reads, creates, renames and restores files inside the workspace', async () => {
    assert.equal((await call('PUT', '/file', { path: 'models/a.sql', content: 'select 1' })).statusCode, 200);
    assert.equal((await call('GET', '/file?path=models/a.sql')).json().content, 'select 1');
    assert.equal((await call('POST', '/fs', { op: 'create', path: 'models/b.sql' })).statusCode, 200);
    assert.equal((await call('POST', '/fs', { op: 'create', path: 'models/b.sql' })).statusCode, 409);
    assert.equal((await call('POST', '/fs', { op: 'mkdir', path: 'seeds/raw' })).statusCode, 200);
    assert.equal((await call('POST', '/fs', { op: 'rename', path: 'models/b.sql', to: 'models/c.sql' })).statusCode, 200);
    const v = (await call('PUT', '/file', { path: 'models/a.sql', content: 'select 2' })).json().version_id;
    assert.equal((await call('POST', `/history/${v}/restore`)).statusCode, 200);
    assert.equal(fs.readFileSync(path.join(home, 'models/a.sql'), 'utf8'), 'select 2');
    assert.ok(!fs.readdirSync(path.join(home, 'models')).some((f) => f.startsWith('.ldl-tmp-')), 'no temporary file left');
  });

  it('keeps the permissions of a file it replaces (an executable script stays executable)', async () => {
    fs.writeFileSync(path.join(home, 'run.sh'), 'echo 1\n', { mode: 0o755 });
    assert.equal((await call('PUT', '/file', { path: 'run.sh', content: 'echo 2\n' })).statusCode, 200);
    assert.equal(fs.statSync(path.join(home, 'run.sh')).mode & 0o777, 0o755);
  });

  it('sets a lab up from course content', async () => {
    const r = await internal(`/internal/workspaces/${WS}/labs/lab-c02-shell/setup`, { setup: { files: { 'README.md': 'hello', 'data/x.csv': 'a,b\n' } } });
    assert.equal(r.statusCode, 200);
    assert.equal(fs.readFileSync(path.join(home, 'labs/lab-c02-shell/data/x.csv'), 'utf8'), 'a,b\n');
  });
});
