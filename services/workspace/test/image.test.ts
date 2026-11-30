/**
 * The workspace image must not hold the learner's DuckDB file open: a background Python process (the dbt Power User
 * extension) took the write lock and made `dbt run` fail with "Could not set lock on file … Conflicting lock is held".
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const image = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../infra/workspace-image');
const read = (f: string) => fs.readFileSync(path.join(image, f), 'utf8');
const extensions = read('extensions.txt').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

describe('workspace image and DuckDB locks', () => {
  it('installs no extension that runs a background dbt/Python process on the lab database', () => {
    assert.ok(extensions.includes('ms-python.python'), 'the list is read correctly');
    assert.ok(!extensions.some((e) => /dbt-power-user/i.test(e)), 'dbt Power User keeps DuckDB open for writing');
    assert.ok(!/dbt-power-user/i.test(read('Dockerfile') + read('start.sh')), 'and is not installed another way');
  });
  it('has no leftover setting of the removed extension', () => {
    for (const f of ['defaults/settings.json', 'defaults/machine-settings.json']) {
      const settings = JSON.parse(read(f));
      assert.deepEqual(Object.keys(settings).filter((k) => k.startsWith('dbt.')), [], f);
    }
  });
});
