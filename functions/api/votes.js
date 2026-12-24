// POST /api/votes  a reader's thumbs up or down on a passage of the book, or on a comment or reply.
//
// Need:   Adam asked (2026-12-23) for thumbs up and down on highlighted text, in the manner of
//         Medium's highlights, so a reader can react to a passage without writing a comment.
//         Later that day: "Allow the comments and replies to be voted on as well."
// Input:  JSON { chapter, quote, prefix, suffix, value, voter } for a passage, or
//         JSON { comment, value, voter } for a comment or reply (comment is its id)
//           value  1 (up), -1 (down) or 0 (take my vote back)
//           voter  16 hex characters the browser made up once and keeps; one vote per voter and
//                  passage, and one per voter and comment
// Output: JSON { ok, up, down, mine } with the new totals for the passage or comment, or { error }.
//         Votes on comments live in their own table, comment_votes, so the passage totals and
//         anything built on table votes stay what they were. A comment can be voted on while
//         readers can see it; the browser that wrote a comment cannot vote on it.
//         Votes need no approval and send no email: they carry no text of the reader's own.
//         The totals reach the page through GET /api/comments.
import { LIMITS, json, clean, hmac, moderationMode, commentsOn } from '../../server/lib.js';

const sha = async (t) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);

export async function onRequestPost({ request, env }) {
  // thumbs are part of the comments feature and go off with it (server/lib.js commentsOn)
  if (!env.DB || !(await commentsOn(env))) return json({ error: 'Votes are switched off for now.' }, 503);
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return json({ error: 'Votes can only be sent from the site itself.' }, 403);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'The vote did not arrive in one piece. Try again.' }, 400); }
  if (!b || typeof b !== 'object') return json({ error: 'The vote did not arrive in one piece. Try again.' }, 400);

  const value = b.value === 1 ? 1 : b.value === -1 ? -1 : b.value === 0 ? 0 : null;
  const voter = clean(b.voter, 32);
  if (value === null || !/^[a-f0-9]{16}$/.test(voter)) return json({ error: 'That vote could not be read.' }, 400);
  if (b.comment !== undefined) return commentVote(request, env, clean(b.comment, 32), value, voter);
  const chapter = clean(b.chapter, 60);
  const quote = clean(b.quote, LIMITS.quote + 1);
  if (!/^book-[a-z0-9-]{1,50}$/.test(chapter) || quote.length < 2) return json({ error: 'Pick a passage in the book first.' }, 400);
  if (quote.length > LIMITS.quote) return json({ error: 'That passage is too long. Pick a shorter one.' }, 400);

  const key = await sha(chapter + '\n' + quote);
  const now = new Date();
  const ip = request.headers.get('cf-connecting-ip') || '';
  const ipHash = ip ? await hmac(env.MOD_SECRET || 'comments', `ip:${now.toISOString().slice(0, 10)}:${ip}`) : '';

  if (value === 0) {
    await env.DB.prepare('DELETE FROM votes WHERE key = ? AND voter = ?').bind(key, voter).run();
  } else {
    const hourAgo = new Date(now - 3600e3).toISOString();
    const [recent, same] = await env.DB.batch([
      env.DB.prepare("SELECT COUNT(*) AS n FROM votes WHERE ip_hash = ? AND ip_hash != '' AND created_at > ?").bind(ipHash, hourAgo),
      env.DB.prepare("SELECT COUNT(*) AS n FROM votes WHERE key = ? AND ip_hash = ? AND ip_hash != '' AND voter != ?").bind(key, ipHash, voter),
    ]);
    if (recent.results[0].n >= 60) return json({ error: 'That is a lot of votes in a short time. Try again in an hour.' }, 429);
    if (same.results[0].n >= 3) return json({ error: 'This passage already has votes from your network today.' }, 429);
    const iso = now.toISOString();
    await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO passages (key, chapter, quote, prefix, suffix, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(key, chapter, quote, clean(b.prefix, LIMITS.ctx), clean(b.suffix, LIMITS.ctx), iso),
      env.DB.prepare('INSERT INTO votes (key, voter, value, ip_hash, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (key, voter) DO UPDATE SET value = excluded.value, ip_hash = excluded.ip_hash, created_at = excluded.created_at')
        .bind(key, voter, value, ipHash, iso),
    ]);
  }
  const t = await env.DB.prepare('SELECT COALESCE(SUM(value = 1), 0) AS up, COALESCE(SUM(value = -1), 0) AS down FROM votes WHERE key = ?').bind(key).first();
  return json({ ok: true, up: t.up, down: t.down, mine: value });
}

// A thumb on a comment or reply. Same limits as for passages, counted in the comment votes alone.
async function commentVote(request, env, id, value, voter) {
  if (!/^[a-f0-9]{16}$/.test(id)) return json({ error: 'That comment could not be found.' }, 404);
  const mode = await moderationMode(env);
  // only what readers can see can be voted on: approved comments, and waiting ones while they carry the badge
  const c = await env.DB.prepare(
    `SELECT c.id, c.reader FROM comments c JOIN comments r ON r.id = c.thread
     WHERE c.id = ? AND c.status IN ${mode === 'badge' ? "('public','pending')" : "('public')"} AND r.status IN ${mode === 'badge' ? "('public','pending')" : "('public')"}`
  ).bind(id).first();
  if (!c) return json({ error: 'That comment is no longer on the page.' }, 404);
  if (value !== 0 && c.reader && c.reader === voter) return json({ error: 'You cannot vote on your own comment.' }, 400);
  const now = new Date();
  const ip = request.headers.get('cf-connecting-ip') || '';
  const ipHash = ip ? await hmac(env.MOD_SECRET || 'comments', `ip:${now.toISOString().slice(0, 10)}:${ip}`) : '';
  if (value === 0) {
    await env.DB.prepare('DELETE FROM comment_votes WHERE comment = ? AND voter = ?').bind(id, voter).run();
  } else {
    const hourAgo = new Date(now - 3600e3).toISOString();
    const [recent, same] = await env.DB.batch([
      env.DB.prepare("SELECT COUNT(*) AS n FROM comment_votes WHERE ip_hash = ? AND ip_hash != '' AND created_at > ?").bind(ipHash, hourAgo),
      env.DB.prepare("SELECT COUNT(*) AS n FROM comment_votes WHERE comment = ? AND ip_hash = ? AND ip_hash != '' AND voter != ?").bind(id, ipHash, voter),
    ]);
    if (recent.results[0].n >= 60) return json({ error: 'That is a lot of votes in a short time. Try again in an hour.' }, 429);
    if (same.results[0].n >= 3) return json({ error: 'This comment already has votes from your network today.' }, 429);
    await env.DB.prepare('INSERT INTO comment_votes (comment, voter, value, ip_hash, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (comment, voter) DO UPDATE SET value = excluded.value, ip_hash = excluded.ip_hash, created_at = excluded.created_at')
      .bind(id, voter, value, ipHash, now.toISOString()).run();
  }
  const t = await env.DB.prepare('SELECT COALESCE(SUM(value = 1), 0) AS up, COALESCE(SUM(value = -1), 0) AS down FROM comment_votes WHERE comment = ?').bind(id).first();
  return json({ ok: true, up: t.up, down: t.down, mine: value });
}
