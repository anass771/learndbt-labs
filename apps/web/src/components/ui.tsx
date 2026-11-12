import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

// ── Icons (1.6px stroke, 18px grid) ─────────────────────────
const paths: Record<string, ReactNode> = {
  dashboard: <><rect x="3" y="3" width="7" height="8" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="15" width="7" height="6" rx="1.5" /></>,
  path: <><circle cx="6" cy="5" r="2" /><circle cx="18" cy="19" r="2" /><path d="M6 7v4a4 4 0 0 0 4 4h4a4 4 0 0 1 4 4" /></>,
  lab: <><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6A2 2 0 0 0 19 18l-5-9V3" /><path d="M7.5 14h9" /></>,
  code: <><path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" /></>,
  cert: <><circle cx="12" cy="9" r="6" /><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7" /></>,
  exam: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  notebook: <><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  admin: <><path d="M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  sidebar: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>,
  back: <path d="M19 12H5M11 18l-6-6 6-6" />,
  check: <path d="m5 12 5 5L20 7" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  play: <path d="M7 4v16l13-8z" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  flag: <><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></>,
  file: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /></>,
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
  terminal: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m7 9 3 3-3 3M13 15h4" /></>,
  bulb: <><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z" /></>,
  refresh: <><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8" /><path d="M21 3v5h-5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" /></>,
  book: <><path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5" /></>,
  spark: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  image: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="m20.5 16-5-5-8.5 8.5" /></>,
  reply: <path d="M10 8 5 12l5 4M5 12h9a5 5 0 0 1 5 5v1" />,
  pin: <path d="M9 4h6M10 4v6l-3 4h10l-3-4V4M12 14v6" />,
  eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="2.5" /></>,
};

export function Icon({ name, size = 18, className }: { name: keyof typeof paths | string; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name] ?? null}
    </svg>
  );
}

export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <span className="brand-mark" style={{ width: size, height: size }}>
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 32 32" aria-hidden="true">
        <path d="M6 23.5 16 6l10 17.5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="16" cy="23.5" r="3.6" fill="#fff" />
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
  completed: 'Completed', passed: 'Passed', in_progress: 'In progress', current: 'Current', available: 'Upcoming', not_started: 'Upcoming', locked: 'Locked', failed: 'Not yet',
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
            <Progress value={s.mastery ?? 0} tone={tone} label={`${s.name} mastery`} />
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
    <div className="page narrow"><div className="alert error row between"><span>{error?.message ?? String(error)}</span>{onRetry && <button className="btn btn-sm btn-secondary" onClick={onRetry}>Retry</button>}</div></div>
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

export const levelLabel = (l: string) => l.charAt(0).toUpperCase() + l.slice(1);
export const pad2 = (n: number) => String(n).padStart(2, '0');
