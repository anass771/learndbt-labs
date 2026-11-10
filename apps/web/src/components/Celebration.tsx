import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useAuth } from '../lib/auth';

/** What the API returns when a learner finishes something (see apps/api/src/services/celebrations.ts). */
export interface CelebrationData {
  kind: 'lesson' | 'lab' | 'capstone' | 'quiz' | 'mock' | 'module' | 'phase' | 'plan';
  level: 1 | 2 | 3;
  title: string;
  stats: Record<string, any>;
}

// Lightweight bus, like the toasts: any page can call celebrate(r.celebrations) then navigate.
type Listener = (c: CelebrationData[]) => void;
const listeners = new Set<Listener>();
export const celebrate = (list?: CelebrationData[] | null) => { if (list?.length) listeners.forEach((l) => l(list)); };

type Locale = 'en' | 'fr';
type IconName = 'check' | 'flask' | 'target' | 'layers' | 'medal' | 'trophy' | 'flag';
interface Tile { value: string; label: string }
interface Message { icon: IconName; eyebrow: string; headline: string; name?: string; sub: string; extra?: string; tiles: Tile[]; score?: { value: number; pass: number } }

const ICONS: Record<IconName, JSX.Element> = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  flask: <path d="M9 3h6M10 3v6L5 18a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3M7.4 14h9.2" />,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" /></>,
  layers: <path d="M12 3.5 21 8.5l-9 5-9-5zM3 12.5l9 5 9-5M3 16.5l9 5 9-5" />,
  medal: <><circle cx="12" cy="15" r="5.5" /><path d="M8.5 3.5 11 9.6M15.5 3.5 13 9.6M12 12.6l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z" /></>,
  trophy: <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5.5h3V7a3 3 0 0 1-3 3M7 5.5H4V7a3 3 0 0 0 3 3" />,
  flag: <path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
};

