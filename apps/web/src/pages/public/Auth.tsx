import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, type User } from '../../lib/auth';
import { BrandMark, Eyebrow, Icon } from '../../components/ui';

function AuthSide() {
  return (
    <div className="auth-side">
      <Link to="/" className="row" style={{ color: 'var(--hero-text)', fontWeight: 700, textDecoration: 'none' }}><BrandMark /> LearnDBT Labs</Link>
      <div className="stack-lg">
        <span className="eyebrow" style={{ color: 'var(--hero-muted)' }}>Your learning journey</span>
        <h2>Learn dbt by doing — in a real workspace, with real feedback.</h2>
        <ul className="check-list" style={{ color: 'var(--hero-text)' }}>
          <li><Icon name="ok" size={18} />Your own VS Code environment, saved automatically</li>
          <li><Icon name="ok" size={18} />Labs validated against your actual code and data</li>
          <li><Icon name="ok" size={18} />A readiness score for the certification</li>
        </ul>
      </div>
      <span style={{ color: 'var(--hero-muted)', fontSize: 13 }}>Access is reviewed by our team — you will receive an email once your request is approved.</span>
    </div>
  );
}

/** Where to go after signing in, depending on the account status and role. */
export function homeFor(u: User, next?: string | null) {
  if (u.status !== 'active') return '/account-status';
  if (next) return next;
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
    <div className="auth-wrap">
      <AuthSide />
      <div className="auth-form">
        <form onSubmit={submit} className="stack-lg" noValidate>
          <div className="stack" style={{ gap: 6 }}><Eyebrow tone="primary">Welcome back</Eyebrow><h1 className="title-lg">Sign in to continue learning.</h1></div>
          {error && <div className="alert error" role="alert">{error}</div>}
          <div className="field"><label htmlFor="email">Email</label><input id="email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <div className="field"><label htmlFor="password">Password</label><input id="password" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
          <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="muted" style={{ fontSize: 14 }}>No account yet? <Link to="/register">Request access</Link></p>
        </form>
      </div>
    </div>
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
    <div className="auth-wrap">
      <AuthSide />
      <div className="auth-form">
        <form onSubmit={submit} className="stack" noValidate style={{ maxWidth: 440, gap: 14 }}>
          <div className="stack" style={{ gap: 6, marginBottom: 6 }}><Eyebrow tone="primary">Request access</Eyebrow><h1 className="title-lg">Your learning journey starts here.</h1>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>Each request is reviewed by our team. You will receive an email as soon as your access is approved.</p></div>
          {error && <div className="alert error" role="alert">{error}</div>}
          <div className="field"><label htmlFor="name">Full name *</label><input id="name" className="input" autoComplete="name" value={form.name} onChange={set('name')} /></div>
          <div className="field"><label htmlFor="email">Email *</label><input id="email" className="input" type="email" autoComplete="email" value={form.email} onChange={set('email')} /></div>
          <div className="field"><label htmlFor="password">Password *</label><input id="password" className="input" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} /><span className="hint">At least 8 characters.</span></div>
          <div className="grid g-2" style={{ gap: 12 }}>
            <div className="field"><label htmlFor="company">Company or school</label><input id="company" className="input" autoComplete="organization" value={form.company} onChange={set('company')} /></div>
            <div className="field"><label htmlFor="job">Job title</label><input id="job" className="input" autoComplete="organization-title" value={form.job_title} onChange={set('job_title')} /></div>
          </div>
          <div className="field"><label htmlFor="motivation">Why do you want to join? <span className="subtle">(optional)</span></label><textarea id="motivation" className="textarea" style={{ minHeight: 72 }} maxLength={2000} value={form.motivation} onChange={set('motivation')} /></div>
          <div className="field"><label htmlFor="locale">Language of our emails</label>
            <select id="locale" className="select" value={form.locale} onChange={set('locale')}><option value="fr">Français</option><option value="en">English</option></select></div>
          <label className="row" style={{ alignItems: 'flex-start', gap: 10, fontSize: 13.5, cursor: 'pointer' }}>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 3 }} />
            <span>I agree that LearnDBT Labs processes my data to manage my access and follow my training, as described in the <Link to="/privacy" target="_blank">privacy notice</Link>. *</span>
          </label>
          <button className="btn btn-primary btn-lg btn-block" disabled={busy || !consent}>{busy ? 'Sending…' : 'Request access'}</button>
          <p className="muted" style={{ fontSize: 14, margin: 0 }}>Already have an account? <Link to="/login">Sign in</Link></p>
        </form>
      </div>
    </div>
  );
}
