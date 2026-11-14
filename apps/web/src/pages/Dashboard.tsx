import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeMedal, toastBadges, tr, useLocale } from '../components/Badge';
import { FeedbackForm } from '../components/Feedback';
import { InlineMarkdown } from '../components/Markdown';
import { useApi } from '../lib/hooks';
import { fmtMinutes } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Icon, Loading } from '../components/ui';

import { tx } from '../i18n/tx';
import { t, t as _t } from '../i18n';
const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'SQL 1', 'SQL 2', 'SQL 3', 'SQL P'];
// Journey rail: the SQL Bootcamp parts get a short dot label and a short name ("SQL · Débutant").
const DOT = [...ROMAN.slice(0, 10), 'S1', 'S2', 'S3', 'SP'];
const short = (title: string) => t(title).replace(/^SQL Bootcamp · /, 'SQL · ');
const partName = (x: any) => (x.phase >= 10 ? t(x.title) : t('Part {0} · {1}', ROMAN[x.phase], t(x.title)));
const greeting = () => { const h = new Date().getHours(); return h < 12 ? t('Good morning') : h < 18 ? t('Good afternoon') : t('Good evening'); };
const linkFor = (ns: any) => (ns ? (ns.type === 'lesson' ? `/app/lessons/${ns.id}` : ns.type === 'lab' ? `/app/labs/${ns.id}` : `/app/quiz/${ns.id}`) : '/app/certification');

/** The course as a line of parts; the part in progress (or the one clicked) is detailed below with its chapters. */
function Journey({ parts, pct, continueTo, currentModule }: { parts: any[]; pct: number; continueTo: string; currentModule?: string }) {
  // The part being studied: the one of the current chapter (a learner may have skipped a part), else the first unfinished one.
  const byModule = parts.findIndex((p) => p.chapters.some((c: any) => c.id === currentModule));
  const current = byModule >= 0 ? byModule : Math.max(0, parts.findIndex((p) => p.status !== 'completed'));
  const allDone = parts.every((p) => p.status === 'completed');
  const [sel, setSel] = useState<number | null>(null);
  const i = sel ?? (allDone ? parts.length - 1 : current);
  const p = parts[i];
  if (!p) return null;
  const done = p.chapters.filter((c: any) => c.status === 'completed').length;
  const left = p.chapters.reduce((a: number, c: any) => a + c.minutes * (1 - c.pct / 100), 0);
  const next = p.chapters.find((c: any) => c.status !== 'completed');
  const reached = allDone ? parts.length - 1 : current;
  const num = (id: string) => String(Number(id.match(/^c(\d+)/)?.[1] ?? NaN) || '').trim();
  return (
    <section className="card journey" aria-label={t('Your journey')}>
      <div className="row between wrap"><h2 className="title-md">{tx('Your journey {0}', <span className="hint" style={{ fontWeight: 400, marginLeft: 6 }}>{allDone ? t('Every part is done') : parts.some((x) => x.phase >= 10) ? t('Part {0} of {1}', current + 1, parts.length) : t('Part {0} of {1}', ROMAN[parts[current].phase], ROMAN[parts[parts.length - 1].phase])}</span>)}</h2><span className="hint num">{tx('{0}% of the course', pct)}</span></div>
      <ol className="journey-rail" style={{ ['--n' as any]: parts.length, ['--reached' as any]: reached }}>
        {parts.map((x, k) => {
          const state = x.status === 'completed' ? 'done' : k === current && !allDone ? 'current' : '';
          return (
            <li key={x.phase} className={`${state} ${k === i ? 'sel' : ''}`}>
              <button type="button" onClick={() => setSel(k)} aria-pressed={k === i} aria-label={`${partName(x)}, ${x.pct}%`}>
                <i>{x.status === 'completed' ? <Icon name="check" size={15} /> : DOT[x.phase]}</i>
                <b>{short(x.title)}</b>
              </button>
            </li>
          );
        })}
      </ol>
      <div className={`journey-focus ${p.status === 'completed' ? 'done' : ''}`}>
        <span className="journey-ring" style={{ ['--p' as any]: `${p.pct}%` }} role="img" aria-label={`${p.pct}%`}><i>{p.pct}%</i></span>
        <div className="grow">
          <h3>{partName(p)}</h3>
          <p>{tx('{0} of {1} chapter{2} done{3}', done, p.chapters.length, p.chapters.length === 1 ? '' : 's', p.status !== 'completed' && left >= 1 ? t(' · about {0} left', fmtMinutes(Math.round(left))) : '')}</p>
          <div className="journey-chips">
            {p.chapters.map((c: any) => (
              <Link key={c.id} to={`/app/modules/${c.id}`} className={c.status === 'completed' ? 'done' : c.id === currentModule || (i !== current && c === next) ? 'current' : ''} title={`${c.title} · ${c.pct}%`}>
                {num(c.id) && <span className="num">{num(c.id)}</span>}{c.title}
              </Link>
            ))}
          </div>
        </div>
        {i === current && !allDone
          ? <Link to={continueTo} className="btn btn-primary">{t('Continue')} <Icon name="arrow" size={16} /></Link>
          : next ? <Link to={`/app/modules/${next.id}`} className="btn btn-secondary">{p.pct ? t('Open') : t('Preview')} <Icon name="arrow" size={16} /></Link>
          : <Link to="/app/plan" className="btn btn-secondary">{t('Review')}</Link>}
      </div>
    </section>
  );
}

