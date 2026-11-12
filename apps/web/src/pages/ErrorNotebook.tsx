import { useState } from 'react';
import { patch, post, fmtDate } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { isAnswered, Question, type Given } from '../components/Question';
import { Empty, ErrorBox, Eyebrow, Loading, Metric, PageHead } from '../components/ui';

function Entry({ e, onChange }: { e: any; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState<Given | null>(null);
  const [result, setResult] = useState<any>(null);
  const [note, setNote] = useState(e.note ?? '');
  const submitRetry = async () => { const r = await post(`/me/errors/${e.id}/retry`, { given: retry }); setResult(r); onChange(); };
  return (
    <div className="card tight" style={{ opacity: e.resolved_at ? 0.75 : 1 }}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="grow stack" style={{ gap: 6 }}>
          <div className="row wrap" style={{ gap: 6 }}>
            {e.resolved_at ? <span className="badge success">Resolved</span> : <span className="badge accent">To review</span>}
            {e.skills.map((s: any) => <span key={s.id} className="badge outline">{s.name}</span>)}
            <span className="subtle" style={{ fontSize: 12 }}>× {e.occurrences} · last {fmtDate(e.last_seen_at)} · from {e.source === 'mock' ? 'mock exam' : 'quiz'}</span>
          </div>
          <strong style={{ fontSize: 15 }}>{e.question.prompt}</strong>
        </div>
        <button className="btn btn-sm btn-secondary" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Close' : 'Review'}</button>
      </div>
      {open && (
        <div style={{ marginTop: 8 }}>
          {retry === null ? (
            <>
              <Question q={{ ...e.question, correct: false }} index={0} value={e.given} review />
              <div className="field" style={{ marginTop: 8 }}><label htmlFor={`note-${e.id}`}>My note</label>
                <textarea id={`note-${e.id}`} className="textarea" value={note} onChange={(ev) => setNote(ev.target.value)} onBlur={() => patch(`/me/errors/${e.id}`, { note })} placeholder="What will you remember next time?" /></div>
              <div className="row" style={{ marginTop: 12 }}>
                <button className="btn btn-primary btn-sm" onClick={() => { setRetry([]); setResult(null); }}>Try again</button>
                <button className="btn btn-ghost btn-sm" onClick={async () => { await patch(`/me/errors/${e.id}`, { resolved: !e.resolved_at }); onChange(); }}>{e.resolved_at ? 'Reopen' : 'Mark as resolved'}</button>
              </div>
            </>
          ) : (
            <>
              <Question q={{ ...e.question, ...(result ? { answer: result.answer, blanks: result.blanks, explanation: result.explanation, correct: result.correct } : {}) }} index={0} value={retry} onChange={setRetry} review={!!result} />
              <div className="row" style={{ marginTop: 12 }}>
                {!result ? <button className="btn btn-primary btn-sm" disabled={!isAnswered(e.question, retry)} onClick={submitRetry}>Check</button>
                  : <span className={`badge ${result.correct ? 'success' : 'error'}`}>{result.correct ? 'Correct — resolved' : 'Not yet — keep it in the notebook'}</span>}
                <button className="btn btn-ghost btn-sm" onClick={() => setRetry(null)}>Back</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function ErrorNotebook() {
  useCrumbs([{ label: 'Error Notebook' }]);
  const { data, error, reload } = useApi<any>('/me/errors');
  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const [skill, setSkill] = useState<string | null>(null);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const open = data.entries.filter((e: any) => !e.resolved_at);
  const list = data.entries.filter((e: any) => (tab === 'open' ? !e.resolved_at : e.resolved_at)).filter((e: any) => !skill || e.skills.some((s: any) => s.id === skill));
  return (
    <div className="page">
      <PageHead eyebrow="Error Notebook" title="Turn mistakes into mastery." lede="Every wrong answer from quizzes and mock exams lands here with its explanation. Retry until it sticks." />
      <div className="grid g-main">
        <div className="stack">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'open'} className={tab === 'open' ? 'on' : ''} onClick={() => setTab('open')}>To review ({open.length})</button>
            <button role="tab" aria-selected={tab === 'resolved'} className={tab === 'resolved' ? 'on' : ''} onClick={() => setTab('resolved')}>Resolved ({data.entries.length - open.length})</button>
          </div>
          {skill && <div className="row"><span className="muted" style={{ fontSize: 13 }}>Filtered by skill</span><button className="chip on" onClick={() => setSkill(null)}>{data.by_skill.find((s: any) => s.id === skill)?.name} ✕</button></div>}
          {list.length ? list.map((e: any) => <Entry key={e.id} e={e} onChange={reload} />) : <div className="card"><Empty title={tab === 'open' ? 'Nothing to review' : 'No resolved entries yet'}>{tab === 'open' ? 'Wrong answers from quizzes and mock exams will appear here.' : 'Retry a question correctly to resolve it.'}</Empty></div>}
        </div>
        <aside className="stack-lg">
          <div className="card">
            <div className="grid g-2"><Metric value={open.length} label="Open mistakes" size="md" /><Metric value={data.entries.length - open.length} label="Resolved" size="md" /></div>
          </div>
          <div className="card">
            <div className="card-head"><Eyebrow>Frequent mistakes by skill</Eyebrow></div>
            {data.by_skill.length ? <ul className="list-plain">{data.by_skill.map((s: any) => (
              <li key={s.id} className="row between"><button className="btn btn-ghost btn-sm" style={{ padding: 0 }} onClick={() => setSkill(s.id)}>{s.name}</button><span className="row" style={{ gap: 6 }}>{s.open > 0 && <span className="badge accent">{s.open} open</span>}<span className="subtle num" style={{ fontSize: 12 }}>{s.total}×</span></span></li>
            ))}</ul> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>No data yet.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}
