import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, post } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { InlineMarkdown, Markdown } from '../components/Markdown';
import { Question, Solution, type Q } from '../components/Question';
import { ErrorBox, Icon, Loading } from '../components/ui';

interface Trap { id: string; kind: 'top' | 'chapter'; topic: string; chapter: number; module: string; lesson?: string; lesson_title?: string; title: string; body: string; where?: string }
interface Card { id: string; kind: 'trap' | 'term' | 'question'; label: string; front: string; back: string; link: string | null; where: string; box: number; question?: Q }
interface Session { counts: { total: number; seen: number; due: number; new: number; boxes: number[] }; intervals: number[]; new_per_day: number; cards: Card[] }

const DECKS = [{ id: 'traps', label: 'Exam traps' }, { id: 'missed', label: 'Missed questions' }, { id: 'terms', label: 'Glossary terms' }];
const PAGE = 40;

/** Exam traps from the book (Chapter 27's list and the trap boxes of every chapter) and spaced-repetition flashcards. */
export default function Practice() {
  useCrumbs([{ label: 'Traps & flashcards' }]);
  return (
    <div className="page practice">
      <header style={{ marginBottom: 'var(--space-5)' }}>
        <div className="eyebrow">Practice</div>
        <h1 className="title-xl">Exam traps and flashcards</h1>
      </header>
      <div className="practice-grid">
        <Traps />
        <Flashcards />
      </div>
    </div>
  );
}

