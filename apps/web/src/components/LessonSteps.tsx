import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { post } from '../lib/api';
import { Markdown } from './Markdown';
import { isAnswered, Question, type Given, type Q } from './Question';
import { Icon } from './ui';
import { Highlights } from './Highlights';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
const LessonSql = lazy(() => import('./LessonSql'));

/**
 * Splits a lesson (one book section) into steps at its `## ` sub-headings, outside code blocks.
 * A short introduction before the first heading is merged into the first step.
 */
export function splitSteps(md: string): string[] {
  const lines = md.split('\n');
  const parts: string[][] = [[]];
  let fence = '';
  for (const line of lines) {
    const f = line.match(/^\s*(`{3,}|~{3,})/);
    if (f) fence = fence ? (line.trim().startsWith(fence) ? '' : fence) : f[1];
    if (!fence && /^## /.test(line) && parts[parts.length - 1].some((l) => l.trim())) parts.push([]);
    parts[parts.length - 1].push(line);
  }
  const steps = parts.map((p) => p.join('\n').trim()).filter(Boolean);
  if (steps.length > 1 && steps[0].length < 400 && !/^## /.test(steps[0])) steps.splice(0, 2, `${steps[0]}\n\n${steps[1]}`);
  return steps.length ? steps : [md];
}

const key = (lesson: string) => `ldl-steps:${lesson}`;
const MODE = 'ldl-lesson-mode';

/** Lesson player: one step at a time ("I understood this"), the section's checkpoints at the end. */
export function LessonSteps({ lessonId, body, checkpoints, finish, open, focus }: {
  lessonId: string; body: string; checkpoints: Q[]; finish: React.ReactNode;
  /** Opened from a link to a passage or to the practice lab: the whole lesson is shown. */
  open?: boolean; focus?: number | null;
}) {
  const steps = useMemo(() => splitSteps(body), [body]);
  const [saved, setWhole] = useState(() => { try { return localStorage.getItem(MODE) === 'page'; } catch { return false; } });
  const [forced, setForced] = useState(!!open);
  useEffect(() => setForced(!!open), [open, lessonId]);
  const whole = saved || forced;
  const [state, setState] = useState<{ step: number; understood: number[] }>(() => {
    try { return JSON.parse(localStorage.getItem(key(lessonId)) ?? '') ?? { step: 0, understood: [] }; } catch { return { step: 0, understood: [] }; }
  });
  useEffect(() => {
    try { setState(JSON.parse(localStorage.getItem(key(lessonId)) ?? '') ?? { step: 0, understood: [] }); } catch { setState({ step: 0, understood: [] }); }
  }, [lessonId]);
  const save = (s: { step: number; understood: number[] }) => { setState(s); try { localStorage.setItem(key(lessonId), JSON.stringify(s)); } catch { /* private mode */ } };
  const step = Math.min(state.step, steps.length - 1);
  const last = step === steps.length - 1;
  const go = (i: number) => { save({ ...state, step: Math.max(0, Math.min(steps.length - 1, i)) }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const understood = () => { save({ step: Math.min(steps.length - 1, step + 1), understood: [...new Set([...state.understood, step])] }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const toggleMode = () => { const w = !whole; setWhole(w); setForced(false); try { localStorage.setItem(MODE, w ? 'page' : 'steps'); } catch { /* ignore */ } };

  // ← / → move between steps (not while typing).
  useEffect(() => {
    if (whole) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight' && !last) understood();
      if (e.key === 'ArrowLeft' && step > 0) go(step - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const cps = <>
    {/^(c04-|sb)/.test(lessonId) && <Suspense fallback={null}><LessonSql lessonId={lessonId} /></Suspense>}
    {checkpoints.length > 0 && <Checkpoints lessonId={lessonId} questions={checkpoints} />}
  </>;
  if (whole || steps.length === 1) {
    return (
      <>
        {steps.length > 1 && <div className="step-bar"><span className="hint">{t('Whole lesson on one page')}</span><button type="button" className="link-btn" onClick={toggleMode}>{t('Read step by step')}</button></div>}
        <Highlights lessonId={lessonId} focus={focus}><Markdown source={body} runnable /></Highlights>
        {cps}
        {finish}
      </>
    );
  }
  return (
    <>
      <div className="step-bar" aria-label={t('Step {0} of {1}', step + 1, steps.length)}>
        <div className="step-dots">
          {steps.map((_, i) => (
            <button key={i} type="button" className={`${i === step ? 'current' : ''} ${state.understood.includes(i) ? 'done' : ''}`} onClick={() => go(i)} aria-label={t('Step {0}{1}', i + 1, state.understood.includes(i) ? ', understood' : '')} aria-current={i === step ? 'step' : undefined} />
          ))}
        </div>
        <span className="hint num">{tx('Step {0} of {1}', step + 1, steps.length)}</span>
        <button type="button" className="link-btn" style={{ marginLeft: 'auto' }} onClick={toggleMode}>{t('Show the whole lesson')}</button>
      </div>
      <Highlights lessonId={lessonId}><Markdown source={steps[step]} runnable /></Highlights>
      {last && cps}
      {!last ? (
        <div className="row step-nav">
          {step > 0 && <button type="button" className="btn btn-neutral" onClick={() => go(step - 1)}><Icon name="back" size={16} /> {t('Previous')}</button>}
          <div className="grow" />
          <button type="button" className="btn btn-primary btn-lg" onClick={understood}><Icon name="check" size={16} /> {t('I understood this — next step')}</button>
        </div>
      ) : (
        <>
          {step > 0 && <div className="row step-nav"><button type="button" className="btn btn-neutral" onClick={() => go(step - 1)}><Icon name="back" size={16} /> {t('Previous step')}</button></div>}
          {finish}
        </>
      )}
      <p className="hint step-keys">{tx('{0} {1} move between steps', <kbd>←</kbd>, <kbd>→</kbd>)}</p>
    </>
  );
}

/** The chapter-quiz questions that test this section, with immediate feedback (not graded). */
function Checkpoints({ lessonId, questions }: { lessonId: string; questions: Q[] }) {
  return (
    <section className="card checkpoints" aria-label={t('Check what you learned')}>
      <div className="callout-title"><span className="callout-icon" style={{ background: '#5e5ce6' }} aria-hidden="true"><Icon name="checklist" size={15} /></span><span>{tx('Checkpoint — {0} question{1} from the chapter quiz', questions.length, questions.length > 1 ? 's' : '')}</span></div>
      <p className="hint" style={{ marginTop: -4 }}>{t('Not graded: check your understanding now; the full “Check yourself” quiz is at the end of the chapter.')}</p>
      {questions.map((q, i) => <Checkpoint key={q.id} lessonId={lessonId} q={q} index={i} />)}
    </section>
  );
}

function Checkpoint({ lessonId, q, index }: { lessonId: string; q: Q; index: number }) {
  const [value, setValue] = useState<Given>([]);
  const [result, setResult] = useState<any>(null);
  const check = async () => setResult(await post(`/lessons/${lessonId}/checkpoint`, { question_id: q.id, given: value }));
  return (
    <div className="checkpoint">
      <Question q={{ ...q, ...(result ? { answer: result.answer, blanks: result.blanks, explanation: result.explanation, correct: result.correct } : {}) }} index={index} value={value} onChange={setValue} review={!!result} />
      <div className="row" style={{ gap: 8 }}>
        {!result
          ? <button type="button" className="btn btn-secondary btn-sm" disabled={!isAnswered(q, value)} onClick={check}>{t('Check')}</button>
          : <button type="button" className="btn btn-neutral btn-sm" onClick={() => { setResult(null); setValue([]); }}><Icon name="refresh" size={14} /> {t('Try again')}</button>}
      </div>
    </div>
  );
}
