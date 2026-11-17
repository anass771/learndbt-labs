import { useEffect, useRef, useState } from 'react';
import { LangSwitch } from '../i18n/LangSwitch';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, post, put } from '../lib/api';
import { toast } from '../lib/auth';
import { useHeartbeat } from '../lib/hooks';
import { Markdown } from '../components/Markdown';
import { Discussion } from '../components/Discussion';
import { celebrate } from '../components/Celebration';
import { useLocale } from '../components/Badge';
import { BrandMark, Eyebrow, Icon, levelLabel, Loading, StatusIcon } from '../components/ui';
import { WorkspaceView, type WorkspaceHandle } from '../workspace/WorkspaceView';
import { useEditorMode, VsCodeFrame } from '../workspace/VsCodeFrame';
import { ThemeToggle } from '../components/Shell';
import { askConfirm } from '../components/Dialogs';

import { tx } from '../i18n/tx';
import { t, tn } from '../i18n';
const HINT_LEVELS = [t('Light hint'), t('Technical hint'), t('Detailed explanation'), t('Full solution')];

export default function LabPage() {
  const { id } = useParams();
  const [lab, setLab] = useState<any>(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(true);
  const [validating, setValidating] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [params] = useSearchParams();
  const linkedStep = params.get('step');
  const [talk, setTalk] = useState<string | null>(linkedStep);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const ws = useRef<WorkspaceHandle | null>(null);
  const [mode, setMode] = useEditorMode();
  useHeartbeat(`lab:${id}`);

  useEffect(() => {
    let alive = true;
    setStarting(true); setError('');
    api(`/labs/${id}`).then((r) => {
      if (!alive) return;
      setLab(r); setNote(r.note ?? '');
      api(`/discussions/counts?prefix=${encodeURIComponent(`lab:${id}:`)}`).then((c) => alive && setCounts(c.counts)).catch(() => {});
      return post(`/labs/${id}/start`).then((s) => {
        if (!alive) return;
        setLab((x: any) => ({ ...x, ...s }));
        const linked = linkedStep && s.steps.some((st: any) => st.id === linkedStep) ? linkedStep : null;
        setOpen(linked ?? s.steps.find((st: any) => st.status === 'current' || st.status === 'failed')?.id ?? s.steps[0]?.id);
      });
    }).catch((e) => alive && setError(e.message)).finally(() => alive && setStarting(false));
    return () => { alive = false; };
  }, [id]);

  const validate = async (stepId: string) => {
    setValidating(stepId);
    try {
      await ws.current?.flush();
      const r = await post(`/labs/${id}/validate`, { step_id: stepId });
      setLab((x: any) => ({ ...x, ...r }));
      if (r.completed) { if (r.celebrations?.length) celebrate(r.celebrations, r.achievements); else { toast(t('Lab completed — great work!')); celebrate([], r.achievements); } }
      else if (r.step_passed) {
        toast(t('Step validated'));
        const next = r.steps.find((s: any) => s.status === 'current');
        if (next) setOpen(next.id);
      }
    } catch (e: any) { toast(e.message); } finally { setValidating(null); }
  };
  const hint = async (stepId: string) => {
    const r = await post(`/labs/${id}/hints/${stepId}`);
    setLab((x: any) => ({ ...x, steps: x.steps.map((s: any) => (s.id === stepId ? { ...s, hints: r.hints } : s)) }));
  };
  const reset = async () => {
    if (!(await askConfirm({ title: t('Reset this lab?'), message: t('Your current files are archived and remain in the version history.'), confirmLabel: t('Reset the lab'), tone: 'danger', icon: 'repeat' }))) return;
    const r = await post(`/labs/${id}/reset`);
    setLab((x: any) => ({ ...x, ...r }));
    location.reload();
  };

  if (error && !lab) return <div className="page"><div className="alert error">{error}</div></div>;
  if (!lab) return <Loading label={t('Preparing your lab environment…')} />;
  const { passed, total } = lab.progress;
  return (
    <div className="lab-page ws-theme">
      <header className="lab-top">
        <Link to="/app" aria-label={t('Dashboard')}><BrandMark size={26} /></Link>
        <Link to={`/app/modules/${lab.lab.module_id}`} style={{ fontSize: 13 }}><Icon name="back" size={14} /> {lab.lab.module_title}</Link>
        <span className="muted">/</span>
        <span className="title">{lab.lab.title}</span>
        <div style={{ flex: 1 }} />
        <div className="prog"><span>{lab.lab.is_capstone ? t('Milestones') : t('Progress')}</span><span className="bar"><span style={{ width: `${(passed / total) * 100}%` }} /></span><strong style={{ color: 'var(--ws-text)' }} className="num">{passed}/{total}</strong></div>
        {lab.session?.status === 'completed' && <span className="badge success">{t('Completed')}</span>}
        <EditorSwitch mode={mode} setMode={setMode} />
        <button className="ws-btn ghost" onClick={reset} title={t('Reset the lab folder')}><Icon name="refresh" size={13} /> {t('Reset')}</button>
        <LangSwitch />
        <ThemeToggle />
      </header>
      <div className="lab-body">
        <aside className="lab-instructions" aria-label={t('Lab instructions')}>
          <div className="inner">
            <Eyebrow tone="primary">{tx('{0} · {1} · {2} min', lab.lab.is_capstone ? t('Capstone project') : t('Lab'), levelLabel(lab.lab.difficulty), lab.lab.minutes)}</Eyebrow>
            <h1 className="title-lg" style={{ margin: '6px 0 14px' }}>{lab.lab.title}</h1>
            <div className="eyebrow" style={{ marginBottom: 4 }}>{t('Context')}</div>
            <Markdown source={lab.lab.context} className="prose" />
            <div className="card tight primary-edge" style={{ margin: '4px 0 18px' }}><div className="eyebrow" style={{ marginBottom: 4 }}>{t('Objective')}</div><div style={{ fontSize: 14, fontWeight: 560 }}>{lab.lab.objective}</div></div>
            {starting && <div className="alert info row">{tx('{0} Preparing files and data in your workspace…', <span className="spinner" />)}</div>}
            {error && <div className="alert error">{error}</div>}
            <div className="eyebrow" style={{ margin: '8px 0 10px' }}>{lab.lab.is_capstone ? t('Milestones') : t('Instructions')}</div>
            {lab.steps.map((s: any, i: number) => {
              const isOpen = open === s.id;
              return (
                <div key={s.id} className={`lab-step ${s.status}`}>
                  <button className="lab-step-head" onClick={() => setOpen(isOpen ? null : s.id)} aria-expanded={isOpen}>
                    <StatusIcon status={s.status === 'locked' ? 'locked' : s.status} small />
                    <strong>{lab.lab.is_capstone ? s.title : t('Step {0} — {1}', i + 1, s.title)}</strong>
                    <Icon name={isOpen ? 'x' : 'arrow'} size={13} />
                  </button>
                  {isOpen && (
                    <div className="lab-step-body">
                      <Markdown source={s.instructions} />
                      <div className="eyebrow" style={{ margin: '6px 0 4px' }}>{t('Validation')}</div>
                      {s.checks.map((c: any, j: number) => (
                        <div key={j} className="check-row">
                          <span className={c.ok === undefined ? 'mark-idle' : c.ok ? 'mark-ok' : 'mark-ko'} role="img" aria-label={c.ok === undefined ? t('Not checked yet') : c.ok ? t('Passed') : t('Failed')}><Icon name={c.ok === undefined ? 'dot' : c.ok ? 'ok' : 'ko'} size={17} /></span>
                          <div><div>{c.label}</div>{c.ok === false && c.message && <div className="msg">{c.message}</div>}</div>
                        </div>
                      ))}
                      <div className="row" style={{ marginTop: 12 }}>
                        <button className="btn btn-primary btn-sm" disabled={s.status === 'locked' || !!validating || starting} onClick={() => validate(s.id)}>{validating === s.id ? <>{tx('{0} Checking…', <span className="spinner" style={{ width: 13, height: 13 }} />)}</> : s.status === 'passed' ? t('Re-validate') : t('Validate step')}</button>
                        {s.hints_total > 0 && s.status !== 'locked' && s.hints.length < s.hints_total && <button className="btn btn-ghost btn-sm" onClick={() => hint(s.id)}><Icon name="bulb" size={14} /> {s.hints.length === 0 ? t('Need a hint?') : t('Next: {0}', HINT_LEVELS[s.hints.length])}</button>}
                      </div>
                      {s.status === 'locked' && <p className="hint" style={{ marginTop: 8 }}>{t('Validate the previous step first.')}</p>}
                      {s.hints.map((h: string, k: number) => (
                        <div key={k} className="hint-box"><div className="lvl">{HINT_LEVELS[k] ?? t('Hint {0}', k + 1)}</div>{k === s.hints_total - 1 || h.includes('\n') ? <pre>{h}</pre> : <Markdown source={h} className="prose" />}</div>
                      ))}
                      {s.status !== 'locked' && (() => {
                        const target = `lab:${lab.lab.id}:${s.id}`;
                        const n = counts[target] ?? 0;
                        return talk === s.id
                          ? <div className="lab-step-discussion"><Discussion target={target} compact onCount={(c) => setCounts((x) => ({ ...x, [target]: c }))} /><button className="link-btn" style={{ marginTop: 8 }} onClick={() => setTalk(null)}>{t('Hide the discussion')}</button></div>
                          : <button className="link-btn lab-step-talk" onClick={() => setTalk(s.id)} aria-label={tn(n, 'Discussion of this step, {0} comment', 'Discussion of this step, {0} comments')}><Icon name="chat" size={13} />{tx(' Discussion{0}', n > 0 ? tn(n, ' · {0} comment', ' · {0} comments') : t(' — add a comment'))}</button>;
                      })()}
                    </div>
                  )}
                </div>
              );
            })}
            {lab.session?.status === 'completed' && (
              <div className="alert success" style={{ marginTop: 16 }}>{tx('All {0} validated. {1}', lab.lab.is_capstone ? t('milestones') : t('steps'), <Link to={`/app/modules/${lab.lab.module_id}`}>{t('Back to the module')}</Link>)}</div>
            )}
            <div className="row wrap" style={{ gap: 6, margin: '18px 0 8px' }}>{lab.lab.skills.map((s: any) => <span key={s.id} className="badge primary">{s.name}</span>)}</div>
            <div className="field" style={{ marginTop: 16 }}>
              <label htmlFor="lab-note">{t('My notes')}</label>
              <textarea id="lab-note" className="textarea" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => put(`/me/notes/lab/${id}`, { body: note })} placeholder={t('Commands to remember, mistakes made…')} />
            </div>
          </div>
        </aside>
        <div style={{ minHeight: 0 }}>
          {!starting && !error && mode === 'vscode' && <VsCodeFrame labId={lab.lab.id} onUnavailable={() => setMode('light')} />}
          {!starting && !error && mode === 'light' && <WorkspaceView root={lab.lab.path} handleRef={ws} environment={`dbt Lab Workspace · ${lab.lab.path}`} />}
          {starting && <div className="ws" style={{ display: 'grid', placeItems: 'center', color: 'var(--ws-muted)' }}><div className="row">{tx('{0} Starting your dedicated workspace…', <span className="spinner" />)}</div></div>}
        </div>
      </div>
    </div>
  );
}

export function EditorSwitch({ mode, setMode }: { mode: 'vscode' | 'light'; setMode: (m: 'vscode' | 'light') => void }) {
  return (
    <div role="radiogroup" aria-label={t('Editor')} style={{ display: 'flex', border: '1px solid var(--ws-border)', borderRadius: 6, overflow: 'hidden' }}>
      {([['vscode', 'VS Code'], ['light', t('Light editor')]] as const).map(([m, label]) => (
        <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
          style={{ background: mode === m ? 'var(--ws-active)' : 'transparent', color: mode === m ? 'var(--ws-text)' : 'var(--ws-muted)', border: 0, padding: '5px 10px', font: 'inherit', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{label}</button>
      ))}
    </div>
  );
}