function Traps() {
  const { data, error, reload } = useApi<{ topics: { id: string; label: string }[]; traps: Trap[] }>('/traps');
  const [params, setParams] = useSearchParams();
  const mod = params.get('module');
  const [kind, setKind] = useState<'top' | 'chapter'>('top');
  const [topic, setTopic] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [kind, topic, q]);
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (data?.traps ?? []).filter((t) => (mod ? t.module === mod : t.kind === kind) && (!topic || t.topic === topic)
      && words.every((w) => `${t.title} ${t.body}`.toLowerCase().includes(w)));
  }, [data, kind, topic, q, mod]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const count = (k: string) => data.traps.filter((t) => t.kind === k).length;
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <section className="card traps" aria-label="Exam traps">
      <div className="row between wrap" style={{ gap: 8 }}>
        <b className="title-md">{data.traps.length} exam traps from the book</b>
        <div className="tabs" role="tablist" style={{ margin: 0 }}>
          <button role="tab" aria-selected={kind === 'top'} className={kind === 'top' ? 'on' : ''} onClick={() => setKind('top')}>Top {count('top')} · Chapter 27</button>
          <button role="tab" aria-selected={kind === 'chapter'} className={kind === 'chapter' ? 'on' : ''} onClick={() => setKind('chapter')}>In the chapters ({count('chapter')})</button>
        </div>
      </div>
      <p className="hint" style={{ margin: '8px 0' }}>{kind === 'top'
        ? 'Each trap is what many candidates believe. Say the truth aloud before you open it, as the book suggests.'
        : 'The “Exam trap” boxes of the lessons, with a link to the section that explains them.'}</p>
      <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
        <button type="button" className={`chip ${!topic ? 'on' : ''}`} onClick={() => setTopic(null)}>All</button>
        {data.topics.map((t) => <button key={t.id} type="button" className={`chip ${topic === t.id ? 'on' : ''}`} onClick={() => setTopic(topic === t.id ? null : t.id)}>{t.label}</button>)}
      </div>
      {mod && <p className="trap-filter"><span>Only the traps of chapter {data.traps.find((t) => t.module === mod)?.chapter ?? ''} (both lists)</span><button type="button" className="link-btn" onClick={() => setParams({})}>Show all</button></p>}
      <label className="search-field"><Icon name="search" size={16} /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter the traps…" aria-label="Filter the traps" /></label>
      <p className="hint" style={{ margin: '8px 0 0' }}>{list.length} trap{list.length === 1 ? '' : 's'}</p>
      <ul className="trap-list">
        {list.slice(0, limit).map((t) => {
          const isOpen = open.has(t.id);
          return (
            <li key={t.id}>
              <button type="button" className="trap-head" aria-expanded={isOpen} onClick={() => toggle(t.id)}>
                {t.kind === 'top' && <span className="trap-id">{t.id}</span>}
                <span className="grow"><InlineMarkdown source={t.kind === 'top' ? `“${t.title}”` : t.title} /></span>
                <Icon name={isOpen ? 'up' : 'down'} size={16} />
              </button>
              {isOpen && (
                <div className="trap-body">
                  {t.kind === 'top' && <span className="trap-truth">Truth</span>}
                  <Markdown source={t.body} />
                  <Link className="hint" to={t.lesson ? `/app/lessons/${t.lesson}` : `/app/modules/${t.module}`}>{t.lesson_title ? `Read ${t.lesson_title.replace(/`/g, '')}` : `Re-read ${t.where ?? `Chapter ${t.chapter}`}`}</Link>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {list.length > limit && <button type="button" className="btn btn-neutral btn-sm" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, list.length - limit)} more</button>}
    </section>
  );
}

function Flashcards() {
  const [decks, setDecks] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('ldl-decks') ?? '') ?? ['traps', 'missed']; } catch { return ['traps', 'missed']; } });
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<any>(null);
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const load = () => { setSession(null); setI(0); setShown(false); api<Session>(`/flashcards?decks=${decks.join(',')}`).then(setSession).catch(setError); };
  useEffect(load, [decks.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleDeck = (d: string) => {
    const next = decks.includes(d) ? decks.filter((x) => x !== d) : [...decks, d];
    if (!next.length) return;
    setDecks(next); try { localStorage.setItem('ldl-decks', JSON.stringify(next)); } catch { /* ignore */ }
  };
  const card = session?.cards[i];
  const answer = async (knew: boolean) => {
    if (!card || !session) return;
    const r = await post<{ box: number }>('/flashcards/review', { card_id: card.id, knew });
    const boxes = [...session.counts.boxes];
    if (card.box) boxes[card.box - 1]--;
    boxes[r.box - 1]++;
    setSession({ ...session, counts: { ...session.counts, boxes } });
    setDone(done + 1); setShown(false); setI(i + 1);
  };
  // Space shows the answer, ← / → answer (not while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, button') || !card) return;
      if (e.key === ' ' && !shown) { e.preventDefault(); setShown(true); }
      else if (shown && e.key === 'ArrowLeft') answer(false);
      else if (shown && e.key === 'ArrowRight') answer(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const nextDays = (box: number) => session?.intervals[Math.min(5, Math.max(1, box) + 1) - 1] ?? 3;
  return (
    <section className="card flash" aria-label="Flashcards">
      <div className="row between wrap" style={{ gap: 8 }}>
        <b className="title-md row" style={{ gap: 8 }}><Icon name="repeat" size={18} /> Spaced repetition</b>
        {session && <span className="hint">{session.cards.length ? `Card ${Math.min(i + 1, session.cards.length)} of ${session.cards.length}` : ''}</span>}
      </div>
      <div className="row wrap" style={{ gap: 6, margin: '10px 0' }}>
        {DECKS.map((d) => <button key={d.id} type="button" className={`chip ${decks.includes(d.id) ? 'on' : ''}`} aria-pressed={decks.includes(d.id)} onClick={() => toggleDeck(d.id)}>{d.label}</button>)}
      </div>
      {error ? <ErrorBox error={error} onRetry={load} /> : !session ? <Loading /> : (
        <>
          <div className="boxes" aria-label="Cards per box">
            {session.counts.boxes.map((n, b) => <span key={b} className={card?.box === b + 1 ? 'on' : ''} title={`Box ${b + 1}: reviewed every ${session.intervals[b]} day${session.intervals[b] > 1 ? 's' : ''}`}><b>Box {b + 1}</b>{n}</span>)}
          </div>
          {card ? (
            <div className="flash-card">
              <span className="eyebrow">{card.label}{card.kind === 'trap' ? ' · true or false?' : card.kind === 'term' ? ' · in French?' : ''}</span>
              {card.kind === 'question' && card.question
                ? <div className="flash-q"><Question q={{ ...card.question, answer: undefined }} index={0} value={[]} disabled /></div>
                : <div className={`flash-front ${card.kind}`}><InlineMarkdown source={card.kind === 'trap' ? `“${card.front}”` : card.front} /></div>}
              {!shown ? (
                <button type="button" className="btn btn-neutral" onClick={() => setShown(true)}><Icon name="eye" size={16} /> Show the answer</button>
              ) : (
                <>
                  <div className="flash-back">
                    {card.kind === 'trap' && <span className="trap-truth">False. The truth</span>}
                    {card.kind === 'question' && card.question ? <><Solution q={card.question} />{card.question.explanation && <Markdown source={card.question.explanation} />}</> : <Markdown source={card.back} />}
                    {card.link && <Link className="hint" to={card.link}>{card.where || 'Open'}</Link>}
                  </div>
                  <div className="row wrap" style={{ gap: 8, justifyContent: 'center' }}>
                    <button type="button" className="btn btn-secondary" onClick={() => answer(false)}>Again — tomorrow</button>
                    <button type="button" className="btn btn-primary" onClick={() => answer(true)}>I knew it — in {nextDays(card.box)} day{nextDays(card.box) > 1 ? 's' : ''}</button>
                  </div>
                </>
              )}
              <p className="hint step-keys"><kbd>Space</kbd> show · <kbd>←</kbd> again · <kbd>→</kbd> I knew it</p>
            </div>
          ) : (
            <div className="flash-card">
              <Icon name="ok" size={28} />
              <b>{done ? `Done for today: ${done} card${done > 1 ? 's' : ''} reviewed.` : 'No card is due today.'}</b>
              <span className="hint">New cards arrive every day ({session.new_per_day} a day). {session.counts.seen} of {session.counts.total} cards seen so far.</span>
            </div>
          )}
          <p className="hint" style={{ textAlign: 'center', margin: '12px 0 0' }}>A card you know moves to the next box and comes back later (after {session.intervals.join(', ')} days). A card you miss goes back to box 1.</p>
        </>
      )}
    </section>
  );
}
