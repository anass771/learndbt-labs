import { useCallback, useEffect, useRef, useState } from 'react';
import { api, del, patch, post } from '../lib/api';
import { Icon } from './ui';

import { t } from '../i18n';
/**
 * Highlighting in a lesson: select a passage to mark it (three colours) or attach a note; click a mark to edit it.
 * A highlight is stored as its text plus the text just before and after it, and found again in the rendered lesson.
 * Code blocks and the live SQL cells are left alone.
 */
interface H { id: number; quote: string; prefix: string; suffix: string; color: string; note: string | null }
const COLORS = ['yellow', 'red', 'green'];
const SKIP = 'pre, .md-island, .hl-inline-note, svg, button, textarea, input, .hl-pop';
const MAX = 1000;

/** The text nodes of the lesson, in reading order (the "model" in which a highlight is a start and an end). */
function textNodes(zone: HTMLElement): Text[] {
  const out: Text[] = [];
  const w = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest('.prose') && !n.parentElement.closest(SKIP) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n as Text);
  return out;
}

function clear(zone: HTMLElement) {
  zone.querySelectorAll('.hl-inline-note').forEach((n) => n.remove());
  zone.querySelectorAll('mark[data-hl]').forEach((m) => { const p = m.parentNode!; m.replaceWith(...Array.from(m.childNodes)); p.normalize(); });
}

function find(text: string, h: H): number {
  const all: number[] = [];
  for (let i = text.indexOf(h.quote); i !== -1; i = text.indexOf(h.quote, i + 1)) all.push(i);
  if (all.length < 2) return all[0] ?? -1;
  const pre = h.prefix.slice(-24); const suf = h.suffix.slice(0, 24);
  return all.find((i) => text.slice(0, i).endsWith(pre) && text.slice(i + h.quote.length).startsWith(suf)) ?? all.find((i) => text.slice(0, i).endsWith(pre)) ?? all[0];
}

function apply(zone: HTMLElement, hs: H[]) {
  clear(zone);
  for (const h of hs) {
    const nodes = textNodes(zone);
    const start = find(nodes.map((n) => n.data).join(''), h);
    if (start < 0) continue;   // in another step of the lesson, or the text changed: it stays on the "My notes" page
    const end = start + h.quote.length;
    let pos = 0; let last: HTMLElement | null = null;
    for (const n of nodes) {
      const [a, b] = [Math.max(start, pos) - pos, Math.min(end, pos + n.length) - pos];
      pos += n.length;
      if (a >= b) continue;
      const part = n.splitText(a); part.splitText(b - a);
      if (!part.data.trim()) continue;
      const mark = document.createElement('mark');
      mark.className = `hl ${h.color}${h.note ? ' noted' : ''}`; mark.dataset.hl = String(h.id); mark.tabIndex = 0;
      part.replaceWith(mark); mark.appendChild(part);
      last = mark;
    }
    if (last && h.note) {
      const note = document.createElement('span');
      note.className = 'hl-inline-note'; note.dataset.hl = String(h.id); note.textContent = h.note;
      const block = last.closest('p, li, td, blockquote, h2, h3, h4');
      if (block && block.tagName === 'P') block.insertAdjacentElement('afterend', note); else (block ?? last.parentElement!).appendChild(note);
    }
  }
}

/** The selection as a passage of the model, or null when it is empty, too long or outside the lesson text. */
function selected(zone: HTMLElement): { quote: string; prefix: string; suffix: string; rect: DOMRect } | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const r = sel.getRangeAt(0);
  if (!zone.contains(r.commonAncestorContainer)) return null;
  const nodes = textNodes(zone);
  let pos = 0; let start = -1; let end = -1;
  for (const n of nodes) {
    if (r.intersectsNode(n)) {
      const a = n === r.startContainer ? r.startOffset : 0;
      const b = n === r.endContainer ? r.endOffset : n.length;
      if (b > a) { if (start < 0) start = pos + a; end = pos + b; }
    }
    pos += n.length;
  }
  if (start < 0) return null;
  const text = nodes.map((n) => n.data).join('');
  const raw = text.slice(start, end);
  const quote = raw.trim();
  if (!quote || quote.length > MAX) return null;
  start += raw.indexOf(quote);
  return { quote, prefix: text.slice(Math.max(0, start - 40), start), suffix: text.slice(start + quote.length, start + quote.length + 40), rect: r.getBoundingClientRect() };
}

type Pop = { kind: 'new'; x: number; y: number; sel: NonNullable<ReturnType<typeof selected>> } | { kind: 'edit'; x: number; y: number; id: number };
const place = (rect: DOMRect) => ({ x: Math.max(110, Math.min(window.innerWidth - 110, rect.left + rect.width / 2)), y: rect.top });

