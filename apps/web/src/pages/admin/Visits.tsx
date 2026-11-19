import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { fmtDate, timeAgo } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { Empty, Eyebrow, Loading, Metric, PageHead } from '../../components/ui';

import { tx } from '../../i18n/tx';
import { getLocale, t } from '../../i18n';

const DEVICE: Record<string, string> = { desktop: t('Computer'), mobile: t('Phone'), tablet: t('Tablet'), Other: t('Other') };

/** Names of the fixed pages; course pages (lessons, chapters, labs) get their title from the API. */
const PAGE: Record<string, string> = {
  '/': t('Home page'), '/paths': t('Learning paths'), '/demo': t('Demo'), '/certification': t('Certification'), '/login': t('Sign in'),
  '/register': t('Create an account'), '/forgot-password': t('Forgotten password'), '/reset-password': t('New password'), '/privacy': t('Privacy'),
  '/account-status': t('Account status'), '/onboarding': t('Onboarding'), '/app': t('Today (dashboard)'), '/app/plan': t('My learning plan'),
  '/app/labs': t('Labs'), '/app/workspace': t('Workspace'), '/app/notes': t('My notes'), '/app/certification': t('Certification Center'),
  '/app/mock-exams': t('Mock exams'), '/app/errors': t('Error Notebook'), '/app/practice': t('Traps & flashcards'), '/app/reference': t('Glossary & cheat sheets'),
  '/app/profile': t('Profile'), '/app/badges': t('Badges'), '/app/settings': t('Settings'),
};
const pageName = (p: { path: string; title?: string | null }) => p.title ?? PAGE[p.path] ?? null;

function PageLabel({ p }: { p: { path: string; title?: string | null } }) {
  const name = pageName(p);
  return name ? <span title={p.path}>{name}</span> : <code>{p.path}</code>;
}

const regionNames = (() => { try { return new Intl.DisplayNames([getLocale()], { type: 'region' }); } catch { return null; } })();
const flag = (cc: string) => cc.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
const countryName = (cc?: string | null) => (cc ? `${flag(cc)} ${regionNames?.of(cc) ?? cc}` : t('Unknown'));

