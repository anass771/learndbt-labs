import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

const here = path.dirname(fileURLToPath(import.meta.url));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = any;

export class Db {
  readonly raw: DatabaseSync;
  constructor(file: string) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    this.raw = new DatabaseSync(file);
    this.raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    this.raw.exec(fs.readFileSync(path.join(here, 'schema.sql'), 'utf8'));
    this.migrate();
  }

  /** Additive, idempotent migrations for databases created by earlier versions. */
  private migrate() {
    const cols = new Set((this.raw.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((c) => c.name));
    const add = (name: string, ddl: string) => { if (!cols.has(name)) this.raw.exec(`ALTER TABLE users ADD COLUMN ${name} ${ddl}`); };
    // Existing accounts stay active; new registrations are created as 'pending' explicitly.
    add('status', "TEXT NOT NULL DEFAULT 'active'");          // pending | active | rejected | suspended
    add('status_reason', 'TEXT');
    add('status_changed_at', 'TEXT');
    add('status_changed_by', 'INTEGER');
    add('company', 'TEXT');
    add('job_title', 'TEXT');
    add('motivation', 'TEXT');
    add('locale', "TEXT NOT NULL DEFAULT 'en'");              // en | fr — language of emails
    add('consent_at', 'TEXT');
    add('cohort_id', 'INTEGER REFERENCES cohorts(id) ON DELETE SET NULL');
    this.raw.exec('CREATE INDEX IF NOT EXISTS idx_users_status ON users(status)');
    const addTo = (table: string, name: string, ddl: string) => {
      const c = new Set((this.raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((x) => x.name));
      if (!c.has(name)) this.raw.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${ddl}`);
    };
    addTo('questions', 'extra', "TEXT NOT NULL DEFAULT '{}'");
    addTo('mock_exams', 'question_ids', 'TEXT');
    addTo('lessons', 'checkpoints', "TEXT NOT NULL DEFAULT '[]'");
    addTo('page_views', 'country', 'TEXT');   // ISO code, from the visitor's IP (local database, nothing sent outside)
    addTo('page_views', 'screen', 'TEXT');    // e.g. 1920x1080
  }
  all<T = Row>(sql: string, ...params: SQLInputValue[]): T[] {
    return this.raw.prepare(sql).all(...params) as T[];
  }
  get<T = Row>(sql: string, ...params: SQLInputValue[]): T | undefined {
    return this.raw.prepare(sql).get(...params) as T | undefined;
  }
  run(sql: string, ...params: SQLInputValue[]) {
    return this.raw.prepare(sql).run(...params);
  }
  tx<T>(fn: () => T): T {
    this.raw.exec('BEGIN');
    try {
      const out = fn();
      this.raw.exec('COMMIT');
      return out;
    } catch (e) {
      this.raw.exec('ROLLBACK');
      throw e;
    }
  }
}

export const json = {
  parse<T = any>(v: unknown, fallback: T): T {
    if (typeof v !== 'string' || v === '') return fallback;
    try { return JSON.parse(v) as T; } catch { return fallback; }
  },
  str(v: unknown) { return JSON.stringify(v ?? null); },
};
