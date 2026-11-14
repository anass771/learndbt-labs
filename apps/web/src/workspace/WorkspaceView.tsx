import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Editor, { DiffEditor } from '@monaco-editor/react';
import { lint, monaco } from './monaco';
import { ConflictError, languageFor, WorkspaceClient, type TreeNode, type Version } from './client';
import { TerminalPane } from './Terminal';
import { Icon } from '../components/ui';
import '../styles/workspace.css';
import { askConfirm, showAlert } from '../components/Dialogs';

import { tx } from '../i18n/tx';
import { t, t as _t } from '../i18n';
type SaveState = 'saved' | 'saving' | 'error' | 'conflict';
interface Tab { path: string; hash: string; dirty: boolean; state: SaveState; conflict?: { content: string; hash: string } }

const ext = (p: string) => { const e = p.split('.').pop()?.toLowerCase() ?? ''; return e === 'yaml' ? 'yml' : ['sql', 'yml', 'py', 'md', 'csv'].includes(e) ? e : 'other'; };
const FICON: Record<string, string> = { sql: 'SQL', yml: 'YML', py: 'PY', md: 'MD', csv: 'CSV', other: '•' };
const draftKey = (p: string) => `ldl-draft:${p}`;
const timeLabel = (ms: number) => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });

export interface WorkspaceHandle { runCommand: (cmd: string) => void; flush: () => Promise<void> }

