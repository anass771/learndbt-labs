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

interface Filters { q: string; who: 'all' | 'members' | 'anonymous'; country: string; device: string; browser: string; os: string; source: string; lang: string;
  page: string; entry: string; exit: string; from: string; to: string; minVisits: string; minPages: string; minMinutes: string }
const EMPTY: Filters = { q: '', who: 'all', country: '', device: '', browser: '', os: '', source: '', lang: '', page: '', entry: '', exit: '', from: '', to: '', minVisits: '', minPages: '', minMinutes: '' };
type SortKey = 'name' | 'country' | 'last_seen' | 'first_seen' | 'visits' | 'seconds' | 'views';

export default function AdminVisits() {
  const [days, setDays] = useState(30);
  const [open, setOpen] = useState<string | null>(null);
  const { data: d } = useApi<any>(`/admin/visits?days=${days}`);
  const [f, setF] = useState<Filters>(EMPTY);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'last_seen', desc: true });
  const set = (k: keyof Filters) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const active = Object.entries(f).filter(([k, v]) => v !== EMPTY[k as keyof Filters]).length;
  const visitors = useMemo(() => {
    const has = (x: unknown, s: string) => String(x ?? '').toLowerCase().includes(s.trim().toLowerCase());
    const min = (n: number, s: string) => !s || n >= Number(s);
    const list = (d?.visitors ?? []).filter((v: any) =>
      (f.who === 'all' || (f.who === 'members' ? v.user : !v.user))
      && (!f.q || [v.user?.name, v.user?.email, v.user?.company, v.user?.job_title, v.user?.cohort, v.ip, v.source, v.lang, v.screen, countryName(v.country)].some((x) => has(x, f.q)))
      && (!f.country || (v.country ?? '') === f.country) && (!f.device || v.device === f.device) && (!f.browser || v.browser === f.browser)
      && (!f.os || v.os === f.os) && (!f.source || (v.source ?? '') === f.source) && (!f.lang || (v.lang ?? '') === f.lang)
      && (!f.page || (v.paths ?? []).some((p: string) => has(p, f.page) || has(pageName({ path: p }), f.page)))
      && (!f.entry || has(v.landing.path, f.entry) || has(pageName(v.landing), f.entry)) && (!f.exit || has(v.exit.path, f.exit) || has(pageName(v.exit), f.exit))
      && (!f.from || v.last_seen.slice(0, 10) >= f.from) && (!f.to || v.first_seen.slice(0, 10) <= f.to)
      && min(v.visits, f.minVisits) && min(v.pages, f.minPages) && min(v.seconds / 60, f.minMinutes));
    const val = (v: any) => (sort.key === 'name' ? (v.user?.name ?? '~').toLowerCase() : sort.key === 'country' ? countryName(v.country) : v[sort.key]);
    return [...list].sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * (sort.desc ? -1 : 1); });
  }, [d, f, sort]);
  const th = (key: SortKey, label: string) => (
    <th aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
      onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== 'name' && key !== 'country' }))}>
      {label}{sort.key === key ? (sort.desc ? ' ↓' : ' ↑') : ''}</th>
  );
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
          {d.totals.internal > 0 && <div className="alert warning" style={{ marginBottom: 16 }}>{tx('{0} visitor(s) have an internal network address: their real address does not reach the server, so their country is unknown. Check the proxy settings (TRUST_PROXY).', d.totals.internal)}</div>}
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

          <div className="card" style={{ marginBottom: 12 }}>
            <div className="card-head"><Eyebrow>{t('Visitors')}</Eyebrow>
              <span className="muted" style={{ fontSize: 13 }}>{tx('{0} shown · click a row for the details and the pages viewed', visitors.length)}</span>
              {active > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setF(EMPTY)}>{tx('Clear the filters ({0})', active)}</button>}</div>
            <div className="grid g-4" style={{ gap: 10 }}>
              <input className="input" placeholder={t('Search: name, email, company, IP…')} value={f.q} onChange={set('q')} aria-label={t('Search')} />
              <select className="select" value={f.who} onChange={set('who')} aria-label={t('Visitor')}>
                <option value="all">{t('Everyone')}</option><option value="members">{t('Signed-in learners')}</option><option value="anonymous">{t('Not signed in')}</option></select>
              <select className="select" value={f.country} onChange={set('country')} aria-label={t('Country')}>
                <option value="">{t('All countries')}</option>{d.countries.map((c: any) => <option key={c.name} value={c.name}>{countryName(c.name)} ({c.visitors})</option>)}</select>
              <select className="select" value={f.source} onChange={set('source')} aria-label={t('Source')}>
                <option value="">{t('All sources')}</option>{d.sources.map((c: any) => <option key={c.name} value={c.name}>{c.name || t('Direct')} ({c.visitors})</option>)}</select>
              <select className="select" value={f.device} onChange={set('device')} aria-label={t('Device')}>
                <option value="">{t('All devices')}</option>{d.devices.map((c: any) => <option key={c.name} value={c.name}>{DEVICE[c.name] ?? c.name} ({c.visitors})</option>)}</select>
              <select className="select" value={f.browser} onChange={set('browser')} aria-label={t('Browser')}>
                <option value="">{t('All browsers')}</option>{d.browsers.map((c: any) => <option key={c.name} value={c.name}>{c.name} ({c.visitors})</option>)}</select>
              <select className="select" value={f.os} onChange={set('os')} aria-label={t('System')}>
                <option value="">{t('All systems')}</option>{d.systems.map((c: any) => <option key={c.name} value={c.name}>{c.name} ({c.visitors})</option>)}</select>
              <select className="select" value={f.lang} onChange={set('lang')} aria-label={t('Language')}>
                <option value="">{t('All languages')}</option>{(d.languages ?? []).map((c: any) => <option key={c.name} value={c.name}>{c.name || '—'} ({c.visitors})</option>)}</select>
              <input className="input" placeholder={t('Visited page (name or path)')} value={f.page} onChange={set('page')} aria-label={t('Visited page')} />
              <input className="input" placeholder={t('Entry page')} value={f.entry} onChange={set('entry')} aria-label={t('Entry page')} />
              <input className="input" placeholder={t('Last page')} value={f.exit} onChange={set('exit')} aria-label={t('Last page')} />
              <div className="row" style={{ gap: 6, gridColumn: 'span 2' }}><label className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{t('Between')}</label>
                <input type="date" className="input" value={f.from} onChange={set('from')} aria-label={t('From')} />
                <input type="date" className="input" value={f.to} onChange={set('to')} aria-label={t('To')} /></div>
              <input type="number" min={1} className="input" placeholder={t('At least … visits')} value={f.minVisits} onChange={set('minVisits')} aria-label={t('Minimum visits')} />
              <input type="number" min={1} className="input" placeholder={t('At least … different pages')} value={f.minPages} onChange={set('minPages')} aria-label={t('Minimum pages')} />
              <input type="number" min={1} className="input" placeholder={t('At least … minutes')} value={f.minMinutes} onChange={set('minMinutes')} aria-label={t('Minimum time')} />
            </div>
          </div>
          <div className="card flush" style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr>{th('name', t('Visitor'))}{th('country', t('Country'))}{th('last_seen', t('Last visit'))}{th('visits', t('Visits'))}{th('seconds', t('Time'))}{th('views', t('Pages'))}<th>{t('Entry → last page')}</th><th>{t('Device')}</th><th>{t('Source')}</th></tr></thead>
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
          <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>{tx('Country from the IP address, with a local database: {0} (CC BY 4.0). Nothing is sent to another service.', <a href="https://db-ip.com" target="_blank" rel="noopener noreferrer">IP Geolocation by DB-IP</a>)}</p>
        </>
      )}
    </div>
  );
}
