import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, post, put } from '../lib/api';
import { toast } from '../lib/auth';
import { celebrate } from '../components/Celebration';
import { useHeartbeat } from '../lib/hooks';
import { isAnswered, Question, type Given } from '../components/Question';
import { Verdict } from '../components/Verdict';
import { BrandMark, ErrorBox, Icon, Loading } from '../components/ui';
import { askConfirm } from '../components/Dialogs';

import { tx } from '../i18n/tx';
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
  const [view, setView] = useState<'q' | 'review'>('q');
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
      const r = await post(`/mock-attempts/${id}/submit`, { responses, checked: Object.keys(feedback) });
      celebrate(r.celebrations, r.achievements);
      nav(`/app/mock-exams/results/${id}`);
    } catch (e: any) { submitted.current = false; toast(e.message); }
  }, [id, nav, responses, d, feedback]);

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
  const hh = Math.floor(remaining / 3600000); const mm = Math.floor((remaining % 3600000) / 60000); const ss = Math.floor((remaining % 60000) / 1000);
  const clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  const answered = qs.filter((x: any) => isAnswered(x, responses[x.id])).length;
  const fb = feedback[q.id];
  const check = async () => { const r = await post(`/mock-attempts/${id}/check`, { question_id: q.id, given: responses[q.id] ?? [] }); setFeedback({ ...feedback, [q.id]: r }); };
  const toggleFlag = () => { const f = flagged.includes(q.id) ? flagged.filter((x) => x !== q.id) : [...flagged, q.id]; setFlagged(f); persist(responses, f); };
  const unanswered = qs.filter((x: any) => !isAnswered(x, responses[x.id]));
  const flaggedQs = qs.filter((x: any) => flagged.includes(x.id));
  const jump = (x: any) => { setI(qs.indexOf(x)); setView('q'); };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="public-nav" style={{ gap: 16 }}>
        <span className="row" style={{ fontWeight: 700 }}><BrandMark size={26} /> {d.attempt.title}</span>
        <span className={`badge ${practice ? 'primary' : 'accent'}`}>{practice ? t('Practice mode') : t('Exam mode')}</span>
        <span className="hint exam-sub">{practice ? t('Correction after each answer') : t('No correction until the end')}</span>
        <div className="grow" />
        <span className="hint" aria-live="polite">{saving === 'saving' ? t('Saving…') : saving === 'saved' ? <span className="row" style={{ gap: 4 }}><Icon name="check" size={13} /> {t('Answers saved')}</span> : saving === 'error' ? <span className="row" style={{ gap: 4 }}><Icon name="warn" size={13} /> {t('Sync issue')}</span> : ''}</span>
        {practice ? <span className="timer muted" style={{ fontSize: 13 }}><Icon name="clock" size={16} /> {t('Untimed practice')}</span> : <span className={`timer exam-clock ${remaining < 5 * 60000 ? 'low' : ''}`} role="timer" aria-label={t('Time remaining')}>{clock}</span>}
        <span className="muted exam-pos">{view === 'review' ? tx('{0} of {1} answered', answered, qs.length) : tx('Question {0} of {1}', i + 1, qs.length)}</span>
      </header>

      {view === 'review' ? (
        <div className="page narrow exam-main">
          <h1 className="title-xl">{t('Review before you submit')}</h1>
          <p style={{ margin: '8px 0 20px' }}>{tx('You answered {0} of {1} questions.', answered, qs.length)}{!practice && <> {t('The timer is still running.')}</>}</p>
          <div className="stack" style={{ gap: 22 }}>
            <section className="stack" style={{ gap: 8 }}>
              <h2 className="title-md">{tx('Not answered ({0})', unanswered.length)}</h2>
              {unanswered.length ? <div className="row wrap" style={{ gap: 8 }}>{unanswered.map((x: any) => <button key={x.id} className="btn btn-secondary btn-sm" onClick={() => jump(x)}>{tx('Question {0}', qs.indexOf(x) + 1)}</button>)}</div> : <p className="muted" style={{ margin: 0 }}>{t('Every question has an answer.')}</p>}
              {unanswered.length > 0 && <p className="hint" style={{ margin: 0 }}>{t('A blank answer is always wrong. Choose your best guess: there is no penalty.')}</p>}
            </section>
            <section className="stack" style={{ gap: 8 }}>
              <h2 className="title-md">{tx('Flagged for review ({0})', flaggedQs.length)}</h2>
              {flaggedQs.length ? <div className="row wrap" style={{ gap: 8 }}>{flaggedQs.map((x: any) => <button key={x.id} className="btn btn-accent btn-sm" onClick={() => jump(x)}>{tx('Question {0}', qs.indexOf(x) + 1)}</button>)}</div> : <p className="muted" style={{ margin: 0 }}>{t('No flagged question.')}</p>}
            </section>
            <div className="row" style={{ gap: 10 }}>
              <button className="btn btn-primary btn-lg" onClick={() => submit(false)}>{t('Submit the exam')}</button>
              <button className="btn btn-secondary btn-lg" onClick={() => setView('q')}>{t('Back to the questions')}</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="page narrow exam-main">
          <div className="card" style={{ padding: '8px 32px 28px' }}>
            <Question q={{ ...q, ...(fb ? { answer: fb.answer, blanks: fb.blanks, explanation: fb.explanation, correct: fb.correct } : {}) }} index={i} value={responses[q.id] ?? []} review={!!fb}
              onChange={(v) => { const r = { ...responses, [q.id]: v }; setResponses(r); persist(r, flagged); }} />
            {fb && <Verdict correct={fb.correct} notebookId={fb.notebook_id} />}
            {practice && !fb && <div className="row" style={{ marginTop: 16 }}><button className="btn btn-primary" disabled={!isAnswered(q, responses[q.id])} onClick={check}><Icon name="check" size={15} /> {t('Check answer')}</button></div>}
          </div>
        </div>
      )}

      <div className="exam-bar">
        <button className={`btn ${flagged.includes(q.id) && view === 'q' ? 'btn-accent' : 'btn-secondary'}`} disabled={view === 'review'} aria-pressed={flagged.includes(q.id)} onClick={toggleFlag}><Icon name="flag" size={15} /> {flagged.includes(q.id) ? t('Flagged') : t('Flag for review')}</button>
        <button className={`btn ${view === 'review' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setView(view === 'review' ? 'q' : 'review')}>{t('All questions')} <span className="num">{answered}/{qs.length}</span></button>
        <div className="grow" />
        <button className="btn btn-secondary" disabled={i === 0 || view === 'review'} onClick={() => setI(i - 1)}><Icon name="back" size={15} /> {t('Previous')}</button>
        {i < qs.length - 1 || view === 'review'
          ? <button className="btn btn-primary" disabled={view === 'review' || i >= qs.length - 1} onClick={() => setI(i + 1)}>{t('Next')} <Icon name="arrow" size={15} /></button>
          : <button className="btn btn-primary" onClick={() => setView('review')}>{t('Review and submit')} <Icon name="arrow" size={15} /></button>}
      </div>
    </div>
  );
}
