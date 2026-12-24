// GET  /api/comments  everything the reader needs to draw the highlights
// POST /api/comments  a new comment on a passage, or a reply in a thread
//
// Need:   Adam asked (2026-12-23) that visitors can highlight a passage of the book and comment on
//         it in public, and that each comment reaches his Gmail with a tag for sorting and quarantining.
//         Later the same day he asked for three more things, all handled here:
//         a checkbox "I consent to my comment being shared on social media" whose answer is kept
//         (share); comments either anonymous or under the writer's LinkedIn account (as, via); and
//         thumbs up and down on comments and replies (up, down; the votes arrive at functions/api/votes.js).
// Who wrote it: when LinkedIn sign-in is switched on (server/readers.js), a comment is either
//         "Anonymous" or carries the name LinkedIn reports for the signed-in reader; a typed name is
//         not taken, so nobody can pass as someone else next to the LinkedIn mark. While it is
//         switched off, the name field is optional and an empty one is stored as "Anonymous".
// Input:  GET   nothing.
//         POST  JSON { body, name?, email?, share?, as?, reader?, turnstile?, website? } plus either
//               { chapter, place, quote, prefix, suffix } for a new passage, or { thread } for a reply.
//               "share": true is the ticked consent box; "as": "linkedin" asks for the signed-in
//               reader's name (the reader session cookie proves who that is);
//               "website" is a trap field hidden from people; "turnstile" is Cloudflare's person check;
//               "reader" is the random id this browser also sends with its votes (stored, never returned).
// Output: GET   JSON { comments: [visible comments; waiting: 1 marks one that still carries the
//               "Waiting for approval" badge; via: "linkedin" marks a signed-in writer; up and down
//               are the thumbs on the comment], votes: [thumbs per passage],
//               config: { turnstile, moderation: "badge" | "hold", hours, linkedin: is sign-in on } }
//               When comments are switched off on this deployment: { comments: [], votes: [], off: true }.
//               label is the deployment's ENV_LABEL ("test", "preview"; empty on the live site).
//               The consent answer, emails and ids of readers are never part of it.
//         POST  JSON { ok, id, name, via, status: "waiting" (visible with the badge) | "pending" (hidden), at }
//               or { error, field? }.
//               The comment is stored in D1 (server/schema.sql) and an email goes to the site owner
//               (server/lib.js notify): tagged postagile-comment, or postagile-quarantine when it looks like spam.
import { LIMITS, json, clean, newId, hmac, suspicion, verifyTurnstile, notify, moderationMode, autoHours, autoCutoff, settle, commentsOn } from '../../server/lib.js';
import { linkedinOn, readerSession } from '../../server/readers.js';

export const ANON = 'Anonymous';

const PUBLIC_COLS = `c.id, c.thread, c.chapter, c.quote, c.prefix, c.suffix, c.name, c.body, c.author, c.via, c.created_at AS at,
  (SELECT COUNT(*) FROM comment_votes v WHERE v.comment = c.id AND v.value = 1) AS up,
  (SELECT COUNT(*) FROM comment_votes v WHERE v.comment = c.id AND v.value = -1) AS down`;

// Which stored states a reader may see: approved comments, and in "badge" mode waiting ones too.
const visible = (mode) => (mode === 'badge' ? "('public','pending')" : "('public')");

