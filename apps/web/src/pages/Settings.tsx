import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { patch, put } from '../lib/api';
import { LangSwitch } from '../i18n/LangSwitch';
import { SelfService } from './public/Privacy';
import { toast, useAuth } from '../lib/auth';
import { useTheme } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { Eyebrow, PageHead } from '../components/ui';

import { t, t as _t } from '../i18n';
export default function Settings() {
  useCrumbs([{ label: t('Settings') }]);
  const { user, refresh } = useAuth();
  const { theme, setTheme } = useTheme();
  const nav = useNavigate();
  const [name, setName] = useState(user?.name ?? '');
  const [pw, setPw] = useState({ current: '', next: '' });
  const [err, setErr] = useState('');
  const saveProfile = async () => { try { await patch('/me', { name }); await refresh(); toast(t('Profile updated')); } catch (e: any) { setErr(e.message); } };
  const savePw = async () => { setErr(''); try { await patch('/me', { current_password: pw.current, new_password: pw.next }); setPw({ current: '', next: '' }); toast(t('Password changed')); } catch (e: any) { setErr(e.message); } };
  return (
    <div className="page narrow">
      <PageHead eyebrow={t('Settings')} title={t('Your account & preferences.')} />
      {err && <div className="alert error" style={{ marginBottom: 16 }} role="alert">{err}</div>}
      <div className="stack-lg">
        <section className="card stack">
          <Eyebrow>{t('Profile')}</Eyebrow>
          <div className="field"><label htmlFor="name">{t('Display name')}</label><input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><button className="btn btn-primary" onClick={saveProfile}>{t('Save')}</button></div>
        </section>
        <section className="card stack">
          <Eyebrow>{t('Appearance')}</Eyebrow>
          <div className="row" role="radiogroup" aria-label={t('Theme')}>
            {(['system', 'light', 'dark'] as const).map((t) => <button key={t} role="radio" aria-checked={theme === t} className={`chip ${theme === t ? 'on' : ''}`} onClick={() => setTheme(t)}>{t === 'system' ? _t('System') : t === 'light' ? _t('Light') : _t('Dark')}</button>)}
          </div>
          <p className="hint" style={{ margin: 0 }}>{t('The lab workspace always uses the dark developer theme.')}</p>
        </section>
        <section className="card stack">
          <Eyebrow>{t('Training plan')}</Eyebrow>
          <p className="muted" style={{ margin: 0 }}>{t('Switch plan, add or remove the SQL Bootcamp, or update your starting point. Your progress, labs and results are kept.')}</p>
          <div><button className="btn btn-secondary" onClick={() => nav('/onboarding')}>{t('Change my plan')}</button></div>
        </section>
        <section className="card stack">
          <Eyebrow>{t('Language')}</Eyebrow>
          <p className="muted" style={{ margin: 0 }}>{t('The whole site, the definitions and our emails follow this language. Technical terms (dbt, model, source, CI/CD…) stay in English.')}</p>
          <div><LangSwitch /></div>
        </section>
        <section className="card stack">
          <Eyebrow>{t('Password')}</Eyebrow>
          <div className="grid g-2">
            <div className="field"><label htmlFor="cur">{t('Current password')}</label><input id="cur" type="password" className="input" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
            <div className="field"><label htmlFor="new">{t('New password')}</label><input id="new" type="password" className="input" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></div>
          </div>
          <div><button className="btn btn-secondary" disabled={!pw.current || pw.next.length < 8} onClick={savePw}>{t('Change password')}</button></div>
        </section>
        <div id="my-data"><SelfService /></div>
      </div>
    </div>
  );
}
