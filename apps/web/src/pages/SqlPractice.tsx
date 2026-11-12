import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { onChange, onReset, schema } from '../lib/duck';
import { useCrumbs } from '../components/Shell';
import { insertIntoEditor, ResetDbButton, SqlExerciseCard, type SqlExercise } from '../components/SqlRunner';
import { ErrorBox, Icon, Loading } from '../components/ui';

interface Data { groups: { id: number; lesson: string; title: string }[]; exercises: SqlExercise[] }

/** The practice database: tables and columns (click a table to copy its name). */
function Schema() {
  const [tables, setTables] = useState<{ table: string; columns: { name: string; type: string }[] }[] | null>(null);
  const [open, setOpen] = useState<string | null>('jaffle_shop.customers');
  const [copied, setCopied] = useState<string | null>(null);
  const load = () => { schema().then(setTables).catch(() => setTables([])); };
  useEffect(() => { load(); const a = onReset(load); const b = onChange(load); return () => { a(); b(); }; }, []);
  return (
    <aside className="card sql-schema" aria-label="Practice database">
      <div className="row between"><b>Practice database</b><button type="button" className="icon-btn" onClick={load} aria-label="Refresh the tables" title="Refresh the tables"><Icon name="refresh" size={15} /></button></div>
      <p className="hint" style={{ margin: '2px 0 8px' }}>The book's shop data (prices and amounts in cents). Click <b>Insert</b> or a column to add its name to your SQL.</p>
      {!tables ? <p className="hint row" style={{ gap: 8 }}><span className="spinner" aria-hidden="true" /> Loading…</p> : (
        <ul className="schema-list">
          {tables.map((t) => (
            <li key={t.table}>
              <div className="schema-table">
                <button type="button" className="schema-toggle" aria-expanded={open === t.table} onClick={() => setOpen(open === t.table ? null : t.table)}>
                  <Icon name={open === t.table ? 'down' : 'next'} size={14} /><Icon name="table" size={15} /><span>{t.table}</span>
                </button>
                <button type="button" className="schema-copy" onMouseDown={(e) => e.preventDefault()} title={`Insert ${t.table} into your SQL`} onClick={() => { insertIntoEditor(t.table); setCopied(t.table); setTimeout(() => setCopied(null), 1200); }}>{copied === t.table ? 'Inserted' : 'Insert'}</button>
              </div>
              {open === t.table && <ul className="schema-cols">{t.columns.map((c) => <li key={c.name}><button type="button" onMouseDown={(e) => e.preventDefault()} title={`Insert ${c.name} into your SQL`} onClick={() => insertIntoEditor(c.name)}><span>{c.name}</span><i>{c.type}</i></button></li>)}</ul>}
            </li>
          ))}
        </ul>
      )}
      <ResetDbButton />
    </aside>
  );
}

/** The SQL labs of Chapter 4 as exercises, on the practice database running in the browser (DuckDB-WASM). */
export default function SqlPractice() {
  useCrumbs([{ label: 'SQL practice' }]);
  const { data, error, reload } = useApi<Data>('/sql');
  const [params, setParams] = useSearchParams();
  const [current, setCurrent] = useState<string | null>(params.get('ex'));
  const group = Number(params.get('group')) || null;
  useEffect(() => {
    if (!data || current) return;
    const pool = group ? data.exercises.filter((e) => e.group === group) : data.exercises;
    setCurrent((pool.find((e) => !e.solved) ?? pool[0])?.id ?? null);
  }, [data, group, current]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const ex = data.exercises.find((e) => e.id === current) ?? data.exercises[0];
  const solved = data.exercises.filter((e) => e.solved).length;
  const g = data.groups.find((x) => x.id === ex.group)!;
  const inGroup = data.exercises.filter((e) => e.group === ex.group);
  const next = data.exercises[data.exercises.indexOf(ex) + 1];
  const pick = (id: string) => { setCurrent(id); setParams({ ex: id }, { replace: true }); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  return (
    <div className="page sql-page">
      <header style={{ marginBottom: 'var(--space-4)' }}>
        <div className="eyebrow">Chapter 4 · The book's SQL labs, in your browser</div>
        <h1 className="title-xl">SQL practice</h1>
      </header>
      <div className="sql-grid">
        <Schema />
        <div className="stack sql-main" style={{ minWidth: 0, gap: 12 }}>
          <div className="row between wrap hint" style={{ gap: 8 }}>
            <span>Lab {g.id} · {g.title} · exercise {inGroup.indexOf(ex) + 1} of {inGroup.length}</span>
            <Link to={`/app/lessons/${g.lesson}`}>Read the lesson</Link>
          </div>
          <SqlExerciseCard key={ex.id} ex={ex} onSolved={reload} primary />
          {next && <button type="button" className="btn btn-neutral" style={{ alignSelf: 'flex-end' }} onClick={() => pick(next.id)}>Next: {next.title} <Icon name="arrow" size={15} /></button>}
        </div>
        <aside className="card sql-list" aria-label="Exercises">
          <b>Exercises · {solved} of {data.exercises.length}</b>
          {data.groups.map((grp) => (
            <div key={grp.id}>
              <div className="sql-group">Lab {grp.id} · {grp.title}</div>
              <ul>
                {data.exercises.filter((e) => e.group === grp.id).map((e) => (
                  <li key={e.id}>
                    <button type="button" className={`sql-item ${e.id === ex.id ? 'on' : ''} ${e.solved ? 'solved' : ''}`} aria-current={e.id === ex.id ? 'true' : undefined} onClick={() => pick(e.id)}>
                      <span className="sql-mark" aria-hidden="true"><Icon name={e.solved ? 'ok' : e.id === ex.id ? 'next' : 'dot'} size={e.solved || e.id === ex.id ? 17 : 9} /></span>
                      <span>{e.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
