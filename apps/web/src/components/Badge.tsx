import { useId } from 'react';
import { useAuth, toast } from '../lib/auth';
import { Icon } from './ui';

export type Tier = 'bronze' | 'silver' | 'gold';
export type Txt = { en: string; fr: string };
export interface BadgeData { id: string; tier: Tier; icon: string; title: Txt; description?: Txt; category?: string; earned_at?: string | null; value?: number; min?: number; unit?: string }

/** Language of the learner (Settings): badges and congratulations follow it. */
export function useLocale(): 'en' | 'fr' {
  const { user } = useAuth();
  return user?.locale === 'fr' ? 'fr' : 'en';
}
export const tr = (t: Txt | string | undefined, lc: 'en' | 'fr') => (typeof t === 'string' ? t : t?.[lc] ?? t?.en ?? '');

type Family = 'journey' | 'pace' | 'practice' | 'mastery' | 'community';

/** Metal of the rim, per tier: light, mid, dark. */
const METAL: Record<Tier, [string, string, string]> = {
  bronze: ['#f7cfa6', '#c07a43', '#6e3b18'],
  silver: ['#ffffff', '#b8c1ce', '#5f6b7d'],
  gold: ['#fff3b8', '#f2b425', '#8a5a00'],
};
/** Enamel of the centre, per family: light, dark. */
const ENAMEL: Record<Family, [string, string]> = {
  journey: ['#6e7bff', '#262c8c'],
  pace: ['#ff8a4c', '#b3300f'],
  practice: ['#2cc7b4', '#0b5f58'],
  mastery: ['#a970ff', '#4b1fa0'],
  community: ['#3cc47a', '#11643a'],
};
/** One silhouette per family, so families are recognisable at a glance (64×64, centred). */
const FRAME: Record<Family, string> = {
  journey: 'M32 4 55 11.5V30c0 15.5-10 25.5-23 30.5C19 55.5 9 45.5 9 30V11.5Z',                 // shield
  pace: 'M32 5a27 27 0 1 1 0 54 27 27 0 0 1 0-54Z',                                                 // round medal
  practice: 'M32 4 56 18v28L32 60 8 46V18Z',                                                        // hexagon
  mastery: rosette(32, 32, 28, 24.5, 14),                                                           // rosette
  community: 'M32 4.5 59.5 32 32 59.5 4.5 32Z',                                                     // diamond
};
function rosette(cx: number, cy: number, r1: number, r2: number, n: number) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1; const a = (Math.PI * i) / n - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
}

