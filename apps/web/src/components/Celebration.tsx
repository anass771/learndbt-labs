import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Icon } from './ui';
import { BadgeMedal, toastBadges, tr, type BadgeData } from './Badge';

const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'SQL 1', 'SQL 2', 'SQL 3', 'SQL P'];

/** What the API returns when a learner finishes something (see apps/api/src/services/celebrations.ts). */
export interface CelebrationData {
  kind: 'lesson' | 'lab' | 'capstone' | 'quiz' | 'mock' | 'module' | 'phase' | 'plan';
  level: 1 | 2 | 3;
  title: string;
  stats: Record<string, any>;
}

// Lightweight bus, like the toasts: any page can call celebrate(r.celebrations) then navigate.
type Listener = (c: CelebrationData[], badges: BadgeData[]) => void;
const listeners = new Set<Listener>();
/** Shows the congratulations (and the badges earned with them); badges alone are announced with a toast. */
export const celebrate = (all?: CelebrationData[] | null, badges?: BadgeData[] | null) => {
  const list = all?.filter((c) => c.kind !== 'lesson');   // finishing a lesson shows nothing; the chapter, lab, etc. still do
  if (list?.length || badges?.length) listeners.forEach((l) => l(list ?? [], badges ?? []));
};

type Locale = 'en' | 'fr';
interface Message { emoji: string; headline: string; sub: string; extra?: string; chips: string[] }

function message(c: CelebrationData, name: string, lc: Locale): Message {
  const fr = lc === 'fr';
  const s = c.stats;
  const pct = (n: number) => (fr ? `${n} %` : `${n}%`);
  switch (c.kind) {
    case 'lesson':
      return { emoji: '✨', headline: fr ? 'Leçon terminée\u00a0!' : 'Lesson complete!', sub: fr ? `« ${c.title} »` : `“${c.title}”`,
        chips: [fr ? `${s.done}/${s.total} leçons dans ce module` : `${s.done}/${s.total} lessons in this module`] };
    case 'lab': {
      const extra = s.first_try && s.hints === 0 ? (fr ? 'Du premier coup, sans aucun indice. Impressionnant\u00a0!' : 'First try, without a single hint. Impressive!')
        : s.hints === 0 ? (fr ? 'Sans aucun indice, bien joué\u00a0!' : 'Without a single hint — well played!')
          : s.attempts > s.steps * 2 ? (fr ? 'Vous n’avez rien lâché : c’est comme ça qu’on apprend\u00a0!' : 'You didn’t give up — that’s how you learn!') : undefined;
      return { emoji: '🎉', headline: fr ? `Lab terminé, bravo ${name}\u00a0!` : `Lab complete — well done, ${name}!`, sub: c.title, extra,
        chips: [s.minutes ? `clock|${s.minutes} min` : '', fr ? `check|${s.steps}/${s.steps} étapes` : `check|${s.steps}/${s.steps} steps`, `bulb|${s.hints} ${fr ? (s.hints > 1 ? 'indices' : 'indice') : s.hints === 1 ? 'hint' : 'hints'}`].filter(Boolean) };
    }
    case 'capstone':
      return { emoji: '🏆', headline: fr ? `Projet capstone terminé, bravo ${name}\u00a0!` : `Capstone complete — congratulations, ${name}!`, sub: c.title,
        extra: fr ? 'Vous avez construit un projet dbt complet, de la source au mart, testé et documenté.' : 'You built a complete dbt project, from source to mart, tested and documented.',
        chips: [`check|${s.steps} milestones`, s.minutes ? `clock|${s.minutes} min` : ''].filter(Boolean) };
    case 'quiz':
      return { emoji: s.perfect ? '🌟' : '🎯', headline: fr ? `Quiz réussi avec ${pct(s.score)}\u00a0!` : `Quiz passed with ${pct(s.score)}!`, sub: c.title,
        extra: s.perfect ? (fr ? 'Un sans-faute\u00a0!' : 'A perfect score!') : s.first_try ? (fr ? 'Réussi dès le premier essai.' : 'Passed on the first try.') : undefined,
        chips: [fr ? `Seuil : ${pct(s.pass_score)}` : `Pass mark: ${pct(s.pass_score)}`] };
    case 'mock':
      return { emoji: '🏅', headline: fr ? `Examen blanc réussi : ${pct(s.score)}\u00a0!` : `Mock exam passed: ${pct(s.score)}!`, sub: c.title,
        extra: fr ? 'Vous vous rapprochez de la certification dbt Analytics Engineer.' : 'You are getting closer to the dbt Analytics Engineer certification.',
        chips: [fr ? `Seuil : ${pct(s.pass_score)}` : `Pass mark: ${pct(s.pass_score)}`] };
    case 'module':
      return { emoji: '🎉', headline: fr ? `Module terminé, bravo ${name}\u00a0!` : `Module complete — well done, ${name}!`, sub: c.title,
        chips: [fr ? `${s.lessons} leçons` : `${s.lessons} lessons`, s.labs ? `${s.labs} labs` : '', s.quiz !== null && s.quiz !== undefined ? `Quiz ${pct(s.quiz)}` : ''].filter(Boolean) };
    case 'phase':
      return { emoji: '🏆', headline: fr ? `Partie ${ROMAN[s.phase] ?? s.phase} terminée\u00a0!` : `Part ${ROMAN[s.phase] ?? s.phase} complete!`, sub: c.title,
        extra: fr ? `${s.modules} modules maîtrisés. En route pour la suite\u00a0!` : `${s.modules} modules mastered. On to the next phase!`, chips: [] };
    case 'plan':
      return { emoji: '🏆', headline: fr ? `Félicitations ${name}, parcours terminé\u00a0!` : `Congratulations ${name}, you finished your learning plan!`, sub: c.title,
        extra: fr ? `${s.modules} modules terminés. Un immense bravo\u00a0!` : `${s.modules} modules completed. Huge congratulations!`, chips: [] };
  }
}

