import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { Icon } from './ui';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
interface Result { kind: 'module' | 'lesson' | 'lab' | 'question'; id: string; title: string; context: string; snippet: string; link: string }

const GROUPS: { kind: Result['kind']; label: string; icon: string; color: string }[] = [
  { kind: 'module', label: t('Chapters'), icon: 'book', color: '#5e5ce6' },
  { kind: 'lesson', label: t('Lessons'), icon: 'file', color: '#ff694a' },
  { kind: 'lab', label: t('Labs'), icon: 'lab', color: '#30a14e' },
  { kind: 'question', label: t('Questions'), icon: 'checklist', color: '#bf5af2' },
];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function highlight(text: string, terms: string[]) {
  let html = esc(text);
  for (const t of terms) html = html.replace(new RegExp(`(${esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>');
  return { __html: html };
}

/** Search the whole course: Ctrl + K (⌘ K on a Mac) anywhere, or the field in the top bar. */
export function SearchPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [data, setData] = useState<{ terms: string[]; results: Result[] }>({ terms: [], results: [] });
  const [sel, setSel] = useState(0);
  const nav = useNavigate();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(true); }
      if (e.key === '/' && !(e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"], .monaco-editor, .xterm')) { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 0); }, [open]);
  useEffect(() => {
    if (q.trim().length < 2) { setData({ terms: [], results: [] }); return; }
    const t = setTimeout(() => { api(`/search?q=${encodeURIComponent(q)}`).then((r) => { setData(r); setSel(0); }).catch(() => {}); }, 160);
    return () => clearTimeout(t);
  }, [q]);

  // Results in display order (grouped), so the arrow keys follow what is on screen.
  const ordered = useMemo(() => GROUPS.flatMap((g) => data.results.filter((r) => r.kind === g.kind)), [data]);
  const go = (r?: Result) => { if (!r) return; setOpen(false); setQ(''); nav(r.link); };
  const close = () => { setOpen(false); };

  return (
    <>
      <button type="button" className="search-trigger" onClick={() => setOpen(true)} aria-label={t('Search the course (Ctrl + K)')}>
        <Icon name="search" size={16} /><span>{t('Search the course')}</span><kbd>Ctrl</kbd><kbd>K</kbd>
      </button>
      {open && (
        <div className="palette-overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div className="palette" role="dialog" aria-modal="true" aria-label={t('Search the course')}>
            <div className="palette-input">
              <Icon name="search" size={20} />
              <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search lessons, labs, questions…')} aria-label={t('Search')} role="combobox" aria-expanded={ordered.length > 0} aria-controls="palette-results"
                aria-activedescendant={ordered[sel] ? `pr-${sel}` : undefined}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') close();
                  if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(ordered.length - 1, s + 1)); }
                  if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
                  if (e.key === 'Enter') go(ordered[sel]);
                }} />
              <kbd>Esc</kbd>
            </div>
            <div className="palette-results" id="palette-results" role="listbox">
              {q.trim().length < 2 ? <p className="palette-empty">{tx('Type at least two letters. Try {0}, {1} or {2}.', <em>{t('incremental merge')}</em>, <em>state:modified</em>, <em>NULL</em>)}</p>
                : !ordered.length ? <p className="palette-empty">{tx('No result for “{0}”.', q)}</p>
                  : GROUPS.map((g) => {
                    const items = ordered.filter((r) => r.kind === g.kind);
                    if (!items.length) return null;
                    return (
                      <div key={g.kind}>
                        <div className="palette-group">{g.label}</div>
                        {items.map((r) => {
                          const i = ordered.indexOf(r);
                          return (
                            <div key={r.kind + r.id} id={`pr-${i}`} role="option" aria-selected={i === sel} className={`palette-item ${i === sel ? 'sel' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => go(r)}>
                              <span className="callout-icon" style={{ background: g.color }} aria-hidden="true"><Icon name={g.icon} size={15} /></span>
                              <div className="grow" style={{ minWidth: 0 }}>
                                <div className="palette-title" dangerouslySetInnerHTML={highlight(r.title, data.terms)} />
                                <small>{r.context}</small>
                                {r.snippet && <div className="palette-snippet" dangerouslySetInnerHTML={highlight(r.snippet, data.terms)} />}
                              </div>
                              {i === sel && <span className="palette-open">{t('Open')} <Icon name="reply" size={13} /></span>}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
            </div>
            <div className="palette-foot"><span>{tx('{0} {1} to move', <kbd>↑</kbd>, <kbd>↓</kbd>)}</span><span>{tx('{0} to open', <kbd>Enter</kbd>)}</span><span>{tx('{0} to close', <kbd>Esc</kbd>)}</span><span style={{ marginLeft: 'auto' }}>{t('Chapters, lessons, labs and questions')}</span></div>
          </div>
        </div>
      )}
    </>
  );
}