// Emblems: bold white glyphs drawn for each badge (stroke 3.2, round), readable down to 30 px.
const S = { fill: 'none', stroke: '#fff', strokeWidth: 3.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const F = { fill: '#fff' };
const flame = 'M32 17c2.5 6.5 10 9.5 10 18a10 10 0 0 1-20 0c0-4.5 2.2-7.6 4.5-9.6 0 4.4 2.2 6.6 4.5 6.6-1.2-6.4 1-10.6 1-15Z';
const flask = <path {...S} d="M28 19h8M29.5 19v8.5l-7.8 13a2.2 2.2 0 0 0 1.9 3.3h16.8a2.2 2.2 0 0 0 1.9-3.3l-7.8-13V19M25.5 37h13" />;
const numeral = (t: string, size = 24) => <text x="32" y="33" textAnchor="middle" dominantBaseline="central" fontFamily="Inter, system-ui, sans-serif" fontWeight={800} fontSize={size} fill="#fff">{t}</text>;
const chip = (t: string) => (
  <g><circle cx="43.5" cy="42.5" r="7.2" fill="#fff" /><text x="43.5" y="43" textAnchor="middle" dominantBaseline="central" fontFamily="Inter, system-ui, sans-serif" fontWeight={800} fontSize={t.length > 1 ? 7.5 : 9} fill="#1b1f3b">{t}</text></g>
);

const EMBLEMS: Record<string, { family: Family; draw: JSX.Element }> = {
  'first-lesson': { family: 'journey', draw: <g {...F}><ellipse cx="27.5" cy="36" rx="3.6" ry="5.4" /><ellipse cx="37" cy="27" rx="3.6" ry="5.4" /><circle cx="27.5" cy="27.8" r="1.6" /><circle cx="37" cy="18.8" r="1.6" /></g> },
  'phase-1': { family: 'journey', draw: numeral('1') },
  'phase-2': { family: 'journey', draw: numeral('2') },
  'phase-3': { family: 'journey', draw: numeral('3') },
  'phase-4': { family: 'journey', draw: numeral('4') },
  capstone: { family: 'journey', draw: <g><path {...F} d="M19.5 27 32 20l12.5 7Z" /><path {...S} d="M23.5 30.5v9M29.5 30.5v9M34.5 30.5v9M40.5 30.5v9M20 43h24" /></g> },
  graduate: { family: 'journey', draw: <g><path {...F} d="M17 28.5 32 21l15 7.5L32 36Z" /><path {...S} d="M24 32.5v6c4.5 3.5 11.5 3.5 16 0v-6M45 30v8" /></g> },
  'streak-3': { family: 'pace', draw: <g><path {...F} d={flame} transform="translate(32 34) scale(.82) translate(-32 -33)" />{chip('3')}</g> },
  'streak-7': { family: 'pace', draw: <g><rect {...S} x="21" y="22" width="22" height="20" rx="3" /><path {...S} d="M21 28.5h22M26.5 19v5M37.5 19v5M27 35.5l3.5 3 6-6" /></g> },
  'on-fire': { family: 'pace', draw: <g><path {...F} d={flame} />{chip('7')}</g> },
  sprint: { family: 'pace', draw: <path {...S} strokeWidth={3.6} d="M21 23l9 9-9 9M32.5 23l9 9-9 9" /> },
  marathon: { family: 'pace', draw: <g><circle {...S} cx="32" cy="35" r="10" /><path {...S} d="M32 35v-5.5M28.5 20.5h7M32 20.5v4.5M41 26l2-2" /></g> },
  weekend: { family: 'pace', draw: <g><circle {...F} cx="32" cy="32" r="5.5" /><path {...S} d="M32 19.5v3M32 41.5v3M19.5 32h3M41.5 32h3M23.2 23.2l2.1 2.1M38.7 38.7l2.1 2.1M23.2 40.8l2.1-2.1M38.7 25.3l2.1-2.1" /></g> },
  comeback: { family: 'pace', draw: <path {...S} d="M41.5 33.5A9.5 9.5 0 1 1 38.6 25M42.5 19.5v7h-7" /> },
  'first-lab': { family: 'practice', draw: flask },
  'five-labs': { family: 'practice', draw: <g>{flask}{chip('5')}</g> },
  'fifteen-labs': { family: 'practice', draw: <g>{flask}{chip('15')}</g> },
  'no-hints': { family: 'practice', draw: <g><circle {...S} cx="32" cy="32" r="11" /><path {...F} d="M37.5 26.5 34 34l-7.5 3.5L30 30Z" /></g> },
  'first-try': { family: 'practice', draw: <g><circle {...S} cx="30" cy="34" r="9.5" /><circle {...F} cx="30" cy="34" r="3.2" /><path {...S} d="M30 34 42.5 21.5M38 21h5v5" /></g> },
  'perfect-quiz': { family: 'mastery', draw: <path {...F} d="M32 18.5l4.1 8.4 9.2 1.3-6.7 6.5 1.6 9.2L32 39.6l-8.2 4.3 1.6-9.2-6.7-6.5 9.2-1.3Z" /> },
  'quick-learner': { family: 'mastery', draw: <path {...F} d="M35 17.5 23.5 35h8l-2.5 11.5L41 29h-8Z" /> },
  'error-hunter': { family: 'mastery', draw: <g><circle {...S} cx="29.5" cy="29.5" r="8" /><path {...S} strokeWidth={4} d="M35.5 35.5l7 7" /><path {...S} strokeWidth={2.6} d="M26.5 26.5l6 6M32.5 26.5l-6 6" /></g> },
  'mock-pass': { family: 'mastery', draw: <g><rect {...S} x="22.5" y="20.5" width="19" height="23" rx="3" /><path {...S} d="M28 20.5v-2h8v2M26.5 32.5l4 4 7-7.5" /></g> },
  'cert-ready': { family: 'mastery', draw: <g><path {...F} d="M27 35.5l-3.5 10 4.5-2.2 2.6 4.2 2.4-7.5M37 35.5l3.5 10-4.5-2.2-2.6 4.2-2.4-7.5" /><circle {...F} cx="32" cy="28.5" r="9" /><path stroke="#4b1fa0" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" d="M28 28.5l3 3 5-5.5" /></g> },
  curious: { family: 'community', draw: <g><path {...S} strokeWidth={3.6} d="M26.5 26a5.5 5.5 0 1 1 7.6 5.1c-1.6.7-2.1 1.6-2.1 3.4" /><circle {...F} cx="32" cy="40.5" r="2.3" /></g> },
  helper: { family: 'community', draw: <path {...F} d="M32 43s-12-6.6-12-14.2A6.3 6.3 0 0 1 32 25.6a6.3 6.3 0 0 1 12 3.2C44 36.4 32 43 32 43Z" /> },
  voice: { family: 'community', draw: <g><path {...F} d="M21 28.5v7h5.5L39 42V22l-12.5 6.5Z" /><path {...S} d="M43.5 27.5a6 6 0 0 1 0 9" /></g> },
};

/**
 * Collectible badge: metal rim of the tier (bronze, silver, gold with ribbons), enamel centre
 * in the colour of the family, family silhouette, and an emblem drawn for the badge.
 * Locked badges are the same medal, desaturated, with a small padlock.
 */
export function BadgeMedal({ badge, size = 56, locked = false }: { badge: Pick<BadgeData, 'id' | 'tier' | 'icon'> & { category?: string }; size?: number; locked?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const e = EMBLEMS[badge.id];
  const family: Family = e?.family ?? ((badge.category as Family) in ENAMEL ? (badge.category as Family) : 'journey');
  const [ml, mm, md] = METAL[badge.tier];
  const [el, ed] = ENAMEL[family];
  const frame = FRAME[family];
  const inner = 'translate(32 32) scale(.78) translate(-32 -32)';
  return (
    <span className={`badge-medal ${locked ? 'locked' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 64 64" width={size} height={size} overflow="visible">
        <defs>
          <linearGradient id={`m${uid}`} x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stopColor={ml} /><stop offset=".45" stopColor={mm} /><stop offset=".55" stopColor={mm} /><stop offset="1" stopColor={md} /></linearGradient>
          <linearGradient id={`r${uid}`} x1="1" y1="0" x2="0" y2="1"><stop offset="0" stopColor={ml} /><stop offset="1" stopColor={md} /></linearGradient>
          <radialGradient id={`e${uid}`} cx=".35" cy=".3" r=".85"><stop offset="0" stopColor={el} /><stop offset="1" stopColor={ed} /></radialGradient>
          <clipPath id={`c${uid}`}><path d={frame} transform={inner} /></clipPath>
        </defs>
        {badge.tier === 'gold' && (
          <g>
            <path d="M22 44 15 62l7-3.5 4.5 5.5 5-16Z" fill={ed} stroke={md} strokeWidth="1" />
            <path d="M42 44l7 18-7-3.5-4.5 5.5-5-16Z" fill={ed} stroke={md} strokeWidth="1" />
          </g>
        )}
        <path d={frame} fill={`url(#m${uid})`} stroke={md} strokeWidth="1.2" />
        <path d={frame} transform="translate(32 32) scale(.89) translate(-32 -32)" fill="none" stroke={`url(#r${uid})`} strokeWidth="1.4" opacity=".9" />
        <path d={frame} transform={inner} fill={`url(#e${uid})`} stroke={md} strokeWidth="1.3" />
        <g clipPath={`url(#c${uid})`}><ellipse cx="22" cy="14" rx="26" ry="14" fill="#fff" opacity=".16" transform="rotate(-20 22 14)" /></g>
        <g style={{ filter: 'drop-shadow(0 1px 0.8px rgba(0,0,0,.35))' }}>
          {e ? e.draw : <foreignObject x="20" y="20" width="24" height="24"><span style={{ color: '#fff', display: 'grid', placeItems: 'center', width: 24, height: 24 }}><Icon name={badge.icon} size={22} /></span></foreignObject>}
        </g>
      </svg>
      {locked && <span className="badge-medal-lock" style={{ width: Math.max(14, size * 0.34), height: Math.max(14, size * 0.34) }}><Icon name="lock" size={Math.max(8, Math.round(size * 0.18))} /></span>}
    </span>
  );
}

/** Announces newly earned badges with a toast (used when no congratulations card is shown). */
export function toastBadges(list: BadgeData[] | undefined, lc: 'en' | 'fr') {
  for (const b of list ?? []) toast(lc === 'fr' ? `🏅 Nouveau badge\u00a0: ${tr(b.title, lc)}` : `🏅 New badge: ${tr(b.title, lc)}`);
}
