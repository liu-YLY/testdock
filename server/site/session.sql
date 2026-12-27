CREATE TABLE IF NOT EXISTS site_sessions (
  digest TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS site_session_expiry ON site_sessions(expires);