const secondary = (c: CelebrationData, lc: Locale) => {
  const fr = lc === 'fr';
  const label: Record<CelebrationData['kind'], string> = fr
    ? { lesson: 'Leçon terminée', lab: 'Lab terminé', capstone: 'Capstone terminé', quiz: 'Quiz réussi', mock: 'Examen blanc réussi', module: 'Module terminé', phase: `Partie ${ROMAN[c.stats.phase] ?? c.stats.phase} terminée`, plan: 'Parcours terminé' }
    : { lesson: 'Lesson complete', lab: 'Lab complete', capstone: 'Capstone complete', quiz: 'Quiz passed', mock: 'Mock exam passed', module: 'Module complete', phase: `Part ${ROMAN[c.stats.phase] ?? c.stats.phase} complete`, plan: 'Learning plan complete' };
  return `${label[c.kind]}${fr ? ' : ' : ': '}${c.title}`;
};

/**
 * Animated stickers (transparent GIFs) shown in the centre of the card, served by GIPHY.
 * One is picked at random for each celebration, never the same twice in a row; the emoji
 * stays visible until the GIF has loaded, and remains if GIPHY cannot be reached.
 */
// `id`: a GIPHY identifier (end of the giphy.com/gifs/... URL), loaded from GIPHY.
// `file`: a GIF stored with the platform in apps/web/public/celebrations/.
type Gif = { id?: string; file?: string };
const GIFS: Gif[] = [
  { id: 'Od0QRnzwRBYmDU3eEO' },          // Borat
  { id: 'xaWgNxCJQNQjsX1lGJ' },          // Harold
  { id: 'Ypb0ILMUEPtdY43gH2' },          // "Great!! Keep it up"
  { id: 'ytY5OSpkgIiZPFssgx' },          // jersey
  { file: 'surprised-cat.gif' },         // surprised cat
];
const HAROLD = 1; // "hide the pain": for the learner who needed many attempts
let lastGif = -1;
function pickGif(c: CelebrationData) {
  let i = c.kind === 'lab' && c.stats.attempts > c.stats.steps * 2 ? HAROLD : Math.floor(Math.random() * GIFS.length);
  if (i === lastGif && !(c.kind === 'lab' && i === HAROLD)) i = (i + 1 + Math.floor(Math.random() * (GIFS.length - 1))) % GIFS.length;
  lastGif = i;
  return GIFS[i];
}
const gifUrl = (g: Gif) => (g.file ? `/celebrations/${g.file}` : `https://media.giphy.com/media/${g.id}/giphy.gif`);

/** The animated GIF is kept for the big moments: a finished lab, a finished chapter (module) and above. Lessons and quizzes get the emoji only. */
const GIF_KINDS = new Set<CelebrationData['kind']>(['lab', 'capstone', 'module', 'phase', 'plan']);

function Sticker({ c, emoji }: { c: CelebrationData; emoji: string }) {
  const [gif] = useState(() => pickGif(c));
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>(GIF_KINDS.has(c.kind) ? 'loading' : 'failed');
  return (
    <div className="celebration-sticker">
      {state !== 'ready' && <div className="celebration-emoji" aria-hidden="true">{emoji}</div>}
      {state !== 'failed' && (
        <img src={gifUrl(gif)} alt="" className={state === 'ready' ? 'ready' : ''} referrerPolicy="no-referrer" decoding="async"
          onLoad={() => setState('ready')} onError={() => setState('failed')} />
      )}
      {state === 'ready' && gif.id && <span className="celebration-credit">via GIPHY</span>}
    </div>
  );
}

