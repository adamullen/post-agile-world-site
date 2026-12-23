-- schema.sql: the tables behind reader comments and thumbs.
-- Need:   comments and votes have to outlive a page view and be shared by all readers.
-- Input:  run once on each Cloudflare D1 database (postagile-comments, postagile-comments-preview).
-- Output: tables comments, passages and votes. Every statement is safe to run again.
--
-- Reader comments on passages of the book. One row per comment.
-- A thread is a highlighted passage: its first comment has thread = id, replies carry the first comment's id.
CREATE TABLE IF NOT EXISTS comments (
  id         TEXT PRIMARY KEY,
  thread     TEXT NOT NULL,
  chapter    TEXT NOT NULL,              -- id of the chapter article, e.g. book-ch3
  place      TEXT NOT NULL DEFAULT '',   -- readable label for the email, e.g. "Chapter 3: The Question Reordering"
  quote      TEXT NOT NULL,              -- the highlighted passage
  prefix     TEXT NOT NULL DEFAULT '',   -- text just before it, to find the passage again after edits
  suffix     TEXT NOT NULL DEFAULT '',
  name       TEXT NOT NULL,
  email      TEXT NOT NULL DEFAULT '',   -- optional, never sent to the browser
  body       TEXT NOT NULL,
  status     TEXT NOT NULL,              -- pending | public | quarantined | removed
  author     INTEGER NOT NULL DEFAULT 0, -- 1 when the book's author wrote it from the moderation page
  flags      TEXT NOT NULL DEFAULT '',   -- why it was quarantined
  ip_hash    TEXT NOT NULL DEFAULT '',   -- daily-salted hash, for rate limits only
  mailed     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  decided_at TEXT
);
CREATE INDEX IF NOT EXISTS comments_status ON comments (status, created_at);
CREATE INDEX IF NOT EXISTS comments_thread ON comments (thread);
CREATE INDEX IF NOT EXISTS comments_ip ON comments (ip_hash, created_at);

-- Thumbs up and down on passages. A passage is identified by its chapter and its exact text.
CREATE TABLE IF NOT EXISTS passages (
  key        TEXT PRIMARY KEY,            -- hash of chapter and quote
  chapter    TEXT NOT NULL,
  quote      TEXT NOT NULL,
  prefix     TEXT NOT NULL DEFAULT '',
  suffix     TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS votes (
  key        TEXT NOT NULL,               -- passages.key
  voter      TEXT NOT NULL,               -- random id kept in the reader's browser, one vote per passage
  value      INTEGER NOT NULL,            -- 1 thumbs up, -1 thumbs down
  ip_hash    TEXT NOT NULL DEFAULT '',    -- daily-salted hash, for rate limits only
  created_at TEXT NOT NULL,
  PRIMARY KEY (key, voter)
);
CREATE INDEX IF NOT EXISTS votes_ip ON votes (ip_hash, created_at);
