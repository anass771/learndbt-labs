/**
 * Seeds the database: imports the curriculum from content/ and creates demo accounts.
 *   npm run seed                 → import content if the catalog is empty, create demo users
 *   npm run seed -- --content    → force re-import of the catalog (user data is preserved)
 */
import { config } from './config.js';
import { Db } from './db.js';
import { importContent, loadContent } from './content.js';
import { hashPassword } from './auth.js';
import { syncBadges } from './services/achievements.js';

export function ensureSeeded(db: Db, { forceContent = false, demo = config.seedDemo } = {}) {
  const empty = Number(db.get('SELECT count(*) n FROM modules')!.n) === 0;
  if (empty || forceContent) importContent(db, loadContent(config.contentDir));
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
  return { imported: empty || forceContent };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = new Db(config.dbPath);
  const res = ensureSeeded(db, { forceContent: process.argv.includes('--content') });
  const n = (t: string) => db.get(`SELECT count(*) n FROM ${t}`)!.n;
  console.log(`${res.imported ? 'Content imported' : 'Content already present'} — modules: ${n('modules')}, lessons: ${n('lessons')}, labs: ${n('labs')}, questions: ${n('questions')}, users: ${n('users')}`);
}
