import { useEffect, useRef } from 'react';
import { put } from '../lib/api';
import { useAuth } from '../lib/auth';
import { getLocale, setLocale, takePendingPick, type Locale } from './index';
import { Icon } from '../components/ui';

/** The FR | EN switch of the top bar. The choice is kept in the browser and, when signed in, on the account. */
export function LangSwitch() {
  const { user } = useAuth();
  const lc = getLocale();
  const pick = async (l: Locale) => {
    if (l === lc) return;
    if (user) await put('/me/locale', { locale: l }).catch(() => undefined);   // saved before the page reloads
    setLocale(l, { pickedLoggedOut: !user });
  };
  return (
    <div className="lang-switch" role="group" aria-label={lc === 'fr' ? 'Langue' : 'Language'}>
      <Icon name="lang" size={15} />
      {(['fr', 'en'] as const).map((l) => (
        <button key={l} type="button" className={l === lc ? 'on' : ''} aria-pressed={l === lc} lang={l} onClick={() => pick(l)}>{l.toUpperCase()}</button>
      ))}
    </div>
  );
}

/** Keeps the account and the browser in step: a choice made before signing in is saved; otherwise the account wins. */
export function useSyncAccountLocale() {
  const { user } = useAuth();
  const done = useRef<number | null>(null);
  useEffect(() => {
    if (!user || done.current === user.id) return;
    done.current = user.id;
    if (takePendingPick()) { if (user.locale !== getLocale()) put('/me/locale', { locale: getLocale() }).catch(() => undefined); }
    else if ((user.locale === 'fr' || user.locale === 'en') && user.locale !== getLocale()) setLocale(user.locale);   // another browser: the account wins
  }, [user]);
}
