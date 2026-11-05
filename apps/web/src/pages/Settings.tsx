import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { patch, put } from '../lib/api';
import { SelfService } from './public/Privacy';
import { toast, useAuth } from '../lib/auth';
import { useTheme } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { Eyebrow, PageHead } from '../components/ui';

export default function Settings() {
  useCrumbs([{ label: 'Settings' }]);
  const { user, refresh } = useAuth();
  const { theme, setTheme } = useTheme();
  const nav = useNavigate();
  const [name, setName] = useState(user?.name ?? '');
  const [pw, setPw] = useState({ current: '', next: '' });
  const [err, setErr] = useState('');
  const saveProfile = async () => { try { await patch('/me', { name }); await refresh(); toast('Profile updated'); } catch (e: any) { setErr(e.message); } };
  const savePw = async () => { setErr(''); try { await patch('/me', { current_password: pw.current, new_password: pw.next }); setPw({ current: '', next: '' }); toast('Password changed'); } catch (e: any) { setErr(e.message); } };
  return (
    <div className="page narrow">
      <PageHead eyebrow="Settings" title="Your account & preferences." />
      {err && <div className="alert error" style={{ marginBottom: 16 }} role="alert">{err}</div>}
      <div className="stack-lg">
        <section className="card stack">
          <Eyebrow>Profile</Eyebrow>
          <div className="field"><label htmlFor="name">Display name</label><input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><button className="btn btn-primary" onClick={saveProfile}>Save</button></div>
        </section>
        <section className="card stack">
          <Eyebrow>Appearance</Eyebrow>
          <div className="row" role="radiogroup" aria-label="Theme">
            {(['system', 'light', 'dark'] as const).map((t) => <button key={t} role="radio" aria-checked={theme === t} className={`chip ${theme === t ? 'on' : ''}`} onClick={() => setTheme(t)}>{t === 'system' ? 'System' : t === 'light' ? 'Light' : 'Dark'}</button>)}
          </div>
          <p className="hint" style={{ margin: 0 }}>The lab workspace always uses the dark developer theme.</p>
        </section>
        <section className="card stack">
          <Eyebrow>Training plan</Eyebrow>
          <p className="muted" style={{ margin: 0 }}>Switch plan or update your starting point. Your progress, labs and results are kept.</p>
          <div><button className="btn btn-secondary" onClick={() => nav('/onboarding')}>Change my plan</button></div>
        </section>
        <section className="card stack">
          <Eyebrow>Language of our emails</Eyebrow>
          <div className="row" role="radiogroup" aria-label="Email language">
            {(['fr', 'en'] as const).map((l) => <button key={l} role="radio" aria-checked={user?.locale === l} className={`chip ${user?.locale === l ? 'on' : ''}`} onClick={async () => { await put('/me/locale', { locale: l }); await refresh(); toast('Language saved'); }}>{l === 'fr' ? 'Français' : 'English'}</button>)}
          </div>
        </section>
        <section className="card stack">
          <Eyebrow>Password</Eyebrow>
          <div className="grid g-2">
            <div className="field"><label htmlFor="cur">Current password</label><input id="cur" type="password" className="input" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
            <div className="field"><label htmlFor="new">New password</label><input id="new" type="password" className="input" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></div>
          </div>
          <div><button className="btn btn-secondary" disabled={!pw.current || pw.next.length < 8} onClick={savePw}>Change password</button></div>
        </section>
        <div id="my-data"><SelfService /></div>
      </div>
    </div>
  );
}
