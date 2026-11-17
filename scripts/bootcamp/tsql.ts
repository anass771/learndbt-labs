/**
 * SQL Server → DuckDB, for the SQL Bootcamp examples: the course is written for SQL Server (T-SQL), the site runs
 * DuckDB in the browser. Only the differences that the course's queries use are handled; a query that still does
 * not run stays a static code block in the lesson.
 */
const DATE_PART = /^(year|quarter|month|week|day|hour|minute|second|weekday|dayofyear)$/i;

/** Rewrites `fn(` calls, giving the callback the arguments (split at top-level commas). */
function calls(sql: string, name: string, fn: (args: string[]) => string | null): string {
  const re = new RegExp(`\\b${name}\\s*\\(`, 'ig');
  let out = '';
  let last = 0;
  for (let m = re.exec(sql); m; m = re.exec(sql)) {
    let depth = 1; let i = re.lastIndex; let quote = '';
    const args: string[] = []; let cur = '';
    for (; i < sql.length && depth > 0; i++) {
      const c = sql[i];
      if (quote) { cur += c; if (c === quote) quote = ''; continue; }
      if (c === "'" || c === '"') { quote = c; cur += c; continue; }
      if (c === '(') depth++;
      if (c === ')') { depth--; if (depth === 0) break; }
      if (c === ',' && depth === 1) { args.push(cur.trim()); cur = ''; continue; }
      cur += c;
    }
    if (depth !== 0) continue;
    args.push(cur.trim());
    const rep = fn(args);
    if (rep === null) continue;
    out += sql.slice(last, m.index) + rep;
    last = i + 1;
    re.lastIndex = last;
  }
  return out + sql.slice(last);
}

/** Removes the last `;` when only comments and spaces follow it (line by line: no backtracking on long scripts). */
function dropLastSemicolon(sql: string): string {
  const lines = sql.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const code = lines[i].replace(/--.*$/, '').trimEnd();
    if (!code) continue;
    if (code.endsWith(';')) lines[i] = code.slice(0, -1) + lines[i].slice(code.length);
    break;
  }
  return lines.join('\n').trimEnd();
}

