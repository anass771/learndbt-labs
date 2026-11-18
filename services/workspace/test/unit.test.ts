import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ldl-unit-'));
process.env.WORKSPACE_DATA_DIR = tmp;
process.env.WORKSPACE_SECRET = 'unit-secret';

const { resolveInside, homeDir, assertWorkspaceId, assertLabId } = await import('../src/paths.js');
const { recordVersion, listVersions, getVersion, readBlob, scanAndRecord } = await import('../src/history.js');
const { queryPath, partialMatch, matchesDependency } = await import('../src/validator.js');
const { verifyToken, redactUrl } = await import('../src/app.js');

const WS = 'ws_unittest01';
fs.mkdirSync(homeDir(WS), { recursive: true });

describe('paths', () => {
  it('rejects invalid workspace and lab ids', () => {
    assert.throws(() => assertWorkspaceId('../etc'));
    assert.throws(() => assertWorkspaceId('ws_UPPER'));
    assert.throws(() => assertLabId('../x'));
    assert.equal(assertLabId('lab-c03-git'), 'lab-c03-git');
  });
  it('confines paths to the workspace', () => {
    assert.equal(resolveInside(WS, 'labs/a/b.sql'), path.join(homeDir(WS), 'labs/a/b.sql'));
    assert.equal(resolveInside(WS, '/labs/a'), path.join(homeDir(WS), 'labs/a'));
    assert.throws(() => resolveInside(WS, '../other'));
    assert.throws(() => resolveInside(WS, 'labs/../../x'));
  });
  it('blocks symlinks escaping the workspace', () => {
    fs.symlinkSync('/etc', path.join(homeDir(WS), 'escape'));
    assert.throws(() => resolveInside(WS, 'escape/passwd'));
  });
});

describe('version history', () => {
  it('records, deduplicates and restores versions', () => {
    const a = recordVersion(WS, 'labs/x/m.sql', Buffer.from('select 1'), 'setup');
    const dup = recordVersion(WS, 'labs/x/m.sql', Buffer.from('select 1'), 'editor');
    assert.equal(a.recorded, true);
    assert.equal(dup.recorded, false);
    recordVersion(WS, 'labs/x/m.sql', Buffer.from('select 2'), 'editor');
    const versions = listVersions(WS, 'labs/x/m.sql');
    assert.equal(versions.length, 2);
    assert.equal(readBlob(WS, getVersion(WS, versions[1].id).hash).toString(), 'select 1');
  });
  it('coalesces rapid editor saves but keeps the first version', () => {
    recordVersion(WS, 'labs/x/n.sql', Buffer.from('v1'), 'editor');
    recordVersion(WS, 'labs/x/n.sql', Buffer.from('v2'), 'editor');
    recordVersion(WS, 'labs/x/n.sql', Buffer.from('v3'), 'editor');
    const versions = listVersions(WS, 'labs/x/n.sql');
    assert.equal(versions.length, 2);
    assert.equal(readBlob(WS, versions[0].hash).toString(), 'v3');
    assert.equal(readBlob(WS, versions[1].hash).toString(), 'v1');
  });
  it('captures files changed from the terminal', () => {
    const f = path.join(homeDir(WS), 'labs/y/new.sql');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, 'select 42');
    assert.equal(scanAndRecord(WS, 'labs/y'), 1);
    assert.equal(scanAndRecord(WS, 'labs/y'), 0);
  });
});

describe('workspace tokens', () => {
  const sign = (payload: object, secret = 'unit-secret') => {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return `${body}.${crypto.createHmac('sha256', secret).update(body).digest('base64url')}`;
  };
  it('accepts a valid token and rejects tampering or expiry', () => {
    const exp = Math.floor(Date.now() / 1000) + 60;
    assert.deepEqual(verifyToken(sign({ uid: 1, ws: WS, exp })), { uid: 1, ws: WS });
    assert.equal(verifyToken(sign({ uid: 1, ws: WS, exp }, 'wrong')), undefined);
    assert.equal(verifyToken(sign({ uid: 1, ws: WS, exp: 1 })), undefined);
    assert.equal(verifyToken(sign({ uid: 1, ws: '../x', exp })), undefined);
    assert.equal(verifyToken(undefined), undefined);
  });
});

describe('validator helpers', () => {
  it('queries YAML paths with wildcards', () => {
    const doc = { sources: [{ name: 'raw', tables: [{ name: 'orders' }, { name: 'payments' }] }] };
    assert.deepEqual(queryPath(doc, 'sources.*.tables.*.name'), ['orders', 'payments']);
    assert.deepEqual(queryPath(doc, 'missing.*'), []);
  });
  it('matches partial configs', () => {
    assert.ok(partialMatch({ contract: { enforced: true }, x: 1 }, { contract: { enforced: true } }));
    assert.ok(!partialMatch({ contract: { enforced: false } }, { contract: { enforced: true } }));
  });
  it('matches dependencies by short or full id', () => {
    assert.ok(matchesDependency('source.northwind.raw.orders', 'source.raw.orders'));
    assert.ok(!matchesDependency('source.northwind.raw.orders_v2', 'source.raw.orders'));
    assert.ok(matchesDependency('model.northwind.stg_orders', 'model.northwind.stg_orders'));
    assert.ok(matchesDependency('model.northwind.stg_orders', 'stg_orders'));
  });
});

describe('logs', () => {
  it('never keep the access token of a URL', () => {
    assert.equal(redactUrl('/terminal?token=abc.def&cwd=&cols=80'), '/terminal?token=[redacted]&cwd=&cols=80');
    assert.equal(redactUrl('/file?path=a.sql&token=xyz'), '/file?path=a.sql&token=[redacted]');
    assert.equal(redactUrl('/ide/ws_abcdef/__open?TOKEN=xyz&folder=labs'), '/ide/ws_abcdef/__open?TOKEN=[redacted]&folder=labs');
    assert.equal(redactUrl('/files?root=labs'), '/files?root=labs', 'other parameters are kept');
    assert.equal(redactUrl('/status'), '/status');
  });
});
