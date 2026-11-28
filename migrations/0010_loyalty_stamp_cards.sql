-- 15-slot Loyalty Stamp Card ("集点盖章换吃的") schema for Cloudflare D1 (SQLite)

CREATE TABLE IF NOT EXISTS customer_stamp_cards (
  normalized_email TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  card_code TEXT NOT NULL UNIQUE,
  total_stamps INTEGER NOT NULL DEFAULT 0,
  cycle_number INTEGER NOT NULL DEFAULT 1,
  cycle_stamps INTEGER NOT NULL DEFAULT 0,
  last_stamped_at TEXT,
  last_stamped_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_customer_stamp_cards_code
  ON customer_stamp_cards(card_code);

CREATE TABLE IF NOT EXISTS stamp_activity_logs (
  id TEXT PRIMARY KEY,
  card_code TEXT NOT NULL,
  normalized_email TEXT NOT NULL,
  delta INTEGER NOT NULL,
  cycle_number INTEGER NOT NULL,
  cycle_stamps_after INTEGER NOT NULL,
  unlocked_reward_code TEXT,
  actor TEXT NOT NULL DEFAULT 'staff',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_stamp_activity_logs_email
  ON stamp_activity_logs(normalized_email, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_stamp_activity_logs_created
  ON stamp_activity_logs(created_at DESC);
