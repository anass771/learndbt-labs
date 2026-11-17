/**
 * The book's practice database, running in the browser with DuckDB-WASM (the same engine as the book's DuckDB).
 * Loaded once per page, on first use; every SQL cell of the page shares it (like one DuckDB session).
 */
import * as duckdb from '@duckdb/duckdb-wasm';
import mvpWasm from '@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url';
import mvpWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';
import ehWasm from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import ehWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import { asText, checkPlan, splitStatements, type SqlResult } from './sqlText';

import { t } from '../i18n';
interface Engine { db: duckdb.AsyncDuckDB; conn: duckdb.AsyncDuckDBConnection; worker: Worker }
let engine: Promise<Engine> | null = null;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

async function boot(): Promise<Engine> {
  const bundle = await duckdb.selectBundle({ mvp: { mainModule: mvpWasm, mainWorker: mvpWorker }, eh: { mainModule: ehWasm, mainWorker: ehWorker } });
  const worker = new Worker(bundle.mainWorker!);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
  const get = async (f: string) => { const r = await fetch(`/api/practice-db/${f}`, { credentials: 'same-origin' }); if (!r.ok) throw new Error(t('Could not load {0}', f)); return r.text(); };
  const setup = await get('setup.sql');
  const files = [...new Set([...setup.matchAll(/read_csv\('([^']+)'/g)].map((m) => m[1]))];
  await Promise.all(files.map(async (f) => db.registerFileText(f, await get(f))));
  const conn = await db.connect();
  for (const s of splitStatements(setup)) await conn.query(s);
  for (const s of splitStatements(await get('bootcamp.sql'))) await conn.query(s);   // the SQL Bootcamp tables (MyDatabase, SalesDB)
  return { db, conn, worker };
}

/** Starts loading the database (call it early: the first load takes a second or two). */
export function warmUp() { if (!engine) engine = boot().catch((e) => { engine = null; throw e; }); return engine; }

/** Throws the database away and rebuilds it from the book's setup.sql (every cell of the page is reset). */
export async function resetDb() {
  const old = engine;
  engine = null;
  if (old) { try { const e = await old; await e.conn.close(); await e.db.terminate(); e.worker.terminate(); } catch { /* already gone */ } }
  await warmUp();
  listeners.forEach((l) => l());
}
export const onReset = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** Called after any SQL ran (a table may have been created or dropped). */
const changeListeners = new Set<() => void>();
export const onChange = (l: () => void) => { changeListeners.add(l); return () => { changeListeners.delete(l); }; };
const changed = () => setTimeout(() => changeListeners.forEach((l) => l()), 0);

/** Queries run one after the other (one connection, like one DuckDB session). */
function serial<T>(fn: (conn: duckdb.AsyncDuckDBConnection) => Promise<T>, notify = true): Promise<T> {
  const run = queue.then(async () => fn((await warmUp()).conn)).finally(() => { if (notify) changed(); });
  queue = run.catch(() => undefined);
  return run;
}

const toResult = (t: any): SqlResult => {
  const cols: string[] = t.schema.fields.map((f: any) => f.name);
  return { columns: cols, rows: t.toArray().map((r: any) => cols.map((c) => { const v = r[c]; return v === null || v === undefined ? null : String(v); })) };
};
const message = (e: unknown) => String((e as Error)?.message ?? e).replace(/\n*LINE \d+:[\s\S]*$/, '').trim();

export interface RunResult extends SqlResult { ms: number; truncated: boolean; statement: 'query' | 'command'; statements: number; error?: string }
const SHOW = 1000;

/** Runs every statement; the last one is shown as a table (or "OK" for a command such as create or insert). */
export function runSql(code: string): Promise<RunResult> {
  return serial(async (conn) => {
    const t0 = performance.now();
    const stmts = splitStatements(code);
    const done = (r: Partial<RunResult>): RunResult => ({ columns: [], rows: [], truncated: false, statement: 'command', statements: stmts.length, ms: Math.round(performance.now() - t0), ...r });
    if (!stmts.length) return done({ error: t('Type a query first.') });
    try {
      for (const s of stmts.slice(0, -1)) await conn.query(s);
      const last = stmts[stmts.length - 1];
      let res: SqlResult;
      let statement: RunResult['statement'] = 'query';
      try { res = toResult(await conn.query(asText(last, SHOW + 1))); } catch {
        // Not a query (create, insert, …) or a real error: run it as written to get DuckDB's own message.
        res = toResult(await conn.query(last));
        statement = res.columns.length && !(res.columns.length === 1 && res.columns[0] === 'Count') ? 'query' : 'command';
      }
      return done({ ...res, rows: res.rows.slice(0, SHOW), truncated: res.rows.length > SHOW, statement });
    } catch (e) { return done({ error: message(e) }); }
  });
}

/** Runs the learner's code the way the checker expects and returns the full result as text. */
export function runForCheck(code: string, check?: string | null): Promise<SqlResult & { error?: string }> {
  return serial(async (conn) => {
    const plan = checkPlan(code, check);
    try {
      for (const s of plan.before) await conn.query(s);
      if (!plan.query) return { columns: [], rows: [], error: t('Type a query first.') };
      try { return toResult(await conn.query(asText(plan.query, 5000))); } catch (e) {
        if (check) throw e;
        await conn.query(plan.query);   // a command, not a query: report it clearly
        return { columns: [], rows: [], error: t('Your last statement must be a query (select …): its result is what is checked.') };
      }
    } catch (e) { return { columns: [], rows: [], error: message(e) }; }
  });
}

/** Tables and columns of the practice database (for the schema explorer). */
/** `bootcamp`: the tables of the SQL Bootcamp (MyDatabase and SalesDB) instead of the dbt book's practice database. */
export function schema(bootcamp = false): Promise<{ table: string; columns: { name: string; type: string }[] }[]> {
  return serial(async (conn) => {
    const t = toResult(await conn.query(`select case when table_schema = 'main' then table_name else table_schema || '.' || table_name end as t, column_name, data_type from information_schema.columns
      where table_schema not in ('information_schema', 'pg_catalog') and (lower(table_schema) in ('main', 'sales')) = ${bootcamp} order by table_schema <> 'jaffle_shop', table_schema, table_name, ordinal_position`));
    const out = new Map<string, { name: string; type: string }[]>();
    for (const [table, name, type] of t.rows) {
      if (!out.has(table!)) out.set(table!, []);
      out.get(table!)!.push({ name: name!, type: type!.toLowerCase() });
    }
    return [...out].map(([table, columns]) => ({ table, columns }));
  }, false);
}