const DURATION = { 1: 1800, 2: 4200, 3: 7000 } as const;          // fireworks, ms
const AUTO_CLOSE = { 1: 3400, 2: 8000, 3: 0 } as const;           // 0 = until the learner closes it
const COLORS = ['#3d4ef2', '#8391ff', '#ff6b3d', '#ffb020', '#16b47e', '#ff4fa3', '#ffffff', '#5ed3f3'];

/** Rockets launched from the bottom that burst all around the page, leaving the centre free for the message. */
function runFireworks(canvas: HTMLCanvasElement, level: 1 | 2 | 3, signal: { stop: boolean }) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const resize = () => { canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  resize(); addEventListener('resize', resize);
  type Rocket = { x: number; y: number; tx: number; ty: number; vy: number; color: string };
  type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
  const rockets: Rocket[] = []; const sparks: Spark[] = []; const flashes: { x: number; y: number; life: number }[] = [];
  const bursts = { 1: 7, 2: 16, 3: 30 }[level];
  const start = performance.now(); const dur = DURATION[level];
  const schedule = Array.from({ length: bursts }, (_, i) => (i / bursts) * dur * 0.82 + Math.random() * 180);
  /** A target around the edges of the page: left band, right band or top band. */
  const target = () => {
    const w = innerWidth; const h = innerHeight; const r = Math.random();
    if (r < 0.38) return { x: w * (0.06 + Math.random() * 0.22), y: h * (0.12 + Math.random() * 0.55) };
    if (r < 0.76) return { x: w * (0.72 + Math.random() * 0.22), y: h * (0.12 + Math.random() * 0.55) };
    return { x: w * (0.15 + Math.random() * 0.7), y: h * (0.06 + Math.random() * 0.14) };
  };
  const explode = (x: number, y: number, color: string) => {
    const n = 90 + Math.floor(Math.random() * 50); const speed = 3 + Math.random() * 2.6;
    const second = COLORS[Math.floor(Math.random() * COLORS.length)];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.1; const v = speed * (0.55 + Math.random() * 0.6);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 60 + Math.random() * 40, color: Math.random() < 0.25 ? second : color, size: 2.2 + Math.random() * 2 });
    }
    flashes.push({ x, y, life: 0 });
  };
  let launched = 0; let last = start;
  const frame = (now: number) => {
    if (signal.stop) { removeEventListener('resize', resize); return; }
    const dt = Math.min(2, (now - last) / 16.7); last = now;
    while (launched < schedule.length && now - start >= schedule[launched]) {
      const t = target();
      rockets.push({ x: t.x + (Math.random() - 0.5) * 80, y: innerHeight + 10, tx: t.x, ty: t.y, vy: -(9 + Math.random() * 4), color: COLORS[Math.floor(Math.random() * COLORS.length)] });
      launched++;
    }
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(0, 0, innerWidth, innerHeight);   // trails
    ctx.globalCompositeOperation = 'source-over';
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]; f.life += dt;
      if (f.life > 10) { flashes.splice(i, 1); continue; }
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 46);
      g.addColorStop(0, `rgba(255,240,200,${0.9 * (1 - f.life / 10)})`); g.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, 46, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.x += (r.tx - r.x) * 0.04 * dt; r.y += r.vy * dt; r.vy *= 0.985;
      ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(r.x, r.y, 3, 0, Math.PI * 2); ctx.fill();
      if (r.y <= r.ty || r.vy > -1.5) { explode(r.x, r.y, r.color); rockets.splice(i, 1); }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life += dt; p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.045 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const alpha = Math.max(0, 1 - p.life / p.max);
      if (alpha <= 0) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = alpha; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.6 + alpha * 0.4), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (launched < schedule.length || rockets.length || sparks.length || flashes.length) requestAnimationFrame(frame);
    else { ctx.clearRect(0, 0, innerWidth, innerHeight); removeEventListener('resize', resize); }
  };
  requestAnimationFrame(frame);
}

/** Mounted once at the root of the app: fireworks around the page and the congratulations in the centre. */
/** Spoken "Congratulations" played when a phase (or the whole plan) is finished. The learner can mute it. */
const SOUND_URL = '/celebrations/congratulations.mp3';
const SOUND_KINDS = new Set<CelebrationData['kind']>(['phase', 'plan']);
const SOUND_KEY = 'ldl-celebration-sound';
const soundEnabled = () => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } };

