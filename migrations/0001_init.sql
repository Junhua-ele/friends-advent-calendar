-- The site's own D1 database: sign-in sessions, note-prompt balances, the
-- purchases the payment webhook records, the messages the contact form keeps
-- and the events the pages report. Applied by hand to the preview and the
-- production database (npx wrangler d1 migrations apply DB --env preview
-- --remote, then --env production).

CREATE TABLE IF NOT EXISTS shipsite_users (
  sub TEXT PRIMARY KEY,
  email TEXT,
  name TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS shipsite_sessions_expires ON shipsite_sessions (expires_at);

CREATE TABLE IF NOT EXISTS shipsite_note_credits (
  user_sub TEXT PRIMARY KEY,
  remaining INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_note_requests (
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  sentences TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_purchases (
  id TEXT PRIMARY KEY,
  user_sub TEXT,
  tier_id TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  provider TEXT NOT NULL,
  provider_ref TEXT UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  path TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT
);
CREATE INDEX IF NOT EXISTS shipsite_events_occurred ON shipsite_events (occurred_at);
