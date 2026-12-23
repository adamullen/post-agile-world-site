// POST /api/votes  a reader's thumbs up or down on a passage of the book.
//
// Need:   Adam asked (2026-12-23) for thumbs up and down on highlighted text, in the manner of
//         Medium's highlights, so a reader can react to a passage without writing a comment.
// Input:  JSON { chapter, quote, prefix, suffix, value, voter }
//           value  1 (up), -1 (down) or 0 (take my vote back)
//           voter  16 hex characters the browser made up once and keeps; one vote per voter and passage
// Output: JSON { ok, up, down, mine } with the new totals for the passage, or { error }.
//         Votes need no approval and send no email: they carry no text of the reader's own.
//         The totals reach the page through GET /api/comments.
import { LIMITS, json, clean, hmac } from '../../server/lib.js';

const sha = async (t) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'Votes are not switched on yet.' }, 503);
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return json({ error: 'Votes can only be sent from the site itself.' }, 403);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'The vote did not arrive in one piece. Try again.' }, 400); }
  if (!b || typeof b !== 'object') return json({ error: 'The vote did not arrive in one piece. Try again.' }, 400);

  const value = b.value === 1 ? 1 : b.value === -1 ? -1 : b.value === 0 ? 0 : null;
  const voter = clean(b.voter, 32);
  const chapter = clean(b.chapter, 60);
  const quote = clean(b.quote, LIMITS.quote + 1);
  if (value === null || !/^[a-f0-9]{16}$/.test(voter)) return json({ error: 'That vote could not be read.' }, 400);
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
