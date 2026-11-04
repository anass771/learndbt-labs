import { useCallback, useEffect, useRef, useState } from 'react';
import { api, post } from './api';

/** Fetches an API resource; `reload()` refetches. */
export function useApi<T = any>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    setLoading(true);
    api<T>(path).then((d) => { if (alive) { setData(d); setError(null); } }).catch((e) => alive && setError(e)).finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [path, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}

/** Reports learning time while the page is visible (one heartbeat per minute). */
export function useHeartbeat(ref: string) {
  const last = useRef(Date.now());
  useEffect(() => {
    last.current = Date.now();
    const flush = () => {
      const seconds = Math.round((Date.now() - last.current) / 1000);
      last.current = Date.now();
      if (seconds >= 5 && document.visibilityState === 'visible') post('/me/heartbeat', { ref, seconds: Math.min(seconds, 120) }).catch(() => {});
    };
    const t = setInterval(flush, 60_000);
    const vis = () => { if (document.visibilityState === 'visible') last.current = Date.now(); else flush(); };
    document.addEventListener('visibilitychange', vis);
    return () => { flush(); clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [ref]);
}

export function useTheme() {
  const [theme, setThemeState] = useState<'light' | 'dark' | 'system'>(() => {
    try { return (localStorage.getItem('ldl-theme') as any) ?? 'system'; } catch { return 'system'; }
  });
  const setTheme = (t: 'light' | 'dark' | 'system') => {
    setThemeState(t);
    try { if (t === 'system') localStorage.removeItem('ldl-theme'); else localStorage.setItem('ldl-theme', t); } catch { /* storage unavailable */ }
    if (t === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  };
  return { theme, setTheme };
}
