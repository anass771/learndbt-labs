/**
 * End-to-end: the selection playground runs real `dbt ls` on the reference project. Every challenge of
 * content/practice/playground.yaml must select at least one node with its answer, and its broken start
 * selection (when it has one) must give a different result.
 *
 *   WORKSPACE_LOCAL_PATH=$PWD/.venv/bin npm run test:playground -w services/workspace
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { describe, it } from 'node:test';
import YAML from 'yaml';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ldl-pg-'));
process.env.WORKSPACE_DATA_DIR = tmp;

const { LocalDriver } = await import('../src/drivers/local.js');
const { ensurePlayground, listSelection } = await import('../src/playground.js');
const { config, repoRoot } = await import('../src/config.js');

const driver = new LocalDriver();
const hasDbt = (() => {
  try { execSync('dbt --version', { env: { ...process.env, PATH: `${config.localPath}:${process.env.PATH}` }, stdio: 'ignore' }); return true; } catch { return false; }
})();
const data = YAML.parse(fs.readFileSync(path.join(repoRoot, 'content/practice/playground.yaml'), 'utf8'));
const setupOf = (tag: string) => { const p = data.projects.find((x: any) => x.tag === tag); return { tag, state: p?.state }; };
const ws = 'ws_playgroundtest';
const fixed = (c: any, sel: string) => `${sel}${c.fixed ? ' ' + c.fixed : ''}`;

describe('selection playground', { skip: !hasDbt && 'dbt not found (set WORKSPACE_LOCAL_PATH)' }, () => {
  it('builds the graph of every project', { timeout: 600_000 }, async () => {
    await driver.ensure(ws);
    for (const p of data.projects) {
      const g = await ensurePlayground(driver, ws, setupOf(p.tag));
      assert.ok(g.nodes.length > 20, `${p.tag}: ${g.nodes.length} nodes`);
      assert.ok(g.nodes.some((n: any) => n.name === 'fct_orders' && n.parents.length > 0));
    }
  });
  for (const c of data.challenges) {
    it(`challenge ${c.id}`, { timeout: 300_000 }, async () => {
      const ans = await listSelection(driver, ws, setupOf(c.project), fixed(c, c.answer));
      assert.equal(ans.error, null, ans.error ?? '');
      assert.ok(ans.ids.length > 0, 'the answer selects nothing');
      if (c.require) assert.match(c.answer, new RegExp(c.require.pattern));
      if (c.start) {
        const st = await listSelection(driver, ws, setupOf(c.project), fixed(c, c.start));
        assert.notDeepEqual([...st.ids].sort(), [...ans.ids].sort(), 'the start selection already solves it');
      }
    });
  }
  it('rejects anything that is not a selection', async () => {
    await assert.rejects(listSelection(driver, ws, setupOf('ch16'), 'fct_orders; rm -rf ~'), /character/);
    await assert.rejects(listSelection(driver, ws, setupOf('ch16'), '--profiles-dir /tmp'), /selection flags/);
    await assert.rejects(listSelection(driver, ws, setupOf('ch16'), "fct_orders' --x"), /character/);
    await assert.rejects(listSelection(driver, ws, setupOf('ch16'), '-s state:modified --state /etc'), /state folder/);
  });
});
