import { useCallback, useEffect, useRef, useState } from 'react';
import { post } from '../lib/api';
import { changesDb } from '../lib/sqlText';
import { onReset, resetDb, runForCheck, runSql, schema, warmUp, type RunResult } from '../lib/duck';
import { highlight, InlineMarkdown, Markdown } from './Markdown';
import { Icon } from './ui';

import { tx } from '../i18n/tx';
import { t, t as _t } from '../i18n';
export interface SqlExercise {
  id: string; group: string; title: string; prompt: string; hint: string | null; hints: string[]; difficulty: string | null; starter: string | null; check: string | null;
  ordered: boolean; names: boolean; require: string | null; forbid: string | null; expected_columns: string[] | null;
  solved: boolean; attempts: number; code: string | null; solution?: string; explain?: string | null;
}

/** A code editor for SQL: a textarea over a highlighted copy of its text (Tab indents, Ctrl/⌘ + Enter runs). */
export type InsertFn = (text: string) => void;
export function SqlEditor({ value, onChange, onRun, label, placeholder, insertRef, autoFocus }: {
  value: string; onChange: (v: string) => void; onRun: () => void; label: string; placeholder?: string;
  /** Receives a function that inserts text at the caret (used by the "Tables" panel). */
  insertRef?: React.MutableRefObject<InsertFn | null>; autoFocus?: boolean;
}) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  useEffect(() => { if (autoFocus) ta.current?.focus({ preventScroll: true }); }, [autoFocus]);
  useEffect(() => {
    if (!insertRef) return;
    insertRef.current = (text: string) => {
      const t = ta.current;
      if (!t) return;
      const at = Math.min(caret.current ?? t.value.length, t.value.length);
      const pad = at > 0 && !/[\s(,.]$/.test(t.value.slice(0, at)) ? ' ' : '';
      t.focus({ preventScroll: true });
      // Edit the textarea itself, so the caret stays right after the inserted name.
      t.setRangeText(pad + text, at, at, 'end');
      caret.current = t.selectionStart;
      onChange(t.value);
    };
    return () => { insertRef.current = null; };
  }, [insertRef, onChange]);
  const remember = () => { caret.current = ta.current?.selectionStart ?? null; };
  // The highlighted copy sets the height (long lines wrap); the transparent textarea covers it exactly.
  return (
    <div className={`sql-editor ${value ? '' : 'empty'}`}>
      <pre aria-hidden="true"><code dangerouslySetInnerHTML={{ __html: `${highlight(value, 'sql')}\n` }} /></pre>
      <textarea ref={ta} value={value} spellCheck={false} autoCapitalize="off" autoComplete="off" aria-label={label} placeholder={placeholder}
        onChange={(e) => { onChange(e.target.value); caret.current = e.target.selectionStart; }}
        onSelect={remember} onClick={remember} onKeyUp={remember}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); onRun(); return; }
          if (e.key === 'Tab' && !e.shiftKey) {
            e.preventDefault();
            const t = e.currentTarget; const { selectionStart: a, selectionEnd: b } = t;
            onChange(value.slice(0, a) + '    ' + value.slice(b));
            requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = a + 4; caret.current = a + 4; });
          }
        }} />
    </div>
  );
}

const SHOWN = 200;
export function ResultTable({ r, label }: { r: RunResult; label?: string }) {
  if (r.error) return <div className="sql-error" role="alert"><Icon name="warn" size={16} /><pre>{r.error}</pre></div>;
  if (!r.columns.length || r.statement === 'command') {
    return <div className="sql-meta"><Icon name="check" size={14} /> {tx('{0} executed · {1} ms{2}', r.statements > 1 ? t('{0} statements', r.statements) : t('Statement'), r.ms, r.rows[0]?.[0] && r.columns[0] === 'Count' ? t(' · {0} row(s) affected', r.rows[0][0]) : '')}</div>;
  }
  return (
    <div className="sql-result">
      <div className="sql-table-wrap" tabIndex={0} role="region" aria-label={t('Query result')}>
        <table className="sql-table">
          <thead><tr>{r.columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
          <tbody>{r.rows.slice(0, SHOWN).map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j} className={v === null ? 'null' : /^-?\d+(\.\d+)?$/.test(v) ? 'num' : ''}>{v === null ? t('NULL') : v}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className="sql-meta">{tx('{0}{1} · {2} ms{3}', label && <><Icon name="check" size={13} /> {label} · </>, r.rows.length > SHOWN || r.truncated ? t('Showing {0} of {1} rows', SHOWN, r.truncated ? 'more than 1000' : r.rows.length) : t('{0} row{1}', r.rows.length, r.rows.length === 1 ? '' : 's'), r.ms, label ? t(' · run in your browser') : '')}</div>
    </div>
  );
}

function useEngineStatus() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => { let alive = true; warmUp().then(() => alive && setStatus('ready'), () => alive && setStatus('error')); return () => { alive = false; }; }, []);
  return status;
}

