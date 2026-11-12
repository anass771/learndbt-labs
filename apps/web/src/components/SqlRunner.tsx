import { useEffect, useRef, useState } from 'react';
import { post } from '../lib/api';
import { onReset, resetDb, runForCheck, runSql, warmUp, type RunResult } from '../lib/duck';
import { highlight, InlineMarkdown, Markdown } from './Markdown';
import { Icon } from './ui';

export interface SqlExercise {
  id: string; group: number; title: string; prompt: string; hint: string | null; starter: string | null; check: string | null;
  ordered: boolean; names: boolean; require: string | null; forbid: string | null; expected_columns: string[] | null;
  solved: boolean; attempts: number; code: string | null; solution?: string; explain?: string | null;
}

/** Blanks to complete (____) stand out in the editor. */
const BLANK = '____';
const withBlanks = (html: string) => html.replace(/_{4}/g, '<mark class="sql-blank">____</mark>');

/** Inserts text into the SQL editor that listens (the exercise of the SQL practice page), at its caret. */
export const insertIntoEditor = (text: string) => window.dispatchEvent(new CustomEvent('ldl-sql-insert', { detail: text }));

/** A code editor for SQL: a textarea over a highlighted copy of its text (Tab indents, Ctrl/⌘ + Enter runs). */
export function SqlEditor({ value, onChange, onRun, label, placeholder, insertTarget, autoFocus }: {
  value: string; onChange: (v: string) => void; onRun: () => void; label: string; placeholder?: string; insertTarget?: boolean; autoFocus?: boolean;
}) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  useEffect(() => { if (autoFocus) ta.current?.focus({ preventScroll: true }); }, [autoFocus]);
  useEffect(() => {
    if (!insertTarget) return;
    const onInsert = (e: Event) => {
      const t = ta.current;
      if (!t) return;
      const text = String((e as CustomEvent).detail ?? '');
      const at = Math.min(caret.current ?? t.value.length, t.value.length);
      const pad = at > 0 && !/[\s(,.]$/.test(t.value.slice(0, at)) ? ' ' : '';
      t.focus({ preventScroll: true });
      // Edit the textarea itself, so the caret stays right after the inserted name.
      t.setRangeText(pad + text, at, at, 'end');
      caret.current = t.selectionStart;
      onChange(t.value);
    };
    window.addEventListener('ldl-sql-insert', onInsert);
    return () => window.removeEventListener('ldl-sql-insert', onInsert);
  }, [insertTarget, onChange]);
  const remember = () => { caret.current = ta.current?.selectionStart ?? null; };
  // The highlighted copy sets the height (long lines wrap); the transparent textarea covers it exactly.
  return (
    <div className={`sql-editor ${value ? '' : 'empty'}`}>
      <pre aria-hidden="true"><code dangerouslySetInnerHTML={{ __html: `${withBlanks(highlight(value, 'sql'))}\n` }} /></pre>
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
    return <div className="sql-meta"><Icon name="check" size={14} /> {r.statements > 1 ? `${r.statements} statements` : 'Statement'} executed · {r.ms} ms{r.rows[0]?.[0] && r.columns[0] === 'Count' ? ` · ${r.rows[0][0]} row(s) affected` : ''}</div>;
  }
  return (
    <div className="sql-result">
      <div className="sql-table-wrap" tabIndex={0} role="region" aria-label="Query result">
        <table className="sql-table">
          <thead><tr>{r.columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
          <tbody>{r.rows.slice(0, SHOWN).map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j} className={v === null ? 'null' : /^-?\d+(\.\d+)?$/.test(v) ? 'num' : ''}>{v === null ? 'NULL' : v}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className="sql-meta">{label && <><Icon name="check" size={13} /> {label} · </>}{r.rows.length > SHOWN || r.truncated ? `Showing ${SHOWN} of ${r.truncated ? 'more than 1000' : r.rows.length} rows` : `${r.rows.length} row${r.rows.length === 1 ? '' : 's'}`} · {r.ms} ms{label ? ' · run in your browser' : ''}</div>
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
export function SqlCell({ initial }: { initial: string }) {
  const [code, setCode] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [busy, setBusy] = useState(false);
  const status = useEngineStatus();
  useEffect(() => onReset(() => setResult(null)), []);
  const run = async () => { setBusy(true); setResult(await runSql(code)); setBusy(false); };
  useEffect(() => { if (status === 'ready') run(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="sql-cell">
      <div className="sql-top">
        <span className="grow">SQL · practice database</span>
        {code !== initial && <button type="button" className="btn btn-neutral btn-sm" onClick={() => { setCode(initial); setEditing(false); }}><Icon name="refresh" size={14} /> Original</button>}
        {!editing && <button type="button" className="btn btn-neutral btn-sm" onClick={() => setEditing(true)}><Icon name="pencil" size={14} /> Edit</button>}
        <button type="button" className="btn btn-primary btn-sm" onClick={run} disabled={busy || status !== 'ready'}><Icon name="play" size={14} /> {busy ? 'Running…' : 'Run'}</button>
      </div>
      {editing
        ? <SqlEditor value={code} onChange={setCode} onRun={run} label="SQL query (editable)" autoFocus />
        : <pre className="sql-read" onDoubleClick={() => setEditing(true)}><code dangerouslySetInnerHTML={{ __html: highlight(code, 'sql') }} /></pre>}
      {status === 'loading' && !result && <div className="sql-meta"><span className="spinner" aria-hidden="true" /> Running on the practice database…</div>}
      {status === 'error' && <div className="sql-error" role="alert"><Icon name="warn" size={16} /> The practice database could not be loaded. Reload the page.</div>}
      {result && <ResultTable r={result} label="Result" />}
    </div>
  );
}

/** An exercise: write SQL, run it, check it (the API compares the result with the expected one). */
export function SqlExerciseCard({ ex, index, total, onSolved, primary }: { ex: SqlExercise; index?: number; total?: number; onSolved?: (id: string) => void; primary?: boolean }) {
  // In the lessons the query is given with blanks (____) to fill in; on the SQL practice page the learner writes it all
  // (a starter without blanks, such as the legacy query to refactor, is given on both).
  const template = primary && ex.starter?.includes(BLANK) ? '' : ex.starter ?? '';
  const initial = ex.code ?? template;
  const [code, setCode] = useState(initial);
  const [result, setResult] = useState<RunResult | null>(null);
  const [verdict, setVerdict] = useState<{ ok: boolean; message: string } | null>(null);
  const [solution, setSolution] = useState<{ solution: string; explain: string | null } | null>(ex.solution ? { solution: ex.solution, explain: ex.explain ?? null } : null);
  const [solved, setSolved] = useState(ex.solved);
  const [attempts, setAttempts] = useState(ex.attempts);
  const [hint, setHint] = useState(false);
  const [busy, setBusy] = useState<'' | 'run' | 'check'>('');
  const [lastRun, setLastRun] = useState<{ code: string; ok: boolean } | null>(null);
  const status = useEngineStatus();
  useEffect(() => onReset(() => setLastRun(null)), []);
  useEffect(() => { setLastRun(null); setCode(initial); setResult(null); setVerdict(null); setHint(false); setSolved(ex.solved); setAttempts(ex.attempts); setSolution(ex.solution ? { solution: ex.solution, explain: ex.explain ?? null } : null); }, [ex.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const blanks = code.includes(BLANK);
  const blankMessage = { ok: false, message: 'Complete every blank (____) first: replace it with the right SQL.' };
  const run = async () => {
    if (blanks) { setVerdict(blankMessage); return; }
    setBusy('run'); setVerdict(null); const r = await runSql(code); setResult(r); setLastRun({ code, ok: !r.error }); setBusy('');
  };
  const check = async () => {
    if (blanks) { setVerdict(blankMessage); return; }
    setBusy('check');
    const t0 = performance.now();
    // Statements that change the database (create, insert…) are not run twice: if the code just ran without error,
    // only the check query is run.
    const already = !!ex.check && lastRun?.ok && lastRun.code === code;
    const r = await runForCheck(already ? '' : code, ex.check);
    if (!already) setLastRun({ code, ok: !r.error });
    const shown: RunResult = { ...r, rows: r.rows, ms: Math.round(performance.now() - t0), truncated: false, statement: r.columns.length ? 'query' : 'command', statements: 1 };
    setResult(shown);
    if (r.error) { setVerdict({ ok: false, message: r.error }); setBusy(''); return; }
    try {
      const v = await post<{ ok: boolean; message: string; solution?: string; explain?: string | null }>(`/sql/${ex.id}/check`, { code, columns: r.columns, rows: r.rows });
      setVerdict(v); setAttempts((a) => a + 1);
      if (v.ok) { setSolved(true); if (v.solution) setSolution({ solution: v.solution, explain: v.explain ?? null }); onSolved?.(ex.id); }
    } catch (e: any) { setVerdict({ ok: false, message: e.message }); }
    setBusy('');
  };
  const reveal = async () => { try { setSolution(await post(`/sql/${ex.id}/solution`)); } catch (e: any) { setVerdict({ ok: false, message: e.message }); } };

  return (
    <section className={`sql-ex ${solved ? 'solved' : ''}`} aria-label={`Exercise: ${ex.title}`}>
      <div className="sql-ex-head">
        <span className="sql-ex-tile" aria-hidden="true"><Icon name={solved ? 'check' : 'database'} size={16} /></span>
        <div className="grow">
          <b>{index !== undefined && total ? `Your turn · ${index + 1} of ${total} · ` : ''}{ex.title}{solved && <span className="badge success" style={{ marginLeft: 8 }}>Solved</span>}</b>
          <Markdown source={ex.prompt} className="prose sql-ex-prompt" />
          {(ex.require || ex.forbid || ex.check) && (
            <p className="hint" style={{ margin: '4px 0 0' }}>
              {ex.require && <>Required: <InlineMarkdown source={ex.require} />. </>}{ex.forbid && <>Rule: <InlineMarkdown source={ex.forbid} />. </>}
              {ex.check && <>Run all your statements: the checker then reads the tables you created.</>}
            </p>
          )}
        </div>
      </div>
      <div className="sql-top">
        <span className="grow hint">DuckDB in your browser{attempts ? ` · ${attempts} attempt${attempts > 1 ? 's' : ''}` : ''}</span>
        {ex.hint && <button type="button" className="btn btn-neutral btn-sm" aria-expanded={hint} onClick={() => setHint(!hint)}><Icon name="bulb" size={14} /> Hint</button>}
        <button type="button" className="btn btn-secondary btn-sm" onClick={run} disabled={!!busy || status !== 'ready' || !code.trim()}><Icon name="play" size={14} /> {busy === 'run' ? 'Running…' : 'Run'}</button>
        <button type="button" className="btn btn-primary btn-sm" onClick={check} disabled={!!busy || status !== 'ready' || !code.trim()}><Icon name="check" size={14} /> {busy === 'check' ? 'Checking…' : 'Check'}</button>
      </div>
      {hint && ex.hint && <div className="sql-hint"><Icon name="bulb" size={14} /><InlineMarkdown source={ex.hint} /></div>}
      <div className="sql-editor-label">
        <Icon name="code" size={14} /> Your SQL <span className="hint">· {template.includes(BLANK) ? 'complete the blanks ____, then Run (Ctrl + Enter)' : 'type here, then Run (Ctrl + Enter)'}</span>
        {code !== template && <button type="button" className="link-btn" style={{ marginLeft: 'auto', fontSize: 12.5 }} onClick={() => { setCode(template); setVerdict(null); setResult(null); }}>Start again</button>}
      </div>
      <SqlEditor value={code} onChange={setCode} onRun={run} label={`Your SQL for: ${ex.title}`} insertTarget={primary} autoFocus={primary}
        placeholder={primary ? 'Write your query here…  Click a table or a column on the left to insert its name.' : 'Write your query here…'} />
      {status === 'loading' && <div className="sql-meta"><span className="spinner" aria-hidden="true" /> Loading the practice database…</div>}
      {result && <ResultTable r={result} />}
      {verdict && <div className={`sql-verdict ${verdict.ok ? 'ok' : 'ko'}`} role="status"><Icon name={verdict.ok ? 'ok' : 'info'} size={16} /> {verdict.message}</div>}
      {solution ? (
        <details className="sql-solution" open={!solved}>
          <summary>{solved ? 'A model answer' : 'Solution'}</summary>
          {solution.explain && <Markdown source={solution.explain} />}
          <pre data-lang="sql"><code dangerouslySetInnerHTML={{ __html: highlight(solution.solution.trim(), 'sql') }} /></pre>
        </details>
      ) : attempts >= 2 && !solved && <button type="button" className="link-btn sql-reveal" onClick={reveal}>Show the solution</button>}
    </section>
  );
}

export function ResetDbButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-neutral btn-sm" disabled={busy} title="Rebuild the practice database from the book's setup.sql"
      onClick={async () => { setBusy(true); await resetDb(); setBusy(false); }}>
      <Icon name="refresh" size={14} /> {busy ? 'Resetting…' : 'Reset the database'}
    </button>
  );
}
