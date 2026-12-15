-- Cloudflare D1 Schema (100% Free Tier, Zero R2 Needed)
-- 1. `draws`: Write-once per (game_code, draw_date, draw_time) -> ~6-8 writes/day.
-- 2. `snapshots`: Pre-built single-row JSON payload so edge-cache misses read only 1 row.
-- 3. `cards`: Stores shareable PNG summary cards in D1, cached 1 year at Cloudflare Edge.

CREATE TABLE IF NOT EXISTS draws (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_code TEXT NOT NULL,
  draw_date TEXT NOT NULL,
  draw_time TEXT NOT NULL CHECK (draw_time IN ('2PM', '5PM', '9PM')),
  numbers TEXT NOT NULL,
  jackpot TEXT,
  source TEXT NOT NULL DEFAULT 'live_draw',
  card_key TEXT,
  published_at TEXT NOT NULL,
  UNIQUE (game_code, draw_date, draw_time)
);

CREATE INDEX IF NOT EXISTS idx_draws_date_time
  ON draws (draw_date DESC, draw_time DESC, id DESC);

CREATE TABLE IF NOT EXISTS snapshots (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cards (
  card_key TEXT PRIMARY KEY,
  png_base64 TEXT NOT NULL,
  created_at TEXT NOT NULL
);
