/**
 * End-to-end: every snapshot of the book's reference projects (content/reference: jaffle_dbt ch06–ch25, shopflow_dbt
 * m00–m14) is provisioned as a lab folder — files, practice data, profile, vendored packages — and must build with
 * real dbt + DuckDB, offline (`dbt build --empty` without unit tests, then `dbt build --full-refresh`). Proves that any lab can start from "the end of chapter N".
 *
 *   WORKSPACE_LOCAL_PATH=$PWD/.venv/bin npm run test:reference -w services/workspace
 *   TAGS=jaffle@ch11,shopflow@m03 …   # subset
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { describe, it } from 'node:test';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ldl-ref-'));
process.env.WORKSPACE_DATA_DIR = tmp;

const { LocalDriver } = await import('../src/drivers/local.js');
const { setupLab } = await import('../src/labs.js');
const { config, repoRoot } = await import('../src/config.js');

const driver = new LocalDriver();
const hasDbt = (() => {
  try { execSync('dbt --version', { env: { ...process.env, PATH: `${config.localPath}:${process.env.PATH}` }, stdio: 'ignore' }); return true; } catch { return false; }
})();
const only = process.env.TAGS?.split(',');
const snapshots = (['jaffle', 'shopflow'] as const).flatMap((repo) =>
  JSON.parse(fs.readFileSync(path.join(repoRoot, 'content/reference', repo, 'index.json'), 'utf8')).map((t: { tag: string }) => ({ repo, tag: t.tag })))
  .filter((s) => !only || only.includes(`${s.repo}@${s.tag}`));

describe('every reference snapshot builds', { skip: !hasDbt && 'dbt not found (set WORKSPACE_LOCAL_PATH)' }, () => {
  for (const s of snapshots) {
    it(`${s.repo}@${s.tag}`, { timeout: 600_000 }, async () => {
      const lab = `ref-${s.repo}-${s.tag}`;
      const ws = `ws_ref${s.repo.slice(0, 4)}${s.tag}`;
      await driver.ensure(ws);
      await setupLab(driver, ws, lab, { project: s });
      // As the book does (Chapter 19, "unit tests on a brand-new database"): create the relations with --empty first,
      // so that unit tests of incremental models can read `this`.
      // Python models are left out of the empty pass: with empty inputs pandas code fails (they are built in the real pass).
      const empty = await driver.exec(ws, 'EX=$(find models -name "*.py" | sed "s#^#path:#" | tr "\\n" " "); dbt build --empty --exclude-resource-type unit_test ${EX:+--exclude $EX} --quiet', { cwd: `labs/${lab}`, timeoutMs: 300_000 });
      assert.equal(empty.code, 0, `${s.repo}@${s.tag}: dbt build --empty failed\n${(empty.stdout + empty.stderr).slice(-1500)}`);
      // --full-refresh: after --empty, incremental models would otherwise stay empty (the book's Chapter 14 trap).
      const r = await driver.exec(ws, 'dbt build --full-refresh --quiet', { cwd: `labs/${lab}`, timeoutMs: 540_000 });
      const out = (r.stdout + r.stderr).split('\n').filter((l) => /ERROR|FAIL|Error|Compilation|Runtime/.test(l)).slice(0, 15).join('\n');
      assert.equal(r.code, 0, `${s.repo}@${s.tag}: dbt build failed\n${out || (r.stdout + r.stderr).slice(-1500)}`);
    });
  }
});
