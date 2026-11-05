import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, post } from './api';

export type AccountStatus = 'pending' | 'active' | 'rejected' | 'suspended';
export interface User {
  id: number; email: string; name: string; role: 'learner' | 'trainer' | 'admin'; settings: Record<string, any>; has_session: boolean;
  status: AccountStatus; status_reason: string | null; locale: 'en' | 'fr'; company: string | null; job_title: string | null; created_at: string;
}
export interface RegisterInput { name: string; email: string; password: string; company?: string; job_title?: string; motivation?: string; locale?: string; consent: boolean }

interface AuthCtx {
  user: User | null; ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>(null as any);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const refresh = useCallback(async () => {
    try { setUser((await api<{ user: User }>('/auth/me')).user); } catch { setUser(null); }
  }, []);
  useEffect(() => { refresh().finally(() => setReady(true)); }, [refresh]);
  const login = async (email: string, password: string) => { const r = await post<{ user: User }>('/auth/login', { email, password }); setUser(r.user); return r.user; };
  const register = async (input: RegisterInput) => { const r = await post<{ user: User }>('/auth/register', input); setUser(r.user); return r.user; };
  const logout = async () => { await post('/auth/logout'); setUser(null); };
  return <Ctx.Provider value={{ user, ready, login, register, logout, refresh }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

// Lightweight toast bus
type Listener = (msg: string) => void;
const listeners = new Set<Listener>();
export const toast = (msg: string) => listeners.forEach((l) => l(msg));
export function Toasts() {
  const [items, setItems] = useState<{ id: number; msg: string }[]>([]);
  useEffect(() => {
    const l: Listener = (msg) => {
      const id = Date.now() + Math.random();
      setItems((x) => [...x, { id, msg }]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4200);
    };
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return <div className="toast-stack" role="status" aria-live="polite">{items.map((i) => <div key={i.id} className="toast">{i.msg}</div>)}</div>;
}
