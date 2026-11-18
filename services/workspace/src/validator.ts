/**
 * Lab validation engine. Each lab step declares checks; every check is evaluated
 * against the learner's real workspace (files on disk, dbt artifacts, DuckDB data,
 * Git repository) — commands run inside the learner's sandbox, never in this process.
 */
import fs from 'node:fs';
import YAML from 'yaml';
import type { Driver } from './drivers/types.js';
import { labRel, readInside, resolveInside, writeInside } from './paths.js';

export interface Check { type: string; label?: string; [k: string]: any }
export interface CheckResult { ok: boolean; label: string; message: string }

const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;
const tail = (s: string, n = 12) => s.replace(ANSI, '').trim().split('\n').slice(-n).join('\n');

interface Ctx {
  driver: Driver; ws: string; rel: string;
  manifest?: any; manifestError?: string;
  runResults?: any;
}

/** Collects every value matching a dotted path; `*` iterates over arrays / object values. */
export function queryPath(obj: any, query: string): any[] {
  let current: any[] = [obj];
  for (const part of query.split('.')) {
    const next: any[] = [];
    for (const c of current) {
      if (c == null) continue;
      if (part === '*') next.push(...(Array.isArray(c) ? c : typeof c === 'object' ? Object.values(c) : []));
      else if (typeof c === 'object' && part in c) next.push(c[part]);
    }
    current = next;
  }
  return current;
}

/** Deep partial match: every key of `expected` must match in `actual`. */
export function partialMatch(actual: any, expected: any): boolean {
  if (expected === null || typeof expected !== 'object') return String(actual) === String(expected);
  if (actual === null || typeof actual !== 'object') return false;
  return Object.entries(expected).every(([k, v]) => partialMatch(actual[k], v));
}

export function matchesDependency(dep: string, expected: string) {
  if (expected.startsWith('source.')) {
    const [, src, table] = expected.split('.');
    return new RegExp(`^source\\.[^.]+\\.${src}\\.${table}$`).test(dep);
  }
  return dep === expected || dep.endsWith('.' + expected);
}

const nodeName = (id: string) => id.split('.').slice(2).join('.');

async function manifest(ctx: Ctx) {
  if (ctx.manifest || ctx.manifestError) return;
  const r = await ctx.driver.exec(ctx.ws, 'dbt parse --quiet --no-partial-parse', { cwd: ctx.rel, timeoutMs: 180_000 });
  if (r.code !== 0) { ctx.manifestError = `dbt parse failed:\n${tail(r.stdout + r.stderr)}`; return; }
  try {
    ctx.manifest = JSON.parse(readInside(ctx.ws, resolveInside(ctx.ws, `${ctx.rel}/target/manifest.json`)).toString('utf8'));
  } catch (e) { ctx.manifestError = `Cannot read target/manifest.json: ${(e as Error).message}`; }
}

function findNode(m: any, name: string) {
  return Object.values<any>(m.nodes ?? {}).find((n) => n.name === name && ['model', 'seed', 'snapshot'].includes(n.resource_type));
}

async function sqlQuery(ctx: Ctx, query: string, db = 'northwind_dev.duckdb') {
  const r = await ctx.driver.exec(ctx.ws, 'sql --json --read-only --db "$LDL_DB" "$LDL_QUERY"', { cwd: ctx.rel, env: { LDL_DB: db, LDL_QUERY: query }, timeoutMs: 60_000 });
  if (r.code !== 0) throw new Error(tail(r.stderr || r.stdout, 6));
  return JSON.parse(r.stdout) as { columns: string[]; rows: any[][] };
}

function readFile(ctx: Ctx, file: string) {
  const full = resolveInside(ctx.ws, `${ctx.rel}/${file}`);
  return fs.existsSync(full) && fs.statSync(full).isFile() ? readInside(ctx.ws, full).toString('utf8') : undefined;
}

const sameValue = (actual: any, expected: any) => {
  if (typeof expected === 'boolean') return actual === expected || String(actual).toLowerCase() === String(expected);
  if (typeof expected === 'number') return Number(actual) === expected;
  return String(actual) === String(expected);
};