/** One exam objective: the learner's score, a 10-question training, what to re-read and the traps on the topic. */
function ObjectiveCard({ id, weakest }: { id: string; weakest: boolean }) {
  const { data: o } = useApi<any>(`/objectives/${encodeURIComponent(id)}`);
  if (!o || o.id !== id) return <div className="obj-card" aria-busy="true"><span className="hint">{t('Loading…')}</span></div>;
  const m = o.modules[0];
  return (
    <div className={`obj-card ${weakest ? 'weak' : ''}`}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
        <div className="grow">
          <div className="obj-card-label">{weakest ? t('Your weakest objective') : o.domain}</div>
          <strong>{o.id.replace('CP0-', '')} · {o.text}</strong>
        </div>
        <b className="num obj-card-pct">{o.pct === null ? '–' : `${o.pct}%`}</b>
      </div>
      <div className="obj-card-bar"><i style={{ width: `${o.pct ?? 0}%` }} /></div>
      <p className="hint" style={{ margin: '0 0 10px' }}>
        {tx('{0} · {1} question{2} in the course{3} · mastered at 80%', o.answered ? t('{0} right out of {1} answered', o.correct, o.answered) : t('No answer yet'), o.questions, o.questions === 1 ? '' : 's', o.notebook > 0 && t(' · {0} in your Error Notebook', o.notebook))}
      </p>
      <div className="stack" style={{ gap: 6 }}>
        {o.questions > 0 && <Link to={`/app/train/${encodeURIComponent(o.id)}`} className="btn btn-primary btn-sm btn-block">{tx('Train: {0} question{1} on {2}', Math.min(10, o.questions), o.questions === 1 ? '' : 's', o.id.replace('CP0-', ''))}</Link>}
        {m && <Link to={`/app/modules/${m.id}`} className="btn btn-secondary btn-sm btn-block obj-card-link"><span>{tx('Re-read: {0}', m.title)}</span></Link>}
        {m && o.traps > 0 && <Link to={`/app/practice?module=${m.id}`} className="btn btn-secondary btn-sm btn-block">{tx('{0} exam trap{1} on this topic', o.traps, o.traps === 1 ? '' : 's')}</Link>}
      </div>
    </div>
  );
}

