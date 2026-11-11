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

const TIERS: Record<Tier, [string, string, string]> = {
  // light, dark, ribbon
  bronze: ['#f0b98a', '#a5602f', '#7a4120'],
  silver: ['#eef1f6', '#9aa6b8', '#5c6678'],
  gold: ['#ffe28a', '#d79a12', '#8c5c00'],
};

/** Hexagonal medal: gradient of the tier, icon in the middle. Locked badges are grey and dashed. */
export function BadgeMedal({ badge, size = 56, locked = false }: { badge: Pick<BadgeData, 'tier' | 'icon'>; size?: number; locked?: boolean }) {
  const id = useId().replace(/:/g, '');
  const [light, dark, ribbon] = TIERS[badge.tier];
  return (
    <span className={`badge-medal ${locked ? 'locked' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 64 64" width={size} height={size}>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={locked ? 'var(--bg-subtle)' : light} />
            <stop offset="1" stopColor={locked ? 'var(--bg-subtle)' : dark} />
          </linearGradient>
        </defs>
        <path d="M32 3 57 17.5v29L32 61 7 46.5v-29z" fill={`url(#g${id})`} stroke={locked ? 'var(--border-strong)' : ribbon} strokeWidth="2.5" strokeDasharray={locked ? '4 3' : undefined} />
        <path d="M32 10 51 21v22L32 54 13 43V21z" fill="none" stroke={locked ? 'transparent' : 'rgba(255,255,255,.55)'} strokeWidth="1.5" />
      </svg>
      <span className="badge-medal-icon" style={{ color: locked ? 'var(--text-subtle)' : ribbon }}><Icon name={badge.icon} size={Math.round(size * 0.38)} /></span>
    </span>
  );
}

/** Announces newly earned badges with a toast (used when no congratulations card is shown). */
export function toastBadges(list: BadgeData[] | undefined, lc: 'en' | 'fr') {
  for (const b of list ?? []) toast(lc === 'fr' ? `🏅 Nouveau badge\u00a0: ${tr(b.title, lc)}` : `🏅 New badge: ${tr(b.title, lc)}`);
}