/** Tolerant comparison for query results: numbers within 0.05, text trimmed and case-insensitive. */
export function looseEqual(actual: any, expected: any) {
  if (actual === null || actual === undefined) return expected === null;
  if (typeof expected === 'number') return Math.abs(Number(actual) - expected) < 0.05;
  if (typeof expected === 'boolean') return sameValue(actual, expected);
  return String(actual).trim().toLowerCase() === String(expected).trim().toLowerCase();
}

const git = async (ctx: Ctx, cmd: string) => ctx.driver.exec(ctx.ws, `git ${cmd}`, { cwd: ctx.rel, timeoutMs: 20_000 });

async function evaluate(ctx: Ctx, c: Check): Promise<Omit<CheckResult, 'label'>> {
  switch (c.type) {
    case 'file_exists': {
      const full = resolveInside(ctx.ws, `${ctx.rel}/${c.path}`);
      return fs.existsSync(full) ? { ok: true, message: `${c.path} found` } : { ok: false, message: `${c.path} does not exist yet` };
    }
    case 'file_absent': {
      const full = resolveInside(ctx.ws, `${ctx.rel}/${c.path}`);
      return !fs.existsSync(full) ? { ok: true, message: `${c.path} is gone` } : { ok: false, message: `${c.path} still exists` };
    }
    case 'file_matches':
    case 'file_absent_pattern': {
      const text = readFile(ctx, c.path);
      if (text === undefined) return { ok: false, message: `${c.path} does not exist yet` };
      const found = new RegExp(c.pattern, c.flags ?? 'im').test(text);
      const ok = c.type === 'file_matches' ? found : !found;
      return { ok, message: ok ? 'Content looks right' : c.type === 'file_matches' ? `Expected content not found in ${c.path}` : `${c.path} contains a forbidden pattern` };
    }
    case 'yaml': {
      const text = readFile(ctx, c.path);
      if (text === undefined) return { ok: false, message: `${c.path} does not exist yet` };
      let doc: any;
      try { doc = YAML.parse(text); } catch (e) { return { ok: false, message: `Invalid YAML: ${(e as Error).message.split('\n')[0]}` }; }
      const values = queryPath(doc, c.query);
      const flat = values.flatMap((v) => (Array.isArray(v) ? v : [v])).map(String);
      if (c.exists) return values.length && values[0] !== null ? { ok: true, message: `${c.query} is defined` } : { ok: false, message: `${c.query} is missing` };
      if (c.contains !== undefined) return flat.includes(String(c.contains)) ? { ok: true, message: `Found ${c.contains}` } : { ok: false, message: `${c.contains} not found at ${c.query}` };
      if (c.contains_all) {
        const missing = (c.contains_all as string[]).filter((x) => !flat.includes(String(x)));
        return missing.length ? { ok: false, message: `Missing: ${missing.join(', ')}` } : { ok: true, message: 'All expected entries found' };
      }
      if (c.equals !== undefined) return flat.length === 1 && sameValue(values[0], c.equals) ? { ok: true, message: 'Value matches' } : { ok: false, message: `Expected ${c.equals}` };
      return { ok: values.length > 0, message: values.length ? 'Found' : 'Not found' };
    }
    case 'command': {
      const r = await ctx.driver.exec(ctx.ws, c.run, { cwd: ctx.rel, timeoutMs: (c.timeout ?? 180) * 1000 });
      const out = (r.stdout + '\n' + r.stderr).replace(ANSI, '');
      if (r.timedOut) return { ok: false, message: `\`${c.run}\` timed out` };
      if (r.code !== (c.expect_exit ?? 0)) return { ok: false, message: `\`${c.run}\` exited with code ${r.code}\n${tail(out)}` };
      if (c.output_matches && !new RegExp(c.output_matches, 'm').test(out)) return { ok: false, message: `Unexpected output:\n${tail(out)}` };
      if (c.output_equals_lines) {
        const got = r.stdout.replace(ANSI, '').split('\n').map((l) => l.trim()).filter(Boolean).sort();
        const want = [...c.output_equals_lines].map(String).sort();
        if (got.join('|') !== want.join('|')) return { ok: false, message: `Expected: ${want.join(', ')}\nGot: ${got.join(', ') || '(nothing)'}` };
      }
      return { ok: true, message: `\`${c.run}\` succeeded` };
    }
    case 'dbt_node': {
      await manifest(ctx);
      if (ctx.manifestError) return { ok: false, message: ctx.manifestError };
      const node = findNode(ctx.manifest, c.name);
      if (!node) return { ok: false, message: `No model named ${c.name} found by dbt` };
      for (const dep of c.depends_on ?? []) {
        if (!(node.depends_on?.nodes ?? []).some((d: string) => matchesDependency(d, dep))) return { ok: false, message: `${c.name} should depend on ${dep.replace(/^model\.[^.]+\./, '')}` };
      }
      if (c.materialized && node.config?.materialized !== c.materialized) return { ok: false, message: `${c.name} is materialized as ${node.config?.materialized}, expected ${c.materialized}` };
      if (c.config && !partialMatch(node.config, c.config)) return { ok: false, message: `${c.name} config does not match ${JSON.stringify(c.config)}` };
      if (c.access && node.access !== c.access) return { ok: false, message: `${c.name} access is ${node.access}, expected ${c.access}` };
      if (c.group && (node.group ?? node.config?.group) !== c.group) return { ok: false, message: `${c.name} is not in group ${c.group}` };
      if (c.description_matches && !new RegExp(c.description_matches, 's').test(node.description ?? '')) return { ok: false, message: `${c.name} needs a description` };
      return { ok: true, message: `${c.name} looks good` };
    }
    case 'manifest_tests': {
      await manifest(ctx);
      if (ctx.manifestError) return { ok: false, message: ctx.manifestError };
      const model = findNode(ctx.manifest, c.model);
      if (!model) return { ok: false, message: `No model named ${c.model}` };
      const tests = Object.values<any>(ctx.manifest.nodes).filter((n) => n.resource_type === 'test' && (n.attached_node === model.unique_id || (n.depends_on?.nodes ?? []).includes(model.unique_id)));
      const names = new Set(tests.map((t) => t.test_metadata?.name).filter(Boolean));
      const missing = (c.tests as string[]).filter((t) => !names.has(t));
      return missing.length ? { ok: false, message: `Missing tests on ${c.model}: ${missing.join(', ')}` } : { ok: true, message: `${tests.length} tests found on ${c.model}` };
    }
    case 'manifest_unit_test': {
      await manifest(ctx);
      if (ctx.manifestError) return { ok: false, message: ctx.manifestError };
      const found = Object.values<any>(ctx.manifest.unit_tests ?? {}).filter((u) => u.model === c.model);
      return found.length ? { ok: true, message: `${found.length} unit test(s) on ${c.model}` } : { ok: false, message: `No unit test defined on ${c.model}` };
    }
    case 'manifest_count': {
      await manifest(ctx);
      if (ctx.manifestError) return { ok: false, message: ctx.manifestError };
      const n = c.resource_type === 'unit_test' ? Object.keys(ctx.manifest.unit_tests ?? {}).length
        : Object.values<any>(ctx.manifest.nodes).filter((x) => x.resource_type === c.resource_type).length;
      return n >= c.min ? { ok: true, message: `${n} ${c.resource_type}(s)` } : { ok: false, message: `Found ${n} ${c.resource_type}(s), expected at least ${c.min}` };
    }
    case 'manifest_exposure': {
      await manifest(ctx);
      if (ctx.manifestError) return { ok: false, message: ctx.manifestError };
      const exp = Object.values<any>(ctx.manifest.exposures ?? {}).find((e) => e.name === c.name);
      if (!exp) return { ok: false, message: `No exposure named ${c.name}` };
      if (c.depends_on && !(exp.depends_on?.nodes ?? []).some((d: string) => matchesDependency(d, c.depends_on))) return { ok: false, message: `${c.name} must depend on ${nodeName(c.depends_on)}` };
      return { ok: true, message: `Exposure ${c.name} declared` };
    }
    case 'run_results': {
      const rr = ctx.runResults;
      if (!rr) return { ok: false, message: 'No previous dbt run found (target/run_results.json is missing)' };
      const results: any[] = rr.results ?? [];
      const ran = new Set(results.map((r) => nodeName(r.unique_id)));
      if (c.command && rr.args?.which !== c.command) return { ok: false, message: `The last dbt command was \`dbt ${rr.args?.which}\`, expected \`dbt ${c.command}\`` };
      if (c.status_all && !results.every((r) => c.status_all.includes(r.status))) return { ok: false, message: `Some nodes did not succeed: ${results.filter((r) => !c.status_all.includes(r.status)).map((r) => nodeName(r.unique_id)).join(', ')}` };
      const missing = (c.includes ?? []).filter((n: string) => !ran.has(n));
      if (missing.length) return { ok: false, message: `The last run did not build: ${missing.join(', ')}` };
      const extra = (c.excludes ?? []).filter((n: string) => ran.has(n));
      if (extra.length) return { ok: false, message: `The last run also built: ${extra.join(', ')} — select more precisely` };
      if (c.name) {
        const r = results.find((x) => nodeName(x.unique_id) === c.name);
        if (!r) return { ok: false, message: `${c.name} was not part of the last run` };
        if (c.message_matches && !new RegExp(c.message_matches).test(r.message ?? '')) return { ok: false, message: `Unexpected result for ${c.name}: ${r.message}` };
      }
      return { ok: true, message: 'Last run matches' };
    }
    case 'sql': {
      let query = c.query as string | undefined;
      if (c.file) {
        const text = readFile(ctx, c.file);
        if (text === undefined) return { ok: false, message: `${c.file} does not exist yet` };
        query = text;
      }
      let res;
      try { res = await sqlQuery(ctx, query!, c.db); } catch (e) { return { ok: false, message: `Query failed: ${(e as Error).message}` }; }
      const exp = c.expect ?? {};
      const cols = res.columns.map((x) => x.toLowerCase());
      if (exp.columns) {
        const missing = (exp.columns as string[]).filter((x) => !cols.includes(x.toLowerCase()));
        if (missing.length) return { ok: false, message: `Missing column(s): ${missing.join(', ')} (got ${res.columns.join(', ')})` };
      }
      if (exp.row_count !== undefined && res.rows.length !== exp.row_count) return { ok: false, message: `Expected ${exp.row_count} rows, got ${res.rows.length}` };
      if (exp.min_rows !== undefined && res.rows.length < exp.min_rows) return { ok: false, message: `Expected at least ${exp.min_rows} rows, got ${res.rows.length}` };
      if (exp.unique) {
        const i = cols.indexOf(String(exp.unique).toLowerCase());
        if (i < 0) return { ok: false, message: `Column ${exp.unique} not found` };
        const vals = res.rows.map((r) => r[i]);
        if (new Set(vals.map(String)).size !== vals.length || !vals.length) return { ok: false, message: `${exp.unique} is not unique (${vals.length} rows, ${new Set(vals.map(String)).size} distinct)` };
      }
      if (exp.value !== undefined) {
        const v = res.rows[0]?.[0];
        if (!looseEqual(v, exp.value)) return { ok: false, message: `Expected ${JSON.stringify(exp.value)}, got ${JSON.stringify(v ?? null)}` };
      }
      // Rows described by column name: every expected row must be found (numbers ±0.05, text case-insensitive).
      const rowMatches = (row: any[], want: Record<string, any>) => Object.entries(want).every(([k, v]) => {
        const i = cols.indexOf(k.toLowerCase());
        return i >= 0 && looseEqual(row[i], v);
      });
      for (const want of (exp.rows_contain ?? []) as Record<string, any>[]) {
        const missingCol = Object.keys(want).find((k) => !cols.includes(k.toLowerCase()));
        if (missingCol) return { ok: false, message: `Missing column ${missingCol} (got ${res.columns.join(', ')})` };
        if (!res.rows.some((r) => rowMatches(r, want))) return { ok: false, message: `No row with ${Object.entries(want).map(([k, v]) => `${k} = ${v}`).join(', ')}` };
      }
      if (exp.first_row && (!res.rows.length || !rowMatches(res.rows[0], exp.first_row))) {
        return { ok: false, message: `The first row should have ${Object.entries(exp.first_row).map(([k, v]) => `${k} = ${v}`).join(', ')} — check the order by` };
      }
      return { ok: true, message: 'Query result matches' };
    }
    case 'sql_file_equivalent': {
      const text = readFile(ctx, c.file);
      if (text === undefined) return { ok: false, message: `${c.file} does not exist` };
      const legacy = text.replace(/--[^\n]*/g, '').replace(/;\s*$/, '');
      const q = `select count(*) from ((select * from (${legacy}) except all select * from ${c.relation}) union all (select * from ${c.relation} except all select * from (${legacy})))`;
      try {
        const res = await sqlQuery(ctx, q, c.db);
        const diff = Number(res.rows[0]?.[0]);
        return diff === 0 ? { ok: true, message: 'Outputs are identical' } : { ok: false, message: `${diff} row(s) differ between the legacy query and ${c.relation}` };
      } catch (e) { return { ok: false, message: `Comparison failed: ${(e as Error).message}` }; }
    }
    case 'git': {
      const ref = c.ref ?? 'HEAD';
      if (c.check === 'min_commits') {
        const r = await git(ctx, `rev-list --count ${JSON.stringify(ref)}`);
        const n = r.code === 0 ? Number(r.stdout.trim()) : 0;
        return n >= c.value ? { ok: true, message: `${n} commit(s)` } : { ok: false, message: r.code === 0 ? `${n} commit(s), expected at least ${c.value}` : 'No commits yet (or not a Git repository)' };
      }
      if (c.check === 'branch_exists' || c.check === 'tag_exists') {
        const kind = c.check === 'branch_exists' ? 'heads' : 'tags';
        const r = await git(ctx, `rev-parse --verify --quiet ${JSON.stringify(`refs/${kind}/${c.value}`)}`);
        return r.code === 0 ? { ok: true, message: `${c.value} exists` } : { ok: false, message: `${kind === 'heads' ? 'Branch' : 'Tag'} ${c.value} not found` };
      }
      if (c.check === 'clean') {
        const r = await git(ctx, 'status --porcelain');
        if (r.code !== 0) return { ok: false, message: 'Not a Git repository' };
        return r.stdout.trim() === '' ? { ok: true, message: 'Working tree clean' } : { ok: false, message: `Uncommitted changes:\n${tail(r.stdout, 8)}` };
      }
      if (c.check === 'merged') {
        const r = await git(ctx, "branch --merged HEAD --format='%(refname:short)'");
        const merged = r.stdout.split('\n').map((s) => s.trim());
        const current = (await git(ctx, 'branch --show-current')).stdout.trim();
        return merged.includes(c.value) && current !== c.value ? { ok: true, message: `${c.value} is merged into ${current}` } : { ok: false, message: `${c.value} is not merged into the current branch yet` };
      }
      return { ok: false, message: `Unknown git check ${c.check}` };
    }
    default:
      return { ok: false, message: `Unknown check type ${c.type}` };
  }
}

