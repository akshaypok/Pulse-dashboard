-- One table of events from every source. Shared by the app and scripts/seed.mjs.
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS events (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  site    TEXT NOT NULL,   -- "key" from data/sites.config.json
  source  TEXT NOT NULL,   -- wp-plugin | uptime | pressable | shopify | ga4 | seed
  type    TEXT NOT NULL,   -- health | form_submission | order_created | uptime_check | hosting | traffic | backup ...
  at      TEXT NOT NULL,   -- ISO time the event happened (UTC)
  data    TEXT NOT NULL    -- JSON payload
);
CREATE INDEX IF NOT EXISTS events_site_type_at ON events (site, type, at);
CREATE INDEX IF NOT EXISTS events_at ON events (at);
