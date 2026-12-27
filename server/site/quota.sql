CREATE TABLE IF NOT EXISTS site_creates (
  day INTEGER NOT NULL,
  source TEXT NOT NULL,
  used INTEGER NOT NULL,
  PRIMARY KEY (day, source)
);