export async function validate(driver: Driver, ws: string, lab: string, checks: Check[]): Promise<CheckResult[]> {
  const rel = labRel(lab);
  if (!fs.existsSync(resolveInside(ws, rel))) return checks.map((c) => ({ ok: false, label: c.label ?? c.type, message: 'Lab folder not found — start the lab first' }));
  const ctx: Ctx = { driver, ws, rel };
  // Snapshot run_results.json before any check runs a dbt command that would overwrite it.
  try {
    const p = resolveInside(ws, `${rel}/target/run_results.json`);
    if (fs.existsSync(p)) ctx.runResults = JSON.parse(readInside(ws, p).toString('utf8'));
  } catch { /* treated as missing */ }
  const backup = ctx.runResults ? JSON.stringify(ctx.runResults) : undefined;
  const results: CheckResult[] = [];
  for (const c of checks) {
    try {
      results.push({ label: c.label ?? c.type, ...(await evaluate(ctx, c)) });
    } catch (e) {
      results.push({ ok: false, label: c.label ?? c.type, message: (e as Error).message });
    }
  }
  // Restore the learner's run_results.json so validation never changes what `dbt retry` would do.
  if (backup) {
    try { writeInside(ws, resolveInside(ws, `${rel}/target/run_results.json`), backup); } catch { /* best effort */ }
  }
  return results;
}

