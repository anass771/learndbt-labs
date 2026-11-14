import { useEffect, useRef, useState } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import type { WorkspaceClient } from './client';

import { t } from '../i18n';
/** Real shell inside the learner's sandbox, streamed over a WebSocket. */
export function TerminalPane({ client, cwd, onActivity, commandRef }: {
  client: WorkspaceClient; cwd: string; onActivity?: () => void; commandRef?: React.MutableRefObject<((cmd: string) => void) | null>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'connecting' | 'open' | 'closed'>('connecting');
  const [gen, setGen] = useState(0);

  useEffect(() => {
    const term = new XTerm({
      fontFamily: "'JetBrains Mono', ui-monospace, monospace", fontSize: 13, lineHeight: 1.25, cursorBlink: true, scrollback: 5000,
      theme: { background: '#080a17', foreground: '#d7dbf5', cursor: '#ff8a63', selectionBackground: '#2e3a7a', black: '#1b2040', blue: '#7583ff', green: '#3ccf8e', yellow: '#f2b544', red: '#ff6b7f', magenta: '#c4b5fd', cyan: '#38c7d6', white: '#d7dbf5', brightBlack: '#5d6487' },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    let ws: WebSocket | null = null;
    let disposed = false;
    let opened = false;
    const connect = async () => {
      setState('connecting');
      try { await client.init(); } catch (e) { term.writeln(`\x1b[31m${(e as Error).message}\x1b[0m`); setState('closed'); return; }
      if (disposed) return;
      ws = new WebSocket(client.terminalUrl(cwd, term.cols, term.rows));
      ws.onopen = () => { setState('open'); term.focus(); };
      ws.onmessage = (ev) => { term.write(typeof ev.data === 'string' ? ev.data : new Uint8Array(ev.data)); onActivity?.(); };
      ws.onclose = () => { if (!disposed) setState('closed'); };
    };
    // Open on the next frame: React StrictMode mounts/unmounts once in development, and xterm
    // must not render into a terminal that was already disposed.
    const raf = requestAnimationFrame(() => {
      if (disposed || !host.current) return;
      term.open(host.current); opened = true;
      try { fit.fit(); } catch { /* not visible yet */ }
      connect();
    });
    const input = term.onData((data) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ type: 'input', data })); });
    const resize = term.onResize(({ cols, rows }) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ type: 'resize', cols, rows })); });
    const ro = new ResizeObserver(() => { if (opened && !disposed) { try { fit.fit(); } catch { /* hidden */ } } });
    ro.observe(host.current!);
    if (commandRef) commandRef.current = (cmd: string) => { if (ws?.readyState === 1) { ws.send(JSON.stringify({ type: 'input', data: cmd + '\r' })); term.focus(); } };
    return () => { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); input.dispose(); resize.dispose(); ws?.close(); term.dispose(); if (commandRef) commandRef.current = null; };
  }, [client, cwd, gen]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{ position: 'relative', height: '100%' }}>
      <div ref={host} className="ws-term" style={{ height: '100%' }} aria-label={t('Terminal')} />
      {state === 'closed' && (
        <div style={{ position: 'absolute', right: 12, top: 8 }}><button className="ws-btn" onClick={() => setGen((g) => g + 1)}>{t('Reconnect terminal')}</button></div>
      )}
    </div>
  );
}
