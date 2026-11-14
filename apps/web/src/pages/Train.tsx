import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, post } from '../lib/api';
import { useCrumbs } from '../components/Shell';
import { isAnswered, Question, type Given } from '../components/Question';
import { ErrorBox, Icon, Loading, Progress } from '../components/ui';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
/** Training on one exam objective: up to ten questions, one at a time, corrected at once. */
export default function Train() {
  const { id = '' } = useParams();
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState<any>(null);
  const [i, setI] = useState(0);
  const [value, setValue] = useState<Given>([]);
  const [result, setResult] = useState<any>(null);
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(0);
  useEffect(() => {
    setD(null); setI(0); setScore(0); setValue([]); setResult(null);
    api(`/objectives/${encodeURIComponent(id)}/train`).then(setD).catch(setError);
  }, [id, round]);
  const code = id.replace('CP0-', '');
  useCrumbs([{ label: t('Today'), to: '/app' }, { label: `Training on ${code}` }]);
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  const qs = d.questions;
  const q = qs[i];
  const check = async () => { const r = await post('/train/answer', { question_id: q.id, given: value }); setResult(r); if (r.correct) setScore((s) => s + 1); };
  const next = () => { setI(i + 1); setValue([]); setResult(null); window.scrollTo({ top: 0 }); };
  const pct = qs.length ? Math.round((score / qs.length) * 100) : 0;

  return (
    <div className="page train">
      <header style={{ marginBottom: 'var(--space-5)' }}>
        <div className="eyebrow primary">{tx('Training · objective {0}', code)}</div>
        <h1 className="title-lg" style={{ marginTop: 4 }}>{d.objective.text}</h1>
        {q && <div className="row" style={{ gap: 10, marginTop: 14 }}><div className="grow"><Progress value={((i + (result ? 1 : 0)) / qs.length) * 100} size="thin" /></div><span className="hint num">{tx('Question {0} of {1} · {2} right', i + 1, qs.length, score)}</span></div>}
      </header>
      {!qs.length ? <p className="muted">{t('There is no question on this objective yet.')}</p> : q ? (
        <section className="card">
          <Question key={q.id} q={{ ...q, ...(result ? { answer: result.answer, blanks: result.blanks, explanation: result.explanation, correct: result.correct } : {}) }} index={i} value={value} onChange={setValue} review={!!result} />
          <div className="row" style={{ marginTop: 16 }}>
            {result && <span className={`badge ${result.correct ? 'success' : 'error'}`}>{result.correct ? t('Correct') : t('Not yet: it goes to your Error Notebook')}</span>}
            <div className="grow" />
            {!result ? <button type="button" className="btn btn-primary" disabled={!isAnswered(q, value)} onClick={check}>{t('Check')}</button>
              : <button type="button" className="btn btn-primary" onClick={next}>{i + 1 < qs.length ? t('Next question') : t('See my result')} <Icon name="arrow" size={16} /></button>}
          </div>
        </section>
      ) : (
        <section className="card train-end">
          <div className="metric">{score}<small>/{qs.length}</small></div>
          <p className="lede" style={{ margin: '8px 0 18px' }}>{pct >= 80 ? t('Mastered level on this round. Come back in a few days to make it stick.') : t('The questions you missed are in your Error Notebook. Re-read the lesson, then train again.')}</p>
          <div className="row wrap">
            <button type="button" className="btn btn-primary" onClick={() => setRound(round + 1)}><Icon name="refresh" size={16} /> {t('Train again')}</button>
            {d.objective.modules[0] && <Link className="btn btn-secondary" to={`/app/modules/${d.objective.modules[0].id}`}>{tx('Re-read: {0}', d.objective.modules[0].title)}</Link>}
            <Link className="btn btn-neutral" to="/app">{t('Back to Today')}</Link>
          </div>
        </section>
      )}
    </div>
  );
}