export function Celebrations() {
  const { user } = useAuth();
  const [current, setCurrent] = useState<CelebrationData[] | null>(null);
  const [badges, setBadges] = useState<BadgeData[]>([]);
  const nav = useNavigate();
  const lcRef = useRef<'en' | 'fr'>('en');
  lcRef.current = user?.locale === 'fr' ? 'fr' : 'en';
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [soundOn, setSoundOn] = useState(soundEnabled);
  const close = useCallback(() => { setCurrent(null); previousFocus.current?.focus?.(); }, []);

  useEffect(() => {
    const l: Listener = (c, b) => {
      if (!c.length) { toastBadges(b, lcRef.current); return; }
      previousFocus.current = document.activeElement as HTMLElement; setBadges(b); setCurrent(c);
    };
    listeners.add(l); return () => { listeners.delete(l); };
  }, []);

  const top = current?.[0];
  useEffect(() => {
    if (!top) return;
    const signal = { stop: false };
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && canvas.current) runFireworks(canvas.current, top.level, signal);
    if (top.level >= 2) button.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    const t = AUTO_CLOSE[top.level] ? setTimeout(close, AUTO_CLOSE[top.level]) : undefined;
    if (current!.some((c) => SOUND_KINDS.has(c.kind)) && soundEnabled()) {
      const a = new Audio(SOUND_URL); a.volume = 0.85; audio.current = a;
      a.play().catch(() => { /* the browser may refuse sound before any interaction: the visual stays */ });
    }
    return () => { signal.stop = true; removeEventListener('keydown', onKey); clearTimeout(t); audio.current?.pause(); audio.current = null; };
  }, [current, top, close]);

  if (!current || !top) return null;
  const lc: Locale = user?.locale === 'fr' ? 'fr' : 'en';
  const first = (user?.name ?? '').trim().split(/\s+/)[0] || (lc === 'fr' ? 'à vous' : 'you');
  const m = message(top, first, lc);
  return (
    <div className={`celebration level-${top.level}`} onClick={close} role="presentation">
      <canvas ref={canvas} className="celebration-canvas" aria-hidden="true" />
      <div className="celebration-card" role="dialog" aria-modal="false" aria-labelledby="celebration-title" aria-describedby="celebration-sub" onClick={(e) => e.stopPropagation()}>
        <Sticker key={JSON.stringify(current)} c={top} emoji={m.emoji} />
        <h2 id="celebration-title" className="celebration-title">{m.headline}</h2>
        <p id="celebration-sub" className="celebration-sub">{m.sub}</p>
        {m.extra && <p className="celebration-extra">{m.extra}</p>}
        {m.chips.length > 0 && <div className="celebration-chips">{m.chips.map((c) => { const [ic, txt] = c.includes('|') ? c.split('|') : ['', c]; return <span key={c} className="row" style={{ gap: 5, display: 'inline-flex' }}>{ic && <Icon name={ic} size={14} />}{txt}</span>; })}</div>}
        {current.length > 1 && <ul className="celebration-also">{current.slice(1).map((c, i) => <li key={i} className="row" style={{ gap: 6, justifyContent: 'center' }}><Icon name="check" size={14} /> {secondary(c, lc)}</li>)}</ul>}
        {badges.length > 0 && (
          <ul className="celebration-badges" aria-label={lc === 'fr' ? 'Badges obtenus' : 'Badges earned'}>
            {badges.map((b) => <li key={b.id}><BadgeMedal badge={b} size={30} />{lc === 'fr' ? `Badge « ${tr(b.title, lc)} »` : `Badge “${tr(b.title, lc)}”`}</li>)}
          </ul>
        )}
        <div className="row" style={{ justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
          {current.some((c) => c.kind === 'plan') && <button className="btn btn-secondary" onClick={() => { close(); nav('/app/feedback'); }}>{lc === 'fr' ? 'Donner mon avis' : 'Give my feedback'}</button>}
          <button ref={button} className="btn btn-primary" onClick={close}>{lc === 'fr' ? 'Continuer' : 'Continue'}</button>
        </div>
        {current.some((c) => SOUND_KINDS.has(c.kind)) && (
          <button type="button" className="celebration-sound" onClick={() => {
            const next = !soundOn; setSoundOn(next);
            try { localStorage.setItem(SOUND_KEY, next ? 'on' : 'off'); } catch { /* storage unavailable */ }
            if (!next) audio.current?.pause();
            else { const a = audio.current ?? new Audio(SOUND_URL); audio.current = a; a.currentTime = 0; a.play().catch(() => {}); }
          }}><span className="row" style={{ gap: 6, display: 'inline-flex' }}><Icon name={soundOn ? 'mute' : 'sound'} size={15} />{soundOn ? (lc === 'fr' ? 'Couper le son' : 'Mute') : (lc === 'fr' ? 'Activer le son' : 'Sound on')}</span></button>
        )}
      </div>
      <div className="sr-only" aria-live="polite">{m.headline} {m.sub}</div>
    </div>
  );
}

// Dev only: lets the UI be checked without finishing a whole learning plan.
if (import.meta.env.DEV) (window as any).__celebrate = celebrate;