/** Today: the day's mission from the book's study plan, the course as a DAG, and how close you are to the exam. */
export default function Today() {
  useCrumbs([{ label: _t('Today') }]);
  const { user } = useAuth();
  const { data: d, error, reload } = useApi<any>('/me/dashboard');
  const lc = useLocale();
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { if (d?.new_badges?.length) toastBadges(d.new_badges, lc); }, [d, lc]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const t = d.today;
  const ns = t.continue;
  const first = (user?.name ?? '').trim().split(/\s+/)[0];
  const earned = d.achievements.filter((a: any) => a.earned_at);
  const missionDone = t.mission.filter((m: any) => m.done).length;
  const missionCurrent = t.mission.findIndex((m: any) => !m.done);
  const objId = picked ?? t.weakest ?? '';

  return (
    <div className="page today">
      <header className="today-head">
        <div>
          <h1 className="title-xl">{greeting()}{first ? `, ${first}` : ''}.</h1>
          <p className="lede" style={{ margin: '6px 0 0' }}>{tx('Week {0} of {1}{2}{3}', t.week, t.weeks, d.current_module ? <>{tx(' · Now: {0}', <strong>{d.current_module.title}</strong>)}</> : _t(' · Everything is done — time for the mock exams.'), t.exam_in_days != null && t.exam_in_days >= 0 ? <>{tx(' · Exam in {0} day{1}', t.exam_in_days, t.exam_in_days === 1 ? '' : 's')}</> : null)}
          </p>
        </div>
        <div className="today-continue">
          <Link to={linkFor(ns)} className="btn btn-primary btn-lg">{ns ? <>{tx('Continue: {0}', <InlineMarkdown source={ns.title} />)}</> : _t('Open the Certification Center')} <Icon name="arrow" size={16} /></Link>
          <span className="hint">{tx('About {0} in today\'s plan · {1} a day', fmtMinutes(t.minutes_planned), fmtMinutes(t.minutes_today))}</span>
        </div>
      </header>

      {d.feedback?.eligible && !d.feedback.feedback && <div style={{ marginBottom: 20 }}><FeedbackForm compact /></div>}

      <Journey parts={d.trajectory} pct={d.progress.pct} continueTo={linkFor(ns)} currentModule={d.current_module?.id} />

      <div className="today-grid">
        <section className="card today-mission" aria-label={_t('Today\'s mission')}>
          <div className="row" style={{ gap: 14, marginBottom: 4 }}>
            {t.mission.length > 0 && <span className={`mission-ring ${missionDone === t.mission.length ? 'full' : ''}`} style={{ ['--p' as any]: `${(missionDone / t.mission.length) * 100}%` }} role="img" aria-label={_t('{0} of {1} done', missionDone, t.mission.length)}><i>{missionDone === t.mission.length ? <Icon name="check" size={18} /> : `${missionDone}/${t.mission.length}`}</i></span>}
            <div className="grow">
              <h2 className="title-md">{_t('Today\'s mission')}</h2>
              <span className="hint">{!t.mission.length ? _t('The book\'s daily study session') : missionDone === t.mission.length ? _t('Mission complete. Come back tomorrow, or keep going with “Continue”.') : _t('{0} of {1} done · about {2} left', missionDone, t.mission.length, fmtMinutes(t.minutes_left))}</span>
            </div>
          </div>
          {t.mission.length ? (
            <ol className="mission">
              {t.mission.map((m: any, i: number) => (
                <li key={m.link + i} className={m.done ? 'done' : ''}>
                  <span className={`mission-num ${m.done ? 'done' : i === missionCurrent ? 'current' : ''}`}>{m.done ? <Icon name="check" size={14} /> : i + 1}</span>
                  <Link to={m.link} className="mission-body">
                    <b><InlineMarkdown source={m.title} />{m.badge && <span className={`badge ${m.type === 'lab' ? 'success' : 'accent'}`} style={{ marginLeft: 8 }}>{m.badge}</span>}</b>
                    {!m.done && <span className="muted">{m.detail}</span>}
                  </Link>
                  <span className="hint num">{m.done ? _t('done') : fmtMinutes(m.minutes)}</span>
                </li>
              ))}
            </ol>
          ) : <p className="muted">{_t('Nothing left in your plan. Take a mock exam or review your Error Notebook.')}</p>}
        </section>

        <div className="stack-lg">
          <section className="card" aria-label={_t('Ready to book the exam?')}>
            <h2 className="title-md">{_t('Ready to book the exam?')}</h2>
            <p className="hint" style={{ margin: '4px 0 6px' }}>{_t('The book\'s rule: all four must be true.')}</p>
            <ul className="conditions">
              {t.conditions.map((c: any) => (
                <li key={c.label}>
                  <span className={`cond-box ${c.done ? 'done' : ''}`} role="img" aria-label={c.done ? _t('Done') : _t('Not yet')}>{c.done && <Icon name="check" size={13} />}</span>
                  <Link to={c.link}>{c.label}</Link><span className="hint num">{c.value}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card" aria-label={_t('Streak and mastery')}>
            <h2 className="title-md row" style={{ gap: 8 }}>{tx('{0}{1}-day streak', <span style={{ color: 'var(--brand-vivid)', display: 'inline-flex' }}><Icon name="flame" size={20} /></span>, t.streak)}</h2>
            <div className="streak-days">
              {t.last7.map((x: any) => <span key={x.day} className={`${x.active ? 'on' : ''} ${x.today && !x.active ? 'today' : ''}`} title={x.day} />)}
            </div>
            <div className="row between" style={{ marginTop: 16 }}><strong style={{ fontSize: 14 }}>{_t('Mastery of the exam objectives')}</strong><Link to="/app/certification" className="hint">{_t('Details')}</Link></div>
            <div className="obj-grid">
              {t.objectives.map((o: any) => <button type="button" key={o.id} className={`obj ${o.level} ${o.id === objId ? 'sel' : ''}`} aria-pressed={o.id === objId} onClick={() => setPicked(o.id === objId ? '' : o.id)} title={o.pct === null ? `${o.id}: not started` : `${o.id}: ${o.pct}%`}>{o.id.replace('CP0-', '')}</button>)}
            </div>
            <div className="row between hint" style={{ marginTop: 8 }}><span>{_t('Not started')}</span><span>{_t('Learning')}</span><span>{_t('Mastered (80%+)')}</span></div>
            {objId ? <ObjectiveCard id={objId} weakest={objId === t.weakest} /> : <p className="hint" style={{ margin: '10px 0 0' }}>{_t('Click an objective to train on it.')}</p>}
          </section>
        </div>
      </div>

      <section className="card today-stats" aria-label={_t('Your progress')}>
        <Link to="/app/plan"><b className="num">{d.progress.pct}%</b><span>{_t('of your plan')}</span></Link>
        <Link to="/app/plan"><b className="num">{d.progress.lessons_completed}/{d.progress.lessons_total}</b><span>{_t('lessons')}</span></Link>
        <Link to="/app/labs"><b className="num">{d.progress.labs_completed}/{d.progress.labs_total}</b><span>{_t('labs')}</span></Link>
        <Link to="/app/certification"><b className="num">{d.readiness.score}%</b><span>{_t('exam readiness')}</span></Link>
        <Link to="/app/badges" className="today-badges">
          {earned.length ? earned.sort((a: any, b: any) => (b.earned_at > a.earned_at ? 1 : -1)).slice(0, 5).map((a: any) => <BadgeMedal key={a.id} badge={a} size={34} />) : <Icon name="spark" size={20} />}
          <span>{tx('{0}/{1} badges · {2}', earned.length, d.achievements.length, tr({ en: 'See all', fr: 'Tout voir' }, lc))}</span>
        </Link>
      </section>
    </div>
  );
}
