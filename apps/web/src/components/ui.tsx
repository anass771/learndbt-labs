import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Award, Flame, Search, CircleHelp, Gauge, Inbox, ListChecks, Mail, PartyPopper, GraduationCap as Group, ChevronDown, ChevronUp, Circle, BookOpen, Check, CircleAlert, CircleCheck, CircleUserRound, CircleX, Clock, CodeXml,
  Eye, FileCheck2, FileText, FlagTriangleRight, FlaskConical, Folder, History, Image as ImageIcon, LayoutGrid, Lightbulb,
  Lock, LogOut, MessageCircle, Moon, NotebookPen, PanelLeft, Pin, Play, Plus, RefreshCw, Reply, Route, Settings,
  ShieldCheck, Sparkles, Star, Sun, Target, Terminal, Trash2, TriangleAlert, UsersRound, Volume2, VolumeX, X,
  Layers, Library, Repeat, ChevronRight, Languages, Printer, Database, Table2, Pencil,
  type LucideIcon,
} from 'lucide-react';

import { t } from '../i18n';
// ── Icons: Lucide line icons (MIT), close to Apple's SF Symbols ──────


const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutGrid, path: Route, lab: FlaskConical, code: CodeXml, cert: Award, exam: FileCheck2, notebook: NotebookPen,
  user: CircleUserRound, settings: Settings, admin: ShieldCheck, sun: Sun, moon: Moon, logout: LogOut, arrow: ArrowRight,
  sidebar: PanelLeft, back: ArrowLeft, check: Check, x: X, lock: Lock, play: Play, clock: Clock, flag: FlagTriangleRight,
  file: FileText, folder: Folder, history: History, terminal: Terminal, bulb: Lightbulb, refresh: RefreshCw, plus: Plus,
  trash: Trash2, target: Target, book: BookOpen, spark: Sparkles, chat: MessageCircle, image: ImageIcon, reply: Reply,
  pin: Pin, eye: Eye, users: UsersRound, star: Star, ok: CircleCheck, ko: CircleX, warn: TriangleAlert, info: CircleAlert,
  sound: Volume2, mute: VolumeX, up: ChevronUp, down: ChevronDown, dot: Circle,
  flame: Flame, search: Search, inbox: Inbox, mail: Mail, question: CircleHelp, checklist: ListChecks, gauge: Gauge, party: PartyPopper, group: Group,
  layers: Layers, library: Library, repeat: Repeat, next: ChevronRight, lang: Languages, print: Printer, database: Database, table: Table2, pencil: Pencil,
};

export function Icon({ name, size = 18, className, fill }: { name: string; size?: number; className?: string; fill?: boolean }) {
  const C = ICONS[name];
  if (!C) return <svg width={size} height={size} aria-hidden="true" />;
  return <C className={className} size={size} strokeWidth={1.9} aria-hidden="true" fill={fill ? 'currentColor' : 'none'} />;
}

/** iOS Settings-style tile: a coloured rounded square with a white icon (menus). */
export const NAV_COLORS: Record<string, string> = {
  dashboard: '#ff694a', path: '#5e5ce6', lab: '#30a14e', code: '#0a84ff', cert: '#ff9f0a', exam: '#bf5af2',
  notebook: '#ff453a', user: '#8e8e93', spark: '#f5b301', settings: '#8e8e93', admin: '#1c1c1e', users: '#32ade6',
  flag: '#ff9f0a', history: '#8e8e93', chat: '#30a14e', book: '#5e5ce6', target: '#ff694a', file: '#0a84ff', folder: '#32ade6',
  inbox: '#ff9f0a', mail: '#0a84ff', question: '#ff453a', checklist: '#bf5af2', gauge: '#32ade6', party: '#ff2d55', group: '#5e5ce6', star: '#f5b301',
};
/** Five stars, filled up to `value` (ratings). */
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return <span className="stars-view" role="img" aria-label={t('{0} out of 5', value)}>{[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="star" size={size} fill={i <= value} />)}</span>;
}

export function IconTile({ name, size = 28 }: { name: string; size?: number }) {
  return <span className="icon-tile" style={{ width: size, height: size, background: NAV_COLORS[name] ?? '#8e8e93' }}><Icon name={name} size={Math.round(size * 0.6)} /></span>;
}

export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <span className="brand-mark" style={{ width: size, height: size }}>
      {/* "Grille L", small-size form: the L of Learn drawn in solid bars, plus the result cell. The full 3×3 grid
          (public/brand: app icon, apple-touch-icon, email icon) blurs below ~30 px, so the UI and the favicon use this form. */}
      <svg width={size * 0.68} height={size * 0.68} viewBox="0 0 64 64" aria-hidden="true">
        <rect x="4" y="4" width="22" height="56" rx="4" fill="#fff" />
        <rect x="4" y="38" width="36" height="22" rx="4" fill="#fff" />
        <rect x="44" y="38" width="16" height="22" rx="4" style={{ fill: 'var(--brand-mark-accent, #1c1c1e)' }} />
      </svg>
    </span>
  );
}

export const Eyebrow = ({ children, tone, dot }: { children: ReactNode; tone?: 'primary' | 'accent'; dot?: boolean }) => (
  <span className={`eyebrow ${tone ?? ''}`}>{dot && <span className="dot" />}{children}</span>
);

