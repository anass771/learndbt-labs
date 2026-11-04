import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { BrandMark, Eyebrow } from '../../components/ui';

function AuthSide() {
  return (
    <div className="auth-side">
      <Link to="/" className="row" style={{ color: '#fff', fontWeight: 700, textDecoration: 'none' }}><BrandMark /> LearnDBT Labs</Link>
      <div className="stack-lg">
        <span className="eyebrow" style={{ color: 'rgba(255,255,255,.65)' }}>Your learning journey</span>
        <h2>Learn dbt by doing — in a real workspace, with real feedback.</h2>
        <ul className="check-list" style={{ color: 'rgba(255,255,255,.85)' }}>
          <li><span>✓</span>A personal dbt project, saved automatically</li>
          <li><span>✓</span>Labs validated against your actual code and data</li>
          <li><span>✓</span>A readiness score for the certification</li>
        </ul>
      </div>
      <span style={{ color: 'rgba(255,255,255,.5)', fontSize: 13 }}>Demo accounts: demo@learndbt.dev / demo1234 · admin@learndbt.dev / admin1234</span>
    </div>
  );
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
    try {
      const u = await login(email, password);
      nav(params.get('next') ?? (u.role === 'admin' && !u.has_session ? '/admin' : u.has_session ? '/app' : '/onboarding'));
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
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
          <p className="muted" style={{ fontSize: 14 }}>New here? <Link to="/register">Create an account</Link></p>
        </form>
      </div>
    </div>
  );
}

export function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await register(form.name, form.email, form.password); nav('/onboarding'); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  const set = (k: keyof typeof form) => (e: any) => setForm({ ...form, [k]: e.target.value });
  return (
    <div className="auth-wrap">
      <AuthSide />
      <div className="auth-form">
        <form onSubmit={submit} className="stack-lg" noValidate>
          <div className="stack" style={{ gap: 6 }}><Eyebrow tone="primary">Create your account</Eyebrow><h1 className="title-lg">Your learning journey starts here.</h1></div>
          {error && <div className="alert error" role="alert">{error}</div>}
          <div className="field"><label htmlFor="name">Full name</label><input id="name" className="input" autoComplete="name" value={form.name} onChange={set('name')} /></div>
          <div className="field"><label htmlFor="email">Email</label><input id="email" className="input" type="email" autoComplete="email" value={form.email} onChange={set('email')} /></div>
          <div className="field"><label htmlFor="password">Password</label><input id="password" className="input" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} /><span className="hint">At least 8 characters.</span></div>
          <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
          <p className="muted" style={{ fontSize: 14 }}>Already registered? <Link to="/login">Sign in</Link></p>
        </form>
      </div>
    </div>
  );
}