export function Highlights({ lessonId, focus, children }: { lessonId: string; focus?: number | null; children: React.ReactNode }) {
  const zone = useRef<HTMLDivElement>(null);
  const [hs, setHs] = useState<H[]>([]);
  const [pop, setPop] = useState<Pop | null>(null);
  const [note, setNote] = useState('');
  const focused = useRef(false);
  const latest = useRef<H[]>([]);
  latest.current = hs;

  useEffect(() => { setHs([]); setPop(null); focused.current = false; api(`/me/highlights?lesson=${encodeURIComponent(lessonId)}`).then((r) => setHs(r.highlights)).catch(() => undefined); }, [lessonId]);

  // Marks are drawn again whenever the highlights or the lesson content change (a new step, the whole lesson).
  useEffect(() => {
    const el = zone.current;
    if (!el) return;
    let frame = 0;
    const obs = new MutationObserver((ms) => {
      if (ms.every((m) => (m.target instanceof Element ? m.target : m.target.parentElement)?.closest('.md-island, .hl-pop'))) return;
      cancelAnimationFrame(frame); frame = requestAnimationFrame(draw);
    });
    const draw = () => {
      obs.disconnect();
      apply(el, latest.current);
      obs.observe(el, { childList: true, subtree: true });
      if (focus && !focused.current) {
        const m = el.querySelector<HTMLElement>(`mark[data-hl="${focus}"]`);
        if (m) { focused.current = true; m.scrollIntoView({ block: 'center' }); m.classList.add('flash'); }
      }
    };
    draw();
    return () => { cancelAnimationFrame(frame); obs.disconnect(); };
  }, [hs, focus]);

  // A selection in the lesson opens the small bar; a click on a mark opens its editor.
  useEffect(() => {
    const el = zone.current;
    if (!el) return;
    const onUp = (e: Event) => {
      if ((e.target as HTMLElement).closest?.('.hl-pop')) return;
      setTimeout(() => {
        const s = selected(el);
        if (s) { setPop({ kind: 'new', ...place(s.rect), sel: s }); return; }
        const mark = (e.target as HTMLElement).closest?.('mark[data-hl]') as HTMLElement | null;
        if (mark && el.contains(mark)) {
          const id = Number(mark.dataset.hl);
          setNote(latest.current.find((h) => h.id === id)?.note ?? '');
          setPop({ kind: 'edit', ...place(mark.getBoundingClientRect()), id });
        } else setPop(null);
      }, 10);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPop(null); else if (e.key === 'Enter' && (e.target as HTMLElement).matches?.('mark[data-hl]')) onUp(e); else if (e.shiftKey) onUp(e); };
    const hide = () => setPop((p) => (p?.kind === 'new' ? null : p));
    document.addEventListener('mouseup', onUp); document.addEventListener('touchend', onUp); document.addEventListener('keyup', onKey);
    window.addEventListener('scroll', hide, { passive: true });
    return () => { document.removeEventListener('mouseup', onUp); document.removeEventListener('touchend', onUp); document.removeEventListener('keyup', onKey); window.removeEventListener('scroll', hide); };
  }, []);

  const create = useCallback(async (color: string, withNote: boolean) => {
    if (pop?.kind !== 'new') return;
    const { quote, prefix, suffix } = pop.sel;
    const { highlight } = await post('/me/highlights', { lesson_id: lessonId, quote, prefix, suffix, color });
    window.getSelection()?.removeAllRanges();
    setHs((l) => [...l, highlight]);
    if (withNote) { setNote(''); setPop({ kind: 'edit', x: pop.x, y: pop.y, id: highlight.id }); } else setPop(null);
  }, [pop, lessonId]);
  const update = async (id: number, body: { color?: string; note?: string }, close = false) => {
    const { highlight } = await patch(`/me/highlights/${id}`, body);
    setHs((l) => l.map((h) => (h.id === id ? highlight : h)));
    if (close) setPop(null);
  };
  const remove = async (id: number) => { await del(`/me/highlights/${id}`); setHs((l) => l.filter((h) => h.id !== id)); setPop(null); };
  const current = pop?.kind === 'edit' ? hs.find((h) => h.id === pop.id) : null;
  const keep = (e: React.MouseEvent) => e.preventDefault();   // the click must not clear the selection

  return (
    <div ref={zone} className="hl-zone">
      {children}
      {pop?.kind === 'new' && (
        <div className="hl-pop bar" style={{ left: pop.x, top: pop.y }} role="toolbar" aria-label={t('Highlight the selection')} onMouseDown={keep}>
          {COLORS.map((c) => <button key={c} type="button" className={`hl-dot ${c}`} aria-label={t('Highlight in {0}', c)} onClick={() => create(c, false)} />)}
          <button type="button" className="hl-pop-btn" onClick={() => create('yellow', true)}><Icon name="pencil" size={13} /> {t('Add a note')}</button>
        </div>
      )}
      {pop?.kind === 'edit' && current && (
        <div className="hl-pop editor" style={{ left: pop.x, top: pop.y }} role="dialog" aria-label={t('Edit the highlight')}>
          <div className="row" style={{ gap: 8 }}>
            {COLORS.map((c) => <button key={c} type="button" className={`hl-dot ${c} ${current.color === c ? 'on' : ''}`} aria-label={t('Colour: {0}', c)} aria-pressed={current.color === c} onClick={() => update(current.id, { color: c })} />)}
            <span className="grow" />
            <button type="button" className="hl-pop-btn" onClick={() => remove(current.id)}><Icon name="trash" size={13} /> {t('Remove')}</button>
          </div>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Your note on this passage…')} aria-label={t('Note')} autoFocus={!current.note} maxLength={2000} />
          <div className="row" style={{ gap: 8 }}>
            <span className="grow" />
            <button type="button" className="hl-pop-btn" onClick={() => setPop(null)}>{t('Close')}</button>
            <button type="button" className="hl-pop-btn primary" onClick={() => update(current.id, { note }, true)}>{t('Save the note')}</button>
          </div>
        </div>
      )}
    </div>
  );
}
