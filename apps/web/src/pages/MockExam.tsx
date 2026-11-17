import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, post, put } from '../lib/api';
import { toast } from '../lib/auth';
import { celebrate } from '../components/Celebration';
import { useHeartbeat } from '../lib/hooks';
import { isAnswered, Question, type Given } from '../components/Question';
import { BrandMark, ErrorBox, Icon, Loading } from '../components/ui';
import { askConfirm } from '../components/Dialogs';

import { t, tn } from '../i18n';
export default function MockExam() {
  const { id } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState<any>(null);
  const [i, setI] = useState(0);
  const [responses, setResponses] = useState<Record<string, Given>>({});
  const [flagged, setFlagged] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<Record<string, any>>({});
  const [now, setNow] = useState(Date.now());
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const submitted = useRef(false);
  const saveTimer = useRef<number>();
  useHeartbeat(`mock:${id}`);

  useEffect(() => {
    api(`/mock-attempts/${id}`).then((r) => {
      if (r.attempt.submitted_at) { nav(`/app/mock-exams/results/${id}`, { replace: true }); return; }
      setD(r); setResponses(r.responses ?? {}); setFlagged(r.flagged ?? []);
    }).catch(setError);
  }, [id, nav]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  const submit = useCallback(async (auto = false) => {
    if (submitted.current) return;
    const qs: any[] = d?.questions ?? [];
    const left = qs.filter((x) => !isAnswered(x, responses[x.id])).length;
    const unansweredText = () => (left ? tn(left, '{0} question is still unanswered.', '{0} questions are still unanswered.') + ' ' : '');
    if (!auto && !(await askConfirm({ title: t('Submit the exam?'), message: unansweredText() + t('You cannot change your answers afterwards.'), confirmLabel: t('Submit the exam'), cancelLabel: t('Back to the exam') }))) return;
    submitted.current = true;
    try {
      const r = await post(`/mock-attempts/${id}/submit`, { responses });
      celebrate(r.celebrations, r.achievements);
      nav(`/app/mock-exams/results/${id}`);
    } catch (e: any) { submitted.current = false; toast(e.message); }
  }, [id, nav, responses, d]);

  const remaining = d ? Math.max(0, Date.parse(d.attempt.deadline_at) - now) : 0;
  useEffect(() => { if (d && remaining === 0) submit(true); }, [d, remaining, submit]);

  const persist = (r: Record<string, Given>, f: string[]) => {
    setSaving('saving');
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => put(`/mock-attempts/${id}/responses`, { responses: r, flagged: f }).then(() => setSaving('saved')).catch(() => setSaving('error')), 500);
  };

  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  const qs = d.questions;
  const q = qs[i];
  const practice = d.attempt.mode === 'practice';
  const mm = Math.floor(remaining / 60000); const ss = Math.floor((remaining % 60000) / 1000);
  const answered = qs.filter((x: any) => isAnswered(x, responses[x.id])).length;
  const fb = feedback[q.id];
  const check = async () => { const r = await post(`/mock-attempts/${id}/check`, { question_id: q.id, given: responses[q.id] ?? [] }); setFeedback({ ...feedback, [q.id]: r }); };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="public-nav" style={{ gap: 16 }}>
        <span className="row" style={{ fontWeight: 700 }}><BrandMark size={26} /> {d.attempt.title}</span>
        <span className={`badge ${practice ? 'primary' : 'accent'}`}>{practice ? t('Practice mode') : t('Exam mode')}</span>
        <div className="grow" />
        <span className="hint" aria-live="polite">{saving === 'saving' ? t('Saving…') : saving === 'saved' ? <span className="row" style={{ gap: 4 }}><Icon name="check" size={13} /> {t('Answers saved')}</span> : saving === 'error' ? <span className="row" style={{ gap: 4 }}><Icon name="warn" size={13} /> {t('Sync issue')}</span> : ''}</span>
        {practice ? <span className="timer muted" style={{ fontSize: 13 }}><Icon name="clock" size={16} /> {t('Untimed practice')}</span> : <span className={`timer ${remaining < 5 * 60000 ? 'low' : ''}`} role="timer" aria-label={t('Time remaining')}><Icon name="clock" size={16} /> {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}</span>}
        <button className="btn btn-primary btn-sm" onClick={() => submit(false)}>{t('Submit exam')}</button>
      </header>
      <div className="page" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 260px', gap: 32, alignItems: 'start' }}>
        <main className="card" style={{ padding: '8px 32px 28px' }}>
          <Question q={{ ...q, ...(fb ? { answer: fb.answer, blanks: fb.blanks, explanation: fb.explanation, correct: fb.correct } : {}) }} index={i} value={responses[q.id] ?? []} review={!!fb}
            onChange={(v) => { const r = { ...responses, [q.id]: v }; setResponses(r); persist(r, flagged); }} />
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn btn-secondary" disabled={i === 0} onClick={() => setI(i - 1)}><Icon name="back" size={15} /> {t('Previous')}</button>
            <button className={`btn ${flagged.includes(q.id) ? 'btn-accent' : 'btn-ghost'}`} onClick={() => { const f = flagged.includes(q.id) ? flagged.filter((x) => x !== q.id) : [...flagged, q.id]; setFlagged(f); persist(responses, f); }} aria-pressed={flagged.includes(q.id)}><Icon name="flag" size={15} /> {flagged.includes(q.id) ? t('Flagged') : t('Flag for review')}</button>
            {practice && !fb && <button className="btn btn-secondary" disabled={!isAnswered(q, responses[q.id])} onClick={check}><Icon name="bulb" size={15} /> {t('Check answer')}</button>}
            <div className="grow" />
            {i < qs.length - 1 ? <button className="btn btn-primary" onClick={() => setI(i + 1)}>{t('Next')} <Icon name="arrow" size={15} /></button> : <button className="btn btn-primary" onClick={() => submit(false)}>{t('Finish')}</button>}
          </div>
        </main>
        <aside className="card stack" style={{ position: 'sticky', top: 88 }}>
          <div className="row between"><span className="eyebrow">{t('Questions')}</span><span className="num" style={{ fontWeight: 700, fontSize: 13 }}>{answered}/{qs.length}</span></div>
          <div className="q-grid">{qs.map((x: any, k: number) => (
            <button key={x.id} className={`${isAnswered(x, responses[x.id]) ? 'answered' : ''} ${flagged.includes(x.id) ? 'flagged' : ''} ${k === i ? 'current' : ''}`} onClick={() => setI(k)} aria-label={t('Question {0}{1}', k + 1, flagged.includes(x.id) ? ', flagged' : '')}>{k + 1}</button>
          ))}</div>
          <div className="hint">{t('Filled = answered · orange underline = flagged. Answers are saved automatically.')}</div>
        </aside>
      </div>
    </div>
  );
}
