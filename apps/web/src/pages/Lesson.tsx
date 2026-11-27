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

import { tx } from '../i18n/tx';
import { getLocale, t, tn } from '../i18n';
import { lessonVideos, pickVersion, saveVideoLang, savedVideoLang, videoLangs, type VideoLang } from '../lib/lessonVideos';
// Every card of the side column (Objectives, Practice, Certification, My notes) can be hidden: it folds into a small
// chip (icon + name) and a click opens it again. Remembered per browser. When every card of the lesson is hidden, the
// side column shrinks to its chips and the lesson takes the room (wider reading width).
type Panel = 'objectives' | 'practice' | 'cert' | 'notes';
const PANELS: Record<Panel, { icon: string; title: string }> = {
  objectives: { icon: 'target', title: 'Objectives' },
  practice: { icon: 'lab', title: 'Practice' },
  cert: { icon: 'cert', title: 'Certification' },
  notes: { icon: 'pencil', title: 'My notes' },
};
const readHidden = (): Panel[] => { try { return JSON.parse(localStorage.getItem('ldl-lesson-hidden') ?? '[]'); } catch { return []; } };

function PanelHead({ panel, onHide, children }: { panel: Panel; onHide: () => void; children?: ReactNode }) {
  const { icon, title } = PANELS[panel];
  return (
    <div className="side-panel-head">
      <button type="button" className="side-panel-title" onClick={onHide} aria-expanded="true" title={t('Hide {0}', t(title))}>
        <Icon name={icon} size={14} /><span className="eyebrow">{t(title)}</span>
      </button>
      {children}
      <button type="button" className="icon-btn side-panel-hide" onClick={onHide} aria-label={t('Hide {0}', t(title))} title={t('Hide {0}', t(title))}><Icon name="up" size={15} /></button>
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
  useCrumbs([{ label: t('My learning plan'), to: '/app/plan' }, { label: d?.module.title ?? '…', to: d ? `/app/modules/${d.module.id}` : undefined }, { label: d?.lesson.title ?? '…' }]);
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
  // Cards this lesson has (Practice and Certification only exist in some chapters), and the ones not hidden.
  const present: Panel[] = ['objectives', ...(mod?.labs?.length ? ['practice' as const] : []), ...(mod?.cert_objectives?.length ? ['cert' as const] : []), 'notes'];
  const shown = present.filter((p) => !hidden.includes(p));
  const chipCount: Partial<Record<Panel, number>> = { objectives: mod?.module.objectives?.length, practice: mod?.labs?.length, cert: mod?.cert_objectives?.length };
  const wide = shown.length === 0;

  return (
    <div className="lesson-wrap">
    <div className={`lesson-layout ${wide ? 'wide' : ''}`}>
      <nav className={`lesson-nav stack ${tocOpen ? 'open' : ''}`} aria-label={t('Module content')}>
        <Link to={`/app/modules/${d.module.id}`} className="eyebrow" style={{ textDecoration: 'none' }}><Icon name="back" size={13} /> {d.module.title}</Link>
        <div className="row" style={{ gap: 8 }}><div className="grow"><Progress value={(done / d.siblings.length) * 100} size="thin" /></div><span className="num subtle" style={{ fontSize: 12 }}>{done}/{d.siblings.length}</span></div>
        <button type="button" className="toc-toggle btn btn-neutral btn-sm" aria-expanded={tocOpen} onClick={() => setTocOpen(!tocOpen)}>
          {tx('{0} the chapter contents ({1} lessons)', tocOpen ? t('Hide') : t('Show'), d.siblings.length)}
        </button>
        <div className="stack toc-body" style={{ gap: 2 }}>
          <span className="nav-label" style={{ padding: '8px 10px 4px' }}>{t('Lessons')}</span>
          {d.siblings.map((s: any) => (
            <Link key={s.id} to={`/app/lessons/${s.id}`} className={`toc-item ${s.id === id ? 'active' : ''}`}>
              <StatusIcon status={s.status === 'completed' ? 'completed' : s.id === id ? 'current' : 'available'} small />{s.title}
            </Link>
          ))}
          {mod?.labs?.length > 0 && <span className="nav-label" style={{ padding: '12px 10px 4px' }}>{t('Labs')}</span>}
          {mod?.labs?.map((l: any) => <Link key={l.id} to={`/app/labs/${l.id}`} className="toc-item"><StatusIcon status={l.status === 'completed' ? 'completed' : 'available'} small />{l.title}</Link>)}
          {mod?.quiz && <><span className="nav-label" style={{ padding: '12px 10px 4px' }}>{t('Quiz')}</span><Link to={`/app/quiz/${mod.quiz.id}`} className="toc-item"><StatusIcon status={mod.quiz.passed ? 'completed' : 'available'} small />{mod.module?.title ? tx('Quiz · {0}', mod.module.title) : mod.quiz.title}</Link></>}
        </div>
      </nav>

      <article style={{ minWidth: 0 }}>
        {d.translated === false && <div className="translate-note" role="note"><Icon name="lang" size={16} /><span>{d.written_in === 'en' ? t('This lesson is not translated into French yet: it is shown in English. The terms you point at are still explained in French.') : t('This lesson is not translated into English yet: it is shown in French.')}</span></div>}
        <div className="stack" style={{ gap: 8, marginBottom: 28, maxWidth: 'var(--reading-max)' }}>
          <Eyebrow tone="primary">{tx('{0} · {1} min', d.lesson.kind === 'demo' ? t('Demonstration') : t('Lesson'), d.lesson.minutes)}</Eyebrow>
          <h1 className="title-xl">{d.lesson.title}</h1>
        </div>
        <LessonVideos key={id} lessonId={id!} />
        <LessonSteps lessonId={id!} body={d.lesson.body_md} checkpoints={d.checkpoints ?? []} open={!!focus || toPractice} focus={focus} finish={
          <div className="row" style={{ maxWidth: 'var(--reading-max)', marginTop: 40, paddingTop: 24, borderTop: '1px solid var(--border)' }}>
            {idx > 0 && <Link className="btn btn-secondary" to={`/app/lessons/${d.siblings[idx - 1].id}`}><Icon name="back" size={16} /> {t('Previous lesson')}</Link>}
            <div className="grow" />
            <button className="btn btn-primary btn-lg" onClick={completeAndGo}>
              {d.lesson.status === 'completed' ? t('Next') : t('Mark as complete')} {next ? t('& continue') : t('& review the chapter')} <Icon name="arrow" size={16} />
            </button>
          </div>
        } />
        <div style={{ maxWidth: 'var(--reading-max)', marginTop: 40, paddingTop: 24, borderTop: '1px solid var(--border)' }}>
          <Discussion target={`lesson:${id}`} />
        </div>
      </article>

      <aside className="lesson-aside stack-lg">
        {shown.length < present.length && (
          <div className="side-chips" aria-label={t('Hidden panels')}>
            {present.filter((p) => hidden.includes(p)).map((p) => (
              <button key={p} type="button" className="side-chip" onClick={() => toggle(p)} aria-expanded="false" title={t('Show {0}', t(PANELS[p].title))}>
                <Icon name={PANELS[p].icon} size={14} />{t(PANELS[p].title)}
                {chipCount[p] ? <span className="side-chip-count num">{chipCount[p]}</span> : null}
                {p === 'notes' && note.trim() && <span className="side-chip-dot" aria-label={t('(has a note)')} />}
              </button>
            ))}
          </div>
        )}
        {shown.includes('objectives') && (
          <section className="card tight side-panel">
            <PanelHead panel="objectives" onHide={() => toggle('objectives')} />
            <ul className="check-list">{(mod?.module.objectives ?? []).map((o: string) => <li key={o} style={{ fontSize: 13 }}><span className="mark-next">→</span><span><InlineMarkdown source={o} /></span></li>)}</ul>
          </section>
        )}
        {shown.includes('practice') && (
          <section className="card tight primary-edge side-panel stack" style={{ gap: 10 }}>
            <PanelHead panel="practice" onHide={() => toggle('practice')}><span className="hint">{tn(mod.labs.length, '{0} lab', '{0} labs')}</span></PanelHead>
            {mod.labs.map((lab: any) => (
              <div key={lab.id} className="stack" style={{ gap: 6 }}>
                <strong style={{ fontSize: 14 }}>{lab.title}</strong>
                <Link to={`/app/labs/${lab.id}`} className="btn btn-sm btn-secondary btn-block"><Icon name="lab" size={14} /> {t('Open the lab')}</Link>
              </div>
            ))}
          </section>
        )}
        {shown.includes('cert') && (
          <section className="card tight side-panel">
            <PanelHead panel="cert" onHide={() => toggle('cert')} />
            <ul className="list-plain">{mod.cert_objectives.slice(0, 4).map((o: any) => <li key={o.id} style={{ fontSize: 12.5 }}><span className="mono subtle">{o.id}</span> {o.text}</li>)}</ul>
          </section>
        )}
        {shown.includes('notes') && (
          <section className="card tight side-panel">
            <PanelHead panel="notes" onHide={() => toggle('notes')}>
              <span className="hint">{noteState === 'saving' ? t('Saving…') : noteState === 'saved' ? <span className="row" style={{ gap: 4 }}><Icon name="check" size={13} /> {t('Saved')}</span> : ''}</span>
            </PanelHead>
            <textarea className="textarea" value={note} onChange={(e) => onNote(e.target.value)} placeholder={t('Personal notes for this lesson…')} aria-label={t('Personal notes')} style={{ minHeight: 120 }} />
          </section>
        )}
      </aside>
    </div>
    </div>
  );
}

/** The lesson's explanation videos: one player, the language buttons when several languages exist, and when there are several videos, the list to switch between them. */
const LANG_LABEL: Record<VideoLang, () => string> = { en: () => t('English'), fr: () => t('French'), ar: () => t('Arabic') };
const NARRATED: Record<VideoLang, () => string> = { en: () => t('Narrated in English'), fr: () => t('Narrated in French'), ar: () => t('Narrated in Arabic') };

function LessonVideos({ lessonId }: { lessonId: string }) {
  const locale = getLocale();
  const videos = lessonVideos(lessonId, locale);
  const [i, setI] = useState(0);
  const [pref, setPref] = useState<VideoLang | null>(savedVideoLang);
  const langs = videoLangs(videos);
  const video = videos[i];
  if (!video) return null;
  const v = pickVersion(video, pref, locale);
  return (
    <figure className="lesson-video">
      {/* No download button, no "Save video as…" menu, no picture-in-picture: the video stays in the lesson. */}
      <video key={v.src} controls controlsList="nodownload noremoteplayback" disablePictureInPicture disableRemotePlayback lang={v.lang} dir="ltr"
        onContextMenu={(e) => e.preventDefault()} preload="metadata" playsInline poster={v.poster} src={v.src} aria-label={t('Video: {0}', video.title)}
        onEnded={() => { if (i < videos.length - 1) setI(i + 1); }} />
      <figcaption><Icon name="play" size={14} /> {videos.length > 1 ? tx('Video {0}/{1} · {2} · {3}', i + 1, videos.length, video.title, v.minutes) : tx('Video · {0} · {1}', video.title, v.minutes)}{v.lang !== locale && <span className="badge outline" style={{ marginLeft: 8 }}>{NARRATED[v.lang]()}</span>}</figcaption>
      {langs.length > 1 && (
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }} role="group" aria-label={t('Language of the video')}>
          <span className="subtle" style={{ fontSize: 13 }}>{t('Language of the video')}</span>
          {langs.map((l) => {
            const exists = video.versions.some((x) => x.lang === l);
            return (
              <button key={l} type="button" className={`btn btn-sm ${v.lang === l ? 'btn-primary' : 'btn-secondary'}`} disabled={!exists} aria-pressed={v.lang === l} aria-label={LANG_LABEL[l]()}
                title={exists ? LANG_LABEL[l]() : t('Not available in this language yet')} onClick={() => { setPref(l); saveVideoLang(l); }}>
                {l.toUpperCase()}
              </button>
            );
          })}
        </div>
      )}
      {videos.length > 1 && (
        <div className="row wrap" style={{ gap: 8, marginTop: 8 }} role="tablist" aria-label={t('Videos of this lesson')}>
          {videos.map((x, k) => (
            <button key={x.title + k} role="tab" aria-selected={k === i} className={`btn btn-sm ${k === i ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setI(k)}>
              {k + 1}. {x.title} · {pickVersion(x, pref, locale).minutes}
            </button>
          ))}
        </div>
      )}
    </figure>
  );
}
