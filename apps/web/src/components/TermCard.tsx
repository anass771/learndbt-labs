import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getLocale, t } from '../i18n';
import { useTerms } from '../lib/terms';

/**
 * The card that opens when the pointer rests on an underlined term of a lesson (or the term takes focus, or is tapped):
 * its short definition in the language of the site, its French or English equivalent and a link to the glossary.
 * One card for the whole app, driven by events on `.term` elements.
 */
export function TermCard() {
  const terms = useTerms();
  const [open, setOpen] = useState<{ id: string; rect: DOMRect; label: string } | null>(null);
  const timer = useRef<number>();
  const card = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; below: boolean } | null>(null);
  const termOf = (e: Event) => ((e.target as Element | null)?.closest?.('.term') as HTMLElement | null);
  const show = useCallback((el: HTMLElement, delay = 120) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen({ id: el.dataset.term!, rect: el.getBoundingClientRect(), label: el.textContent ?? '' }), delay); }, []);
  const hide = useCallback((delay = 180) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(null), delay); }, []);

  useEffect(() => {
    const touch = window.matchMedia?.('(hover: none)').matches;
    const over = (e: MouseEvent) => { if (touch) return; const el = termOf(e); if (el) show(el); else if (!(e.target as Element).closest?.('.term-card')) hide(); else window.clearTimeout(timer.current); };
    const focus = (e: FocusEvent) => { const el = termOf(e); if (el) show(el, 0); };
    const blur = (e: FocusEvent) => { if (termOf(e) && !(e.relatedTarget as Element | null)?.closest?.('.term-card')) hide(); };
    const click = (e: MouseEvent) => { const el = termOf(e); if (el) { if (touch) { setOpen((o) => (o?.id === el.dataset.term ? null : { id: el.dataset.term!, rect: el.getBoundingClientRect(), label: el.textContent ?? '' })); } } else if (!(e.target as Element).closest?.('.term-card')) setOpen(null); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    const scroll = () => setOpen((o) => (o ? null : o));
    document.addEventListener('mouseover', over); document.addEventListener('focusin', focus); document.addEventListener('focusout', blur);
    document.addEventListener('click', click); document.addEventListener('keydown', key); window.addEventListener('scroll', scroll, { passive: true, capture: true });
    return () => { document.removeEventListener('mouseover', over); document.removeEventListener('focusin', focus); document.removeEventListener('focusout', blur); document.removeEventListener('click', click); document.removeEventListener('keydown', key); window.removeEventListener('scroll', scroll, true); window.clearTimeout(timer.current); };
  }, [show, hide]);

  // Position above the term, or below when there is no room; kept inside the window.
  useEffect(() => {
    if (!open || !card.current) { setPos(null); return; }
    const h = card.current.offsetHeight; const w = card.current.offsetWidth;
    const below = open.rect.top < h + 20;
    setPos({ left: Math.max(10, Math.min(window.innerWidth - w - 10, open.rect.left + open.rect.width / 2 - w / 2)), top: below ? open.rect.bottom + 10 : open.rect.top - h - 10, below });
  }, [open]);

  const term = open ? terms?.find((x) => x.id === open.id) : null;
  if (!open || !term) return null;
  const lc = getLocale();
  const def = term.def?.[lc] ?? term.def?.en ?? '';
  return (
    <div ref={card} className={`term-card ${pos?.below ? 'below' : ''}`} role="tooltip" id="term-card" style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, ['--arrow' as any]: `${open.rect.left + open.rect.width / 2 - (pos?.left ?? 0)}px` }}
      onMouseEnter={() => window.clearTimeout(timer.current)} onMouseLeave={() => hide()}>
      <div className="term-card-head"><b>{open.label}</b><i>{term.chip ?? t('Chapter {0}', term.chapter)}</i></div>
      <p>{def}</p>
      <div className="term-card-foot">
        <span>{t('In French: ')}{term.fr}</span>
        <Link to={`/app/reference?term=${term.id}`} onClick={() => setOpen(null)}>{t('Open in the glossary')} →</Link>
      </div>
    </div>
  );
}
