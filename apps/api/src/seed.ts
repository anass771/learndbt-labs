/**
 * Seeds the database: imports the curriculum from content/ and creates demo accounts.
 *   npm run seed                 → import content if the catalog is empty, create demo users
 *   npm run seed -- --content    → force re-import of the catalog (user data is preserved)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { Db } from './db.js';
import { importContent, loadContent } from './content.js';
import { hashPassword } from './auth.js';
import { syncBadges } from './services/achievements.js';

/** Fingerprint of the content folder (YAML + reference data): changes whenever the course is regenerated. */
export function contentHash(dir = config.contentDir) {
  const h = crypto.createHash('sha1');
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'templates') walk(p); } else if (/\.(ya?ml|json)$/.test(e.name)) h.update(e.name).update(fs.readFileSync(p));
    }
  };
  walk(dir);
  return h.digest('hex');
}

export function ensureSeeded(db: Db, { forceContent = false, demo = config.seedDemo } = {}) {
  db.raw.exec('CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const empty = Number(db.get('SELECT count(*) n FROM modules')!.n) === 0;
  // The course is generated from the book: when the content folder changes (new chapters, labs, fixes), it is
  // re-imported at startup. Learner history is kept. Set CONTENT_AUTO_IMPORT=false to keep admin edits instead
  // (then re-import by hand with `npm run seed -- --content`).
  const hash = contentHash();
  const stored = db.get<{ value: string }>("SELECT value FROM app_meta WHERE key = 'content_hash'")?.value;
  const changed = process.env.CONTENT_AUTO_IMPORT !== 'false' && stored !== hash;
  const imported = empty || forceContent || changed;
  if (imported) {
    importContent(db, loadContent(config.contentDir));
    db.run("INSERT INTO app_meta (key, value) VALUES ('content_hash', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", hash);
  }
  syncBadges(db); // badge catalogue is defined in code (services/achievements.ts)
  if (demo) {
    const users = [
      { email: 'admin@learndbt.dev', name: 'Admin', password: 'admin1234', role: 'admin' },
      { email: 'demo@learndbt.dev', name: 'Anass', password: 'demo1234', role: 'learner' },
    ];
    for (const u of users) {
      if (!db.get('SELECT id FROM users WHERE email = ?', u.email)) {
        db.run('INSERT INTO users (email, name, password_hash, role) VALUES (?,?,?,?)', u.email, u.name, hashPassword(u.password), u.role);
      }
    }
  }
  return { imported };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = new Db(config.dbPath);
  const res = ensureSeeded(db, { forceContent: process.argv.includes('--content') });
  const n = (t: string) => db.get(`SELECT count(*) n FROM ${t}`)!.n;
  console.log(`${res.imported ? 'Content imported' : 'Content already present'} — modules: ${n('modules')}, lessons: ${n('lessons')}, labs: ${n('labs')}, questions: ${n('questions')}, users: ${n('users')}`);
}
