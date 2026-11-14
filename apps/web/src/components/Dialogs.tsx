import { useEffect, useRef, useState } from 'react';
import { Icon } from './ui';
import { t } from '../i18n';

/**
 * In-app replacements for the browser's confirm(), prompt() and alert(): the question appears in the platform
 * (same look as the rest, light and dark), not in a browser window.
 *
 *   if (!(await askConfirm({ title: 'Submit the quiz?', message: '3 questions unanswered.' }))) return;
 *   const reason = await askText({ title: 'Report this message', label: 'Why?' });   // null when cancelled
 *   await showAlert('The file could not be renamed.');
 */
interface Base { title: string; message?: string; confirmLabel?: string; cancelLabel?: string; tone?: 'primary' | 'danger'; icon?: string }
interface ConfirmReq extends Base { kind: 'confirm' }
interface TextReq extends Base { kind: 'text'; label?: string; placeholder?: string; initial?: string; multiline?: boolean }
interface AlertReq extends Base { kind: 'alert' }
type Req = (ConfirmReq | TextReq | AlertReq) & { resolve: (v: any) => void };

let push: ((r: Req) => void) | null = null;
const queue: Req[] = [];
const open = <T,>(r: Omit<Req, 'resolve'>) => new Promise<T>((resolve) => {
  const req = { ...r, resolve } as Req;
  if (push) push(req); else queue.push(req);
});

export const askConfirm = (o: Base) => open<boolean>({ ...o, kind: 'confirm' });
export const askText = (o: Omit<TextReq, 'kind'>) => open<string | null>({ ...o, kind: 'text' });
export const showAlert = (message: string, title = t('Something went wrong')) => open<void>({ title, message, kind: 'alert' });

/** Mounted once next to the app (main.tsx); shows the dialogs one after the other. */
export function DialogHost() {
  const [list, setList] = useState<Req[]>([]);
  useEffect(() => {
    push = (r) => setList((l) => [...l, r]);
    if (queue.length) setList((l) => [...l, ...queue.splice(0)]);
    return () => { push = null; };
  }, []);
  const cur = list[0];
  if (!cur) return null;
  const close = (v: unknown) => { cur.resolve(v); setList((l) => l.slice(1)); };
  return <Dialog key={list.length + cur.title} req={cur} close={close} />;
}

function Dialog({ req, close }: { req: Req; close: (v: unknown) => void }) {
  const [text, setText] = useState(req.kind === 'text' ? req.initial ?? '' : '');
  const ok = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const cancelValue = req.kind === 'confirm' ? false : req.kind === 'text' ? null : undefined;
  const accept = () => close(req.kind === 'confirm' ? true : req.kind === 'text' ? text : undefined);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    (req.kind === 'text' ? field.current : ok.current)?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close(cancelValue); } };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); before?.focus?.({ preventScroll: true }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const danger = req.tone === 'danger';
  const icon = req.icon ?? (req.kind === 'alert' ? 'warn' : danger ? 'trash' : 'question');
  return (
    <div className="app-dialog-overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) close(cancelValue); }}>
      <form className="app-dialog card" role={req.kind === 'text' ? 'dialog' : 'alertdialog'} aria-modal="true" aria-labelledby="app-dialog-title" aria-describedby={req.message ? 'app-dialog-msg' : undefined}
        onSubmit={(e) => { e.preventDefault(); accept(); }}>
        <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <span className={`app-dialog-icon ${danger ? 'danger' : ''}`} aria-hidden="true"><Icon name={icon} size={18} /></span>
          <div className="stack grow" style={{ gap: 6, minWidth: 0 }}>
            <h2 id="app-dialog-title" className="title-md" style={{ margin: 0 }}>{req.title}</h2>
            {req.message && <p id="app-dialog-msg" className="muted" style={{ margin: 0 }}>{req.message}</p>}
          </div>
        </div>
        {req.kind === 'text' && (
          <div className="field" style={{ marginTop: 16 }}>
            {req.label && <label htmlFor="app-dialog-field">{req.label}</label>}
            {req.multiline
              ? <textarea id="app-dialog-field" ref={field} className="textarea" value={text} placeholder={req.placeholder} onChange={(e) => setText(e.target.value)} style={{ minHeight: 90 }} />
              : <input id="app-dialog-field" ref={field} className="input" value={text} placeholder={req.placeholder} onChange={(e) => setText(e.target.value)} />}
          </div>
        )}
        <div className="row" style={{ marginTop: 22, justifyContent: 'flex-end', gap: 10 }}>
          {req.kind !== 'alert' && <button type="button" className="btn btn-secondary" onClick={() => close(cancelValue)}>{req.cancelLabel ?? t('Cancel')}</button>}
          <button ref={ok} type="submit" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}>{req.confirmLabel ?? t('OK')}</button>
        </div>
      </form>
    </div>
  );
}
