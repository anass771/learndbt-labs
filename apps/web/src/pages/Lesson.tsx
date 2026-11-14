import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, post, put } from '../lib/api';
import { useHeartbeat } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { InlineMarkdown } from '../components/Markdown';
import { LessonSteps } from '../components/LessonSteps';
import { Discussion } from '../components/Discussion';
import { celebrate } from '../components/Celebration';
import { ErrorBox, Eyebrow, Icon, Loading, Progress, StatusIcon } from '../components/ui';

// The Objectives and My notes cards of the side column can be hidden: they fold into a small chip (icon + name)
// at the top of the column, and a click opens them again. Remembered per browser.
type Panel = 'objectives' | 'notes';
const PANELS: Record<Panel, { icon: string; title: string }> = { objectives: { icon: 'target', title: 'Objectives' }, notes: { icon: 'pencil', title: 'My notes' } };
const readHidden = (): Panel[] => { try { return JSON.parse(localStorage.getItem('ldl-lesson-hidden') ?? '[]'); } catch { return []; } };

function PanelHead({ panel, onHide, children }: { panel: Panel; onHide: () => void; children?: ReactNode }) {
  const { icon, title } = PANELS[panel];
  return (
    <div className="side-panel-head">
      <button type="button" className="side-panel-title" onClick={onHide} aria-expanded="true" title={`Hide ${title}`}>
        <Icon name={icon} size={14} /><span className="eyebrow">{title}</span>
      </button>
      {children}
      <button type="button" className="icon-btn side-panel-hide" onClick={onHide} aria-label={`Hide ${title}`} title={`Hide ${title}`}><Icon name="up" size={15} /></button>
    </div>
  );
}