export function Metric({ value, unit, label, size }: { value: ReactNode; unit?: string; label?: ReactNode; size?: 'md' | 'xl' }) {
  return (
    <div>
      <div className={`metric ${size ?? ''}`}>{value}{unit && <small>{unit}</small>}</div>
      {label && <div className="metric-label">{label}</div>}
    </div>
  );
}

export function Progress({ value, tone, size, label }: { value: number; tone?: 'success' | 'accent'; size?: 'thin' | 'lg'; label?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={`progress ${tone ?? ''} ${size ?? ''}`} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Progress'}>
      <span style={{ width: `${v}%` }} />
    </div>
  );
}

export function Segments({ total, done, current = 0 }: { total: number; done: number; current?: number }) {
  return <div className="segments" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i < done ? 'done' : i < done + current ? 'on' : ''} />)}</div>;
}

export function Ring({ value, size = 132, stroke = 10, children, color }: { value: number; size?: number; stroke?: number; children?: ReactNode; color?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={`${Math.round(v)}%`}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--bg-subtle)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color ?? 'var(--brand-primary)'} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} style={{ transition: 'stroke-dashoffset 0.8s var(--ease)' }} />
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  );
}

export type Status = 'completed' | 'in_progress' | 'available' | 'locked' | 'passed' | 'failed' | 'current' | 'not_started';
const STATUS_LABEL: Record<string, string> = {
  completed: t('Completed'), passed: t('Passed'), in_progress: t('In progress'), current: t('Current'), available: t('Upcoming'), not_started: t('Upcoming'), locked: t('Locked'), failed: t('Not yet'),
};
export function StatusIcon({ status, small }: { status: Status | string; small?: boolean }) {
  const s = status === 'not_started' ? 'available' : status;
  const inner = s === 'completed' || s === 'passed' ? <Icon name="check" size={small ? 11 : 13} />
    : s === 'in_progress' || s === 'current' ? <Icon name="arrow" size={small ? 11 : 13} />
    : s === 'locked' ? <Icon name="lock" size={small ? 10 : 12} />
    : s === 'failed' ? <Icon name="x" size={small ? 10 : 12} /> : null;
  return <span className={`status-icon ${s} ${small ? 'sm' : ''}`} role="img" title={STATUS_LABEL[s] ?? s} aria-label={STATUS_LABEL[s] ?? s}>{inner}</span>;
}
export function StatusBadge({ status }: { status: string }) {
  const tone = status === 'completed' || status === 'passed' ? 'success' : status === 'in_progress' || status === 'current' ? 'primary' : status === 'failed' ? 'error' : '';
  return <span className={`badge ${tone}`}>{STATUS_LABEL[status] ?? status}</span>;
}

export function SkillBars({ skills, limit }: { skills: { id: string; name: string; mastery: number | null }[]; limit?: number }) {
  const sorted = [...skills].sort((a, b) => (b.mastery ?? -1) - (a.mastery ?? -1)).slice(0, limit ?? skills.length);
  return (
    <div>
      {sorted.map((s) => {
        const tone = s.mastery === null ? undefined : s.mastery >= 80 ? 'success' : s.mastery < 60 ? 'accent' : undefined;
        return (
          <div className="skill" key={s.id}>
            <span className="name">{s.name}</span>
            <Progress value={s.mastery ?? 0} tone={tone} label={t('{0} mastery', s.name)} />
            <span className={`val ${s.mastery === null ? 'na' : ''}`}>{s.mastery === null ? '—' : `${s.mastery}%`}</span>
          </div>
        );
      })}
    </div>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <div className="loading-page"><div className="row muted"><span className="spinner" /> {label}</div></div>;
}

export function ErrorBox({ error, onRetry }: { error: any; onRetry?: () => void }) {
  return (
    <div className="page narrow"><div className="alert error row between"><span>{error?.message ?? String(error)}</span>{onRetry && <button className="btn btn-sm btn-secondary" onClick={onRetry}>{t('Retry')}</button>}</div></div>
  );
}

export function Empty({ title, children, icon = 'spark' }: { title: string; children?: ReactNode; icon?: string }) {
  return <div className="empty"><Icon name={icon} size={28} /><h3 className="title-md" style={{ margin: '12px 0 6px' }}>{title}</h3><div>{children}</div></div>;
}

export function PageHead({ eyebrow, title, lede, actions }: { eyebrow?: ReactNode; title: ReactNode; lede?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div className="stack">
        {eyebrow && <Eyebrow tone="primary">{eyebrow}</Eyebrow>}
        <h1 className="title-xl">{title}</h1>
        {lede && <p className="lede" style={{ margin: 0 }}>{lede}</p>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </div>
  );
}

export function LinkButton({ to, children, variant = 'primary', size, icon }: { to: string; children: ReactNode; variant?: string; size?: 'sm' | 'lg'; icon?: string }) {
  return <Link to={to} className={`btn btn-${variant} ${size ? `btn-${size}` : ''}`}>{children}{icon && <Icon name={icon} size={16} />}</Link>;
}

export const levelLabel = (l: string) => t(l.charAt(0).toUpperCase() + l.slice(1));
export const pad2 = (n: number) => String(n).padStart(2, '0');
