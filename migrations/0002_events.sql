-- The counted page events, for a database whose 0001 was applied before the
-- events table was added to it: 0001 is recorded as applied, so its CREATE
-- TABLE IF NOT EXISTS never runs again. Idempotent, so applying it to a fresh
-- database changes nothing.

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT
);
CREATE INDEX IF NOT EXISTS shipsite_events_occurred ON shipsite_events (occurred_at);
