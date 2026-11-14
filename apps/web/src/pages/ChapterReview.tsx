import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { InlineMarkdown, Markdown } from '../components/Markdown';
import { ErrorBox, Icon, Loading } from '../components/ui';

import { tx } from '../i18n/tx';
import { t, t as _t } from '../i18n';
/** The review of a chapter, shown after its last lesson: the learner's numbers, the key points, the traps, then the quiz. */
export default function ChapterReview() {
  const { id } = useParams();
  const { data: d, error, reload } = useApi<any>(`/modules/${id}/review`);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  useCrumbs([{ label: t('My learning plan'), to: '/app/plan' }, { label: d?.module.title ?? '…', to: `/app/modules/${id}` }, { label: t('Review') }]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const complete = d.lessons.done === d.lessons.total;
  const traps = all ? d.traps : d.traps.slice(0, 3);
  const toggle = (t: string) => setOpen((s) => { const n = new Set(s); if (n.has(t)) n.delete(t); else n.add(t); return n; });
  const sqlLeft = d.sql ? d.sql.total - d.sql.solved : 0;
  return (
    <div className="page chapter-review">
      <section className="card">
        <div className="eyebrow primary">{complete ? t('Chapter complete') : t('Chapter review · {0} lesson{1} left', d.lessons.total - d.lessons.done, d.lessons.total - d.lessons.done === 1 ? '' : 's')}</div>
        <h1 className="title-xl" style={{ marginTop: 4 }}>{tx('{0}: your review', d.module.title)}</h1>
        <div className="review-stats">
          <Link to={`/app/modules/${id}`}><b className="num">{d.lessons.done}/{d.lessons.total}</b><span>{t('lessons read')}</span></Link>
          {d.sql && <Link to={d.sql.next_lesson ? `/app/lessons/${d.sql.next_lesson}?practice=1` : `/app/modules/${id}`}><b className="num">{d.sql.solved}/{d.sql.total}</b><span>{t('SQL exercises solved')}</span></Link>}
          {d.labs.total > 0 && <Link to="/app/labs"><b className="num">{d.labs.done}/{d.labs.total}</b><span>{tx('lab{0} completed', d.labs.total === 1 ? '' : 's')}</span></Link>}
          {d.quiz && <Link to={`/app/quiz/${d.quiz.id}`}><b className="num">{d.quiz.best == null ? '–' : `${d.quiz.best}%`}</b><span>{tx('best quiz score · pass at {0}%', d.quiz.pass_score)}</span></Link>}
          <div><b className="num">{d.traps.length}</b><span>{tx('trap{0} to know', d.traps.length === 1 ? '' : 's')}</span></div>
        </div>

        {d.key_points.length > 0 && <>
          <h2 className="title-md" style={{ marginTop: 22 }}>{t('Key points')}</h2>
          <ul className="review-points">{d.key_points.map((k: string, i: number) => <li key={i}><InlineMarkdown source={k} /></li>)}</ul>
        </>}

        {d.traps.length > 0 && <>
          <h2 className="title-md" style={{ marginTop: 22 }}>{tx('Traps of this chapter {0}', <span className="hint" style={{ fontWeight: 400 }}>{tx('· {0} of {1} · say the truth before you open one', traps.length, d.traps.length)}</span>)}</h2>
          <ul className="review-traps">
            {traps.map((t: any) => (
              <li key={t.id}>
                <button type="button" aria-expanded={open.has(t.id)} onClick={() => toggle(t.id)}><b>{_t('Trap ·')}</b> <InlineMarkdown source={t.title} /><Icon name="next" size={14} /></button>
                {open.has(t.id) && <div className="review-trap-body"><Markdown source={t.body} />{t.lesson && <Link className="hint" to={`/app/lessons/${t.lesson}`}>{_t('Read the section')}</Link>}</div>}
              </li>
            ))}
          </ul>
          {d.traps.length > 3 && <button type="button" className="link-btn" onClick={() => setAll(!all)}>{all ? t('Show fewer traps') : t('Show the {0} traps', d.traps.length)}</button>}
        </>}

        <div className="row wrap review-actions">
          {d.quiz && <Link className={`btn ${d.quiz.passed ? 'btn-secondary' : 'btn-primary'}`} to={`/app/quiz/${d.quiz.id}`}>{tx('{0} the chapter quiz · {1} questions', d.quiz.best == null ? t('Take') : t('Retake'), d.quiz.questions)}</Link>}
          {d.traps.length > 0 && <Link className="btn btn-secondary" to={`/app/practice?module=${id}`}>{tx('Review the {0} trap{1}', d.traps.length, d.traps.length === 1 ? '' : 's')}</Link>}
          {sqlLeft > 0 && d.sql.next_lesson && <Link className="btn btn-secondary" to={`/app/lessons/${d.sql.next_lesson}?practice=1`}>{tx('Finish the {0} exercise{1} left', sqlLeft, sqlLeft === 1 ? '' : 's')}</Link>}
          {d.labs.total > d.labs.done && <Link className="btn btn-secondary" to="/app/labs">{t('Open the lab')}</Link>}
          <span className="grow" />
          {d.next && <Link className="hint" to={`/app/modules/${d.next.id}`}>{tx('Next: {0}', d.next.title)} <Icon name="arrow" size={13} /></Link>}
        </div>
      </section>
    </div>
  );
}
