/**
 * End-to-end: for every lab of the curriculum, provision a fresh workspace, check that
 * the first step fails before any work, apply the reference solution step by step and
 * check that every validation passes. Uses real dbt + DuckDB through the local driver
 * (set WORKSPACE_LOCAL_PATH to a folder containing dbt, e.g. a virtualenv bin/).
 *
 *   LABS=lab-testing,capstone npm test -w services/workspace   # subset
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { describe, it } from 'node:test';
import YAML from 'yaml';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ldl-e2e-'));
process.env.WORKSPACE_DATA_DIR = tmp;

const { LocalDriver } = await import('../src/drivers/local.js');
const { setupLab } = await import('../src/labs.js');
const { validate } = await import('../src/validator.js');
const { resolveInside } = await import('../src/paths.js');
const { config, repoRoot } = await import('../src/config.js');
const { solutions } = await import('./solutions.js');

const driver = new LocalDriver();
const hasDbt = (() => {
  try { execSync('dbt --version', { env: { ...process.env, PATH: `${config.localPath}:${process.env.PATH}` }, stdio: 'ignore' }); return true; } catch { return false; }
})();

const labs = fs.readdirSync(path.join(repoRoot, 'content/modules')).flatMap((f) => YAML.parse(fs.readFileSync(path.join(repoRoot, 'content/modules', f), 'utf8')).labs ?? []);
const only = process.env.LABS?.split(',');

describe('every lab is solvable', { skip: !hasDbt && 'dbt not found (set WORKSPACE_LOCAL_PATH)' }, () => {
  for (const lab of labs.filter((l: any) => !only || only.includes(l.id))) {
    it(lab.id, { timeout: 600_000 }, async () => {
      const ws = `ws_e2e${lab.id.replace(/[^a-z0-9]/g, '').slice(0, 20)}`;
      await driver.ensure(ws);
      await setupLab(driver, ws, lab.id, lab.setup);
      const sol = solutions[lab.id];
      assert.ok(sol, `missing reference solution for ${lab.id}`);
      for (const [i, step] of lab.steps.entries()) {
        if (i === 0 && lab.id !== 'lab-first-model') {
          const before = await validate(driver, ws, lab.id, step.checks);
          assert.ok(before.some((r) => !r.ok), `${lab.id}/${step.id} should fail before any work`);
        }
        const s = sol[step.id] ?? {};
        for (const [file, content] of Object.entries(s.files ?? {})) {
          const full = resolveInside(ws, `labs/${lab.id}/${file}`);
          fs.mkdirSync(path.dirname(full), { recursive: true });
          fs.writeFileSync(full, content);
        }
        for (const cmd of s.run ?? []) {
          const r = await driver.exec(ws, cmd, { cwd: `labs/${lab.id}`, timeoutMs: 300_000 });
          assert.equal(r.code, 0, `${lab.id}/${step.id}: \`${cmd}\` failed:\n${r.stdout}\n${r.stderr}`);
        }
        const results = await validate(driver, ws, lab.id, step.checks);
        const failed = results.filter((r) => !r.ok);
        assert.equal(failed.length, 0, `${lab.id}/${step.id} checks failed:\n${failed.map((f) => `✗ ${f.label}: ${f.message}`).join('\n')}`);
      }
    });
  }
});