function message(c: CelebrationData, name: string, lc: Locale): Message {
  const fr = lc === 'fr';
  const s = c.stats;
  const pct = (n: number) => (fr ? `${n} %` : `${n}%`);
  const q = (t: string) => (fr ? `« ${t} »` : `“${t}”`);
  switch (c.kind) {
    case 'lesson':
      return { icon: 'check', eyebrow: fr ? 'Leçon terminée' : 'Lesson complete', headline: fr ? 'Une de plus\u00a0!' : 'One more down!', sub: q(c.title),
        tiles: [{ value: `${s.done}/${s.total}`, label: fr ? 'leçons du module' : 'lessons in module' }] };
    case 'lab': {
      const extra = s.first_try && s.hints === 0 ? (fr ? 'Du premier coup, sans aucun indice. Impressionnant\u00a0!' : 'First try, without a single hint. Impressive!')
        : s.hints === 0 ? (fr ? 'Sans aucun indice, bien joué\u00a0!' : 'Without a single hint — well played!')
          : s.attempts > s.steps * 2 ? (fr ? 'Vous n’avez rien lâché : c’est comme ça qu’on apprend.' : 'You didn’t give up — that’s how you learn.') : undefined;
      return { icon: 'flask', eyebrow: fr ? 'Lab terminé' : 'Lab complete', headline: fr ? 'Bravo' : 'Well done', name, sub: c.title, extra,
        tiles: [s.minutes ? { value: `${s.minutes}`, label: 'min' } : null, { value: `${s.steps}/${s.steps}`, label: fr ? 'étapes' : 'steps' }, { value: `${s.hints}`, label: fr ? (s.hints > 1 ? 'indices' : 'indice') : s.hints === 1 ? 'hint' : 'hints' }].filter(Boolean) as Tile[] };
    }
    case 'capstone':
      return { icon: 'trophy', eyebrow: fr ? 'Projet capstone terminé' : 'Capstone complete', headline: fr ? 'Félicitations' : 'Congratulations', name, sub: c.title,
        extra: fr ? 'Vous avez construit un projet dbt complet, de la source au mart, testé et documenté.' : 'You built a complete dbt project, from source to mart, tested and documented.',
        tiles: [{ value: `${s.steps}`, label: 'milestones' }, s.minutes ? { value: s.minutes >= 120 ? `${Math.round(s.minutes / 60)} h` : `${s.minutes}`, label: s.minutes >= 120 ? (fr ? 'de travail' : 'of work') : 'min' } : null].filter(Boolean) as Tile[] };
    case 'quiz':
      return { icon: 'target', eyebrow: fr ? 'Quiz réussi' : 'Quiz passed', headline: s.perfect ? (fr ? 'Sans-faute\u00a0!' : 'Perfect score!') : (fr ? 'Réussi\u00a0!' : 'Passed!'), sub: c.title,
        extra: s.first_try && !s.perfect ? (fr ? 'Dès le premier essai.' : 'On the first try.') : undefined, tiles: [], score: { value: s.score, pass: s.pass_score } };
    case 'mock':
      return { icon: 'medal', eyebrow: fr ? 'Examen blanc réussi' : 'Mock exam passed', headline: fr ? 'Prêt·e pour la suite' : 'Getting exam-ready', sub: c.title,
        extra: fr ? 'Vous vous rapprochez de la certification dbt Analytics Engineer.' : 'You are getting closer to the dbt Analytics Engineer certification.', tiles: [], score: { value: s.score, pass: s.pass_score } };
    case 'module':
      return { icon: 'layers', eyebrow: fr ? 'Module terminé' : 'Module complete', headline: fr ? 'Bravo' : 'Well done', name, sub: c.title,
        tiles: [{ value: `${s.lessons}`, label: fr ? 'leçons' : 'lessons' }, s.labs ? { value: `${s.labs}`, label: 'labs' } : null, s.quiz !== null && s.quiz !== undefined ? { value: pct(s.quiz), label: 'quiz' } : null].filter(Boolean) as Tile[] };
    case 'phase':
      return { icon: 'flag', eyebrow: fr ? `Phase ${s.phase} terminée` : `Phase ${s.phase} complete`, headline: c.title, sub: fr ? 'En route pour la phase suivante\u00a0!' : 'On to the next phase!',
        tiles: [{ value: `${s.modules}`, label: fr ? 'modules maîtrisés' : 'modules mastered' }] };
    case 'plan':
      return { icon: 'trophy', eyebrow: fr ? 'Parcours terminé' : 'Learning plan complete', headline: fr ? 'Félicitations' : 'Congratulations', name, sub: c.title,
        extra: fr ? 'Vous êtes allé·e jusqu’au bout. Un immense bravo\u00a0!' : 'You went all the way. Huge congratulations!', tiles: [{ value: `${s.modules}`, label: fr ? 'modules terminés' : 'modules completed' }] };
  }
}

const secondary = (c: CelebrationData, lc: Locale) => {
  const fr = lc === 'fr';
  const label: Record<CelebrationData['kind'], string> = fr
    ? { lesson: 'Leçon', lab: 'Lab', capstone: 'Capstone', quiz: 'Quiz', mock: 'Examen blanc', module: 'Module', phase: `Phase ${c.stats.phase}`, plan: 'Parcours' }
    : { lesson: 'Lesson', lab: 'Lab', capstone: 'Capstone', quiz: 'Quiz', mock: 'Mock exam', module: 'Module', phase: `Phase ${c.stats.phase}`, plan: 'Plan' };
  return `${label[c.kind]} · ${c.title}`;
};

const DURATION = { 1: 2200, 2: 4600, 3: 7600 } as const;          // fireworks, ms
const AUTO_CLOSE = { 1: 3600, 2: 8000, 3: 0 } as const;           // 0 = until the learner closes it
const PALETTES = [
  ['#7c8bff', '#b7bfff', '#ffffff'], ['#ff7a59', '#ffb199', '#ffe3d8'], ['#ffc94d', '#ffe39a', '#fff6d6'],
  ['#35e0a1', '#a3f5d4', '#ffffff'], ['#ff5fb0', '#ffb3da', '#ffffff'], ['#5ed3f3', '#b5ecfb', '#ffffff'],
];