const duration = (s: number) => (s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}`);

/** Share bars: one row per name, the bar shows its share of the largest value. */
function Bars({ rows, value, render }: { rows: any[]; value: (r: any) => number; render: (r: any) => ReactNode }) {
  const max = Math.max(1, ...rows.map(value));
  return (
    <div className="stack" style={{ gap: 8 }}>
      {rows.map((r, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 10, alignItems: 'center', fontSize: 13.5 }}>
          <div style={{ position: 'relative', padding: '4px 8px', minWidth: 0 }}>
            <span style={{ position: 'absolute', inset: 0, width: `${(value(r) / max) * 100}%`, background: 'var(--bg-subtle)', borderRadius: 6 }} />
            <span style={{ position: 'relative', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{render(r)}</span>
          </div>
          <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{value(r)}</strong>
        </div>
      ))}
    </div>
  );
}

/** Visitors per day, as columns. */
function Daily({ days }: { days: { day: string; visitors: number; views: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.visitors));
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 140, paddingTop: 8 }} role="img" aria-label={t('Visitors per day')}>
      {days.map((d) => (
        <div key={d.day} title={`${fmtDate(d.day)} · ${tx('{0} visitors · {1} pages', d.visitors, d.views)}`} style={{ flex: 1, minWidth: 3, height: `${Math.max(3, (d.visitors / max) * 100)}%`, background: 'var(--brand-primary)', borderRadius: '4px 4px 0 0', opacity: 0.85 }} />
      ))}
    </div>
  );
}

/** The visitor's details (account, device…) and their pages, newest first. */
function Details({ v }: { v: any }) {
  const { data } = useApi<any>(`/admin/visits/${v.id}`);
  const u = v.user;
  const facts: [string, ReactNode][] = [
    ...(u ? [[t('Name'), u.name], [t('Email'), <a key="m" href={`mailto:${u.email}`}>{u.email}</a>], [t('Company'), u.company || '—'], [t('Job title'), u.job_title || '—'],
      [t('Cohort'), u.cohort || '—'], [t('Account'), `${u.status} · ${u.role}`], [t('Signed up'), fmtDate(u.created_at)]] as [string, ReactNode][] : []),
    [t('Country'), countryName(v.country)], [t('Language'), v.lang || '—'], [t('Device'), `${DEVICE[v.device] ?? v.device} · ${v.browser} · ${v.os}${v.screen ? ` · ${v.screen}` : ''}`],
    [t('IP (truncated)'), <code key="ip">{v.ip ?? '—'}</code>], [t('Came from'), v.source ?? t('Direct (link, bookmark, email)')],
    [t('First visit'), fmtDate(v.first_seen, true)], [t('Last visit'), fmtDate(v.last_seen, true)],
    [t('Visits'), tx('{0} visits · {1} views · {2} different pages · {3} in total', v.visits, v.views, v.pages, duration(v.seconds))],
  ];
  return (
    <div className="grid g-2" style={{ gap: 20, padding: '6px 4px' }}>
      <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '6px 14px', margin: 0, fontSize: 13 }}>
        {facts.map(([k, val]) => <Fragment key={k}><dt className="muted">{k}</dt><dd style={{ margin: 0 }}>{val}</dd></Fragment>)}
      </dl>
      <div>
        <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>{t('Pages viewed, newest first')}</div>
        {!data ? <Loading /> : (
          <ol className="stack" style={{ gap: 4, margin: 0, paddingLeft: 18, fontSize: 13, maxHeight: 320, overflowY: 'auto' }}>
            {data.views.map((p: any, i: number) => (
              <li key={i}><PageLabel p={p} /> <span className="muted">· {fmtDate(p.created_at, true)}{p.referrer ? ` · ${tx('from {0}', p.referrer)}` : ''}</span></li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function exportCsv(visitors: any[]) {
  const head = ['name', 'email', 'company', 'job_title', 'country', 'first_visit', 'last_visit', 'visits', 'views', 'pages', 'time_seconds', 'landing_page', 'last_page', 'source', 'device', 'browser', 'os', 'screen', 'language', 'ip'];
  const esc = (x: unknown) => `"${String(x ?? '').replace(/"/g, '""')}"`;
  const lines = visitors.map((v) => [v.user?.name, v.user?.email, v.user?.company, v.user?.job_title, v.country, v.first_seen, v.last_seen, v.visits, v.views, v.pages, v.seconds,
    v.landing.path, v.exit.path, v.source, v.device, v.browser, v.os, v.screen, v.lang, v.ip].map(esc).join(','));
  const url = URL.createObjectURL(new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = `visits-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(url);
}

export default function AdminVisits() {
  const [days, setDays] = useState(30);
  const [open, setOpen] = useState<string | null>(null);
  const [who, setWho] = useState<'all' | 'members' | 'anonymous'>('all');
  const [country, setCountry] = useState('');
  const [q, setQ] = useState('');
  const { data: d } = useApi<any>(`/admin/visits?days=${days}`);
  const visitors = useMemo(() => (d?.visitors ?? []).filter((v: any) => {
    if (who === 'members' ? !v.user : who === 'anonymous' ? v.user : false) return false;
    if (country && (v.country ?? '') !== country) return false;
    const s = q.trim().toLowerCase();
    return !s || [v.user?.name, v.user?.email, v.user?.company, v.ip, v.source, countryName(v.country)].some((x) => String(x ?? '').toLowerCase().includes(s));
  }), [d, who, country, q]);
  return (
    <div className="page">
      <PageHead eyebrow={t('Visits')} title={t('Who visits the platform.')}
        lede={t('Every page shown on the site and in the app, for visitors who are signed in or not. IP addresses are stored without their last part; visits are kept 6 months.')}
        actions={<>
          {d?.visitors?.length > 0 && <button className="btn btn-secondary" onClick={() => exportCsv(visitors)}>{t('Export (CSV)')}</button>}
          <select className="select" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label={t('Period')}>
            <option value={1}>{t('Last 24 hours')}</option><option value={7}>{t('Last 7 days')}</option><option value={30}>{t('Last 30 days')}</option><option value={90}>{t('Last 90 days')}</option><option value={180}>{t('Last 6 months')}</option>
          </select>
        </>} />
      {!d ? <Loading /> : !d.totals.views ? <Empty title={t('No visits recorded yet')} icon="eye">{t('Visits appear here as soon as someone opens the site.')}</Empty> : (
        <>
          <div className="grid g-4" style={{ marginBottom: 16 }}>
            <div className="card"><Metric value={d.totals.visitors} label={t('Visitors · {0} visits', d.totals.visits)} /></div>
            <div className="card"><Metric value={d.totals.views} label={t('Pages viewed')} /></div>
            <div className="card"><Metric value={d.totals.members} label={t('Signed-in learners')} /></div>
            <div className="card"><Metric value={d.totals.today_visitors} label={t('Visitors today · {0} pages', d.totals.today_views)} /></div>
          </div>
          <div className="grid g-2" style={{ marginBottom: 24 }}>
            <div className="card"><Metric value={d.totals.countries} label={t('Countries')} /></div>
            <div className="card"><Metric value={duration(d.totals.avg_seconds)} label={t('Average time per visitor')} /></div>
          </div>

          {d.daily.length > 1 && (
            <div className="card" style={{ marginBottom: 24 }}>
              <div className="card-head"><Eyebrow>{t('Visitors per day')}</Eyebrow></div>
              <Daily days={d.daily} />
              <div className="row between muted" style={{ fontSize: 12, marginTop: 6 }}><span>{fmtDate(d.daily[0].day)}</span><span>{fmtDate(d.daily[d.daily.length - 1].day)}</span></div>
            </div>
          )}

          <div className="grid g-2" style={{ marginBottom: 24 }}>
            <div className="card"><div className="card-head"><Eyebrow>{t('Most viewed pages')}</Eyebrow></div>
              <Bars rows={d.pages} value={(r) => r.views} render={(r) => <PageLabel p={r} />} /></div>
            <div className="stack" style={{ gap: 24 }}>
              <div className="card"><div className="card-head"><Eyebrow>{t('Countries')}</Eyebrow></div>
                <Bars rows={d.countries.slice(0, 10)} value={(r) => r.visitors} render={(r) => countryName(r.name)} /></div>
              <div className="card"><div className="card-head"><Eyebrow>{t('Where visitors come from')}</Eyebrow></div>
                <Bars rows={d.sources} value={(r) => r.visitors} render={(r) => r.name || t('Direct (link, bookmark, email)')} /></div>
            </div>
          </div>
          <div className="grid g-3" style={{ marginBottom: 24 }}>
            <div className="card"><div className="card-head"><Eyebrow>{t('Devices')}</Eyebrow></div><Bars rows={d.devices} value={(r) => r.visitors} render={(r) => DEVICE[r.name] ?? r.name} /></div>
            <div className="card"><div className="card-head"><Eyebrow>{t('Browsers')}</Eyebrow></div><Bars rows={d.browsers} value={(r) => r.visitors} render={(r) => r.name} /></div>
            <div className="card"><div className="card-head"><Eyebrow>{t('Systems')}</Eyebrow></div><Bars rows={d.systems} value={(r) => r.visitors} render={(r) => r.name} /></div>
          </div>

          <div className="row wrap" style={{ marginBottom: 12, gap: 10 }}>
            <Eyebrow>{t('Visitors')}</Eyebrow>
            <input className="input" style={{ maxWidth: 260 }} placeholder={t('Search: name, email, company, IP…')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Search')} />
            <select className="select" style={{ maxWidth: 200 }} value={who} onChange={(e) => setWho(e.target.value as any)} aria-label={t('Filter')}>
              <option value="all">{t('Everyone')}</option><option value="members">{t('Signed-in learners')}</option><option value="anonymous">{t('Not signed in')}</option>
            </select>
            <select className="select" style={{ maxWidth: 220 }} value={country} onChange={(e) => setCountry(e.target.value)} aria-label={t('Country')}>
              <option value="">{t('All countries')}</option>
              {d.countries.map((c: any) => <option key={c.name} value={c.name}>{countryName(c.name)} ({c.visitors})</option>)}
            </select>
            <span className="muted" style={{ fontSize: 13 }}>{tx('{0} shown · click a row for the details and the pages viewed', visitors.length)}</span>
          </div>
          <div className="card flush" style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>{t('Visitor')}</th><th>{t('Country')}</th><th>{t('Last visit')}</th><th>{t('Visits')}</th><th>{t('Time')}</th><th>{t('Pages')}</th><th>{t('Entry → last page')}</th><th>{t('Device')}</th><th>{t('Source')}</th></tr></thead>
              <tbody>{visitors.map((v: any) => (
                <Fragment key={v.id}>
                  <tr onClick={() => setOpen(open === v.id ? null : v.id)} style={{ cursor: 'pointer' }} aria-expanded={open === v.id}>
                    <td>{v.user
                      ? <><Link to={`/admin/learners/${v.user.id}`} onClick={(e) => e.stopPropagation()}><strong>{v.user.name}</strong></Link>
                          <div className="muted" style={{ fontSize: 12 }}>{v.user.email}{v.user.company ? ` · ${v.user.company}` : ''}</div></>
                      : <span className="muted">{tx('Anonymous visitor #{0}', v.id.slice(0, 6))}</span>}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{countryName(v.country)}</td>
                    <td style={{ whiteSpace: 'nowrap' }} title={fmtDate(v.last_seen, true)}>{timeAgo(v.last_seen)}</td>
                    <td>{v.visits}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{duration(v.seconds)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{tx('{0} views · {1} pages', v.views, v.pages)}</td>
                    <td style={{ fontSize: 12.5, maxWidth: 260 }}><PageLabel p={v.landing} /> → <PageLabel p={v.exit} /></td>
                    <td className="muted" style={{ fontSize: 12.5, whiteSpace: 'nowrap' }}>{DEVICE[v.device] ?? v.device} · {v.browser}</td>
                    <td className="muted">{v.source ?? t('Direct')}</td>
                  </tr>
                  {open === v.id && <tr><td colSpan={9} style={{ background: 'var(--bg-subtle)' }}><Details v={v} /></td></tr>}
                </Fragment>
              ))}</tbody>
            </table>
          </div>
          <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>{tx('Country from the IP address, with a local database (data: {0}, CC BY 4.0). Nothing is sent to another service.', <a href="https://www.nro.net" target="_blank" rel="noopener noreferrer">nro.net</a>)}</p>
        </>
      )}
    </div>
  );
}
