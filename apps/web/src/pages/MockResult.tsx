import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { fmtDate } from '../lib/api';
import { useCrumbs } from '../components/Shell';
import { Question } from '../components/Question';
import { ErrorBox, Eyebrow, LinkButton, Loading, Progress, Ring } from '../components/ui';
import { AreasBlock } from './QuizResults';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
export default function MockResult() {
  const { id } = useParams();
  const { data: d, error } = useApi<any>(`/mock-attempts/${id}`);
  const [showAll, setShowAll] = useState(false);
  useCrumbs([{ label: t('Certification Center'), to: '/app/certification' }, { label: t('Mock exams'), to: '/app/mock-exams' }, { label: t('Results') }]);
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  if (!d.attempt.submitted_at) return <ErrorBox error={new Error(t('This attempt is still in progress.'))} />;
  const a = d.attempt;
  const prev = d.previous[0];
  const wrong = d.questions.filter((q: any) => !q.correct);
  return (
    <div className="page narrow">
      <section className="card" style={{ padding: 36 }}>
        <div className="result-hero">
          <Ring value={a.score_pct} size={168} stroke={12} color={a.passed ? 'var(--success)' : 'var(--brand-accent)'}><div className="metric" style={{ fontSize: 44 }}>{a.score_pct}<small>%</small></div></Ring>
          <div className="stack" style={{ gap: 8 }}>
            <Eyebrow tone="primary">{tx('Mock exam results · {0} mode', a.mode)}</Eyebrow>
            <h1 className="title-xl">{a.verdict}</h1>
            <div className="row wrap" style={{ gap: 18, fontSize: 15 }}>
              <span><strong className="num">{a.correct} / {a.total}</strong> <span className="muted">{t('correct answers')}</span></span>
              <span className={`badge ${a.passed ? 'success' : 'warning'}`}>{a.passed ? t('Above the pass mark') : t('Pass mark {0}%', a.pass_score)}</span>
              <span className="muted">{fmtDate(a.submitted_at, true)}</span>
            </div>
            {prev && <span className="muted">{tx('Compared with your previous mock ({0}%): {1}', prev.score_pct, <strong style={{ color: a.score_pct >= prev.score_pct ? 'var(--success)' : 'var(--error)' }}>{tx('{0}{1} pts', a.score_pct - prev.score_pct >= 0 ? '+' : '', a.score_pct - prev.score_pct)}</strong>)}</span>}
          </div>
        </div>
      </section>

      <section className="card" style={{ marginTop: 20 }}>
        <div className="card-head"><Eyebrow>{t('Analysis by domain')}</Eyebrow></div>
        <table className="table">
          <thead><tr><th>{t('Domain')}</th><th>{t('Result')}</th><th style={{ width: '35%' }}></th>{prev && <th style={{ textAlign: 'right' }}>{t('Previous')}</th>}</tr></thead>
          <tbody>{d.domains.map((dm: any) => (
            <tr key={dm.id}>
              <td><span className="mono subtle" style={{ fontSize: 12 }}>{dm.code}</span> {dm.name}</td>
              <td className="num">{dm.total ? `${dm.correct}/${dm.total}` : '—'}</td>
              <td>{dm.total ? <div className="row" style={{ gap: 10 }}><div className="grow"><Progress value={dm.pct} size="thin" tone={dm.pct >= 75 ? 'success' : dm.pct < 50 ? 'accent' : undefined} /></div><strong className="num" style={{ fontSize: 13 }}>{dm.pct}%</strong></div> : <span className="subtle">{t('not covered')}</span>}</td>
              {prev && <td className="num muted" style={{ textAlign: 'right' }}>{prev.domain_scores?.[dm.id]?.pct ?? '—'}{prev.domain_scores?.[dm.id] ? '%' : ''}</td>}
            </tr>
          ))}</tbody>
        </table>
      </section>

      <section className="card" style={{ marginTop: 20 }}>
        <AreasBlock areas={d.areas} />
        <hr className="divider" />
        <div className="row"><LinkButton to="/app/errors" variant="secondary">{t('Review mistakes in the Error Notebook')}</LinkButton><div className="grow" /><LinkButton to="/app/certification" icon="arrow">{t('Back to the Certification Center')}</LinkButton></div>
      </section>

      <section style={{ marginTop: 28 }}>
        <div className="row between" style={{ marginBottom: 12 }}>
          <h2 className="title-md">{t('Detailed results')}</h2>
          <button className="chip" onClick={() => setShowAll(!showAll)}>{showAll ? t('Only incorrect ({0})', wrong.length) : t('Show all {0}', d.questions.length)}</button>
        </div>
        <div className="card">{(showAll ? d.questions : wrong).map((q: any) => <Question key={q.id} q={q} index={d.questions.indexOf(q)} value={q.given} review />)}</div>
      </section>
    </div>
  );
}