/** Rockets from the bottom bursting all around the page (peony, ring, willow, crackle), centre left free. */
function runFireworks(canvas: HTMLCanvasElement, level: 1 | 2 | 3, signal: { stop: boolean }) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const resize = () => { canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  resize(); addEventListener('resize', resize);
  type Kind = 'peony' | 'ring' | 'willow' | 'crackle';
  type Rocket = { x: number; y: number; tx: number; ty: number; vy: number; pal: string[]; kind: Kind };
  type Spark = { x: number; y: number; px: number; py: number; vx: number; vy: number; life: number; max: number; color: string; size: number; drag: number; grav: number; twinkle: boolean };
  const rockets: Rocket[] = []; const sparks: Spark[] = []; const flashes: { x: number; y: number; life: number; color: string }[] = [];
  const bursts = { 1: 6, 2: 16, 3: 30 }[level];
  const start = performance.now(); const dur = DURATION[level];
  // Evenly spread launches, with a finale (several at once) for the big milestones.
  const schedule = Array.from({ length: bursts }, (_, i) => {
    const finale = level === 3 && i >= bursts - 7;
    return finale ? dur * 0.74 + (i - (bursts - 7)) * 60 : (i / bursts) * dur * 0.72 + Math.random() * 200;
  });
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  const target = () => {
    const w = innerWidth; const h = innerHeight; const r = Math.random();
    if (r < 0.36) return { x: w * (0.05 + Math.random() * 0.22), y: h * (0.1 + Math.random() * 0.5) };
    if (r < 0.72) return { x: w * (0.73 + Math.random() * 0.22), y: h * (0.1 + Math.random() * 0.5) };
    return { x: w * (0.12 + Math.random() * 0.76), y: h * (0.05 + Math.random() * 0.14) };
  };
  const scale = Math.min(1.25, Math.max(0.7, innerWidth / 1300));
  const explode = (r: Rocket) => {
    const n = r.kind === 'ring' ? 64 : r.kind === 'willow' ? 80 : 110 + Math.floor(Math.random() * 40);
    const speed = (r.kind === 'willow' ? 2.6 : 3.4 + Math.random() * 2.2) * scale;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.08;
      const v = r.kind === 'ring' ? speed : speed * (0.35 + Math.random() * 0.75);
      const willow = r.kind === 'willow';
      sparks.push({
        x: r.x, y: r.y, px: r.x, py: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0,
        max: willow ? 110 + Math.random() * 40 : 55 + Math.random() * 40,
        color: willow ? pick(['#ffd27a', '#ffc04d', '#fff0c2']) : pick(r.pal), size: (willow ? 1.6 : 2 + Math.random() * 1.6) * scale,
        drag: willow ? 0.965 : 0.982, grav: willow ? 0.03 : 0.05, twinkle: r.kind === 'crackle' && Math.random() < 0.7,
      });
    }
    flashes.push({ x: r.x, y: r.y, life: 0, color: r.pal[1] });
  };
  let launched = 0; let last = start;
  const frame = (now: number) => {
    if (signal.stop) { removeEventListener('resize', resize); return; }
    const dt = Math.min(2, (now - last) / 16.7); last = now;
    while (launched < schedule.length && now - start >= schedule[launched]) {
      const t = target();
      rockets.push({ x: t.x + (Math.random() - 0.5) * 90, y: innerHeight + 10, tx: t.x, ty: t.y, vy: -(13 + Math.random() * 4), pal: pick(PALETTES), kind: pick<Kind>(['peony', 'peony', 'ring', 'willow', 'crackle']) });
      launched++;
    }
    // Fading trails
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, 0, innerWidth, innerHeight);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]; f.life += dt;
      if (f.life > 12) { flashes.splice(i, 1); continue; }
      const k = 1 - f.life / 12; const rad = 70 * scale;
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rad);
      g.addColorStop(0, `rgba(255,255,255,${0.55 * k})`); g.addColorStop(0.4, hexA(f.color, 0.25 * k)); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, rad, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      const ox = r.x; const oy = r.y;
      r.x += (r.tx - r.x) * 0.045 * dt; r.y += r.vy * dt; r.vy *= 0.984;
      ctx.strokeStyle = hexA(r.pal[0], 0.85); ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ox, oy + 6); ctx.lineTo(r.x, r.y); ctx.stroke();
      if (Math.random() < 0.6) sparks.push({ x: r.x, y: r.y, px: r.x, py: r.y, vx: (Math.random() - 0.5) * 0.6, vy: 0.6 + Math.random(), life: 0, max: 18, color: '#ffd9a0', size: 1.2, drag: 0.95, grav: 0.02, twinkle: false });
      if (r.y <= r.ty || r.vy > -1.6) { explode(r); rockets.splice(i, 1); }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.px = p.x; p.py = p.y;
      p.life += dt; p.vx *= p.drag; p.vy = p.vy * p.drag + p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      let alpha = Math.max(0, 1 - p.life / p.max);
      if (alpha <= 0) { sparks.splice(i, 1); continue; }
      if (p.twinkle && p.life > p.max * 0.45) alpha *= Math.random() < 0.5 ? 0.15 : 1;
      ctx.globalAlpha = alpha; ctx.strokeStyle = p.color; ctx.lineWidth = p.size * (0.5 + alpha * 0.5); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.px - p.vx * 1.6, p.py - p.vy * 1.6); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (launched < schedule.length || rockets.length || sparks.length || flashes.length) requestAnimationFrame(frame);
    else { ctx.clearRect(0, 0, innerWidth, innerHeight); removeEventListener('resize', resize); }
  };
  requestAnimationFrame(frame);
}
const hexA = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

