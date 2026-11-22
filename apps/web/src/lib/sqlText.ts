/**
 * Pure helpers shared by the in-browser SQL runner and scripts/book/sql/expected.ts (no browser API here).
 * Both run the same engine (DuckDB-WASM) with the same procedure, so the expected results match exactly.
 */

/** Splits a SQL script into statements at `;`, ignoring the ones inside quotes and comments. */
export function splitStatements(sql: string): string[] {
  const out: string[] = [];
  let cur = '';
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    const two = sql.slice(i, i + 2);
    if (two === '--') { const j = sql.indexOf('\n', i); const end = j === -1 ? sql.length : j; cur += sql.slice(i, end); i = end; continue; }
    if (two === '/*') { const j = sql.indexOf('*/', i + 2); const end = j === -1 ? sql.length : j + 2; cur += sql.slice(i, end); i = end; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < sql.length) { if (sql[j] === c) { if (sql[j + 1] === c) { j += 2; continue; } break; } j++; }
      cur += sql.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === ';') { out.push(cur); cur = ''; i++; continue; }
    cur += c; i++;
  }
  out.push(cur);
  // A statement made only of comments is not a statement.
  return out.map((s) => s.trim()).filter((s) => s.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, '').trim());
}

/** Every column of a query as text, formatted by DuckDB itself (the same text in the browser and in the checker). */
export const asText = (query: string, limit?: number) =>
  `select columns(*)::varchar from (\n${query}\n) as _learner_query${limit ? ` limit ${limit}` : ''}`;

/** What a learner's code must produce to be checked: the statements to run first, then the query whose result counts. */
/** Does this code change the database (create, insert, update…)? Then it must run on a fresh one to be checked again. */
export const changesDb = (code: string) => /\b(create|insert|update|delete|drop|alter|truncate|merge)\b/i.test(code.replace(/--[^\n]*|'(?:[^']|'')*'/g, ''));

export function checkPlan(code: string, check?: string | null): { before: string[]; query: string | null } {
  const stmts = splitStatements(code);
  if (check) return { before: stmts, query: check };
  return { before: stmts.slice(0, -1), query: stmts.length ? stmts[stmts.length - 1] : null };
}

export interface SqlResult { columns: string[]; rows: (string | null)[][] }
