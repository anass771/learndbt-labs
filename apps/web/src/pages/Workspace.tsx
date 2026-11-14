import { useState } from 'react';
import { Link } from 'react-router-dom';
import { post } from '../lib/api';
import { toast } from '../lib/auth';
import { BrandMark, Icon } from '../components/ui';
import { ThemeToggle } from '../components/Shell';
import { WorkspaceView } from '../workspace/WorkspaceView';
import { useEditorMode, VsCodeFrame } from '../workspace/VsCodeFrame';
import { EditorSwitch } from './Lab';
import { askConfirm } from '../components/Dialogs';

/** The learner's personal environment: real VS Code (default) or the light built-in editor. */
export default function WorkspacePage() {
  const [mode, setMode] = useEditorMode();
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const action = async (path: string, confirmText: string, done: string) => {
    if (!(await askConfirm({ title: confirmText }))) return;
    setBusy(true);
    try { await post(path); toast(done); setReloadKey((k) => k + 1); } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="lab-page ws-theme">
      <header className="lab-top">
        <Link to="/app" aria-label="Dashboard"><BrandMark size={26} /></Link>
        <Link to="/app" style={{ fontSize: 13 }}><Icon name="back" size={14} /> Dashboard</Link>
        <span className="muted">/</span>
        <span className="title">My workspace</span>
        <div style={{ flex: 1 }} />
        <span className="muted" style={{ fontSize: 12 }}>Every lab lives in <code>labs/&lt;lab-id&gt;</code></span>
        <EditorSwitch mode={mode} setMode={setMode} />
        {mode === 'vscode' && <>
          <button className="ws-btn ghost" disabled={busy} onClick={() => action('/workspace/restart', 'Restart your environment with the latest version? Files and settings are kept.', 'Environment restarted')} title="Restart from the latest image"><Icon name="refresh" size={13} /> Restart</button>
          <button className="ws-btn ghost" disabled={busy} onClick={() => action('/workspace/reset-settings', 'Reset VS Code settings to the course defaults? Your files are kept and your current settings are archived.', 'VS Code settings reset')} title="Reset VS Code settings">Reset settings</button>
        </>}
        <ThemeToggle />
      </header>
      <div style={{ minHeight: 0 }}>
        {mode === 'vscode' ? <VsCodeFrame reloadKey={reloadKey} onUnavailable={() => setMode('light')} /> : <WorkspaceView root="" environment="dbt Lab Workspace" />}
      </div>
    </div>
  );
}
