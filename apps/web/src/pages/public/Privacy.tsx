import { useState } from 'react';
import { Link } from 'react-router-dom';
import { post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { PublicLayout } from './PublicLayout';

/** Privacy notice (GDPR) + self-service export / deletion for signed-in users. */
export default function Privacy() {
  const { user } = useAuth();
  return (
    <PublicLayout>
      <section className="public-section" style={{ maxWidth: 820 }}>
        <span className="eyebrow primary">Privacy notice · Confidentialité</span>
        <h1 className="title-xl" style={{ margin: '8px 0 20px' }}>Your data on LearnDBT Labs.</h1>
        <div className="prose">
          <h2>What we collect</h2>
          <ul>
            <li><strong>Account</strong>: name, email, company or school, job title, motivation, preferred language.</li>
            <li><strong>Training</strong>: chosen plan, lessons completed, lab results, quiz and mock exam answers, notes, time spent and activity.</li>
            <li><strong>Your environment</strong>: the files you create in your VS Code workspace and their version history.</li>
          </ul>
          <h2>Why</h2>
          <p>To review your access request, provide the training, follow your progress and prepare you for the certification. Administrators and trainers of the platform can see your progress and, to help you, open your environment — every such access is recorded and visible in your activity.</p>
          <h2>Who receives it</h2>
          <p>Nobody outside LearnDBT Labs. Data is stored on our server (Google Cloud) and emails are sent from <code>noreply@learndbtlabs.com</code>. Your workspace has no Internet access.</p>
          <h2>Your rights</h2>
          <p>You can download all your data or delete your account at any time from <em>Settings → My data</em> (or below), or by writing to <a href="mailto:contact@learndbtlabs.com">contact@learndbtlabs.com</a>. Deletion removes your account, your history and your environment.</p>
        </div>
        {user && <SelfService />}
        {!user && <p className="muted" style={{ marginTop: 24 }}><Link to="/login">Sign in</Link> to download or delete your data.</p>}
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
      <span className="eyebrow">My data</span>
      <div className="row wrap">
        <a className="btn btn-secondary" href="/api/me/export" download>Download my data (JSON)</a>
        {!confirming && <button className="btn btn-danger" onClick={() => setConfirming(true)}>Delete my account</button>}
      </div>
      {confirming && (
        <div className="stack" style={{ gap: 10 }}>
          <div className="alert error">This permanently deletes your account, your progress and your VS Code environment. It cannot be undone.</div>
          {error && <div className="error-text" role="alert">{error}</div>}
          <div className="field"><label htmlFor="del-pw">Confirm with your password</label><input id="del-pw" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></div>
          <div className="row"><button className="btn btn-danger" disabled={!password} onClick={del}>Delete permanently</button><button className="btn btn-ghost" onClick={() => setConfirming(false)}>Cancel</button></div>
        </div>
      )}
    </div>
  );
}
