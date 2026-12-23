// GET  /api/comments  everything the reader needs to draw the highlights
// POST /api/comments  a new comment on a passage, or a reply in a thread
//
// Need:   Adam asked (2026-12-23) that visitors can highlight a passage of the book and comment on
//         it in public, and that each comment reaches his Gmail with a tag for sorting and quarantining.
// Input:  GET   nothing.
//         POST  JSON { name, body, email?, turnstile?, website? } plus either
//               { chapter, place, quote, prefix, suffix } for a new passage, or { thread } for a reply.
//               "website" is a trap field hidden from people; "turnstile" is Cloudflare's person check.
// Output: GET   JSON { comments: [public comments], votes: [thumbs per passage], config: { turnstile, moderation } }
//         POST  JSON { ok, id, status: "pending" | "public", at } or { error, field? }.
//               The comment is stored in D1 (server/schema.sql) and an email goes to the site owner
//               (server/lib.js notify): tagged postagile-comment, or postagile-quarantine when it looks like spam.
import { LIMITS, json, clean, newId, hmac, suspicion, verifyTurnstile, notify } from '../../server/lib.js';

const PUBLIC_COLS = 'c.id, c.thread, c.chapter, c.quote, c.prefix, c.suffix, c.name, c.body, c.author, c.created_at AS at';

export async function onRequestGet({ env }) {
  const config = {
    turnstile: env.TURNSTILE_SECRET && env.TURNSTILE_SITEKEY ? env.TURNSTILE_SITEKEY : null,
    moderation: env.MODERATION === 'open' ? 'open' : 'hold',
  };
  if (!env.DB) return json({ comments: [], votes: [], config, off: true });
  // a reply is public only while the comment that opened its thread is public
  const { results } = await env.DB.prepare(
    `SELECT ${PUBLIC_COLS} FROM comments c JOIN comments r ON r.id = c.thread
     WHERE c.status = 'public' AND r.status = 'public' ORDER BY c.created_at LIMIT 3000`
  ).all();
  // thumbs up and down per passage (see functions/api/votes.js)
  const votes = (await env.DB.prepare(
    `SELECT p.chapter, p.quote, p.prefix, p.suffix, SUM(v.value = 1) AS up, SUM(v.value = -1) AS down
     FROM passages p JOIN votes v ON v.key = p.key GROUP BY p.key ORDER BY p.created_at LIMIT 3000`
  ).all()).results;
  return json({ comments: results, votes, config }, 200, { 'cache-control': 'public, max-age=20' });
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ error: 'Comments are not switched on yet.' }, 503);
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return json({ error: 'Comments can only be sent from the site itself.' }, 403);
  if (Number(request.headers.get('content-length') || 0) > 20000) return json({ error: 'That is too long to post.' }, 413);

  let b;
  try { b = await request.json(); } catch { return json({ error: 'The comment did not arrive in one piece. Try again.' }, 400); }
  if (!b || typeof b !== 'object') return json({ error: 'The comment did not arrive in one piece. Try again.' }, 400);

  // a field people cannot see: only a script fills it in
  if (clean(b.website, 200)) return json({ ok: true, id: newId(), status: 'pending' });

  const name = clean(b.name, LIMITS.name);
  const email = clean(b.email, LIMITS.email).toLowerCase();
  const body = clean(b.body, LIMITS.body, true);
  if (name.length < 2) return json({ error: 'Add your name.', field: 'name' }, 400);
  if (body.length < 2) return json({ error: 'Write a comment first.', field: 'body' }, 400);
  if (email && !/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(email)) return json({ error: 'That email address does not look right. It is optional, so you can also leave it out.', field: 'email' }, 400);

  const ip = request.headers.get('cf-connecting-ip') || '';
  if (!(await verifyTurnstile(env, clean(b.turnstile, 4000), ip)))
    return json({ error: 'The check that you are a person did not pass. Try sending again.', retryCheck: true }, 403);

  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const ipHash = ip ? await hmac(env.MOD_SECRET || 'comments', `ip:${day}:${ip}`) : '';
  const hourAgo = new Date(now - 3600e3).toISOString();
  const dayAgo = new Date(now - 86400e3).toISOString();
  const [mine, all] = await env.DB.batch([
    env.DB.prepare('SELECT COUNT(*) AS n FROM comments WHERE ip_hash = ? AND ip_hash != \'\' AND created_at > ?').bind(ipHash, hourAgo),
    env.DB.prepare('SELECT COUNT(*) AS n FROM comments WHERE created_at > ? AND author = 0').bind(dayAgo),
  ]);
  if (mine.results[0].n >= 5) return json({ error: 'You have sent several comments in a short time. Try again in an hour.' }, 429);
  if (all.results[0].n >= 300) return json({ error: 'Comments are paused for today. Try again tomorrow.' }, 429);

  const id = newId();
  let thread = id, chapter, place, quote, prefix, suffix;
  const replyTo = clean(b.thread, 32);
  if (replyTo) {
    if (!/^[a-f0-9]{16}$/.test(replyTo)) return json({ error: 'That thread could not be found.' }, 400);
    const root = await env.DB.prepare("SELECT id, chapter, place, quote, prefix, suffix FROM comments WHERE id = ? AND thread = id AND status = 'public'").bind(replyTo).first();
    if (!root) return json({ error: 'That thread is no longer open.' }, 404);
    ({ chapter, place, quote, prefix, suffix } = root);
    thread = root.id;
  } else {
    chapter = clean(b.chapter, 60);
    if (!/^book-[a-z0-9-]{1,50}$/.test(chapter)) return json({ error: 'Pick a passage in the book first.' }, 400);
    place = clean(b.place, LIMITS.place);
    quote = clean(b.quote, LIMITS.quote + 1);
    if (quote.length < 2) return json({ error: 'Pick a passage in the book first.' }, 400);
    if (quote.length > LIMITS.quote) return json({ error: 'That passage is too long. Pick a shorter one.' }, 400);
    prefix = clean(b.prefix, LIMITS.ctx);
    suffix = clean(b.suffix, LIMITS.ctx);
  }

  const flags = suspicion({ name, body });
  const dup = await env.DB.prepare('SELECT 1 AS x FROM comments WHERE body = ? AND created_at > ? LIMIT 1').bind(body, dayAgo).first();
  if (dup) flags.push('same text sent before');
  const status = flags.length ? 'quarantined' : env.MODERATION === 'open' ? 'public' : 'pending';
  const created = now.toISOString();
  const c = { id, thread, chapter, place, quote, prefix, suffix, name, email, body, status, flags: flags.join(', '), created_at: created };

  await env.DB.prepare(
    `INSERT INTO comments (id, thread, chapter, place, quote, prefix, suffix, name, email, body, status, flags, ip_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, thread, chapter, place, quote, prefix, suffix, name, email, body, status, c.flags, ipHash, created).run();

  waitUntil(notify(env, url.origin, c));
  // a quarantined comment looks like any other waiting comment to the person who sent it
  return json({ ok: true, id, status: status === 'public' ? 'public' : 'pending', at: created });
}
