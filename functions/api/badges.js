// GET /api/badges             the badges of the reader in this browser
// GET /api/badges?comments=1  the badges to draw next to public comments
//
// Need:   Adam asked (2026-12-23) for badges for readers who take part, with the badge system kept
//         apart from this public repository so that nobody can read how badges are earned and play
//         to it. This function is only the door: it hands the request to the private badge service
//         and returns its answer. No rule, threshold or badge text lives in this repository.
// Input:  GET with optional reader=<16 hex, the id this browser keeps for its thumbs>,
//         now=1 (count me again, sent after a vote or a comment) and seen=1 (I have seen my new badges),
//         or comments=1. Binding BADGES: the private Worker, a service binding. Without it badges are off.
// Output: the service's JSON, passed through:
//           reader    { ok, badges: [{ id, name, line, shape, tier, at, fresh }], locked: [{ name, line, shape, tier }], total }
//           comments  { ok, by: { <comment id>: [badge id] }, badges: { <badge id>: { name, line, shape, tier } } }
//         or { ok: true, off: true } when the service is not bound or does not answer; the page then shows no badges.
import { json } from '../../server/lib.js';

export async function onRequestGet({ request, env }) {
  if (!env.BADGES) return json({ ok: true, off: true });
  const from = new URL(request.url).searchParams;
  const to = new URL('https://badges.internal/v1/' + (from.has('comments') ? 'comments' : 'reader'));
  if (!from.has('comments'))
    for (const k of ['reader', 'now', 'seen']) if (from.get(k)) to.searchParams.set(k, from.get(k).slice(0, 32));
  try {
    const r = await env.BADGES.fetch(to.toString());
    if (r.status >= 500) return json({ ok: true, off: true });
    return new Response(r.body, {
      status: r.status,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': r.headers.get('cache-control') || 'no-store' },
    });
  } catch {
    return json({ ok: true, off: true });
  }
}
