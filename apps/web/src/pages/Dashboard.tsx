import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BadgeMedal, toastBadges, tr, useLocale } from '../components/Badge';
import { FeedbackForm } from '../components/Feedback';
import { InlineMarkdown } from '../components/Markdown';
import { useApi } from '../lib/hooks';
import { fmtMinutes } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Icon, Loading } from '../components/ui';

const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const linkFor = (ns: any) => (ns ? (ns.type === 'lesson' ? `/app/lessons/${ns.id}` : ns.type === 'lab' ? `/app/labs/${ns.id}` : `/app/quiz/${ns.id}`) : '/app/certification');

/** Today: the day's mission from the book's study plan, the course as a DAG, and how close you are to the exam. */
export default function Today() {
  useCrumbs([{ label: 'Today' }]);
  const { user } = useAuth();
  const { data: d, error, reload } = useApi<any>('/me/dashboard');
  const lc = useLocale();
  useEffect(() => { if (d?.new_badges?.length) toastBadges(d.new_badges, lc); }, [d, lc]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const t = d.today;
  const ns = t.continue;
  const first = (user?.name ?? '').trim().split(/\s+/)[0];
  const earned = d.achievements.filter((a: any) => a.earned_at);

  return (
    <div className="page today">
      <header className="today-head">
        <div>
          <h1 className="title-xl">{greeting()}{first ? `, ${first}` : ''}.</h1>
          <p className="lede" style={{ margin: '6px 0 0' }}>
            Week {t.week} of {t.weeks}
            {d.current_module ? <> · Now: <strong>{d.current_module.title}</strong></> : ' · Everything is done — time for the mock exams.'}
            {t.exam_in_days != null && t.exam_in_days >= 0 ? <> · Exam in {t.exam_in_days} day{t.exam_in_days === 1 ? '' : 's'}</> : null}
          </p>
        </div>
        <div className="today-continue">
          <Link to={linkFor(ns)} className="btn btn-primary btn-lg">{ns ? <>Continue: <InlineMarkdown source={ns.title} /></> : 'Open the Certification Center'} <Icon name="arrow" size={16} /></Link>
          <span className="hint">About {fmtMinutes(t.minutes_planned)} in today's plan · {fmtMinutes(t.minutes_today)} a day</span>
        </div>
      </header>

      {d.feedback?.eligible && !d.feedback.feedback && <div style={{ marginBottom: 20 }}><FeedbackForm compact /></div>}

      <section className="card today-dag" aria-label="Your course, as a DAG">
        <div className="row between wrap"><h2 className="title-md">Your course, as a DAG</h2><span className="hint">Each part depends on the ones before it, like models in a project.</span></div>
        <ol className="dag-row">
          {d.trajectory.map((p: any, i: number) => (
            <li key={p.phase} className="row" style={{ gap: 6 }}>
              {i > 0 && <span className="dag-arrow" aria-hidden="true"><Icon name="arrow" size={14} /></span>}
              <Link to="/app/plan" className={`dag-node ${p.status}`} aria-label={`Part ${ROMAN[p.phase]}: ${p.title}, ${p.pct}%`}>
                <span>Part {ROMAN[p.phase]}{p.status === 'in_progress' ? ` · ${p.pct}%` : p.status === 'completed' ? ' · done' : ''}</span>
                <b>{p.title}</b>
                <i style={{ width: `${p.pct}%` }} />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <div className="today-grid">
        <section className="card today-mission" aria-label="Today's mission">
          <div className="row between wrap" style={{ marginBottom: 4 }}><h2 className="title-md">Today's mission</h2><span className="hint">{fmtMinutes(t.minutes_planned)} · the book's daily study session</span></div>
          {t.mission.length ? (
            <ol className="mission">
              {t.mission.map((m: any, i: number) => (
                <li key={m.link + i}>
                  <span className={`mission-num ${i === 0 ? 'current' : ''}`}>{i + 1}</span>
                  <Link to={m.link} className="mission-body">
                    <b><InlineMarkdown source={m.title} />{m.badge && <span className={`badge ${m.type === 'lab' ? 'success' : 'accent'}`} style={{ marginLeft: 8 }}>{m.badge}</span>}</b>
                    <span className="muted">{m.detail}</span>
                  </Link>
                  <span className="hint num">{fmtMinutes(m.minutes)}</span>
                </li>
              ))}
            </ol>
          ) : <p className="muted">Nothing left in your plan. Take a mock exam or review your Error Notebook.</p>}
        </section>

        <div className="stack-lg">
          <section className="card" aria-label="Ready to book the exam?">
            <h2 className="title-md">Ready to book the exam?</h2>
            <p className="hint" style={{ margin: '4px 0 6px' }}>The book's rule: all four must be true.</p>
            <ul className="conditions">
              {t.conditions.map((c: any) => (
                <li key={c.label}>
                  <span className={`cond-box ${c.done ? 'done' : ''}`} role="img" aria-label={c.done ? 'Done' : 'Not yet'}>{c.done && <Icon name="check" size={13} />}</span>
                  <Link to={c.link}>{c.label}</Link><span className="hint num">{c.value}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card" aria-label="Streak and mastery">
            <h2 className="title-md row" style={{ gap: 8 }}><span style={{ color: 'var(--brand-vivid)', display: 'inline-flex' }}><Icon name="flame" size={20} /></span>{t.streak}-day streak</h2>
            <div className="streak-days">
              {t.last7.map((x: any) => <span key={x.day} className={`${x.active ? 'on' : ''} ${x.today && !x.active ? 'today' : ''}`} title={x.day} />)}
            </div>
            <div className="row between" style={{ marginTop: 16 }}><strong style={{ fontSize: 14 }}>Mastery of the exam objectives</strong><Link to="/app/certification" className="hint">Details</Link></div>
            <div className="obj-grid">
              {t.objectives.map((o: any) => <span key={o.id} className={`obj ${o.level}`} title={o.pct === null ? `${o.id}: not started` : `${o.id}: ${o.pct}%`}>{o.id.replace('CP0-', '')}</span>)}
            </div>
            <div className="row between hint" style={{ marginTop: 8 }}><span>Not started</span><span>Learning</span><span>Mastered (80%+)</span></div>
          </section>
        </div>
      </div>

      <section className="card today-stats" aria-label="Your progress">
        <Link to="/app/plan"><b className="num">{d.progress.pct}%</b><span>of your plan</span></Link>
        <Link to="/app/plan"><b className="num">{d.progress.lessons_completed}/{d.progress.lessons_total}</b><span>lessons</span></Link>
        <Link to="/app/labs"><b className="num">{d.progress.labs_completed}/{d.progress.labs_total}</b><span>labs</span></Link>
        <Link to="/app/certification"><b className="num">{d.readiness.score}%</b><span>exam readiness</span></Link>
        <Link to="/app/badges" className="today-badges">
          {earned.length ? earned.sort((a: any, b: any) => (b.earned_at > a.earned_at ? 1 : -1)).slice(0, 5).map((a: any) => <BadgeMedal key={a.id} badge={a} size={34} />) : <Icon name="spark" size={20} />}
          <span>{earned.length}/{d.achievements.length} badges · {tr({ en: 'See all', fr: 'Tout voir' }, lc)}</span>
        </Link>
      </section>
    </div>
  );
}
