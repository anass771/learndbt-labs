import { useState } from 'react';
import { fmtDate, post } from '../../lib/api';
import { toast, useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { Empty, Eyebrow, Loading, PageHead } from '../../components/ui';

import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
const TEMPLATES: Record<string, string> = {
  request_received: t('Request received'), admin_new_request: t('New request (admin)'), approved: t('Welcome / approved'), rejected: 'Rejected',
  suspended: 'Suspended', reactivated: 'Reactivated', test: 'Test',
};

export default function AdminEmails() {
  const { user } = useAuth();
  const { data, reload } = useApi<any>('/admin/emails');
  const [to, setTo] = useState(user?.email ?? '');
  const [busy, setBusy] = useState(false);
  if (!data) return <Loading />;
  const s = data.smtp;
  const test = async () => {
    setBusy(true);
    try { const r = await post('/admin/emails/test', { to }); toast(r.ok ? t('Test email sent to {0}', to) : t('Failed: {0}', r.error)); reload(); } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  const retry = async (id: number) => { const r = await post(`/admin/emails/${id}/retry`); toast(r.email?.status === 'sent' ? t('Sent') : t('Still failing')); reload(); };
  return (
    <div className="page">
      <PageHead eyebrow={t('Emails')} title={t('Messages sent to learners.')} lede={t('Emails are queued and sent in the background with automatic retries, so an SMTP outage never blocks an approval.')} />
      <div className="grid g-main" style={{ marginBottom: 24 }}>
        <section className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}><Eyebrow>{t('Configuration')}</Eyebrow><span className={`badge ${s.configured ? 'success' : 'warning'}`}>{s.configured ? t('SMTP configured') : t('Not configured')}</span></div>
          <dl className="kv">
            <dt>{t('Server')}</dt><dd>{s.host ? `${s.host}:${s.port}` : '—'}</dd>
            <dt>{t('Account')}</dt><dd>{s.user ?? '—'}</dd>
            <dt>{t('From')}</dt><dd>{s.from}</dd>
            <dt>{t('Reply-to')}</dt><dd>{s.reply_to ?? '—'}</dd>
            <dt>{t('New requests notified to')}</dt><dd>{s.admin_notify ?? '—'}</dd>
          </dl>
          {!s.configured && <div className="alert info" style={{ fontSize: 13 }}>{tx('Add {0}, {1}, {2} and {3} to the {4} file on the server, then restart: {5}.', <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>, <code>SMTP_PASSWORD</code>, <code>.env</code>, <code>sudo docker compose up -d</code>)}</div>}
        </section>
        <section className="card stack">
          <Eyebrow>{t('Send a test email')}</Eyebrow>
          <div className="field"><label htmlFor="test-to">{t('Recipient')}</label><input id="test-to" className="input" type="email" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <button className="btn btn-primary" disabled={busy || !s.configured || !to} onClick={test}>{busy ? t('Sending…') : t('Send test email')}</button>
          <p className="hint" style={{ margin: 0 }}>{t('If it lands in spam, check SPF and DKIM in cPanel → Email Deliverability.')}</p>
        </section>
      </div>
      <div className="card flush">
        {data.emails.length ? (
          <table className="table">
            <thead><tr><th>{t('Date')}</th><th>{t('To')}</th><th>{t('Email')}</th><th>{t('Status')}</th><th /></tr></thead>
            <tbody>{data.emails.map((e: any) => (
              <tr key={e.id}>
                <td className="muted" style={{ whiteSpace: 'nowrap' }}>{fmtDate(e.created_at, true)}</td>
                <td>{e.to_addr}</td>
                <td>{TEMPLATES[e.template] ?? e.template} <span className="badge outline">{e.locale.toUpperCase()}</span><div className="muted" style={{ fontSize: 12 }}>{e.subject}</div></td>
                <td><span className={`badge ${e.status === 'sent' ? 'success' : e.status === 'failed' ? 'error' : 'warning'}`}>{e.status}</span>{e.last_error && <div className="error-text" style={{ fontSize: 12, maxWidth: 320 }}>{e.last_error}</div>}</td>
                <td>{e.status !== 'sent' && <button className="btn btn-ghost btn-sm" onClick={() => retry(e.id)}>{t('Retry now')}</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <Empty title={t('No email yet')} icon="notebook" />}
      </div>
    </div>
  );
}
