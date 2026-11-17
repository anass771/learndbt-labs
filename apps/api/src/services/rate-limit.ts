/**
 * Small in-memory sliding-window limiter (one process): sign-in failures and sign-up requests.
 * The answer to a visitor is the same whether the limit is reached or not for password reset (see password-reset.ts);
 * here the visitor is told to wait (HTTP 429).
 */
const hits = new Map<string, number[]>();

/** Counts one event for `key`; returns false when more than `limit` events happened in the last `windowMs`. */
export function allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return recent.length <= limit;
}

/** Number of events for `key` in the window, without counting a new one. */
export function count(key: string, windowMs: number, now = Date.now()): number {
  return (hits.get(key) ?? []).filter((t) => now - t < windowMs).length;
}

export const clearKey = (key: string) => { hits.delete(key); };
export const resetRateLimits = () => hits.clear();
