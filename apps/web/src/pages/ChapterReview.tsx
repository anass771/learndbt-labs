import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { InlineMarkdown, Markdown } from '../components/Markdown';
import { ErrorBox, Icon, Loading } from '../components/ui';

/** The review of a chapter, shown after its last lesson: the learner's numbers, the key points, the traps, then the quiz. */
export default function ChapterReview() {
  const { id } = useParams();
  const { data: d, error, reload } = useApi<any>(`/modules/${id}/review`);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  useCrumbs([{ label: 'My learning plan', to: '/app/plan' }, { label: d?.module.title ?? '…', to: `/app/modules/${id}` }, { label: 'Review' }]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const complete = d.lessons.done === d.lessons.total;
  const traps = all ? d.traps : d.traps.slice(0, 3);
  const toggle = (t: string) => setOpen((s) => { const n = new Set(s); if (n.has(t)) n.delete(t); else n.add(t); return n; });
  const sqlLeft = d.sql ? d.sql.total - d.sql.solved : 0;
  return (
    <div className="page chapter-review">
      <section className="card">
        <div className="eyebrow primary">{complete ? 'Chapter complete' : `Chapter review · ${d.lessons.total - d.lessons.done} lesson${d.lessons.total - d.lessons.done === 1 ? '' : 's'} left`}</div>
        <h1 className="title-xl" style={{ marginTop: 4 }}>{d.module.title}: your review</h1>
        <div className="review-stats">
          <Link to={`/app/modules/${id}`}><b className="num">{d.lessons.done}/{d.lessons.total}</b><span>lessons read</span></Link>
          {d.sql && <Link to={d.sql.next_lesson ? `/app/lessons/${d.sql.next_lesson}?practice=1` : `/app/modules/${id}`}><b className="num">{d.sql.solved}/{d.sql.total}</b><span>SQL exercises solved</span></Link>}
          {d.labs.total > 0 && <Link to="/app/labs"><b className="num">{d.labs.done}/{d.labs.total}</b><span>lab{d.labs.total === 1 ? '' : 's'} completed</span></Link>}
          {d.quiz && <Link to={`/app/quiz/${d.quiz.id}`}><b className="num">{d.quiz.best == null ? '–' : `${d.quiz.best}%`}</b><span>best quiz score · pass at {d.quiz.pass_score}%</span></Link>}
          <div><b className="num">{d.traps.length}</b><span>trap{d.traps.length === 1 ? '' : 's'} to know</span></div>
        </div>

        {d.key_points.length > 0 && <>
          <h2 className="title-md" style={{ marginTop: 22 }}>Key points</h2>
          <ul className="review-points">{d.key_points.map((k: string, i: number) => <li key={i}><InlineMarkdown source={k} /></li>)}</ul>
        </>}

        {d.traps.length > 0 && <>
          <h2 className="title-md" style={{ marginTop: 22 }}>Traps of this chapter <span className="hint" style={{ fontWeight: 400 }}>· {traps.length} of {d.traps.length} · say the truth before you open one</span></h2>
          <ul className="review-traps">
            {traps.map((t: any) => (
              <li key={t.id}>
                <button type="button" aria-expanded={open.has(t.id)} onClick={() => toggle(t.id)}><b>Trap ·</b> <InlineMarkdown source={t.title} /><Icon name="next" size={14} /></button>
                {open.has(t.id) && <div className="review-trap-body"><Markdown source={t.body} />{t.lesson && <Link className="hint" to={`/app/lessons/${t.lesson}`}>Read the section</Link>}</div>}
              </li>
            ))}
          </ul>
          {d.traps.length > 3 && <button type="button" className="link-btn" onClick={() => setAll(!all)}>{all ? 'Show fewer traps' : `Show the ${d.traps.length} traps`}</button>}
        </>}

        <div className="row wrap review-actions">
          {d.quiz && <Link className={`btn ${d.quiz.passed ? 'btn-secondary' : 'btn-primary'}`} to={`/app/quiz/${d.quiz.id}`}>{d.quiz.best == null ? 'Take' : 'Retake'} the chapter quiz · {d.quiz.questions} questions</Link>}
          {d.traps.length > 0 && <Link className="btn btn-secondary" to={`/app/practice?module=${id}`}>Review the {d.traps.length} trap{d.traps.length === 1 ? '' : 's'}</Link>}
          {sqlLeft > 0 && d.sql.next_lesson && <Link className="btn btn-secondary" to={`/app/lessons/${d.sql.next_lesson}?practice=1`}>Finish the {sqlLeft} exercise{sqlLeft === 1 ? '' : 's'} left</Link>}
          {d.labs.total > d.labs.done && <Link className="btn btn-secondary" to="/app/labs">Open the lab</Link>}
          <span className="grow" />
          {d.next && <Link className="hint" to={`/app/modules/${d.next.id}`}>Next: {d.next.title} <Icon name="arrow" size={13} /></Link>}
        </div>
      </section>
    </div>
  );
}
