import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { Question } from '../components/Question';
import { ErrorBox, Eyebrow, Icon, LinkButton, Loading, Ring } from '../components/ui';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
export function AreasBlock({ areas }: { areas: { strong: any[]; improve: any[] } }) {
  return (
    <div className="grid g-2">
      <div>
        <div className="eyebrow" style={{ marginBottom: 10, color: 'var(--success)' }}>{t('Strong areas')}</div>
        {areas.strong.length ? <ul className="check-list">{areas.strong.map((s) => <li key={s.id}><span className="mark-ok"><Icon name="ok" size={17} /></span><span className="grow">{s.name}</span><span className="num muted">{s.correct}/{s.total}</span></li>)}</ul> : <p className="muted" style={{ fontSize: 14 }}>{t('Keep practising — strengths appear at 75%+.')}</p>}
      </div>
      <div>
        <div className="eyebrow accent" style={{ marginBottom: 10 }}>{t('Areas to improve')}</div>
        {areas.improve.length ? <ul className="check-list">{areas.improve.map((s) => <li key={s.id}><span className="mark-next" style={{ color: 'var(--brand-accent)' }}><Icon name="arrow" size={16} /></span><span className="grow">{s.name}</span><span className="num muted">{s.correct}/{s.total}</span></li>)}</ul> : <p className="muted" style={{ fontSize: 14 }}>{t('Nothing to flag. Well done.')}</p>}
      </div>
    </div>
  );
}

export default function QuizResults() {
  const { id } = useParams();
  const { data: d, error } = useApi<any>(`/quiz-attempts/${id}`);
  const [filter, setFilter] = useState<'all' | 'wrong'>('wrong');
  useCrumbs([{ label: t('My learning plan'), to: '/app/plan' }, { label: d?.attempt.module_title ?? '…', to: d ? `/app/modules/${d.attempt.module_id}` : undefined }, { label: t('Quiz results') }]);
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  const a = d.attempt;
  const wrong = d.questions.filter((q: any) => !q.correct);
  const shown = filter === 'wrong' ? wrong : d.questions;
  return (
    <div className="page narrow">
      <section className="card" style={{ padding: 36 }}>
        <div className="result-hero">
          <Ring value={a.score_pct} size={168} stroke={12} color={a.passed ? 'var(--success)' : 'var(--brand-accent)'}>
            <div className="metric" style={{ fontSize: 44 }}>{a.score_pct}<small>%</small></div>
          </Ring>
          <div className="stack" style={{ gap: 8 }}>
            <Eyebrow tone="primary">{tx('Quiz results · {0}', a.module_title ?? a.title)}</Eyebrow>
            <h1 className="title-xl">{a.verdict}</h1>
            <div className="row wrap" style={{ gap: 18, fontSize: 15 }}>
              <span><strong className="num">{a.correct} / {a.total}</strong> <span className="muted">{t('correct answers')}</span></span>
              <span className={`badge ${a.passed ? 'success' : 'warning'}`}>{a.passed ? t('Module quiz passed') : t('Pass mark {0}%', a.pass_score)}</span>
              {a.previous_score !== null && <span className="muted">{tx('Previous attempt {0}% ({1}{2})', a.previous_score, a.score_pct - a.previous_score >= 0 ? '+' : '', a.score_pct - a.previous_score)}</span>}
            </div>
          </div>
        </div>
        <hr className="divider" style={{ margin: '28px 0' }} />
        <AreasBlock areas={d.areas} />
        <hr className="divider" style={{ margin: '28px 0' }} />
        <div className="row wrap">
          <a href="#review" className="btn btn-secondary" onClick={() => setFilter('wrong')}>{t('Review mistakes')}</a>
          <Link to={`/app/quiz/${a.quiz_id}`} className="btn btn-ghost"><Icon name="refresh" size={15} /> {t('Retake')}</Link>
          <div className="grow" />
          <LinkButton to={d.recommendation.link} icon="arrow">{d.recommendation.title}</LinkButton>
        </div>
      </section>

      <section id="review" style={{ marginTop: 28 }}>
        <div className="row between" style={{ marginBottom: 12 }}>
          <h2 className="title-md">{t('Answers & explanations')}</h2>
          <div className="row" style={{ gap: 6 }}>
            <button className={`chip ${filter === 'wrong' ? 'on' : ''}`} onClick={() => setFilter('wrong')}>{tx('Incorrect ({0})', wrong.length)}</button>
            <button className={`chip ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>{tx('All ({0})', d.questions.length)}</button>
          </div>
        </div>
        <div className="card">
          {shown.length ? shown.map((q: any) => <Question key={q.id} q={q} index={d.questions.indexOf(q)} value={q.given} review />) : <p className="muted" style={{ margin: 0 }}>{t('No mistakes — perfect score.')}</p>}
        </div>
        {wrong.length > 0 && <p className="hint" style={{ marginTop: 12 }}>{tx('Incorrect answers were added to your {0}.', <Link to="/app/errors">{t('Error Notebook')}</Link>)}</p>}
      </section>
    </div>
  );
}
