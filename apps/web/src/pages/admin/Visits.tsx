import { Fragment, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { fmtDate, timeAgo } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { Empty, Eyebrow, Loading, Metric, PageHead } from '../../components/ui';

import { tx } from '../../i18n/tx';
import { t } from '../../i18n';

const DEVICE: Record<string, string> = { desktop: t('Computer'), mobile: t('Phone'), tablet: t('Tablet'), Other: t('Other') };

/** Share bars: one row per name, the bar shows its share of the largest value. */
function Bars({ rows, label, value, render }: { rows: any[]; label: (r: any) => string; value: (r: any) => number; render?: (r: any) => ReactNode }) {
  const max = Math.max(1, ...rows.map(value));
  return (
    <div className="stack" style={{ gap: 8 }}>
      {rows.map((r, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 10, alignItems: 'center', fontSize: 13.5 }}>
          <div style={{ position: 'relative', padding: '4px 8px', minWidth: 0 }}>
            <span style={{ position: 'absolute', inset: 0, width: `${(value(r) / max) * 100}%`, background: 'var(--bg-subtle)', borderRadius: 6 }} />
            <span style={{ position: 'relative', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{render ? render(r) : label(r)}</span>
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

function Journey({ id }: { id: string }) {
  const { data } = useApi<any>(`/admin/visits/${id}`);
  if (!data) return <Loading />;
  return (
    <ol className="stack" style={{ gap: 4, margin: 0, paddingLeft: 18, fontSize: 13 }}>
      {data.views.map((v: any, i: number) => (
        <li key={i}><code>{v.path}</code> <span className="muted">· {fmtDate(v.created_at, true)}{v.referrer ? ` · ${tx('from {0}', v.referrer)}` : ''}</span></li>
      ))}
    </ol>
  );
}

export default function AdminVisits() {
  const [days, setDays] = useState(30);
  const [open, setOpen] = useState<string | null>(null);
  const [who, setWho] = useState<'all' | 'members' | 'anonymous'>('all');
  const { data: d } = useApi<any>(`/admin/visits?days=${days}`);
  const visitors = (d?.visitors ?? []).filter((v: any) => who === 'all' || (who === 'members' ? v.user_id : !v.user_id));
  return (
    <div className="page">
      <PageHead eyebrow={t('Visits')} title={t('Who visits the platform.')}
        lede={t('Every page shown on the site and in the app, for visitors who are signed in or not. IP addresses are stored without their last part; visits are kept 6 months.')}
        actions={
          <select className="select" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label={t('Period')}>
            <option value={1}>{t('Last 24 hours')}</option><option value={7}>{t('Last 7 days')}</option><option value={30}>{t('Last 30 days')}</option><option value={90}>{t('Last 90 days')}</option><option value={180}>{t('Last 6 months')}</option>
          </select>
        } />
      {!d ? <Loading /> : !d.totals.views ? <Empty title={t('No visits recorded yet')} icon="eye">{t('Visits appear here as soon as someone opens the site.')}</Empty> : (
        <>
          <div className="grid g-4" style={{ marginBottom: 24 }}>
            <div className="card"><Metric value={d.totals.visitors} label={t('Visitors')} /></div>
            <div className="card"><Metric value={d.totals.views} label={t('Pages viewed')} /></div>
            <div className="card"><Metric value={d.totals.members} label={t('Signed-in learners')} /></div>
            <div className="card"><Metric value={d.totals.today_visitors} label={t('Visitors today · {0} pages', d.totals.today_views)} /></div>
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
              <Bars rows={d.pages} label={(r) => r.path} value={(r) => r.views} render={(r) => <code>{r.path}</code>} /></div>
            <div className="card"><div className="card-head"><Eyebrow>{t('Where visitors come from')}</Eyebrow></div>
              <Bars rows={d.sources} label={(r) => r.source || t('Direct (link, bookmark, email)')} value={(r) => r.visitors} /></div>
          </div>
          <div className="grid g-3" style={{ marginBottom: 24 }}>
            <div className="card"><div className="card-head"><Eyebrow>{t('Devices')}</Eyebrow></div><Bars rows={d.devices} label={(r) => DEVICE[r.name] ?? r.name} value={(r) => r.visitors} /></div>
            <div className="card"><div className="card-head"><Eyebrow>{t('Browsers')}</Eyebrow></div><Bars rows={d.browsers} label={(r) => r.name} value={(r) => r.visitors} /></div>
            <div className="card"><div className="card-head"><Eyebrow>{t('Systems')}</Eyebrow></div><Bars rows={d.systems} label={(r) => r.name} value={(r) => r.visitors} /></div>
          </div>

          <div className="row wrap" style={{ marginBottom: 12, gap: 10 }}>
            <Eyebrow>{t('Visitors')}</Eyebrow>
            <select className="select" style={{ maxWidth: 240 }} value={who} onChange={(e) => setWho(e.target.value as any)} aria-label={t('Filter')}>
              <option value="all">{t('Everyone')}</option><option value="members">{t('Signed-in learners')}</option><option value="anonymous">{t('Not signed in')}</option>
            </select>
            <span className="muted" style={{ fontSize: 13 }}>{tx('{0} shown · click a row to see the pages viewed', visitors.length)}</span>
          </div>
          <div className="card flush" style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>{t('Visitor')}</th><th>{t('Last visit')}</th><th>{t('First visit')}</th><th>{t('Pages')}</th><th>{t('Device')}</th><th>{t('Source')}</th><th>{t('IP (truncated)')}</th></tr></thead>
              <tbody>{visitors.map((v: any) => (
                <Fragment key={v.id}>
                  <tr onClick={() => setOpen(open === v.id ? null : v.id)} style={{ cursor: 'pointer' }} aria-expanded={open === v.id}>
                    <td>{v.user_id
                      ? <><Link to={`/admin/learners/${v.user_id}`} onClick={(e) => e.stopPropagation()}><strong>{v.name}</strong></Link><div className="muted" style={{ fontSize: 12 }}>{v.email}</div></>
                      : <span className="muted">{tx('Anonymous visitor #{0}', v.id.slice(0, 6))}</span>}</td>
                    <td style={{ whiteSpace: 'nowrap' }} title={fmtDate(v.last_seen, true)}>{timeAgo(v.last_seen)}</td>
                    <td className="muted" style={{ whiteSpace: 'nowrap' }}>{fmtDate(v.first_seen, true)}</td>
                    <td>{tx('{0} views · {1} pages', v.views, v.pages)}</td>
                    <td className="muted" style={{ fontSize: 12.5 }}>{String(v.agent ?? '').split(' · ').map((x: string, i: number) => (i === 0 ? DEVICE[x] ?? x : x)).join(' · ')}{v.lang ? ` · ${v.lang}` : ''}</td>
                    <td className="muted">{v.source ?? t('Direct')}</td>
                    <td className="muted" style={{ fontSize: 12.5 }}><code>{v.ip ?? '—'}</code></td>
                  </tr>
                  {open === v.id && <tr><td colSpan={7} style={{ background: 'var(--bg-subtle)' }}><Journey id={v.id} /></td></tr>}
                </Fragment>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
