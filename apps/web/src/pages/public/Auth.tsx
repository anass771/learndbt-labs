import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, type User } from '../../lib/auth';
import { api, post } from '../../lib/api';
import { LandingHeader } from './LandingChrome';
import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
import '../../styles/landing.css';

/**
 * Sign in, request access, forgot / reset password.
 * Same look as the home page (gradient + grain, serif titles, pill buttons): styles/landing.css, scoped under .lp.
 */
function AuthFrame({ left, children }: { left: ReactNode; children: ReactNode }) {
  return (
    <div className="lp">
      <div className="blob b1" /><div className="blob b2" /><div className="blob b3" />
      <LandingHeader />
      <div className="l-wrap a-grid">
        <div className="a-edit">
          {left}
          <div className="a-mini" aria-hidden="true"><div className="disc" /><img src="/landing/learner.webp" width={1200} height={800} alt="" /></div>
        </div>
        <div className="a-card">{children}</div>
      </div>
    </div>
  );
}

const TICKS = () => (
  <ul className="ticks">
    <li>{t('Your own VS Code environment, saved automatically')}</li>
    <li>{t('Labs validated against your actual code and data')}</li>
    <li>{t('A readiness score for the certification')}</li>
  </ul>
);

const LeftBack = () => (
  <>
    <span className="kick">{t('Your learning journey')}</span>
    <h1>{tx('Pick up where {0}', <em>{t('you left off.')}</em>)}</h1>
    <p>{t('Your workspace, your labs and your readiness score are waiting for you.')}</p>
    <TICKS />
  </>
);

const LeftNew = () => (
  <>
    <span className="kick">{t('Your learning journey')}</span>
    <h1>{tx('Learn dbt {0} Pass the exam with confidence.', <em>{t('by building.')}</em>)}</h1>
    <p>{t('Our team reviews every request, then you get access to the whole curriculum.')}</p>
    <TICKS />
  </>
);

/** Where to go after signing in, depending on the account status and role. */
export function homeFor(u: User, next?: string | null) {
  if (u.status !== 'active') return '/account-status';
  // Only a path of this site: never an address (//host, /\\host, https://…) that could send the learner elsewhere.
  if (next && /^\/(?![/\\])/.test(next)) return next;
  if (u.role === 'admin' || u.role === 'trainer') return '/admin';
  return u.has_session ? '/app' : '/onboarding';
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { const u = await login(email, password); nav(homeFor(u, params.get('next'))); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <AuthFrame left={<LeftBack />}>
      <form onSubmit={submit} noValidate>
        <span className="kick">{t('Welcome back')}</span>
        <h2>{t('Sign in to continue learning.')}</h2>
        <p className="sub">{t('Find your path where you left it.')}</p>
        {error && <div className="a-err" role="alert">{error}</div>}
        <label htmlFor="email">{t('Email')}</label>
        <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label htmlFor="password">{t('Password')}</label>
        <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <Link className="a-forgot" to="/forgot-password">{t('Forgot your password?')}</Link>
        <button className="l-btn g l" disabled={busy}>{busy ? t('Signing in…') : t('Sign in')}</button>
        <p className="alt">{tx('No account yet? {0}', <Link to="/register">{t('Request access')}</Link>)}</p>
      </form>
    </AuthFrame>
  );
}