export function toDuck(tsql: string): string {
  let s = tsql.replace(/^\s*USE\s+\w+\s*;?\s*$/gim, '').replace(/^\s*GO\s*$/gim, '').trim().replace(/;\s*$/, '');
  s = dropLastSemicolon(s);   // a `;` followed only by comments
  if (/^WITH\s+(\w+)\s+AS\b/i.test(s.replace(/^(\s*--[^\n]*\n)+/, '').trimStart())) {   // a CTE that reads itself needs RECURSIVE in DuckDB
    const name = s.match(/WITH\s+(\w+)\s+AS\b/i)![1];
    const first = s.slice(s.search(/WITH\s+\w+\s+AS\b/i));
    if (/UNION\s+ALL/i.test(first) && new RegExp(`UNION\\s+ALL[\\s\\S]*?\\b(FROM|JOIN)\\s+${name}\\b`, 'i').test(first)) s = s.replace(/WITH\s+(\w+\s+AS\b)/i, 'WITH RECURSIVE $1');
  }
  // SELECT TOP n … → … LIMIT n (one TOP, in the outer query).
  const top = [...s.matchAll(/\bSELECT\s+(DISTINCT\s+)?TOP\s*\(?\s*(\d+)\s*\)?\s/gi)];
  if (top.length === 1) s = `${s.replace(top[0][0], `SELECT ${top[0][1] ?? ''}`)}\nLIMIT ${top[0][2]}`;
  s = s.replace(/\bGETDATE\s*\(\s*\)/gi, 'current_timestamp::timestamp').replace(/\bSYSDATETIME\s*\(\s*\)/gi, 'current_timestamp::timestamp');
  s = calls(s, 'ISNULL', (a) => (a.length === 2 ? `COALESCE(${a.join(', ')})` : null));
  s = calls(s, 'LEN', (a) => (a.length === 1 ? `LENGTH(${a[0]})` : null));
  s = calls(s, 'DATALENGTH', (a) => (a.length === 1 ? `LENGTH(${a[0]})` : null));
  s = calls(s, 'CHARINDEX', (a) => (a.length === 2 ? `INSTR(${a[1]}, ${a[0]})` : null));
  s = calls(s, 'DATEPART', (a) => (a.length === 2 && DATE_PART.test(a[0]) ? `DATE_PART('${a[0].toLowerCase().replace('weekday', 'dayofweek')}', ${a[1]})` : null));
  s = calls(s, 'DATENAME', (a) => (a.length !== 2 ? null : /^month$/i.test(a[0]) ? `MONTHNAME(${a[1]})` : /^weekday$/i.test(a[0]) ? `DAYNAME(${a[1]})` : DATE_PART.test(a[0]) ? `CAST(DATE_PART('${a[0].toLowerCase()}', ${a[1]}) AS VARCHAR)` : null));
  s = calls(s, 'DATETRUNC', (a) => (a.length === 2 && DATE_PART.test(a[0]) ? `DATE_TRUNC('${a[0].toLowerCase()}', ${a[1]})` : null));
  s = calls(s, 'EOMONTH', (a) => (a.length === 1 ? `LAST_DAY(${a[0]})` : null));
  s = calls(s, 'DATEADD', (a) => (a.length === 3 && DATE_PART.test(a[0]) ? `(${a[2]} + INTERVAL (${a[1]}) ${a[0].toUpperCase()})` : null));
  s = calls(s, 'DATEDIFF', (a) => (a.length === 3 && DATE_PART.test(a[0]) ? `DATE_DIFF('${a[0].toLowerCase()}', ${a[1]}, ${a[2]})` : null));
  s = calls(s, 'CONVERT', (a) => (a.length === 2 ? `CAST(${a[1]} AS ${a[0].replace(/^DATETIME2?$/i, 'TIMESTAMP')})` : null));
  s = calls(s, 'IIF', (a) => (a.length === 3 ? `CASE WHEN ${a[0]} THEN ${a[1]} ELSE ${a[2]} END` : null));
  s = calls(s, 'ISDATE', () => null);
  // String concatenation: `+` next to a text literal becomes `||`.
  s = s.replace(/('(?:[^']|'')*')\s*\+/g, '$1 ||').replace(/\+\s*('(?:[^']|'')*')/g, '|| $1');
  s = s.replace(/\bAS\s+(DATETIME2?|SMALLDATETIME)\b/gi, 'AS TIMESTAMP').replace(/\bNVARCHAR\b/gi, 'VARCHAR').replace(/\bVARCHAR\s*\(\s*MAX\s*\)/gi, 'VARCHAR');
  s = s.replace(/\[([A-Za-z_][\w ]*)\]/g, '"$1"');
  return s;
}

const norm = (x: string) => x.replace(/--[^\n]*/g, '').replace(/^\s*USE\s+\w+\s*;?\s*$/gim, '').replace(/[\s;]+/g, ' ').trim().toLowerCase();
/** Was the query really rewritten (more than a removed `USE` or `;`)? */
export const changed = (tsql: string, duck: string) => norm(tsql) !== norm(duck);

/** A read-only query (one SELECT or WITH … SELECT): the only kind that becomes a live block in a lesson. */
export function readOnly(sql: string): boolean {
  const body = sql.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, '').trim().replace(/;\s*$/, '');
  return /^(select|with)\b/i.test(body) && !body.includes(';') && !/\b(into\s+[#\w.]+\s+from|insert|update|delete|drop|alter|create|truncate|exec|merge|declare)\b/i.test(body)
    && !/\b(nom_de_la_table|colonne\d?|table\d|condition|schema\.table)\b/i.test(body);
}
