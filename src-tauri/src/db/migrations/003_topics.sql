CREATE TABLE IF NOT EXISTS topics (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

ALTER TABLE notes
ADD COLUMN topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_topics_updated_at ON topics(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_notes_topic_id ON notes(topic_id);