/** Animated score ring (counts up). */
function ScoreRing({ value, pass, label, reduced }: { value: number; pass: number; label: string; reduced: boolean }) {
  const [shown, setShown] = useState(reduced ? value : 0);
  useEffect(() => {
    if (reduced) return;
    const t0 = performance.now(); let raf = 0;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / 1200); setShown(Math.round(value * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); };
    const delay = setTimeout(() => { raf = requestAnimationFrame(tick); }, 350);
    return () => { clearTimeout(delay); cancelAnimationFrame(raf); };
  }, [value, reduced]);
  const r = 44; const c = 2 * Math.PI * r;
  return (
    <div className="cel-score" aria-label={`${value}% (${label} ${pass}%)`} role="img">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <defs><linearGradient id="cel-score-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8b97ff" /><stop offset=".55" stopColor="#ff8a66" /><stop offset="1" stopColor="#ffcf5c" /></linearGradient></defs>
        <circle cx="50" cy="50" r={r} className="cel-score-track" />
        <circle cx="50" cy="50" r={r} className="cel-score-bar" strokeDasharray={c} strokeDashoffset={c * (1 - shown / 100)} />
        <line x1="50" y1="2" x2="50" y2="12" className="cel-score-pass" transform={`rotate(${pass * 3.6} 50 50)`} />
      </svg>
      <div className="cel-score-value"><strong>{shown}</strong><span>%</span></div>
      <div className="cel-score-pass-label">{label} {pass}%</div>
    </div>
  );
}