export async function onRequestGet({ env, waitUntil }) {
  const turnstile = env.TURNSTILE_SECRET && env.TURNSTILE_SITEKEY ? env.TURNSTILE_SITEKEY : null;
  // off: true tells the page to show no highlights, no toolbar and no invitations (server/lib.js commentsOn)
  const label = env.ENV_LABEL || ''; // "test", "preview": the page shows it in a corner; empty on the live site
  const off = () => json({ comments: [], votes: [], config: { turnstile: null, moderation: 'hold', hours: autoHours(env), linkedin: false }, off: true, label }, 200, { 'cache-control': 'public, max-age=60' });
  if (!env.DB || !(await commentsOn(env))) return off();
  const mode = await moderationMode(env);
  const config = { turnstile, moderation: mode, hours: autoHours(env), linkedin: linkedinOn(env) };
  const vis = visible(mode), cut = autoCutoff(env);
  // a reply is visible only while the comment that opened its thread is visible
  const { results } = await env.DB.prepare(
    `SELECT ${PUBLIC_COLS}, c.status AS st FROM comments c JOIN comments r ON r.id = c.thread
     WHERE c.status IN ${vis} AND r.status IN ${vis} ORDER BY c.created_at LIMIT 3000`
  ).all();
  let overdue = false;
  const comments = results.map(({ st, ...c }) => {
    if (st === 'pending') { if (c.at > cut) c.waiting = 1; else overdue = true; }
    // keep the list small: most comments have no mark and no thumbs
    if (!c.via) delete c.via;
    if (!c.up) delete c.up;
    if (!c.down) delete c.down;
    return c;
  });
  // a waiting comment has passed the limit: it already reads as approved above; record it too
  if (overdue) waitUntil(settle(env));
  // thumbs up and down per passage (see functions/api/votes.js)
  const votes = (await env.DB.prepare(
    `SELECT p.chapter, p.quote, p.prefix, p.suffix, SUM(v.value = 1) AS up, SUM(v.value = -1) AS down
     FROM passages p JOIN votes v ON v.key = p.key GROUP BY p.key ORDER BY p.created_at LIMIT 3000`
  ).all()).results;
  return json({ comments, votes, config, label }, 200, { 'cache-control': 'public, max-age=20' });
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB || !(await commentsOn(env))) return json({ error: 'Comments are switched off for now.' }, 503);
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return json({ error: 'Comments can only be sent from the site itself.' }, 403);
  if (Number(request.headers.get('content-length') || 0) > 20000) return json({ error: 'That is too long to post.' }, 413);

  let b;
  try { b = await request.json(); } catch { return json({ error: 'The comment did not arrive in one piece. Try again.' }, 400); }
  if (!b || typeof b !== 'object') return json({ error: 'The comment did not arrive in one piece. Try again.' }, 400);

  // a field people cannot see: only a script fills it in
  if (clean(b.website, 200)) return json({ ok: true, id: newId(), name: ANON, via: '', status: 'pending' });

  // Who it is from: the signed-in LinkedIn name, a typed name (only while LinkedIn sign-in is off), or nobody.
  let name = ANON, via = '', account = '';
  if (b.as === 'linkedin') {
    const me = linkedinOn(env) ? await readerSession(request, env) : null;
    if (!me) return json({ error: 'Your LinkedIn sign-in has ended. Sign in again, or post anonymously.', field: 'as', signedOut: true }, 401);
    name = me.name; via = me.provider; account = me.id;
  } else if (!linkedinOn(env)) {
    const typed = clean(b.name, LIMITS.name);
    if (typed.length === 1) return json({ error: 'That name is too short. Leave the field empty to stay anonymous.', field: 'name' }, 400);
    if (typed) name = typed;
  }
  const share = b.share === true ? 1 : 0;
  const email = clean(b.email, LIMITS.email).toLowerCase();
  const body = clean(b.body, LIMITS.body, true);
  if (body.length < 2) return json({ error: 'Write a comment first.', field: 'body' }, 400);
  if (email && !/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(email)) return json({ error: 'That email address does not look right. It is optional, so you can also leave it out.', field: 'email' }, 400);

  const reader = /^[a-f0-9]{16}$/.test(b.reader) ? b.reader : '';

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

  const mode = await moderationMode(env);
  const id = newId();
  let thread = id, chapter, place, quote, prefix, suffix;
  const replyTo = clean(b.thread, 32);
  if (replyTo) {
    if (!/^[a-f0-9]{16}$/.test(replyTo)) return json({ error: 'That thread could not be found.' }, 400);
    const root = await env.DB.prepare(`SELECT id, chapter, place, quote, prefix, suffix FROM comments WHERE id = ? AND thread = id AND status IN ${visible(mode)}`).bind(replyTo).first();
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
  // suspected spam is hidden; everything else waits for approval, visibly in "badge" mode
  const status = flags.length ? 'quarantined' : 'pending';
  const shown = status === 'pending' && mode === 'badge';
  const created = now.toISOString();
  const c = { id, thread, chapter, place, quote, prefix, suffix, name, email, body, status, shown, share, via, flags: flags.join(', '), created_at: created };

  await env.DB.prepare(
    `INSERT INTO comments (id, thread, chapter, place, quote, prefix, suffix, name, email, body, status, flags, ip_hash, reader, created_at, share, via, account)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, thread, chapter, place, quote, prefix, suffix, name, email, body, status, c.flags, ipHash, reader, created, share, via, account).run();

  waitUntil(notify(env, url.origin, c));
  // a quarantined comment looks like any other waiting comment to the person who sent it
  return json({ ok: true, id, name, via, status: shown ? 'waiting' : 'pending', at: created });
}
