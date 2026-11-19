import { useState } from 'react';
import { Link } from 'react-router-dom';
import { post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { PublicLayout } from './PublicLayout';

import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
/** Privacy notice (GDPR) + self-service export / deletion for signed-in users. */
export default function Privacy() {
  const { user } = useAuth();
  return (
    <PublicLayout>
      <section className="public-section" style={{ maxWidth: 820 }}>
        <span className="eyebrow primary">{t('Privacy notice · Confidentialité')}</span>
        <h1 className="title-xl" style={{ margin: '8px 0 20px' }}>{t('Your data on LearnDBT Labs.')}</h1>
        <div className="prose">
          <h2>{t('What we collect')}</h2>
          <ul>
            <li>{tx('{0}: name, email, company or school, job title, motivation, preferred language.', <strong>{t('Account')}</strong>)}</li>
            <li>{tx('{0}: chosen plan, lessons completed, lab results, quiz and mock exam answers, notes, time spent and activity.', <strong>{t('Training')}</strong>)}</li>
            <li>{tx('{0}: the files you create in your VS Code workspace and their version history.', <strong>{t('Your environment')}</strong>)}</li>
            <li>{tx('{0}: the pages you open, when, your browser and type of device, the site you came from and your IP address without its last part. A cookie ({1}) recognises your browser between visits. Kept 6 months, seen only by the administrators.', <strong>{t('Visits')}</strong>, <code>ldl_vid</code>)}</li>
          </ul>
          <h2>{t('Why')}</h2>
          <p>{t('To review your access request, provide the training, follow your progress and prepare you for the certification. Administrators and trainers of the platform can see your progress and, to help you, open your environment — every such access is recorded and visible in your activity.')}</p>
          <h2>{t('Who receives it')}</h2>
          <p>{tx('Nobody outside LearnDBT Labs. Data is stored on our server (Google Cloud) and emails are sent from {0}. Your workspace has no Internet access.', <code>noreply@learndbtlabs.com</code>)}</p>
          <h2>{t('Your rights')}</h2>
          <p>{tx('You can download all your data or delete your account at any time from {0} (or below), or by writing to {1}. Deletion removes your account, your history and your environment.', <em>{t('Settings → My data')}</em>, <a href="mailto:contact@learndbtlabs.com">{t('contact@learndbtlabs.com')}</a>)}</p>
        </div>
        {user && <SelfService />}
        {!user && <p className="muted" style={{ marginTop: 24 }}>{tx('{0} to download or delete your data.', <Link to="/login">{t('Sign in')}</Link>)}</p>}
      </section>
    </PublicLayout>
  );
}

export function SelfService() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const del = async () => {
    setError('');
    try { await post('/me/delete', { password }); window.location.href = '/'; } catch (e: any) { setError(e.message); }
  };
  return (
    <div className="card stack" style={{ marginTop: 28 }}>
      <span className="eyebrow">{t('My data')}</span>
      <div className="row wrap">
        <a className="btn btn-secondary" href="/api/me/export" download>{t('Download my data (JSON)')}</a>
        {!confirming && <button className="btn btn-danger" onClick={() => setConfirming(true)}>{t('Delete my account')}</button>}
      </div>
      {confirming && (
        <div className="stack" style={{ gap: 10 }}>
          <div className="alert error">{t('This permanently deletes your account, your progress and your VS Code environment. It cannot be undone.')}</div>
          {error && <div className="error-text" role="alert">{error}</div>}
          <div className="field"><label htmlFor="del-pw">{t('Confirm with your password')}</label><input id="del-pw" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></div>
          <div className="row"><button className="btn btn-danger" disabled={!password} onClick={del}>{t('Delete permanently')}</button><button className="btn btn-ghost" onClick={() => setConfirming(false)}>{t('Cancel')}</button></div>
        </div>
      )}
    </div>
  );
}