/** Mounted once at the root of the app: fireworks around the page and the congratulations in the centre. */
export function Celebrations() {
  const { user } = useAuth();
  const [current, setCurrent] = useState<CelebrationData[] | null>(null);
  const [hold, setHold] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const close = useCallback(() => { setCurrent(null); setHold(false); previousFocus.current?.focus?.(); }, []);

  useEffect(() => { const l: Listener = (c) => { previousFocus.current = document.activeElement as HTMLElement; setHold(false); setCurrent(c); }; listeners.add(l); return () => { listeners.delete(l); }; }, []);

  const top = current?.[0];
  useEffect(() => {
    if (!top) return;
    const signal = { stop: false };
    if (!reduced && canvas.current) runFireworks(canvas.current, top.level, signal);
    if (top.level >= 2) button.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    return () => { signal.stop = true; removeEventListener('keydown', onKey); };
  }, [current, top, close, reduced]);
  // Auto-close for small and medium milestones, unless the learner hovers or focuses the card.
  useEffect(() => {
    if (!top || hold || !AUTO_CLOSE[top.level]) return;
    const t = setTimeout(close, AUTO_CLOSE[top.level]);
    return () => clearTimeout(t);
  }, [current, top, hold, close]);

  if (!current || !top) return null;
  const lc: Locale = user?.locale === 'fr' ? 'fr' : 'en';
  const first = (user?.name ?? '').trim().split(/\s+/)[0];
  const m = message(top, first, lc);
  const auto = AUTO_CLOSE[top.level];
  return (
    <div className={`cel level-${top.level}`} onClick={close} role="presentation">
      {top.level === 3 && !reduced && <div className="cel-rays" aria-hidden="true" />}
      <canvas ref={canvas} className="cel-canvas" aria-hidden="true" />
      <div className="cel-card" role="dialog" aria-modal="false" aria-labelledby="cel-title" aria-describedby="cel-sub"
        onClick={(e) => { e.stopPropagation(); setHold(true); }} onMouseEnter={() => setHold(true)} onFocus={() => setHold(true)}>
        <div className="cel-glow" aria-hidden="true" />
        <div className="cel-medal" aria-hidden="true">
          <span className="cel-pulse" /><span className="cel-pulse two" />
          <span className="cel-medal-core"><svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONS[m.icon]}</svg></span>
        </div>
        <div className="cel-eyebrow">{m.eyebrow}</div>
        <h2 id="cel-title" className="cel-title">
          <span className="cel-grad">{m.headline}</span>{m.name && <>{' '}<span className="cel-name">{m.name}</span></>}{m.name ? (lc === 'fr' ? '\u00a0!' : '!') : ''}
        </h2>
        <p id="cel-sub" className="cel-sub">{m.sub}</p>
        {m.score && <ScoreRing value={m.score.value} pass={m.score.pass} label={lc === 'fr' ? 'seuil' : 'pass'} reduced={reduced} />}
        {m.extra && <p className="cel-extra">{m.extra}</p>}
        {m.tiles.length > 0 && (
          <dl className="cel-tiles" style={{ '--n': m.tiles.length } as CSSProperties}>
            {m.tiles.map((t) => <div key={t.label} className="cel-tile"><dt>{t.label}</dt><dd>{t.value}</dd></div>)}
          </dl>
        )}
        {current.length > 1 && (
          <ul className="cel-also" aria-label={lc === 'fr' ? 'Également terminé' : 'Also completed'}>
            {current.slice(1).map((c, i) => <li key={i}><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{secondary(c, lc)}</li>)}
          </ul>
        )}
        <button ref={button} className="cel-btn" onClick={close}>{lc === 'fr' ? 'Continuer' : 'Continue'}<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></button>
        {auto > 0 && !hold && <div className="cel-timer" aria-hidden="true"><span style={{ animationDuration: `${auto}ms` }} /></div>}
      </div>
      <div className="sr-only" aria-live="polite">{m.eyebrow}. {m.headline} {m.name ?? ''}. {m.sub}</div>
    </div>
  );
}

// Dev only: lets the UI be checked without finishing a whole learning plan.
if (import.meta.env.DEV) (window as any).__celebrate = celebrate;
