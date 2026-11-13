import { Link, useParams } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { fmtMinutes } from '../lib/api';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Eyebrow, Icon, levelLabel, LinkButton, Loading, pad2, Progress, StatusBadge, StatusIcon } from '../components/ui';

import { InlineMarkdown } from '../components/Markdown';

const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'SQL 1', 'SQL 2', 'SQL 3', 'SQL P'];

export default function ModulePage() {
  const { id } = useParams();
  const { data: d, error, reload } = useApi<any>(`/modules/${id}`);
  useCrumbs([{ label: 'My learning plan', to: '/app/plan' }, { label: d?.module.title ?? '…' }]);
  const { data: review } = useApi<any>(`/modules/${id}/review`);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const m = d.module;
  const firstOpen = d.lessons.find((l: any) => l.status !== 'completed');
  const cta = firstOpen ? { to: `/app/lessons/${firstOpen.id}`, label: d.lessons.some((l: any) => l.status === 'completed') ? 'Continue the module' : 'Start the module' }
    : d.labs.find((l: any) => l.status !== 'completed') ? { to: `/app/labs/${d.labs.find((l: any) => l.status !== 'completed').id}`, label: 'Open the lab' }
    : d.quiz && !d.quiz.passed ? { to: `/app/quiz/${d.quiz.id}`, label: 'Take the quiz' } : null;
  return (
    <div className="page">
      <div className="page-head">
        <div className="stack" style={{ gap: 8 }}>
          <Eyebrow tone="primary">{m.phase >= 10 ? `SQL Bootcamp · ${['Débutant', 'Intermédiaire', 'Avancé', 'Projets'][m.phase - 10]}${m.ord - 100 <= 34 ? ` · Chapitre ${m.ord - 100}` : ''}` : `Part ${ROMAN[m.phase] ?? m.phase} · Chapter ${m.ord}`}</Eyebrow>
          <h1 className="title-xl">{m.title}</h1>
          <p className="lede" style={{ margin: 0 }}>{m.summary}</p>
          <div className="row wrap muted" style={{ fontSize: 13 }}>
            <StatusBadge status={d.state?.status ?? 'available'} />
            <span className="row" style={{ gap: 6 }}><Icon name="clock" size={15} /> {fmtMinutes(m.minutes)}</span>
            <span>Level: {levelLabel(m.level)}</span>
            {!d.in_plan && <span className="badge warning">Not in your plan</span>}
          </div>
        </div>
        {cta && <LinkButton to={cta.to} variant="primary" size="lg" icon="arrow">{cta.label}</LinkButton>}
      </div>

      {d.prerequisites.length > 0 && d.state?.status === 'locked' && (
        <div className="alert warning" style={{ marginBottom: 24 }}>Recommended first: {d.prerequisites.map((p: any, i: number) => <span key={p.id}>{i > 0 && ', '}<Link to={`/app/modules/${p.id}`}>{p.title}</Link></span>)}. You can still explore this module.</div>
      )}

      <div className="grid g-main">
        <div className="stack-lg">
          <section className="card">
            <div className="card-head"><Eyebrow>1 · Introduction</Eyebrow><span className="num" style={{ fontWeight: 700 }}>{d.state?.pct ?? 0}%</span></div>
            <Progress value={d.state?.pct ?? 0} label="Module progress" />
            <h3 className="title-md" style={{ margin: '20px 0 10px' }}>Learning objectives</h3>
            <ul className="check-list">{m.objectives.map((o: string) => <li key={o}><span className="mark-next">→</span><span><InlineMarkdown source={o} /></span></li>)}</ul>
          </section>

          <section className="card flush">
            <div style={{ padding: '20px 24px 8px' }}><Eyebrow>2 · Course & 3 · Demonstration</Eyebrow></div>
            {d.lessons.map((l: any) => (
              <Link key={l.id} to={`/app/lessons/${l.id}`} className="row" style={{ padding: '14px 24px', borderTop: '1px solid var(--border)', color: 'inherit', textDecoration: 'none' }}>
                <StatusIcon status={l.status === 'completed' ? 'completed' : l.status === 'in_progress' ? 'in_progress' : 'available'} small />
                <div className="grow"><div style={{ fontWeight: 600 }}>{l.title}</div><div className="muted" style={{ fontSize: 12 }}>{l.kind === 'demo' ? 'Guided demonstration' : 'Lesson'} · {l.minutes} min</div></div>
                <Icon name="arrow" size={16} className="muted" />
              </Link>
            ))}
          </section>

          <section className="card flush">
            <div style={{ padding: '20px 24px 8px' }}><Eyebrow>4 · Hands-on lab</Eyebrow></div>
            {d.labs.length ? d.labs.map((l: any) => (
              <Link key={l.id} to={`/app/labs/${l.id}`} className="row" style={{ padding: '14px 24px', borderTop: '1px solid var(--border)', color: 'inherit', textDecoration: 'none' }}>
                <StatusIcon status={l.status === 'completed' ? 'completed' : l.status === 'in_progress' ? 'in_progress' : 'available'} small />
                <div className="grow"><div style={{ fontWeight: 600 }}>{l.title}</div><div className="muted" style={{ fontSize: 12 }}>{levelLabel(l.difficulty)} · {fmtMinutes(l.minutes)}{l.is_capstone ? ' · 13 milestones' : ''}</div></div>
                <span className="btn btn-sm btn-secondary">{l.status === 'completed' ? 'Review' : l.status === 'in_progress' ? 'Continue' : 'Start lab'}</span>
              </Link>
            )) : review?.sql ? (
              <Link to={review.sql.next_lesson ? `/app/lessons/${review.sql.next_lesson}?practice=1` : `/app/lessons/${d.lessons[0]?.id}`} className="row" style={{ padding: '14px 24px', borderTop: '1px solid var(--border)', color: 'inherit', textDecoration: 'none' }}>
                <StatusIcon status={review.sql.solved === review.sql.total ? 'completed' : review.sql.solved ? 'in_progress' : 'available'} small />
                <div className="grow"><div style={{ fontWeight: 600 }}>{review.sql.total} SQL exercises, inside the lessons</div><div className="muted" style={{ fontSize: 12 }}>{review.sql.solved} solved · a practice lab at the end of every section, run in your browser</div></div>
                <span className="btn btn-sm btn-secondary">{review.sql.solved === review.sql.total ? 'Review' : review.sql.solved ? 'Continue' : 'Start'}</span>
              </Link>
            ) : <p className="muted" style={{ padding: '8px 24px 20px', margin: 0 }}>This module has no lab.</p>}
          </section>

          <section className="card">
            <div className="card-head"><Eyebrow>5 · Quiz & 6 · Results</Eyebrow>{d.quiz?.best != null && <span className={`badge ${d.quiz.passed ? 'success' : 'warning'}`}>Best {d.quiz.best}%</span>}</div>
            {d.quiz ? (
              <div className="row between">
                <div><strong>{d.quiz.title}</strong><div className="muted" style={{ fontSize: 13 }}>{d.quiz.questions} questions · pass mark {d.quiz.pass_score}%</div></div>
                <LinkButton to={`/app/quiz/${d.quiz.id}`} variant={d.quiz.passed ? 'secondary' : 'primary'}>{d.quiz.best != null ? 'Retake quiz' : 'Take the quiz'}</LinkButton>
              </div>
            ) : <p className="muted" style={{ margin: 0 }}>The capstone is validated through its milestones.</p>}
            <div className="row between" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <div><strong>Chapter review</strong><div className="muted" style={{ fontSize: 13 }}>Key points, the traps of the chapter and what is left to do.</div></div>
              <LinkButton to={`/app/modules/${m.id}/review`} variant="secondary">Open the review</LinkButton>
            </div>
          </section>
        </div>

        <aside className="stack-lg">
          <section className="card">
            <div className="card-head"><Eyebrow>Skills developed</Eyebrow></div>
            <div className="row wrap" style={{ gap: 6 }}>{d.skills.map((s: any) => <span key={s.id} className="badge primary">{s.name}</span>)}</div>
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>Certification objectives</Eyebrow></div>
            {d.cert_objectives.length ? <ul className="list-plain">{d.cert_objectives.map((o: any) => <li key={o.id}><span className="mono subtle" style={{ fontSize: 11 }}>{o.id} · {o.domain}</span><div>{o.text}</div></li>)}</ul> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>Foundation module — not directly assessed by the exam.</p>}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>Prerequisites</Eyebrow></div>
            {d.prerequisites.length ? <ul className="list-plain">{d.prerequisites.map((p: any) => <li key={p.id}><Link to={`/app/modules/${p.id}`}>{p.title}</Link></li>)}</ul> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>None.</p>}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>Source chapters</Eyebrow></div>
            <ul className="list-plain">{m.pdf_chapters.map((c: string) => <li key={c}><Icon name="book" size={14} /> {c}</li>)}</ul>
            <p className="hint" style={{ margin: '8px 0 0' }}>The dbt Analytics Engineering Bible</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
