/**
 * Every SQL exercise of Chapter 4, run with DuckDB-WASM (the browser's engine) on the practice database: its solution
 * is accepted by the checker, and a wrong answer (the query without its last row, or another query) is refused.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compareResult, sqlPractice } from '../src/services/sql.js';
import { practiceDb, runCheck } from '../../../scripts/book/sql/expected.js';
import { changesDb } from '../../web/src/lib/sqlText.js';

describe('SQL practice', () => {
  it('accepts every solution and refuses wrong results', async () => {
    const conn = await practiceDb();
    const { exercises, groups } = sqlPractice();
    assert.ok(groups.every((g) => exercises.some((e) => e.group === g.id)), 'every lab of the chapter has exercises');
    for (const ex of exercises) {
      // An exercise that changes the database (check query) runs on a fresh one, as in the browser.
      const res = runCheck(ex.check || changesDb(ex.solution) ? await practiceDb() : conn, ex.solution, ex.check);
      const r = compareResult(ex, ex.solution, res);
      assert.ok(r.ok, `${ex.id}: ${r.message}`);
      if (res.rows.length > 1) assert.equal(compareResult(ex, ex.solution, { ...res, rows: res.rows.slice(0, -1) }).ok, false, `${ex.id}: a missing row is refused`);
    }
    // The learner always writes the whole query: no query with blanks; each section gives its concept and syntax.
    assert.ok(exercises.every((e) => !e.starter?.includes('____')), 'no query with blanks');
    for (const g of groups) assert.ok(g.concept && (g.syntax || g.id === 'synthesis' || g.id.startsWith('sb')), `${g.id}: concept and syntax`);
    const wrong = runCheck(conn, 'select count(*) from jaffle_shop.customers');
    assert.equal(compareResult(exercises.find((e) => e.id === 'france')!, 'x', wrong).ok, false);
  });
});

it('a wrong result comes with a diff that says what differs', () => {
  const ex = { id: 'x', group: 'g', title: 't', prompt: 'p', solution: 's', ordered: true, names: true,
    expected: { columns: ['id', 'total'], rows: [['3', '65'], ['9', '65'], ['1', '33'], ['2', '23']] } } as any;
  const run = (rows: string[][], columns = ['id', 'total']) => compareResult(ex, 's', { columns, rows });
  assert.equal(run(ex.expected.rows).ok, true);
  const order = run([['3', '65'], ['2', '23'], ['9', '65'], ['1', '33']]);
  assert.equal(order.diff?.kind, 'order');
  assert.deepEqual((order.diff as any).yours.filter((r: any) => r.mark).map((r: any) => r.tag), ['expected at row 4', 'expected at row 2', 'expected at row 3']);
  const values = run([['3', '65'], ['9', '81'], ['1', '33'], ['2', '46']]);
  assert.equal(values.diff?.kind, 'values');
  assert.match(values.message, /column total is different in 2 rows/);
  assert.deepEqual((values.diff as any).expected.filter((r: any) => r.bad).map((r: any) => r.cells), [['9', '65'], ['2', '23']]);
  const rows = run([['3', '65'], ['9', '65'], ['7', '0'], ['2', '23']].map((r) => [r[0]]), ['id']);
  assert.equal(rows.diff?.kind, 'columns');
  const one = { ...ex, expected: { columns: ['id'], rows: [['1'], ['2'], ['3']] } };
  const r1 = compareResult(one, 's', { columns: ['id'], rows: [['1'], ['7'], ['3']] });
  assert.equal(r1.diff?.kind, 'rows');
  assert.match(r1.message, /1 row should not be there and 1 row is missing/);
  const many = compareResult({ ...one, ordered: false }, 's', { columns: ['id'], rows: [['1']] });
  assert.equal((many.diff as any).expected.filter((r: any) => r.mark === 'missing').length, 2);
  const cols = run(ex.expected.rows.map((r: string[]) => [...r, 'x']), ['id', 'email', 'sum(amount)']);
  assert.deepEqual((cols.diff as any).yours.map((c: any) => c.mark), [undefined, 'extra', 'extra']);
});
