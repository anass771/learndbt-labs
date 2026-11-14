import { useEffect, useState } from 'react';
import { ApiError, post } from '../lib/api';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
/**
 * The learner's real VS Code (code-server) embedded in the platform.
 * The API returns a one-time entry URL (/ide/<ws>/__open?token=…); the Workspace Service
 * proxy sets a cookie scoped to that workspace and redirects into VS Code.
 */
export function VsCodeFrame({ labId, onUnavailable, reloadKey = 0 }: { labId?: string; onUnavailable?: (reason: string) => void; reloadKey?: number }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    setUrl(null); setError('');
    post('/workspace/ide', labId ? { lab_id: labId } : {})
      .then((r) => { if (alive) { setUrl(r.url); setSeconds(r.start_seconds ?? null); } })
      .catch((e: ApiError) => {
        if (!alive) return;
        if (e.status === 501) onUnavailable?.(e.message);
        setError(e.message);
      });
    return () => { alive = false; };
  }, [labId, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div className="ws ws-theme" style={{ display: 'grid', placeItems: 'center' }}><div style={{ textAlign: 'center', maxWidth: 440, color: 'var(--ws-muted)' }}><p style={{ color: 'var(--ws-err)' }}>{t('VS Code could not be started.')}</p><p style={{ fontSize: 13 }}>{error}</p></div></div>;
  if (!url) return <div className="ws ws-theme" style={{ display: 'grid', placeItems: 'center', color: 'var(--ws-muted)' }}><div className="row">{tx('{0} Starting your VS Code environment…', <span className="spinner" />)}</div></div>;
  return (
    <div className="ws-theme" style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--ws-bg)' }}>
      <iframe title={t('VS Code')} src={url} style={{ flex: 1, border: 0, width: '100%', minHeight: 0 }} allow="clipboard-read; clipboard-write" />
      <footer className="ws-status" aria-live="polite" style={{ height: 24, flex: 'none' }}>
        <span className="ok">{t('● Session Active')}</span><span className="sep">|</span>
        <span className="ok">{t('✓ Auto-saved (files.autoSave)')}</span><span className="sep">|</span>
        <span>{tx('Environment: dbt Lab Workspace{0}', labId ? t(' · labs/{0}', labId) : '')}</span>
        <span className="right">{seconds !== null && <span>{tx('ready in {0} s', seconds.toFixed(1))}</span>}<span>{t('VS Code · dbt · DuckDB')}</span></span>
      </footer>
    </div>
  );
}

export type EditorMode = 'vscode' | 'light';
export function useEditorMode(): [EditorMode, (m: EditorMode) => void] {
  const [mode, setModeState] = useState<EditorMode>(() => {
    try { return (localStorage.getItem('ldl-editor') as EditorMode) || 'vscode'; } catch { return 'vscode'; }
  });
  const setMode = (m: EditorMode) => { setModeState(m); try { localStorage.setItem('ldl-editor', m); } catch { /* storage unavailable */ } };
  return [mode, setMode];
}
