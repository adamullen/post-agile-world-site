-- schema.sql: the tables behind reader comments and thumbs.
-- Need:   comments and votes have to outlive a page view and be shared by all readers.
-- Input:  run once on each Cloudflare D1 database (postagile-comments, postagile-comments-preview).
-- Output: tables comments, passages and votes, the tables of the moderation page, and at the end
--         the tables for readers who sign in with LinkedIn.
--         Every statement is safe to run again.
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
  author     INTEGER NOT NULL DEFAULT 0, -- 1 the book's author wrote it, 2 a moderator did, from the moderation page
  flags      TEXT NOT NULL DEFAULT '',   -- why it was quarantined
  ip_hash    TEXT NOT NULL DEFAULT '',   -- daily-salted hash, for rate limits only
  reader     TEXT NOT NULL DEFAULT '',   -- random id kept in the reader's browser (the same one votes carry as voter); never sent to browsers
  mailed     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  share      INTEGER NOT NULL DEFAULT 0, -- 1 the writer ticked "I consent to my comment being shared on social media"; never sent to browsers
  shared_at  TEXT NOT NULL DEFAULT '',   -- when the owner marked it as shared (moderation page, tab Social); '' not shared yet
  shared_note TEXT NOT NULL DEFAULT '',  -- where it was shared, in the owner's words
  via        TEXT NOT NULL DEFAULT '',   -- how the writer was identified: '' a typed name or anonymous | linkedin signed in with LinkedIn
  account    TEXT NOT NULL DEFAULT ''    -- readers.id when via is set; never sent to browsers
);
-- A database created before 23 December 2026 lacks the reader column, and one created before
-- 24 December 2026 lacks the last five columns. Run the missing ones once (each fails harmlessly if
-- the column is there):
--   ALTER TABLE comments ADD COLUMN reader TEXT NOT NULL DEFAULT '';
--   ALTER TABLE comments ADD COLUMN share INTEGER NOT NULL DEFAULT 0;
--   ALTER TABLE comments ADD COLUMN shared_at TEXT NOT NULL DEFAULT '';
--   ALTER TABLE comments ADD COLUMN shared_note TEXT NOT NULL DEFAULT '';
--   ALTER TABLE comments ADD COLUMN via TEXT NOT NULL DEFAULT '';
--   ALTER TABLE comments ADD COLUMN account TEXT NOT NULL DEFAULT '';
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
-- Thumbs up and down on comments and replies (Adam, 23 December 2026: "Allow the comments and
-- replies to be voted on as well"). Kept apart from table votes so the passage totals stay what they were.
CREATE TABLE IF NOT EXISTS comment_votes (
  comment    TEXT NOT NULL,               -- comments.id
  voter      TEXT NOT NULL,               -- the same browser id as votes.voter, one vote per comment
  value      INTEGER NOT NULL,            -- 1 thumbs up, -1 thumbs down
  ip_hash    TEXT NOT NULL DEFAULT '',    -- daily-salted hash, for rate limits only
  created_at TEXT NOT NULL,
  PRIMARY KEY (comment, voter)
);
CREATE INDEX IF NOT EXISTS comment_votes_ip ON comment_votes (ip_hash, created_at);

-- The moderation page (/admin/, server/admin.js). Added 23 December 2026.
-- Need:   Adam asked for a private page to moderate comments, signed in with a passkey or a
--         federated login, with extra moderators who hold fewer rights than he does.
-- Output: the tables below. A deployment's settings override the MODERATION variable.
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,            -- e.g. moderation
  value      TEXT NOT NULL                -- e.g. badge | hold
);
-- People who may sign in. The row with id "owner" is the site owner: always an admin, never removed.
CREATE TABLE IF NOT EXISTS admin_users (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,               -- shown on the page, in the log and on public replies
  email      TEXT NOT NULL DEFAULT '',    -- matched against a federated login's verified email; never public
  role       TEXT NOT NULL,               -- admin | moderator (what each may do: CAN in server/admin.js)
  active     INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_seen  TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS admin_users_email ON admin_users (email) WHERE email != '';
-- Passkeys (WebAuthn credentials). Only the public key is stored.
CREATE TABLE IF NOT EXISTS admin_passkeys (
  id         TEXT PRIMARY KEY,            -- credential id, base64url
  user_id    TEXT NOT NULL,
  spki       TEXT NOT NULL,               -- public key, base64url of the SubjectPublicKeyInfo
  alg        INTEGER NOT NULL,            -- -7 ES256 | -257 RS256
  counter    INTEGER NOT NULL DEFAULT 0,
  name       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_used  TEXT
);
CREATE INDEX IF NOT EXISTS admin_passkeys_user ON admin_passkeys (user_id);
-- Signed-in browsers. Only a hash of the cookie's value is stored.
CREATE TABLE IF NOT EXISTS admin_sessions (
  hash       TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  via        TEXT NOT NULL,               -- passkey | link | google …
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
-- One-time values for a sign-in in progress (passkey challenge, federated login nonce).
CREATE TABLE IF NOT EXISTS admin_challenges (
  challenge  TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,               -- auth | reg | oidc:<provider>
  user_id    TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL
);
-- One-time sign-in links: emailed to the owner, or made by an admin for a person to set up a passkey.
CREATE TABLE IF NOT EXISTS admin_links (
  hash       TEXT PRIMARY KEY,            -- hash of the token in the link
  user_id    TEXT NOT NULL,
  kind       TEXT NOT NULL,               -- owner | setup
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at    TEXT
);
-- Who did what on the moderation page.
CREATE TABLE IF NOT EXISTS admin_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  at         TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  user_name  TEXT NOT NULL,
  action     TEXT NOT NULL,               -- approve, remove, reply, delete, person.add …
  target     TEXT NOT NULL DEFAULT '',    -- comment id or person id
  detail     TEXT NOT NULL DEFAULT ''
);

-- Readers who sign in to comment under their own name (server/readers.js). Added 24 December 2026.
-- Need:   Adam asked that people comment either anonymously or with their LinkedIn account.
-- Output: one row per LinkedIn member who signed in, and one per signed-in browser. Only the
--         member's id at LinkedIn and their name are kept: no email, no picture, no access token.
CREATE TABLE IF NOT EXISTS readers (
  id         TEXT PRIMARY KEY,
  provider   TEXT NOT NULL,               -- linkedin
  sub        TEXT NOT NULL,               -- the member's id as that provider reports it to this site
  name       TEXT NOT NULL,               -- shown next to their comments
  created_at TEXT NOT NULL,
  seen_at    TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS readers_sub ON readers (provider, sub);
-- Signed-in reader browsers. Only a hash of the cookie's value is stored.
CREATE TABLE IF NOT EXISTS reader_sessions (
  hash       TEXT PRIMARY KEY,
  reader_id  TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS comments_share ON comments (share, status);