export function WorkspaceView({ root = '', initialFile, handleRef, environment = 'dbt Lab Workspace' }: {
  root?: string; initialFile?: string; handleRef?: React.MutableRefObject<WorkspaceHandle | null>; environment?: string;
}) {
  const client = useMemo(() => new WorkspaceClient(), []);
  const [ready, setReady] = useState<'loading' | 'ok' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [info, setInfo] = useState<any>(null);
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set([root, `${root}/models`.replace(/^\//, '')]));
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<number | null>(null);
  const [problems, setProblems] = useState(0);
  const [termHeight, setTermHeight] = useState(260);
  const [showHistory, setShowHistory] = useState(false);
  const [versions, setVersions] = useState<Version[]>([]);
  const [diff, setDiff] = useState<{ version: Version & { content: string } } | null>(null);
  const [creating, setCreating] = useState<null | { kind: 'file' | 'dir'; parent: string }>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const models = useRef(new Map<string, monaco.editor.ITextModel>());
  const timers = useRef(new Map<string, number>());
  const tabsRef = useRef(tabs); tabsRef.current = tabs;
  const activeRef = useRef(active); activeRef.current = active;
  const commandRef = useRef<((cmd: string) => void) | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  const refreshTree = useCallback(async () => {
    try { setTree(await client.tree(root)); } catch { /* transient */ }
  }, [client, root]);

  useEffect(() => {
    client.init().then(async (r) => {
      setInfo(r.status);
      await refreshTree();
      setReady('ok');
      client.info().then(setInfo).catch(() => {});
      if (initialFile) openFile(initialFile);
    }).catch((e) => { setErrorMsg(e.message); setReady('error'); });
    return () => { models.current.forEach((m) => m.dispose()); models.current.clear(); };
  }, [client, root]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateTab = (path: string, patch: Partial<Tab>) => setTabs((ts) => ts.map((t) => (t.path === path ? { ...t, ...patch } : t)));

  /** Autosave: debounced write with optimistic concurrency (base hash). Drafts survive a lost connection. */
  const save = useCallback(async (path: string, force = false) => {
    const model = models.current.get(path);
    const tab = tabsRef.current.find((t) => t.path === path);
    if (!model || !tab) return;
    const content = model.getValue();
    updateTab(path, { state: 'saving' });
    try {
      const r = await client.write(path, content, tab.hash, force);
      try { localStorage.removeItem(draftKey(path)); } catch { /* storage unavailable */ }
      const stillSame = model.getValue() === content;
      updateTab(path, { hash: r.hash, dirty: !stillSame, state: 'saved', conflict: undefined });
      setLastSaved(Date.now());
    } catch (e) {
      if (e instanceof ConflictError) updateTab(path, { state: 'conflict', conflict: { content: e.current, hash: e.hash } });
      else {
        updateTab(path, { state: 'error' });
        try { localStorage.setItem(draftKey(path), content); } catch { /* storage unavailable */ }
        window.setTimeout(() => save(path), 5000);
      }
    }
  }, [client]);

  const scheduleSave = (path: string) => {
    clearTimeout(timers.current.get(path));
    timers.current.set(path, window.setTimeout(() => save(path), 700));
  };

  const flush = useCallback(async () => {
    const dirty = tabsRef.current.filter((t) => t.dirty && t.state !== 'conflict');
    for (const t of dirty) { clearTimeout(timers.current.get(t.path)); await save(t.path); }
  }, [save]);

  useEffect(() => {
    if (handleRef) handleRef.current = { runCommand: (cmd) => commandRef.current?.(cmd), flush };
  });
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    const onUnload = (e: BeforeUnloadEvent) => { if (tabsRef.current.some((t) => t.dirty)) { flush(); e.preventDefault(); } };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('beforeunload', onUnload); };
  }, [flush]);

  async function openFile(path: string) {
    if (!models.current.has(path)) {
      try {
        const f = await client.read(path);
        const content = f.content;
        let draft: string | null = null;
        try { draft = localStorage.getItem(draftKey(path)); } catch { /* storage unavailable */ }
        const model = monaco.editor.createModel(draft ?? content, languageFor(path), monaco.Uri.parse(`file:///${path}`));
        models.current.set(path, model);
        model.onDidChangeContent(() => { updateTab(path, { dirty: true }); lint(model); scheduleSave(path); });
        lint(model);
        setTabs((ts) => (ts.some((t) => t.path === path) ? ts : [...ts, { path, hash: f.hash, dirty: draft !== null && draft !== content, state: 'saved' }]));
        if (draft !== null && draft !== content) scheduleSave(path);
      } catch (e) { await showAlert((e as Error).message); return; }
    }
    setActive(path);
  }

  const closeTab = async (path: string) => {
    const t = tabsRef.current.find((x) => x.path === path);
    if (t?.dirty) await save(path);
    models.current.get(path)?.dispose(); models.current.delete(path);
    setTabs((ts) => ts.filter((x) => x.path !== path));
    if (active === path) setActive(tabsRef.current.filter((x) => x.path !== path).slice(-1)[0]?.path ?? null);
  };

  // Keep the explorer and non-dirty open files in sync with changes made from the terminal.
  const syncFromDisk = useCallback(async () => {
    await refreshTree();
    const t = tabsRef.current.find((x) => x.path === active);
    if (!t || t.dirty || t.state === 'saving') return;
    try {
      const f = await client.read(t.path);
      if (f.hash !== t.hash) {
        const model = models.current.get(t.path);
        if (model && !tabsRef.current.find((x) => x.path === t.path)?.dirty) {
          const view = editorRef.current?.saveViewState();
          model.pushEditOperations([], [{ range: model.getFullModelRange(), text: f.content }], () => null);
          updateTab(t.path, { hash: f.hash, dirty: false });
          if (view) editorRef.current?.restoreViewState(view);
        }
      }
    } catch { /* file deleted from terminal */ }
  }, [active, client, refreshTree]);
  const activityTimer = useRef<number>();
  const onTerminalActivity = () => { clearTimeout(activityTimer.current); activityTimer.current = window.setTimeout(syncFromDisk, 900); };
  useEffect(() => { const t = setInterval(() => document.visibilityState === 'visible' && refreshTree(), 8000); return () => clearInterval(t); }, [refreshTree]);

  // Problems counter for the active file (YAML / Jinja diagnostics)
  useEffect(() => {
    const update = () => { const m = active ? models.current.get(active) : undefined; setProblems(m ? monaco.editor.getModelMarkers({ resource: m.uri }).length : 0); };
    update();
    const sub = monaco.editor.onDidChangeMarkers(update);
    return () => sub.dispose();
  }, [active, tabs.length]);

  // Version history of the active file
  useEffect(() => {
    if (showHistory && active) client.history(active).then(setVersions).catch(() => setVersions([]));
  }, [showHistory, active, client, lastSaved]);

  const restore = async (v: Version) => {
    if (!active) return;
    await flush();
    const r = await client.restore(v.id);
    const f = await client.read(r.path);
    const model = models.current.get(r.path);
    if (model) { model.setValue(f.content); updateTab(r.path, { hash: f.hash, dirty: false, state: 'saved' }); clearTimeout(timers.current.get(r.path)); }
    setDiff(null);
    setLastSaved(Date.now());
  };

  const resolveConflict = (path: string, keepMine: boolean) => {
    const t = tabsRef.current.find((x) => x.path === path);
    if (!t?.conflict) return;
    if (keepMine) { updateTab(path, { hash: t.conflict.hash }); setTimeout(() => save(path, true)); }
    else { const m = models.current.get(path); updateTab(path, { hash: t.conflict.hash, conflict: undefined, state: 'saved', dirty: false }); m?.setValue(t.conflict.content); setTimeout(() => updateTab(path, { dirty: false })); clearTimeout(timers.current.get(path)); }
  };

  const createEntry = async (name: string) => {
    if (!creating || !name.trim()) { setCreating(null); return; }
    const path = [creating.parent, name.trim()].filter(Boolean).join('/');
    try {
      await client.fs(creating.kind === 'dir' ? 'mkdir' : 'create', path);
      setExpanded((s) => new Set([...s, creating.parent]));
      await refreshTree();
      if (creating.kind === 'file') openFile(path);
    } catch (e) { await showAlert((e as Error).message); }
    setCreating(null);
  };
  const renameEntry = async (from: string, name: string) => {
    setRenaming(null);
    if (!name.trim() || name === from.split('/').pop()) return;
    const to = [...from.split('/').slice(0, -1), name.trim()].join('/');
    try { await flush(); await client.fs('rename', from, to); if (models.current.has(from)) { await closeTab(from); openFile(to); } refreshTree(); } catch (e) { await showAlert((e as Error).message); }
  };
  const deleteEntry = async (path: string) => {
    if (!(await askConfirm({ title: t('Delete {0}?', path), message: t('It stays recoverable from the version history.'), confirmLabel: t('Delete'), tone: 'danger' }))) return;
    await client.fs('delete', path);
    if (models.current.has(path)) closeTab(path);
    refreshTree();
  };

  const selectedDir = active ? active.split('/').slice(0, -1).join('/') : root;
  const activeTab = tabs.find((t) => t.path === active);
  const anyError = tabs.some((t) => t.state === 'error');
  const anyConflict = tabs.some((t) => t.state === 'conflict');
  const anySaving = tabs.some((t) => t.state === 'saving' || (t.dirty && t.state !== 'conflict'));
  const saveLabel = anyConflict ? <span className="warn">{t('⚠ Sync issue — file changed on disk')}</span> : anyError ? <span className="err">{t('⚠ Sync issue — retrying')}</span> : anySaving ? <span>{t('Saving…')}</span> : <span className="ok">{t('✓ All changes saved')}</span>;

  const renderNodes = (nodes: TreeNode[], depth: number): React.ReactNode => nodes.map((n) => {
    const open = expanded.has(n.path);
    const isActive = n.path === active;
    const dirty = tabs.find((t) => t.path === n.path)?.dirty;
    return (
      <div key={n.path}>
        {renaming === n.path ? (
          <div style={{ paddingLeft: 10 + depth * 12, paddingRight: 8 }}><input className="ws-input" autoFocus defaultValue={n.name} onBlur={(e) => renameEntry(n.path, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRenaming(null); }} aria-label={t('New name')} /></div>
        ) : (
          <button className={`ws-node ${isActive ? 'active' : ''} ${dirty ? 'dirty' : ''}`} style={{ paddingLeft: 10 + depth * 12 }}
            onClick={() => (n.type === 'dir' ? setExpanded((s) => { const x = new Set(s); if (x.has(n.path)) x.delete(n.path); else x.add(n.path); return x; }) : openFile(n.path))}
            onDoubleClick={() => setRenaming(n.path)} onKeyDown={(e) => { if (e.key === 'F2') setRenaming(n.path); if (e.key === 'Delete') deleteEntry(n.path); }}
            title={`${n.path}${n.type === 'file' ? ' — double-click to rename, Del to delete' : ''}`}>
            <span className="chev">{n.type === 'dir' ? (open ? '▾' : '▸') : ''}</span>
            <span className={`ficon ${n.type === 'dir' ? 'dir' : ext(n.name)}`}>{n.type === 'dir' ? '' : FICON[ext(n.name)]}</span>
            <span className="nm">{n.name}</span>
          </button>
        )}
        {n.type === 'dir' && open && (
          <>
            {creating?.parent === n.path && <div style={{ paddingLeft: 22 + (depth + 1) * 12, paddingRight: 8 }}><input className="ws-input" autoFocus placeholder={creating.kind === 'dir' ? 'folder name' : 'file name'} onBlur={(e) => createEntry(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setCreating(null); }} aria-label={t('Name')} /></div>}
            {renderNodes(n.children ?? [], depth + 1)}
          </>
        )}
      </div>
    );
  });

  if (ready === 'error') return <div className="ws ws-theme" style={{ display: 'grid', placeItems: 'center' }}><div style={{ textAlign: 'center', maxWidth: 420 }}><p style={{ color: 'var(--ws-err)' }}>{t('The workspace service is unavailable.')}</p><p style={{ color: 'var(--ws-muted)', fontSize: 13 }}>{errorMsg}</p></div></div>;

  return (
    <div className="ws ws-theme">
      <aside className="ws-explorer" aria-label={t('Explorer')}>
        <div className="ws-panel-head"><span className="grow">{t('Explorer')}</span>
          <button className="ws-icon" title={t('New file')} aria-label={t('New file')} onClick={() => { setExpanded((s) => new Set([...s, selectedDir])); setCreating({ kind: 'file', parent: selectedDir }); }}><Icon name="file" size={14} /></button>
          <button className="ws-icon" title={t('New folder')} aria-label={t('New folder')} onClick={() => { setExpanded((s) => new Set([...s, selectedDir])); setCreating({ kind: 'dir', parent: selectedDir }); }}><Icon name="folder" size={14} /></button>
          <button className="ws-icon" title={t('Refresh')} aria-label={t('Refresh explorer')} onClick={syncFromDisk}><Icon name="refresh" size={14} /></button>
        </div>
        <div className="ws-tree">
          {creating?.parent === root && <div style={{ padding: '0 8px 0 22px' }}><input className="ws-input" autoFocus placeholder={t('name')} onBlur={(e) => createEntry(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setCreating(null); }} aria-label={t('Name')} /></div>}
          {ready === 'loading' ? <div style={{ padding: 12, color: 'var(--ws-muted)' }}>{t('Starting your workspace…')}</div> : renderNodes(tree, 0)}
        </div>
      </aside>

      <section className="ws-center" aria-label={t('Editor')}>
        <div className="ws-tabs">
          <div role="tablist" aria-label={t('Open files')} style={{ display: 'flex', alignItems: 'stretch' }}>
          {tabs.map((t) => (
            <div key={t.path} role="tab" tabIndex={0} aria-selected={t.path === active} className={`ws-tab ${t.path === active ? 'active' : ''}`} onClick={() => setActive(t.path)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActive(t.path); } if (e.key === 'Delete') closeTab(t.path); }} title={_t('{0} — Delete closes the tab', t.path)}>
              <span className={`ficon ${ext(t.path)}`} style={{ fontSize: 9, fontWeight: 800, fontFamily: 'var(--font-mono)' }}>{FICON[ext(t.path)]}</span>
              {t.path.split('/').pop()}{t.dirty && <span style={{ color: 'var(--ws-warn)' }}>●</span>}
              <button type="button" className="x" style={{ background: 'none', border: 0, color: 'inherit', cursor: 'pointer', font: 'inherit' }} aria-label={_t('Close {0}', t.path)} onClick={(e) => { e.stopPropagation(); closeTab(t.path); }}>×</button>
            </div>
          ))}
          </div>
          <div className="spacer" />
          <div className="ws-tab-actions">
            {active && <button className="ws-icon" title={t('Delete file')} aria-label={t('Delete file')} onClick={() => deleteEntry(active)}><Icon name="trash" size={14} /></button>}
            <button className={`ws-icon`} style={showHistory ? { background: 'var(--ws-active)', color: 'var(--ws-text)' } : undefined} title={t('Version history')} aria-label={t('Version history')} aria-pressed={showHistory} onClick={() => setShowHistory(!showHistory)}><Icon name="history" size={15} /></button>
          </div>
        </div>
        {activeTab?.state === 'conflict' && (
          <div className="ws-banner" role="alert">{t('⚠ This file was changed outside the editor (terminal, dbt…).')}
            <button onClick={() => resolveConflict(activeTab.path, false)}>{t('Load the disk version')}</button>
            <button onClick={() => resolveConflict(activeTab.path, true)}>{t('Keep my version')}</button>
          </div>
        )}
        <div className="ws-editor">
          {active && models.current.get(active) ? (
            <Editor theme="ldl-dark" path={`file:///${active}`} defaultLanguage={languageFor(active)}
              onMount={(ed) => { editorRef.current = ed; ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => { if (activeRef.current) save(activeRef.current); }); }}
              options={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13.5, lineHeight: 21, minimap: { enabled: false }, scrollBeyondLastLine: false, tabSize: 2, insertSpaces: true, renderWhitespace: 'boundary', smoothScrolling: true, padding: { top: 10 }, automaticLayout: true, bracketPairColorization: { enabled: true }, wordBasedSuggestions: 'currentDocument', quickSuggestions: { other: true, strings: true } }}
            />
          ) : (
            <div className="ws-empty"><div><div style={{ fontSize: 15, color: 'var(--ws-text)', marginBottom: 8 }}>{t('Open a file from the explorer')}</div><div>{tx('Changes are saved automatically · {0}+{1} saves immediately', <kbd>Ctrl</kbd>, <kbd>S</kbd>)}</div><div style={{ marginTop: 6 }}>{tx('Run {0} in the terminal below', <code>dbt build</code>)}</div></div></div>
          )}
          {diff && (
            <div className="ws-diff">
              <div className="ws-diff-head"><span>{tx('Comparing {0} (left) with the current version (right)', <strong style={{ color: 'var(--ws-text)' }}>{timeLabel(diff.version.created_at)}</strong>)}</span><span className="grow" style={{ flex: 1 }} />
                <button className="ws-btn" onClick={() => restore(diff.version)}>{t('Restore this version')}</button><button className="ws-btn ghost" onClick={() => setDiff(null)}>{t('Close')}</button></div>
              <div style={{ flex: 1, minHeight: 0, paddingRight: 300 }}>
                <DiffEditor theme="ldl-dark" original={diff.version.content} modified={active ? models.current.get(active)?.getValue() ?? '' : ''} language={active ? languageFor(active) : 'plaintext'} options={{ readOnly: true, renderSideBySide: true, minimap: { enabled: false }, fontSize: 12.5, automaticLayout: true }} />
              </div>
            </div>
          )}
          {showHistory && (
            <div className="ws-history" aria-label={t('Version history')}>
              <div className="ws-panel-head"><span className="grow">{t('History')}</span><button className="ws-icon" aria-label={t('Close history')} onClick={() => { setShowHistory(false); setDiff(null); }}><Icon name="x" size={14} /></button></div>
              {!active ? <div style={{ padding: 12, color: 'var(--ws-muted)' }}>{t('Open a file to see its versions.')}</div> : versions.length === 0 ? <div style={{ padding: 12, color: 'var(--ws-muted)' }}>{t('No previous version yet.')}</div> : (
                <ul>{versions.map((v, i) => (
                  <li key={v.id} className={diff?.version.id === v.id ? 'on' : ''} onClick={async () => { if (!v.deleted) setDiff({ version: await client.version(v.id) }); }}>
                    <div className="row" style={{ justifyContent: 'space-between', display: 'flex' }}><span className="src">{v.deleted ? t('deleted') : i === 0 ? t('latest') : v.source}</span><span style={{ color: 'var(--ws-muted)', fontSize: 11 }}>{v.size} B</span></div>
                    <div style={{ fontSize: 12.5 }}>{timeLabel(v.created_at)}</div>
                  </li>
                ))}</ul>
              )}
              <div style={{ padding: 10, fontSize: 11.5, color: 'var(--ws-muted)', borderTop: '1px solid var(--ws-border)' }}>{t('Automatic history, independent from your own Git repository.')}</div>
            </div>
          )}
        </div>
      </section>

      <section className="ws-bottom" style={{ height: termHeight }} aria-label={t('Terminal panel')}>
        <div className="ws-resizer" role="separator" aria-orientation="horizontal" aria-label={t('Resize terminal')}
          onMouseDown={(e) => { const y0 = e.clientY; const h0 = termHeight; const move = (ev: MouseEvent) => setTermHeight(Math.max(120, Math.min(window.innerHeight - 200, h0 - (ev.clientY - y0)))); const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); }; window.addEventListener('mousemove', move); window.addEventListener('mouseup', up); }} />
        <div className="ws-term-head"><span className="tab-on"><Icon name="terminal" size={13} />  {t('Terminal')}</span><span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500, fontFamily: 'var(--font-mono)' }}>~/{root}</span></div>
        <div style={{ flex: 1, minHeight: 0 }}>{ready === 'ok' && <TerminalPane client={client} cwd={root} onActivity={onTerminalActivity} commandRef={commandRef} />}</div>
      </section>

      <footer className="ws-status" aria-live="polite">
        <span className={ready === 'ok' ? 'ok' : 'warn'}>● {ready === 'ok' ? t('Session Active') : t('Starting…')}</span>
        <span className="sep">|</span>{saveLabel}
        {lastSaved && <span style={{ opacity: 0.7 }}>{tx('last save {0}', new Date(lastSaved).toLocaleTimeString())}</span>}
        <span className="sep">|</span><span>{tx('Environment: {0}', environment)}</span>
        <span className="right">
          {problems > 0 && <span className="warn">{tx('⚠ {0} problem{1}', problems, problems > 1 ? 's' : '')}</span>}
          {active && <span>{languageFor(active).toUpperCase()}</span>}
          <span>{info?.driver === 'docker' ? t('Isolated container') : info?.driver === 'local' ? t('Local sandbox (dev)') : ''}</span>
          <span>{t('dbt · DuckDB')}</span>
        </span>
      </footer>
    </div>
  );
}
