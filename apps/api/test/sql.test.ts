/**
 * Every SQL exercise of Chapter 4, run with DuckDB-WASM (the browser's engine) on the practice database: its solution
 * is accepted by the checker, and a wrong answer (the query without its last row, or another query) is refused.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compareResult, sqlPractice } from '../src/services/sql.js';
import { practiceDb, runCheck } from '../../../scripts/book/sql/expected.js';

describe('SQL practice', () => {
  it('accepts every solution and refuses wrong results', async () => {
    const conn = await practiceDb();
    const { exercises, groups } = sqlPractice();
    assert.ok(groups.every((g) => exercises.some((e) => e.group === g.id)), 'every lab of the chapter has exercises');
    for (const ex of exercises) {
      const res = runCheck(conn, ex.solution, ex.check);
      const r = compareResult(ex, ex.solution, res);
      assert.ok(r.ok, `${ex.id}: ${r.message}`);
      if (res.rows.length > 1) assert.equal(compareResult(ex, ex.solution, { ...res, rows: res.rows.slice(0, -1) }).ok, false, `${ex.id}: a missing row is refused`);
    }
    // Every exercise starts from a query with blanks (____) that completes into the model answer.
    for (const ex of exercises.filter((e) => e.id !== 'refactor')) {
      assert.ok(ex.starter?.includes('____'), `${ex.id}: the starting query has blanks`);
      const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      const rx = new RegExp(`^\\s*${ex.starter!.trim().replace(/;$/, '').split('____').map(esc).join('(.+?)')}\\s*;?\\s*$`, 'is');
      assert.match(ex.solution.trim(), rx, `${ex.id}: the blanks of the starting query lead to the model answer`);
    }
    const wrong = runCheck(conn, 'select count(*) from jaffle_shop.customers');
    assert.equal(compareResult(exercises.find((e) => e.id === 'france')!, 'x', wrong).ok, false);
  });
});
