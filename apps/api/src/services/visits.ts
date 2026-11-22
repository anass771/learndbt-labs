import fs from 'node:fs';
import { createRequire } from 'node:module';
import { Reader } from 'mmdb-lib';
import type { Db } from '../db.js';

/** Country of an IP address, read from a local database (DB-IP Lite, CC BY 4.0, geolocated ranges): nothing leaves the server. */
let reader: Reader<any> | null | undefined;
export function countryOf(ip: string | undefined) {
  if (!ip) return null;
  if (reader === undefined) {
    try { reader = new Reader(fs.readFileSync(createRequire(import.meta.url).resolve('@ip-location-db/dbip-country-mmdb/dbip-country.mmdb'))); }
    catch { reader = null; }
  }
  try { return reader?.get(ip.replace(/^::ffff:/, ''))?.country_code ?? null; } catch { return null; }
}

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|curl|wget|python-requests|httpclient|monitor|uptime/i;

/** Device, browser and OS from the User-Agent (coarse on purpose: enough for statistics). */
export function parseAgent(ua: string) {
  const device = /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|iphone|android/i.test(ua) ? 'mobile' : 'desktop';
  const browser = /edg\//i.test(ua) ? 'Edge' : /opr\/|opera/i.test(ua) ? 'Opera' : /firefox\//i.test(ua) ? 'Firefox'
    : /chrome\/|crios\//i.test(ua) ? 'Chrome' : /safari\//i.test(ua) ? 'Safari' : 'Other';
  const os = /windows/i.test(ua) ? 'Windows' : /iphone|ipad|ios/i.test(ua) ? 'iOS' : /mac os x|macintosh/i.test(ua) ? 'macOS'
    : /android/i.test(ua) ? 'Android' : /cros/i.test(ua) ? 'ChromeOS' : /linux/i.test(ua) ? 'Linux' : 'Other';
  return { device, browser, os };
}

export const isBot = (ua: string) => !ua || BOT.test(ua);

/** The IP address without its last part: IPv4 a.b.c.0, IPv6 the first three groups. */
export function truncateIp(ip: string | undefined) {
  if (!ip) return null;
  const v4 = ip.replace(/^::ffff:/, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) return v4.replace(/\.\d+$/, '.0');
  const parts = ip.split(':');
  return parts.length > 3 ? `${parts.slice(0, 3).join(':')}::` : ip;
}

/** Only the host of an external referrer (no path or query: they can carry personal data). */
export function referrerHost(ref: unknown, ownHost: string | undefined) {
  if (typeof ref !== 'string' || !ref) return null;
  try {
    const host = new URL(ref).hostname.replace(/^www\./, '');
    const own = (ownHost ?? '').split(':')[0].replace(/^www\./, '');
    if (!host || host === own || own.endsWith(`.${host}`) || host.endsWith(`.${own}`)) return null;
    return host.slice(0, 120);
  } catch { return null; }
}

let inserts = 0;
export function recordView(db: Db, v: { visitor: string; userId: number | null; path: string; referrer: string | null; ip: string | null; ua: string; lang: string | null; country?: string | null; screen?: string | null }) {
  // The same browser reloading the same page within 10 seconds counts once.
  const dup = db.get("SELECT 1 FROM page_views WHERE visitor_id = ? AND path = ? AND created_at > datetime('now', '-10 seconds')", v.visitor, v.path);
  if (dup) return false;
  const { device, browser, os } = parseAgent(v.ua);
  db.run('INSERT INTO page_views (visitor_id, user_id, path, referrer, ip, device, browser, os, lang, country, screen) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    v.visitor, v.userId, v.path, v.referrer, v.ip, device, browser, os, v.lang, v.country ?? null, v.screen ?? null);
  // A visitor who signs in later: their earlier anonymous pages are theirs too.
  if (v.userId) db.run('UPDATE page_views SET user_id = ? WHERE visitor_id = ? AND user_id IS NULL', v.userId, v.visitor);
  if (++inserts % 500 === 1) db.run("DELETE FROM page_views WHERE created_at < datetime('now', '-180 days')");
  return true;
}

/** A private or local address (the proxy, the server itself): no country, and a sign the real address was not passed on. */
export const isPrivateIp = (ip: string | null | undefined) =>
  !!ip && /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|f[cd][0-9a-f]{2}:|fe80:)/i.test(ip.replace(/^::ffff:/, ''));

/** Recomputes the country of the visits already recorded when the country database changes (once). */
export function refreshCountries(db: Db, version: string) {
  db.raw.exec('CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  if (db.get<{ value: string }>("SELECT value FROM app_meta WHERE key = 'geo_db'")?.value === version) return;
  for (const { ip } of db.all<{ ip: string }>('SELECT DISTINCT ip FROM page_views WHERE ip IS NOT NULL')) {
    db.run('UPDATE page_views SET country = ? WHERE ip = ?', countryOf(ip.replace(/::$/, '::1')), ip);
  }
  db.run("INSERT INTO app_meta (key, value) VALUES ('geo_db', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", version);
}
