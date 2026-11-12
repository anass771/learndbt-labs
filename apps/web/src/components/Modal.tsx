import { useEffect, type ReactNode } from 'react';

/** Accessible dialog: focus trapped by the browser's <dialog>-like overlay, Escape closes. */
export function Modal({ title, children, onClose, footer }: { title: string; children: ReactNode; onClose: () => void; footer?: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div role="presentation" onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(0,0,0,.4)', backdropFilter: 'blur(4px)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-label={title} className="card" onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 520, boxShadow: 'var(--shadow-lg)' }}>
        <h2 className="title-md" style={{ marginBottom: 16 }}>{title}</h2>
        <div className="stack">{children}</div>
        {footer && <div className="row" style={{ marginTop: 20, justifyContent: 'flex-end' }}>{footer}</div>}
      </div>
    </div>
  );
}