/**
 * A lesson example (one block): the book's query and its result, run live on the practice database.
 * "Edit" lets the learner change the query and run it again; "Original" brings the book's query back.
 */
export function SqlCell({ initial, auto = true }: { initial: string; auto?: boolean }) {
  const [code, setCode] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [busy, setBusy] = useState(false);
  const status = useEngineStatus();
  useEffect(() => onReset(() => setResult(null)), []);
  const run = async () => { setBusy(true); setResult(await runSql(code)); setBusy(false); };
  useEffect(() => { if (status === 'ready' && auto) run(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="sql-cell">
      <div className="sql-top">
        <span className="grow">{t('SQL · practice database')}</span>
        {code !== initial && <button type="button" className="btn btn-neutral btn-sm" onClick={() => { setCode(initial); setEditing(false); }}><Icon name="refresh" size={14} /> {t('Original')}</button>}
        {!editing && <button type="button" className="btn btn-neutral btn-sm" onClick={() => setEditing(true)}><Icon name="pencil" size={14} /> {t('Edit')}</button>}
        <button type="button" className="btn btn-primary btn-sm" onClick={run} disabled={busy || status !== 'ready'}><Icon name="play" size={14} /> {busy ? t('Running…') : t('Run')}</button>
      </div>
      {editing
        ? <SqlEditor value={code} onChange={setCode} onRun={run} label={t('SQL query (editable)')} autoFocus />
        : <pre className="sql-read" onDoubleClick={() => setEditing(true)}><code dangerouslySetInnerHTML={{ __html: highlight(code, 'sql') }} /></pre>}
      {status === 'loading' && !result && auto && <div className="sql-meta">{tx('{0} Running on the practice database…', <span className="spinner" aria-hidden="true" />)}</div>}
      {!auto && !result && <div className="sql-meta"><Icon name="play" size={13} /> {t('Run it, or edit it and run it again: it runs in your browser.')}</div>}
      {status === 'error' && <div className="sql-error" role="alert"><Icon name="warn" size={16} /> {t('The practice database could not be loaded. Reload the page.')}</div>}
      {result && <ResultTable r={result} label={t('Result')} />}
    </div>
  );
}

/**
 * The tables and columns of the practice database; a click inserts the name into the editor.
 * A table name closes the panel once inserted; column names keep it open (several columns in a row).
 * Escape or a click outside the panel closes it too.
 */
function TablesPanel({ onInsert, onClose }: { onInsert: InsertFn; onClose: () => void }) {
  const [tables, setTables] = useState<{ table: string; columns: { name: string; type: string }[] }[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { schema(/\/lessons\/sb/.test(window.location.pathname)).then(setTables).catch(() => setTables([])); }, []);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      const t = e.target as Element | null;
      // The "Tables" button toggles the panel itself: leave that click to it.
      if (box.current && t && !box.current.contains(t) && !t.closest('[data-tables-toggle]')) onClose();
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc); };
  }, [onClose]);
  const keep = (e: React.MouseEvent) => e.preventDefault();   // the editor keeps the focus and its caret
  return (
    <div ref={box} className="sql-tables" role="dialog" aria-label={t('Tables of the practice database')}>
      <div className="row between"><b>{t('Tables')}</b><button type="button" className="icon-btn" onClick={onClose} aria-label={t('Close the tables')}><Icon name="x" size={15} /></button></div>
      <p className="hint" style={{ margin: '2px 0 6px' }}>{t('Click a name to insert it at the cursor.')} {t('Open a table (›) to pick its columns.')}{/\/lessons\/sb/.test(window.location.pathname) ? '' : ' ' + t('Prices and amounts are in cents.')}</p>
      {!tables ? <span className="spinner" aria-hidden="true" /> : (
        <ul>
          {tables.map((t) => (
            <li key={t.table}>
              <div className="sql-tables-row">
                <button type="button" className="sql-tables-toggle" aria-expanded={open === t.table} onClick={() => setOpen(open === t.table ? null : t.table)}><Icon name={open === t.table ? 'down' : 'next'} size={13} /></button>
                <button type="button" className="sql-tables-name" onMouseDown={keep} onClick={() => { onInsert(t.table); onClose(); }} title={_t('Insert {0}', t.table)}><Icon name="table" size={14} />{t.table}</button>
              </div>
              {open === t.table && <ul className="sql-tables-cols">{t.columns.map((c) => <li key={c.name}><button type="button" onMouseDown={keep} onClick={() => onInsert(c.name)} title={_t('Insert {0}', c.name)}><span>{c.name}</span><i>{c.type}</i></button></li>)}</ul>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** What differs between the learner's result and the expected one (computed by the API). */
interface DiffRow { n?: number; cells?: (string | null)[]; mark?: 'extra' | 'missing' | 'moved'; tag?: string; bad?: number[]; gap?: boolean }
type SqlDiff =
  | { kind: 'columns'; hint: string; yours: { name: string; mark?: 'extra' }[]; expected: { name: string; mark?: 'missing' }[] }
  | { kind: 'rows' | 'values' | 'order'; hint: string; columns: { yours: string[]; expected: string[] }; yours: DiffRow[]; expected: DiffRow[]; total: { yours: number; expected: number }; matching: number };

function DiffTable({ title, columns, rows, total, side }: { title: string; columns: string[]; rows: DiffRow[]; total: number; side: 'yours' | 'expected' }) {
  return (
    <div className="sql-diff-side">
      <div className="sql-diff-title"><span>{title}</span><span>{tx('{0} row{1}', total, total === 1 ? '' : 's')}</span></div>
      <div className="sql-diff-scroll">
        <table className="sql-table sql-diff-table">
          <thead><tr><th aria-label={t('Row')} />{columns.map((c, i) => <th key={i}>{c}</th>)}<th /></tr></thead>
          <tbody>
            {!rows.length && <tr><td className="null" colSpan={columns.length + 2}>{t('No rows')}</td></tr>}
            {rows.map((r, k) => r.gap
              ? <tr key={k} className="gap"><td colSpan={columns.length + 2}>…</td></tr>
              : (
                <tr key={k} className={r.mark ?? ''}>
                  <td className="n">{r.n}</td>
                  {r.cells!.map((v, c) => <td key={c} className={`${v === null ? 'null ' : ''}${r.bad?.includes(c) ? (side === 'yours' ? 'bad' : 'good') : ''}`}>{v === null ? t('NULL') : v}</td>)}
                  <td className="t">{r.tag && <span className={`sql-diff-tag ${r.mark}`}>{r.tag}</span>}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SqlDiffPanel({ d, tables }: { d: SqlDiff; tables: boolean }) {
  const yours = tables ? t('What your tables contain') : t('Your result');
  return (
    <div className="sql-diff">
      <div className="sql-diff-why"><Icon name="bulb" size={15} /><span><b>{t('Where to look:')}</b> {d.hint}</span></div>
      {d.kind === 'columns' ? (
        <>
          <div className="sql-diff-title"><span>{tables ? t('Columns of your table') : t('Your columns')}</span></div>
          <div className="sql-diff-chips">{d.yours.map((c, i) => <span key={i} className={`sql-diff-chip ${c.mark ?? ''}`}>{c.name}</span>)}</div>
          <div className="sql-diff-title"><span>{t('Expected columns')}</span></div>
          <div className="sql-diff-chips">{d.expected.map((c, i) => <span key={i} className={`sql-diff-chip ${c.mark ?? ''}`}>{c.name}</span>)}</div>
          <p className="sql-diff-foot">{t('The rows are compared once the columns match.')}</p>
        </>
      ) : (
        <>
          <div className="sql-diff-cols">
            <DiffTable title={yours} columns={d.columns.yours} rows={d.yours} total={d.total.yours} side="yours" />
            <DiffTable title={t('Expected result')} columns={d.columns.expected} rows={d.expected} total={d.total.expected} side="expected" />
          </div>
          <p className="sql-diff-foot">{tx('Showing the differences and the rows around them · {0} matching row{1} · Run shows your whole result', d.matching, d.matching === 1 ? '' : 's')}</p>
        </>
      )}
    </div>
  );
}

/** An exercise: the learner writes the whole query, runs it and checks it (the API compares the result). */
export function SqlExerciseCard({ ex, label, onSolved, onNext }: { ex: SqlExercise; label?: string; onSolved?: (id: string) => void; onNext?: () => void }) {
  const initial = ex.code ?? ex.starter ?? '';
  const [code, setCode] = useState(initial);
  const [result, setResult] = useState<RunResult | null>(null);
  const [verdict, setVerdict] = useState<{ ok: boolean; message: string; diff?: SqlDiff } | null>(null);
  const [solution, setSolution] = useState<{ solution: string; explain: string | null } | null>(ex.solution ? { solution: ex.solution, explain: ex.explain ?? null } : null);
  const [solved, setSolved] = useState(ex.solved);
  const [attempts, setAttempts] = useState(ex.attempts);
  const [hints, setHints] = useState(0);
  const [tables, setTables] = useState(false);
  const [busy, setBusy] = useState<'' | 'run' | 'check'>('');
  const [lastRun, setLastRun] = useState<{ code: string; ok: boolean } | null>(null);
  const insert = useRef<InsertFn | null>(null);
  const closeTables = useCallback(() => setTables(false), []);
  const status = useEngineStatus();
  useEffect(() => onReset(() => setLastRun(null)), []);
  useEffect(() => { setLastRun(null); setCode(initial); setResult(null); setVerdict(null); setHints(0); setSolved(ex.solved); setAttempts(ex.attempts); setSolution(ex.solution ? { solution: ex.solution, explain: ex.explain ?? null } : null); }, [ex.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async () => { setBusy('run'); setVerdict(null); const r = await runSql(code); setResult(r); setLastRun({ code, ok: !r.error }); setBusy(''); };
  const check = async () => {
    setBusy('check');
    const t0 = performance.now();
    // Statements that change the database (create, insert…) are not run twice: if the code just ran without error,
    // only the check query is run.
    const writes = !!ex.check || changesDb(code);
    const already = !!ex.check && lastRun?.ok && lastRun.code === code;
    // Otherwise, start from the original database: a table created by an earlier attempt must not make this one fail.
    if (writes && !already) await resetDb();
    const r = await runForCheck(already ? '' : code, ex.check);
    if (!already) setLastRun({ code, ok: !r.error });
    setResult({ ...r, ms: Math.round(performance.now() - t0), truncated: false, statement: r.columns.length ? 'query' : 'command', statements: 1 });
    if (r.error) { setVerdict({ ok: false, message: r.error }); setBusy(''); return; }
    try {
      const v = await post<{ ok: boolean; message: string; diff?: SqlDiff; solution?: string; explain?: string | null }>(`/sql/${ex.id}/check`, { code, columns: r.columns, rows: r.rows });
      setVerdict(v); setAttempts((a) => a + 1);
      if (v.ok) { setSolved(true); if (v.solution) setSolution({ solution: v.solution, explain: v.explain ?? null }); onSolved?.(ex.id); }
    } catch (e: any) { setVerdict({ ok: false, message: e.message }); }
    setBusy('');
  };
  const reveal = async () => { try { setSolution(await post(`/sql/${ex.id}/solution`)); } catch (e: any) { setVerdict({ ok: false, message: e.message }); } };
  const hintList = ex.hints?.length ? ex.hints : ex.hint ? [ex.hint] : [];

  return (
    <div className={`sql-ex-body ${solved ? 'solved' : ''}`}>
      <div className="sql-q">
        <b>{label ?? ex.title}</b>{ex.difficulty === 'hard' && <span className="badge accent" style={{ marginLeft: 8 }}><Icon name="flame" size={12} /> {t('Hard')}</span>}{solved && <span className="badge success" style={{ marginLeft: 8 }}>{t('Solved')}</span>}
        <Markdown source={ex.prompt} className="prose sql-ex-prompt" />
        {(ex.require || ex.forbid || ex.check || ex.ordered) && (
          <p className="hint" style={{ margin: '4px 0 0' }}>
            {ex.require && <>{tx('Required: {0}. ', <InlineMarkdown source={ex.require} />)} </>}{ex.forbid && <>{tx('Rule: {0}. ', <InlineMarkdown source={ex.forbid} />)} </>}
            {ex.ordered && <>{t('The order of the rows is checked.')} </>}
            {ex.check && <>{t('Run all your statements: the checker then reads the tables you created.')}</>}
          </p>
        )}
      </div>
      <div className="sql-top" style={{ position: 'relative' }}>
        <button type="button" className="btn btn-neutral btn-sm" aria-expanded={tables} data-tables-toggle onClick={() => setTables(!tables)}><Icon name="table" size={14} /> {t('Tables')}</button>
        {hintList.length > 0 && hints < hintList.length && <button type="button" className="btn btn-neutral btn-sm" onClick={() => setHints(hints + 1)}><Icon name="bulb" size={14} /> {hintList.length > 1 ? t('Hint {0} of {1}', hints + 1, hintList.length) : t('Hint')}</button>}
        <span className="grow hint">{attempts ? t('{0} attempt{1}', attempts, attempts > 1 ? 's' : '') : ''}</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={run} disabled={!!busy || status !== 'ready' || !code.trim()}><Icon name="play" size={14} /> {busy === 'run' ? t('Running…') : t('Run')}</button>
        <button type="button" className="btn btn-primary btn-sm" onClick={check} disabled={!!busy || status !== 'ready' || !code.trim()}><Icon name="check" size={14} /> {busy === 'check' ? t('Checking…') : t('Check')}</button>
        {tables && <TablesPanel onInsert={(t) => insert.current?.(t)} onClose={closeTables} />}
      </div>
      {hintList.slice(0, hints).map((h, i) => <div key={i} className="sql-hint"><Icon name="bulb" size={14} /><InlineMarkdown source={h} /></div>)}
      <div className="sql-editor-label"><Icon name="code" size={14} />{tx(' Your SQL {0}', <span className="hint">{t('· write the whole query, then Run (Ctrl + Enter)')}</span>)}
        {code !== (ex.starter ?? '') && <button type="button" className="link-btn" style={{ marginLeft: 'auto', fontSize: 12.5 }} onClick={() => { setCode(ex.starter ?? ''); setVerdict(null); setResult(null); }}>{t('Clear')}</button>}
      </div>
      <SqlEditor value={code} onChange={setCode} onRun={run} label={t('Your SQL for: {0}', ex.title)} insertRef={insert} placeholder={t('Write your query here…')} />
      {status === 'loading' && <div className="sql-meta">{tx('{0} Loading the practice database…', <span className="spinner" aria-hidden="true" />)}</div>}
      {result && !verdict?.diff && <ResultTable r={result} />}
      {verdict && <div className={`sql-verdict ${verdict.ok ? 'ok' : 'ko'}`} role="status"><Icon name={verdict.ok ? 'ok' : 'info'} size={16} /> {verdict.message}{verdict.ok && onNext && <button type="button" className="btn btn-primary btn-sm" style={{ marginLeft: 'auto' }} onClick={onNext}>{t('Next exercise')} <Icon name="arrow" size={14} /></button>}</div>}
      {verdict?.diff && <SqlDiffPanel d={verdict.diff} tables={!!ex.check} />}
      {solution ? (
        <details className="sql-solution" open={!solved}>
          <summary>{solved ? t('A model answer') : t('Solution')}</summary>
          {solution.explain && <Markdown source={solution.explain} />}
          <pre data-lang="sql"><code dangerouslySetInnerHTML={{ __html: highlight(solution.solution.trim(), 'sql') }} /></pre>
        </details>
      ) : attempts >= 2 && !solved && <button type="button" className="link-btn sql-reveal" onClick={reveal}>{t('Show the solution')}</button>}
    </div>
  );
}

export function ResetDbButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-neutral btn-sm" disabled={busy} title={t('Rebuild the practice database from the book\'s setup.sql')}
      onClick={async () => { setBusy(true); await resetDb(); setBusy(false); }}>
      <Icon name="refresh" size={14} /> {busy ? t('Resetting…') : t('Reset the database')}
    </button>
  );
}
