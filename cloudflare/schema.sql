CREATE TABLE IF NOT EXISTS reports (
  kind TEXT NOT NULL,
  tmdb_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  updated INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (kind, tmdb_id)
);
CREATE TABLE IF NOT EXISTS events (
  kind TEXT NOT NULL,
  meta TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS events_created ON events(created);
CREATE TRIGGER IF NOT EXISTS expire_events AFTER INSERT ON events
BEGIN
  DELETE FROM events WHERE created < unixepoch() - 2592000;
END;
