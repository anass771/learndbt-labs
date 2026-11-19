-- LearnDBT Labs — relational schema (SQLite dialect, portable to PostgreSQL).
-- Content tables use stable text ids (from content/*.yaml) so that certification
-- objectives, skills and modules can be re-mapped without breaking user history.

PRAGMA foreign_keys = ON;

-- ───────────────────────────── Catalog: skills & certification ─────────────────────────────
CREATE TABLE IF NOT EXISTS skills (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  category    TEXT NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS cert_domains (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL,
  name          TEXT NOT NULL,
  weight        INTEGER NOT NULL DEFAULT 0,      -- % of the exam
  guide_version TEXT NOT NULL,
  ord           INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cert_objectives (
  id        TEXT PRIMARY KEY,
  domain_id TEXT NOT NULL REFERENCES cert_domains(id) ON DELETE CASCADE,
  text      TEXT NOT NULL,
  ord       INTEGER NOT NULL DEFAULT 0
);

-- ───────────────────────────── Catalog: curriculum ─────────────────────────────
CREATE TABLE IF NOT EXISTS modules (
  id         TEXT PRIMARY KEY,
  phase      INTEGER NOT NULL,
  ord        INTEGER NOT NULL,
  title      TEXT NOT NULL,
  summary    TEXT NOT NULL,
  level      TEXT NOT NULL,
  minutes    INTEGER NOT NULL,
  is_capstone INTEGER NOT NULL DEFAULT 0,
  data       TEXT NOT NULL DEFAULT '{}',          -- JSON: intro{objectives,prerequisites}, pdf_chapters
  status     TEXT NOT NULL DEFAULT 'published',   -- published | draft
  version    INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS module_skills (
  module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  skill_id  TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  PRIMARY KEY (module_id, skill_id)
);

CREATE TABLE IF NOT EXISTS module_objectives (
  module_id    TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  objective_id TEXT NOT NULL REFERENCES cert_objectives(id) ON DELETE CASCADE,
  PRIMARY KEY (module_id, objective_id)
);

CREATE TABLE IF NOT EXISTS lessons (
  id         TEXT PRIMARY KEY,
  module_id  TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  ord        INTEGER NOT NULL,
  kind       TEXT NOT NULL DEFAULT 'course',      -- course | demo
  title      TEXT NOT NULL,
  minutes    INTEGER NOT NULL DEFAULT 10,
  body_md    TEXT NOT NULL,
  checkpoints TEXT NOT NULL DEFAULT '[]',          -- JSON: ids of the chapter-quiz questions that test this section
  version    INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS labs (
  id          TEXT PRIMARY KEY,
  module_id   TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  ord         INTEGER NOT NULL DEFAULT 1,
  title       TEXT NOT NULL,
  difficulty  TEXT NOT NULL,                      -- beginner | intermediate | advanced
  minutes     INTEGER NOT NULL,
  is_capstone INTEGER NOT NULL DEFAULT 0,
  data        TEXT NOT NULL,                      -- JSON: context, objective, setup, steps[{id,title,instructions,checks[],hints[]}]
  version     INTEGER NOT NULL DEFAULT 1,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lab_skills (
  lab_id   TEXT NOT NULL REFERENCES labs(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  PRIMARY KEY (lab_id, skill_id)
);

CREATE TABLE IF NOT EXISTS quizzes (
  id         TEXT PRIMARY KEY,
  module_id  TEXT REFERENCES modules(id) ON DELETE CASCADE,   -- null for the certification bank
  title      TEXT NOT NULL,
  pass_score INTEGER NOT NULL DEFAULT 70,
  kind       TEXT NOT NULL DEFAULT 'module',     -- module | bank
  version    INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS questions (
  id          TEXT PRIMARY KEY,
  quiz_id     TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  ord         INTEGER NOT NULL DEFAULT 0,
  type        TEXT NOT NULL,                      -- single | multiple | true_false | scenario | code | domc | hotspot | ordering | matching | fill
  prompt      TEXT NOT NULL,
  code        TEXT,
  options     TEXT NOT NULL,                      -- JSON array of strings
  answer      TEXT NOT NULL,                      -- JSON array: option indexes, or positional values (domc 1/0, ordering, matching)
  explanation TEXT NOT NULL DEFAULT '',
  extra       TEXT NOT NULL DEFAULT '{}',         -- JSON: matching {right: [...]}, fill {blanks: [[accepted…], …]}
  version     INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS question_skills (
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  skill_id    TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  PRIMARY KEY (question_id, skill_id)
);

CREATE TABLE IF NOT EXISTS question_objectives (
  question_id  TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  objective_id TEXT NOT NULL REFERENCES cert_objectives(id) ON DELETE CASCADE,
  PRIMARY KEY (question_id, objective_id)
);

CREATE TABLE IF NOT EXISTS mock_exams (
  id                 TEXT PRIMARY KEY,
  title              TEXT NOT NULL,
  description        TEXT NOT NULL DEFAULT '',
  num_questions      INTEGER NOT NULL,
  time_limit_minutes INTEGER NOT NULL,
  pass_score         INTEGER NOT NULL DEFAULT 65,
  seed               INTEGER NOT NULL DEFAULT 1,
  question_ids       TEXT                         -- JSON array: fixed question list (book mock exams); null = drawn from the bank
);

CREATE TABLE IF NOT EXISTS training_plans (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  tagline       TEXT NOT NULL,
  description   TEXT NOT NULL,
  pace          TEXT NOT NULL,
  weekly_hours  INTEGER NOT NULL,
  certification INTEGER NOT NULL DEFAULT 0,
  is_custom     INTEGER NOT NULL DEFAULT 0,
  ord           INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS plan_modules (
  plan_id   TEXT NOT NULL REFERENCES training_plans(id) ON DELETE CASCADE,
  module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  ord       INTEGER NOT NULL,
  PRIMARY KEY (plan_id, module_id)
);

CREATE TABLE IF NOT EXISTS achievements (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL,
  rule        TEXT NOT NULL                       -- JSON rule evaluated by services/achievements.ts
);

-- Content versioning: every admin update stores the previous snapshot.
CREATE TABLE IF NOT EXISTS content_versions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  entity     TEXT NOT NULL,
  entity_id  TEXT NOT NULL,
  version    INTEGER NOT NULL,
  snapshot   TEXT NOT NULL,
  author_id  INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_content_versions ON content_versions(entity, entity_id, version);

-- ───────────────────────────── Users & sessions ─────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'learner',  -- learner | admin
  settings      TEXT NOT NULL DEFAULT '{}',       -- JSON: theme, editor font size…
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at  TEXT
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

-- Password reset links: only the hash of the token is stored; a link works once and expires.
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash   TEXT PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at   TEXT NOT NULL,
  used_at      TEXT,
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL  -- set when an administrator asked for the link
);
CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id, created_at);

-- A learning session = one user enrolled in one training plan.
CREATE TABLE IF NOT EXISTS learning_sessions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id        TEXT NOT NULL REFERENCES training_plans(id),
  status         TEXT NOT NULL DEFAULT 'active',  -- active | archived
  module_ids     TEXT NOT NULL,                   -- JSON array: resolved module list for this session
  starting_point TEXT NOT NULL DEFAULT '{}',      -- JSON: level, known_skills, goal
  weekly_hours   INTEGER,
  target_date    TEXT,
  started_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_user ON learning_sessions(user_id, status);

-- Generic progress (lessons, modules, labs). One row per user and item.
CREATE TABLE IF NOT EXISTS user_progress (
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_type    TEXT NOT NULL,                     -- lesson | lab
  item_id      TEXT NOT NULL,
  status       TEXT NOT NULL,                     -- in_progress | completed
  started_at   TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  PRIMARY KEY (user_id, item_type, item_id)
);

-- ───────────────────────────── Labs & workspaces ─────────────────────────────
CREATE TABLE IF NOT EXISTS workspaces (
  id             TEXT PRIMARY KEY,                -- opaque id used by the workspace service
  user_id        INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  driver         TEXT NOT NULL,                   -- docker | local
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  last_active_at TEXT
);
-- Workspace files & versions live in the workspace service (filesystem volume +
-- shadow Git history), not in this database. See docs/03-modele-de-donnees.md.

CREATE TABLE IF NOT EXISTS lab_sessions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lab_id         TEXT NOT NULL REFERENCES labs(id) ON DELETE CASCADE,
  status         TEXT NOT NULL DEFAULT 'in_progress', -- in_progress | completed
  lab_version    INTEGER NOT NULL DEFAULT 1,
  step_state     TEXT NOT NULL DEFAULT '{}',     -- JSON {stepId: {status, checks[], validated_at}}
  hints_revealed TEXT NOT NULL DEFAULT '{}',     -- JSON {stepId: level}
  attempts       INTEGER NOT NULL DEFAULT 0,
  started_at     TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at   TEXT,
  UNIQUE (user_id, lab_id)
);

-- ───────────────────────────── Quizzes, mocks & errors ─────────────────────────────
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quiz_id      TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  module_id    TEXT,
  total        INTEGER NOT NULL,
  correct      INTEGER NOT NULL,
  score_pct    INTEGER NOT NULL,
  passed       INTEGER NOT NULL,
  duration_s   INTEGER NOT NULL DEFAULT 0,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user ON quiz_attempts(user_id, quiz_id);

-- Quiz results: one row per answered question (shared by quizzes and mock exams).
CREATE TABLE IF NOT EXISTS answers (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source      TEXT NOT NULL,                      -- quiz | mock
  attempt_id  INTEGER NOT NULL,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  given       TEXT NOT NULL,                      -- JSON array
  is_correct  INTEGER NOT NULL,
  answered_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_answers_user ON answers(user_id, question_id);

CREATE TABLE IF NOT EXISTS mock_attempts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mock_exam_id  TEXT NOT NULL REFERENCES mock_exams(id) ON DELETE CASCADE,
  mode          TEXT NOT NULL,                    -- practice | exam
  question_ids  TEXT NOT NULL,                    -- JSON array
  responses     TEXT NOT NULL DEFAULT '{}',       -- JSON {questionId: [idx]} (in-progress)
  flagged       TEXT NOT NULL DEFAULT '[]',
  started_at    TEXT NOT NULL DEFAULT (datetime('now')),
  deadline_at   TEXT NOT NULL,
  submitted_at  TEXT,
  score_pct     INTEGER,
  correct       INTEGER,
  passed        INTEGER,
  domain_scores TEXT                              -- JSON {domainId: {correct,total,pct}}
);

CREATE TABLE IF NOT EXISTS error_notebook (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id      TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  last_source      TEXT NOT NULL,                 -- quiz | mock
  last_given       TEXT NOT NULL,                 -- JSON
  occurrences      INTEGER NOT NULL DEFAULT 1,
  first_seen_at    TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at     TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at      TEXT,
  note             TEXT,
  UNIQUE (user_id, question_id)
);

-- ───────────────────────────── Notes, achievements, activity ─────────────────────────────
CREATE TABLE IF NOT EXISTS notes (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ref_type   TEXT NOT NULL,                       -- lesson | lab | module
  ref_id     TEXT NOT NULL,
  body       TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, ref_type, ref_id)
);

CREATE TABLE IF NOT EXISTS user_achievements (
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  earned_at      TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, achievement_id)
);

-- Learning activity: heartbeats (time spent) and key events, used for regularity & last activity.
CREATE TABLE IF NOT EXISTS activity (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,                       -- heartbeat | lesson_completed | lab_completed | quiz | mock | lab_validated
  ref        TEXT,
  label      TEXT,
  seconds    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity(user_id, created_at);

-- ───────────────────────────── Admin portal: cohorts, audit, emails ─────────────────────────────
-- (New columns on `users` — status, company, … — are added by Db.migrate() so existing databases upgrade in place.)
CREATE TABLE IF NOT EXISTS cohorts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  start_date  TEXT,
  end_date    TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Who did what: approvals, rejections, suspensions, role/plan changes, environment access, data export/deletion.
CREATE TABLE IF NOT EXISTS audit_log (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id       INTEGER,
  actor_email    TEXT,
  action         TEXT NOT NULL,
  target_user_id INTEGER,
  target_email   TEXT,
  details        TEXT NOT NULL DEFAULT '{}',
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_target ON audit_log(target_user_id);

-- Outgoing emails, sent asynchronously with retries (see services/mailer.ts).
CREATE TABLE IF NOT EXISTS email_outbox (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  to_addr    TEXT NOT NULL,
  template   TEXT NOT NULL,
  locale     TEXT NOT NULL DEFAULT 'en',
  subject    TEXT NOT NULL,
  html       TEXT NOT NULL,
  text       TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending',   -- pending | sent | failed
  attempts   INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  next_attempt_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  sent_at    TEXT
);
CREATE INDEX IF NOT EXISTS idx_outbox_status ON email_outbox(status, next_attempt_at);

-- ───────────────────────────── Discussions (public Q&A under each lesson and lab step) ─────────────────────────────
-- target: "lesson:<lesson_id>" or "lab:<lab_id>:<step_id>". One level of replies (parent_id = thread).
CREATE TABLE IF NOT EXISTS discussion_posts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  target        TEXT NOT NULL,
  parent_id     INTEGER REFERENCES discussion_posts(id) ON DELETE CASCADE,
  user_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,   -- null once the author's account is deleted
  body          TEXT NOT NULL,                                     -- Markdown (code blocks, :::spoiler blocks)
  pinned        INTEGER NOT NULL DEFAULT 0,                        -- reply highlighted by a trainer
  resolved      INTEGER NOT NULL DEFAULT 0,                        -- thread answered
  hidden_at     TEXT,
  hidden_by     INTEGER,
  hidden_reason TEXT,
  deleted_at    TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  edited_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_discussion_target ON discussion_posts(target, parent_id);
CREATE INDEX IF NOT EXISTS idx_discussion_user ON discussion_posts(user_id, created_at);

CREATE TABLE IF NOT EXISTS discussion_reports (
  post_id     INTEGER NOT NULL REFERENCES discussion_posts(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason      TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT,
  PRIMARY KEY (post_id, user_id)
);

-- ───────────────────────────── Celebrations (each milestone is celebrated once) ─────────────────────────────
-- key: lesson:<id> | lab:<id> | quiz:<id> | module:<id> | phase:<plan>:<n> | plan:<session id> | mock:<attempt id>
CREATE TABLE IF NOT EXISTS celebrations (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key        TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, key)
);

-- ───────────────────────────── Feedback on the whole training (rating + comment) ─────────────────────────────
CREATE TABLE IF NOT EXISTS training_feedback (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id INTEGER NOT NULL REFERENCES learning_sessions(id) ON DELETE CASCADE,
  plan_id    TEXT NOT NULL,
  rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, session_id)
);

-- Images attached to discussion messages (pasted, dropped or picked). PNG, JPEG, GIF or WebP only.
CREATE TABLE IF NOT EXISTS discussion_images (
  id         TEXT PRIMARY KEY,                     -- random, used in the URL
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mime       TEXT NOT NULL,
  bytes      INTEGER NOT NULL,
  data       BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_discussion_images_user ON discussion_images(user_id, created_at);

-- Spaced repetition (Leitner boxes): one row per card the learner has seen. Cards: trap:T12, term:<english>, q:<question id>.
CREATE TABLE IF NOT EXISTS flashcards (
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_id          TEXT NOT NULL,
  box              INTEGER NOT NULL DEFAULT 1,    -- 1..5
  due_on           TEXT NOT NULL,                 -- YYYY-MM-DD
  reviews          INTEGER NOT NULL DEFAULT 0,
  lapses           INTEGER NOT NULL DEFAULT 0,
  first_seen_at    TEXT NOT NULL DEFAULT (datetime('now')),
  last_reviewed_at TEXT,
  PRIMARY KEY (user_id, card_id)
);
CREATE INDEX IF NOT EXISTS idx_flashcards_due ON flashcards(user_id, due_on);

-- SQL practice (Chapter 4): exercises run in the browser (DuckDB-WASM), checked by the API.
CREATE TABLE IF NOT EXISTS sql_progress (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL,
  code        TEXT NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  revealed    INTEGER NOT NULL DEFAULT 0,      -- 1 when the learner asked to see the solution
  solved_at   TEXT,
  PRIMARY KEY (user_id, exercise_id)
);

-- Today's mission, frozen on the first visit of the day so that finished items stay visible (ticked) all day.
CREATE TABLE IF NOT EXISTS daily_missions (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     TEXT NOT NULL,                          -- YYYY-MM-DD (UTC)
  items   TEXT NOT NULL,                          -- JSON array
  PRIMARY KEY (user_id, day)
);

-- Passages the learner highlighted in a lesson, with an optional note. A passage is found again by its text and
-- the text just before and after it.
CREATE TABLE IF NOT EXISTS highlights (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id  TEXT NOT NULL,
  quote      TEXT NOT NULL,
  prefix     TEXT NOT NULL DEFAULT '',
  suffix     TEXT NOT NULL DEFAULT '',
  color      TEXT NOT NULL DEFAULT 'yellow',      -- yellow | red | green
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_highlights_user ON highlights(user_id, lesson_id);

-- Page views of the whole site (public pages and the app), for the admin "Visits" page. visitor_id is a random id in
-- a first-party cookie (ldl_vid) that recognises a browser between visits; the IP address is stored truncated
-- (IPv4 /24, IPv6 /48). Bots are not recorded. Rows older than 180 days are deleted.
CREATE TABLE IF NOT EXISTS page_views (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  visitor_id TEXT NOT NULL,
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  path       TEXT NOT NULL,
  referrer   TEXT,
  ip         TEXT,
  device     TEXT,
  browser    TEXT,
  os         TEXT,
  lang       TEXT,
  country    TEXT,
  screen     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_page_views_created ON page_views(created_at);
CREATE INDEX IF NOT EXISTS idx_page_views_visitor ON page_views(visitor_id, created_at);
