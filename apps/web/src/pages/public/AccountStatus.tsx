import { useEffect } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { BrandMark, Icon, Loading } from '../../components/ui';
import { homeFor } from './Auth';
import '../../styles/backdrop.css';

import { getLocale, t as _t } from '../../i18n';
const T = {
  fr: {
    pending: { title: 'Votre demande est en cours d\'examen', body: 'Merci pour votre inscription ! Notre équipe examine votre demande d\'accès. Vous recevrez un email à l\'adresse ci-dessous dès qu\'elle sera validée.' },
    rejected: { title: 'Votre demande n\'a pas été acceptée', body: 'Nous ne pouvons pas donner suite à votre demande d\'accès pour le moment.' },
    suspended: { title: 'Votre accès est suspendu', body: 'Votre accès à la plateforme a été suspendu. Vos données et votre travail sont conservés.' },
    reason: 'Motif', check: 'Vérifier à nouveau', logout: 'Se déconnecter', contact: 'Une question ? Écrivez-nous à', privacy: 'Mes données', email: 'Email',
  },
  en: {
    pending: { title: 'Your request is being reviewed', body: 'Thank you for signing up! Our team is reviewing your access request. You will receive an email at the address below as soon as it is approved.' },
    rejected: { title: 'Your request was not approved', body: 'We are not able to approve your access request at this time.' },
    suspended: { title: 'Your access is suspended', body: 'Your access to the platform has been suspended. Your data and work are kept.' },
    reason: 'Reason', check: 'Check again', logout: 'Sign out', contact: 'Questions? Write to us at', privacy: 'My data', email: 'Email',
  },
};

/** Shown to every signed-in account that is not active yet (pending / rejected / suspended). */
export default function AccountStatus() {
  const { user, ready, refresh, logout } = useAuth();
  const nav = useNavigate();
  useEffect(() => {
    const t = setInterval(() => { refresh(); }, 60_000);
    return () => clearInterval(t);
  }, [refresh]);
  if (!ready) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.status === 'active') return <Navigate to={homeFor(user)} replace />;
  const t = T[getLocale()];
  const s = t[user.status as 'pending' | 'rejected' | 'suspended'];
  return (
    <div className="pg" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <span className="pg-blob a" /><span className="pg-blob b" /><span className="pg-blob c" />
      <main className="card" style={{ maxWidth: 520, width: '100%', padding: 36 }}>
        <Link to="/" className="row" style={{ fontWeight: 700, color: 'var(--brand-ink)', textDecoration: 'none', marginBottom: 28 }}><BrandMark /> {_t('LearnDBT Labs')}</Link>
        <span className={`status-icon ${user.status === 'pending' ? 'in_progress' : 'failed'}`} style={{ width: 44, height: 44 }}><Icon name={user.status === 'pending' ? 'clock' : 'lock'} size={20} /></span>
        <h1 className="title-lg" style={{ margin: '18px 0 10px' }}>{s.title}</h1>
        <p className="muted" style={{ fontSize: 15 }}>{s.body}</p>
        {user.status_reason && <div className="alert warning" style={{ margin: '12px 0' }}><strong>{t.reason} :</strong> {user.status_reason}</div>}
        <dl className="kv" style={{ margin: '18px 0 24px' }}><dt>{t.email}</dt><dd>{user.email}</dd></dl>
        <div className="row wrap">
          {user.status === 'pending' && <button className="btn btn-primary" onClick={() => refresh()}>{t.check}</button>}
          <Link className="btn btn-ghost" to="/privacy">{t.privacy}</Link>
          <div className="grow" />
          <button className="btn btn-secondary" onClick={async () => { await logout(); nav('/'); }}>{t.logout}</button>
        </div>
        <p className="hint" style={{ marginTop: 22 }}>{t.contact} <a href="mailto:contact@learndbtlabs.com">{_t('contact@learndbtlabs.com')}</a></p>
      </main>
    </div>
  );
}
