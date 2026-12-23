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
//
// Problem space
//   1. Adam asked that the badge system be kept apart from this repository, so that reading the
//      code here does not show how badges are earned. The page still needs an address on the
//      site's own origin to ask for badges, and that address has to live in this repository,
//      because Cloudflare Pages serves /api/* from the functions/ folder here.
//   2. The private service must not get a web address of its own. An address would be a second
//      door that skips whatever this function does and that anyone could probe at leisure.
//   3. Badges are an extra. A missing, slow or failing badge service must not turn into an error
//      on a page of the book.
//   4. Whatever this function forwards is chosen by a stranger's browser.
//
// Approach
//   1. A door with nothing behind it in this repository. The function does no badge work at all:
//      it picks one of two fixed paths on the service and returns the answer unchanged.
//   2. A service binding. Cloudflare connects this function to the private Worker inside its own
//      network under the name BADGES. The host name in the URL below is never looked up; the
//      binding decides where the request goes. The Worker itself has no route and no workers.dev
//      address.
//   3. Fail quiet. No binding, an exception, or a 5xx from the service all become
//      { ok: true, off: true } with status 200, which the page reads as "show no badges".
//   4. Pass on only what is known. Three named parameters, each cut to 32 characters; everything
//      else in the query is dropped. The service checks their form again.
//   5. Keep the service's cache-control header: it knows which answers are the same for everyone
//      (the marks next to comments) and which belong to one reader (never stored).
import { json } from '../../server/lib.js';

export async function onRequestGet({ request, env }) {
  // No binding (production before go-live, or a local run without the service): badges are off.
  if (!env.BADGES) return json({ ok: true, off: true });
  const from = new URL(request.url).searchParams;
  // Two fixed paths, chosen here. The caller cannot name a path on the service.
  const to = new URL('https://badges.internal/v1/' + (from.has('comments') ? 'comments' : 'reader'));
  // The marks next to comments are the same for everyone and take no parameters. The reader's
  // own badges take the reader id and the two flags; empty values are not forwarded.
  if (!from.has('comments'))
    for (const k of ['reader', 'now', 'seen']) if (from.get(k)) to.searchParams.set(k, from.get(k).slice(0, 32));
  try {
    const r = await env.BADGES.fetch(to.toString());
    // A failing service is the same as no service: the page hides badges instead of showing an error.
    if (r.status >= 500) return json({ ok: true, off: true });
    // 200 and 4xx answers go back as they are, with the service's own caching rule.
    return new Response(r.body, {
      status: r.status,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': r.headers.get('cache-control') || 'no-store' },
    });
  } catch {
    return json({ ok: true, off: true });
  }
}