export default function LessonPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const focus = Number(params.get('hl')) || null;
  const toPractice = params.get('practice') === '1';
  const [d, setD] = useState<any>(null);
  const [tocOpen, setTocOpen] = useState(false);
  const [mod, setMod] = useState<any>(null);
  const [error, setError] = useState<any>(null);
  const [note, setNote] = useState('');
  const [noteState, setNoteState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const noteTimer = useRef<number>();
  const [hidden, setHidden] = useState<Panel[]>(readHidden);
  const toggle = (p: Panel) => setHidden((h) => {
    const next = h.includes(p) ? h.filter((x) => x !== p) : [...h, p];
    try { localStorage.setItem('ldl-lesson-hidden', JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });
  useHeartbeat(`lesson:${id}`);
  useEffect(() => {
    setD(null);
    api(`/lessons/${id}`).then((r) => { setD(r); setNote(r.note?.body ?? ''); return api(`/modules/${r.lesson.module_id}`); }).then(setMod).catch(setError);
    window.scrollTo(0, 0);
  }, [id]);
  // Opened on the practice lab of the lesson: wait for it (it loads after the text), then scroll to it.
  useEffect(() => {
    if (!toPractice || !d) return;
    let tries = 0;
    const t = window.setInterval(() => {
      const lab = document.querySelector('.sql-lab');
      if (lab || ++tries > 40) { window.clearInterval(t); lab?.scrollIntoView({ block: 'start' }); }
    }, 150);
    return () => window.clearInterval(t);
  }, [toPractice, d]);
  useCrumbs([{ label: 'My learning plan', to: '/app/plan' }, { label: d?.module.title ?? '…', to: d ? `/app/modules/${d.module.id}` : undefined }, { label: d?.lesson.title ?? '…' }]);
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;

  const idx = d.siblings.findIndex((s: any) => s.id === id);
  const next = d.siblings[idx + 1];
  const completeAndGo = async () => {
    const r = await post(`/lessons/${id}/complete`);
    celebrate(r.celebrations, r.achievements);
    if (next) nav(`/app/lessons/${next.id}`);
    else nav(`/app/modules/${d.module.id}/review`);
  };
  const onNote = (v: string) => {
    setNote(v); setNoteState('saving');
    clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => put(`/me/notes/lesson/${id}`, { body: v }).then(() => setNoteState('saved')).catch(() => setNoteState('idle')), 700);
  };
  const done = d.siblings.filter((s: any) => s.status === 'completed').length;

  return (
    <div className="lesson-wrap">
    <div className="lesson-layout">
      <nav className={`lesson-nav stack ${tocOpen ? 'open' : ''}`} aria-label="Module content">
        <Link to={`/app/modules/${d.module.id}`} className="eyebrow" style={{ textDecoration: 'none' }}><Icon name="back" size={13} /> {d.module.title}</Link>
        <div className="row" style={{ gap: 8 }}><div className="grow"><Progress value={(done / d.siblings.length) * 100} size="thin" /></div><span className="num subtle" style={{ fontSize: 12 }}>{done}/{d.siblings.length}</span></div>
        <button type="button" className="toc-toggle btn btn-neutral btn-sm" aria-expanded={tocOpen} onClick={() => setTocOpen(!tocOpen)}>
          {tocOpen ? 'Hide' : 'Show'} the chapter contents ({d.siblings.length} lessons)
        </button>
        <div className="stack toc-body" style={{ gap: 2 }}>
          <span className="nav-label" style={{ padding: '8px 10px 4px' }}>Lessons</span>
          {d.siblings.map((s: any) => (
            <Link key={s.id} to={`/app/lessons/${s.id}`} className={`toc-item ${s.id === id ? 'active' : ''}`}>
              <StatusIcon status={s.status === 'completed' ? 'completed' : s.id === id ? 'current' : 'available'} small />{s.title}
            </Link>
          ))}
          {mod?.labs?.length > 0 && <span className="nav-label" style={{ padding: '12px 10px 4px' }}>Labs</span>}
          {mod?.labs?.map((l: any) => <Link key={l.id} to={`/app/labs/${l.id}`} className="toc-item"><StatusIcon status={l.status === 'completed' ? 'completed' : 'available'} small />{l.title}</Link>)}
          {mod?.quiz && <><span className="nav-label" style={{ padding: '12px 10px 4px' }}>Quiz</span><Link to={`/app/quiz/${mod.quiz.id}`} className="toc-item"><StatusIcon status={mod.quiz.passed ? 'completed' : 'available'} small />{mod.quiz.title}</Link></>}
        </div>
      </nav>

      <article style={{ minWidth: 0 }}>
        <div className="stack" style={{ gap: 8, marginBottom: 28, maxWidth: 'var(--reading-max)' }}>
          <Eyebrow tone="primary">{d.lesson.kind === 'demo' ? 'Demonstration' : 'Lesson'} · {d.lesson.minutes} min</Eyebrow>
          <h1 className="title-xl">{d.lesson.title}</h1>
        </div>
        <LessonSteps lessonId={id!} body={d.lesson.body_md} checkpoints={d.checkpoints ?? []} open={!!focus || toPractice} focus={focus} finish={
          <div className="row" style={{ maxWidth: 'var(--reading-max)', marginTop: 40, paddingTop: 24, borderTop: '1px solid var(--border)' }}>
            {idx > 0 && <Link className="btn btn-secondary" to={`/app/lessons/${d.siblings[idx - 1].id}`}><Icon name="back" size={16} /> Previous lesson</Link>}
            <div className="grow" />
            <button className="btn btn-primary btn-lg" onClick={completeAndGo}>
              {d.lesson.status === 'completed' ? 'Next' : 'Mark as complete'} {next ? '& continue' : '& review the chapter'} <Icon name="arrow" size={16} />
            </button>
          </div>
        } />
        <div style={{ maxWidth: 'var(--reading-max)', marginTop: 40, paddingTop: 24, borderTop: '1px solid var(--border)' }}>
          <Discussion target={`lesson:${id}`} />
        </div>
      </article>

      <aside className="lesson-aside stack-lg">
        {hidden.length > 0 && (
          <div className="side-chips" aria-label="Hidden panels">
            {(['objectives', 'notes'] as Panel[]).filter((p) => hidden.includes(p)).map((p) => (
              <button key={p} type="button" className="side-chip" onClick={() => toggle(p)} aria-expanded="false" title={`Show ${PANELS[p].title}`}>
                <Icon name={PANELS[p].icon} size={14} />{PANELS[p].title}
                {p === 'objectives' && mod?.module.objectives?.length > 0 && <span className="side-chip-count num">{mod.module.objectives.length}</span>}
                {p === 'notes' && note.trim() && <span className="side-chip-dot" aria-label="(has a note)" />}
              </button>
            ))}
          </div>
        )}
        {!hidden.includes('objectives') && (
          <section className="card tight side-panel">
            <PanelHead panel="objectives" onHide={() => toggle('objectives')} />
            <ul className="check-list">{(mod?.module.objectives ?? []).map((o: string) => <li key={o} style={{ fontSize: 13 }}><span className="mark-next">→</span><span><InlineMarkdown source={o} /></span></li>)}</ul>
          </section>
        )}
        {mod?.labs?.[0] && (
          <section className="card tight primary-edge stack" style={{ gap: 10 }}>
            <div className="eyebrow" style={{ display: 'flex' }}>Practice · {mod.labs.length} lab{mod.labs.length > 1 ? 's' : ''}</div>
            {mod.labs.map((lab: any) => (
              <div key={lab.id} className="stack" style={{ gap: 6 }}>
                <strong style={{ fontSize: 14 }}>{lab.title}</strong>
                <Link to={`/app/labs/${lab.id}`} className="btn btn-sm btn-secondary btn-block"><Icon name="lab" size={14} /> Open the lab</Link>
              </div>
            ))}
          </section>
        )}
        {mod?.cert_objectives?.length > 0 && (
          <section className="card tight">
            <div className="eyebrow accent" style={{ marginBottom: 8 }}>Certification</div>
            <ul className="list-plain">{mod.cert_objectives.slice(0, 4).map((o: any) => <li key={o.id} style={{ fontSize: 12.5 }}><span className="mono subtle">{o.id}</span> {o.text}</li>)}</ul>
          </section>
        )}
        {!hidden.includes('notes') && (
          <section className="card tight side-panel">
            <PanelHead panel="notes" onHide={() => toggle('notes')}>
              <span className="hint">{noteState === 'saving' ? 'Saving…' : noteState === 'saved' ? <span className="row" style={{ gap: 4 }}><Icon name="check" size={13} /> Saved</span> : ''}</span>
            </PanelHead>
            <textarea className="textarea" value={note} onChange={(e) => onNote(e.target.value)} placeholder="Personal notes for this lesson…" aria-label="Personal notes" style={{ minHeight: 120 }} />
          </section>
        )}
      </aside>
    </div>
    </div>
  );
}