export function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', company: '', job_title: '', motivation: '', locale: navigator.language?.startsWith('fr') ? 'fr' : 'en' });
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await register({ ...form, consent }); nav('/account-status'); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  const set = (k: keyof typeof form) => (e: any) => setForm({ ...form, [k]: e.target.value });
  return (
    <AuthFrame left={<LeftNew />}>
      <form onSubmit={submit} noValidate>
        <span className="kick">{t('Request access')}</span>
        <h2>{t('Your learning journey starts here.')}</h2>
        <p className="sub">{t('Each request is reviewed by our team. You will receive an email as soon as your access is approved.')}</p>
        {error && <div className="a-err" role="alert">{error}</div>}
        <label htmlFor="name">{t('Full name *')}</label>
        <input id="name" autoComplete="name" value={form.name} onChange={set('name')} />
        <label htmlFor="email">{t('Email *')}</label>
        <input id="email" type="email" autoComplete="email" value={form.email} onChange={set('email')} />
        <label htmlFor="password">{tx('{0} {1}', t('Password *'), <small>· {t('At least 8 characters.')}</small>)}</label>
        <input id="password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} />
        <div className="two">
          <div><label htmlFor="company">{t('Company or school')}</label><input id="company" autoComplete="organization" value={form.company} onChange={set('company')} /></div>
          <div><label htmlFor="job">{t('Job title')}</label><input id="job" autoComplete="organization-title" value={form.job_title} onChange={set('job_title')} /></div>
        </div>
        <label htmlFor="motivation">{tx('Why do you want to join? {0}', <small>{t('(optional)')}</small>)}</label>
        <textarea id="motivation" rows={3} maxLength={2000} value={form.motivation} onChange={set('motivation')} />
        <label htmlFor="locale">{t('Language of our emails')}</label>
        <select id="locale" value={form.locale} onChange={set('locale')}><option value="fr">{t('Français')}</option><option value="en">{t('English')}</option></select>
        <label className="a-chk">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{tx('I agree that LearnDBT Labs processes my data to manage my access and follow my training, as described in the {0}. *', <Link to="/privacy" target="_blank">{t('privacy notice')}</Link>)}</span>
        </label>
        <button className="l-btn g l" disabled={busy || !consent}>{busy ? t('Sending…') : t('Request access')}</button>
        <p className="alt">{tx('Already have an account? {0}', <Link to="/login">{t('Sign in')}</Link>)}</p>
      </form>
    </AuthFrame>
  );
}

/** "Forgot your password?": the answer is always the same, whether the address has an account or not. */
export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await post('/auth/forgot', { email }); setSent(true); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <AuthFrame left={<LeftBack />}>
      <form onSubmit={submit} noValidate>
        <span className="kick">{t('Password')}</span>
        <h2>{t('Forgot your password?')}</h2>
        {sent ? (
          <>
            <p className="sub">{t('If an account exists for this address, an email is on its way. The link works for one hour.')}</p>
            <p className="alt"><Link to="/login">{t('Back to sign in')}</Link></p>
          </>
        ) : (
          <>
            <p className="sub">{t('Enter your email: if an account exists, we send you a link to choose a new password.')}</p>
            {error && <div className="a-err" role="alert">{error}</div>}
            <label htmlFor="email">{t('Email')}</label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <button className="l-btn g l" disabled={busy || !email}>{busy ? t('Sending…') : t('Send the link')}</button>
            <p className="alt"><Link to="/login">{t('Back to sign in')}</Link></p>
          </>
        )}
      </form>
    </AuthFrame>
  );
}

/** The page opened from the email link: /reset-password?token=… */
export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [valid, setValid] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!token) { setValid(false); return; }
    api<{ valid: boolean }>(`/auth/reset-check?token=${encodeURIComponent(token)}`).then((r) => setValid(r.valid)).catch(() => setValid(false));
  }, [token]);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await post('/auth/reset', { token, password }); setDone(true); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <AuthFrame left={<LeftBack />}>
      <form onSubmit={submit} noValidate>
        <span className="kick">{t('Password')}</span>
        <h2>{t('Choose a new password')}</h2>
        {valid === null ? <p className="sub">…</p> : done ? (
          <>
            <p className="sub">{t('Password changed. You can sign in.')}</p>
            <Link className="l-btn g l" to="/login">{t('Sign in')}</Link>
          </>
        ) : !valid ? (
          <>
            <p className="sub">{t('This reset link is invalid or has expired.')}</p>
            <p className="alt"><Link to="/forgot-password">{t('Request a new link')}</Link></p>
          </>
        ) : (
          <>
            <p className="sub">{t('Your other sessions will be signed out.')}</p>
            {error && <div className="a-err" role="alert">{error}</div>}
            <label htmlFor="password">{tx('{0} {1}', t('New password'), <small>· {t('At least 8 characters.')}</small>)}</label>
            <input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button className="l-btn g l" disabled={busy || password.length < 8}>{busy ? t('Sending…') : t('Change my password')}</button>
          </>
        )}
      </form>
    </AuthFrame>
  );
}
