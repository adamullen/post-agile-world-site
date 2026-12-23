// The moderation page, opened from the links in the comment emails.
//
// Need:   the site owner has to approve, remove and answer a comment straight from its email,
//         without signing in. The full moderation page with sign-in and roles is /admin/ (server/admin.js).
// Input:  a link from a comment email (id and signature in the address), then the page's own buttons.
// Output: an HTML page; a button changes the comment's status in D1 or adds the author's public reply.
//
// GET  /api/moderate?id=…&t=…      one comment: publish it, remove it, or reply in public as the author
// GET  /api/moderate?queue=1&t=…   everything waiting, and the latest public comments
// POST /api/moderate               the buttons on those pages
// The t value is a signature made with MOD_SECRET, so only someone holding the email can act.
import { LIMITS, esc, clean, newId, sameToken, modToken, queueToken } from '../../server/lib.js';

const page = (title, inner, status = 200) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer"><title>${esc(title)}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#fafaf7;color:#111;font:17px/1.5 Inter,Helvetica,Arial,sans-serif}
main{max-width:720px;margin:0 auto;padding:28px 20px 72px}
h1{font:900 34px/1 Archivo,Arial,sans-serif;letter-spacing:-.02em;margin:0 0 20px}
h2{font:900 22px/1.1 Archivo,Arial,sans-serif;margin:36px 0 12px}
.k{font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;margin:0 0 8px}
.k::before{content:"";display:inline-block;width:14px;height:14px;background:#ff4a1c;margin-right:8px;vertical-align:-2px}
blockquote{margin:0 0 16px;padding:10px 14px;border-left:6px solid #ff4a1c;background:#f0f0eb;color:#44443f}
.c{border:2px solid #111;padding:14px 16px;margin:0 0 12px}.c.this{border-width:2px 2px 2px 6px}
.c p{margin:0 0 8px;white-space:pre-wrap;overflow-wrap:anywhere}.m{color:#5c5c57;font-size:14px;margin:0}
.st{display:inline-block;background:#111;color:#fafaf7;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;padding:4px 8px;margin-left:6px}
.st.public{background:#ff4a1c;color:#111}
form{margin:0}.row{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0}
button{min-height:48px;padding:0 18px;border:2px solid #111;background:#111;color:#fafaf7;font:700 16px Inter,Arial,sans-serif;cursor:pointer}
button.sec{background:transparent;color:#111}button:hover{background:#ff4a1c;color:#111}
textarea{display:block;width:100%;min-height:130px;border:2px solid #111;background:#fff;font:16px/1.5 Inter,Arial,sans-serif;padding:10px;margin:6px 0 10px}
label{font-weight:700;font-size:15px}a{color:#111}.note{background:#f0f0eb;padding:10px 14px;margin:0 0 20px;border-left:6px solid #111}
li{margin:0 0 10px}
</style></head><body><main>${inner}</main></body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex' } }
  );

const denied = () => page('Not available', '<p class="k">Comments</p><h1>This link does not work</h1><p>Open the link from the comment email again. If it still fails, the signing secret was changed after that email was sent.</p>', 403);
const when = (iso) => String(iso || '').replace('T', ' ').slice(0, 16) + ' UTC';
const STATE = { pending: 'waiting', public: 'public', quarantined: 'quarantined', removed: 'removed' };
const DONE = { publish: 'Approved. It is on the site without the badge.', remove: 'Removed. It is no longer on the site.', reply: 'Your reply is on the site.', empty: 'Write a reply first.' };

export async function onRequestGet({ request, env }) {
  if (!env.DB || !env.MOD_SECRET) return page('Not set up', '<h1>Moderation is not set up</h1>', 503);
  const url = new URL(request.url);
  const t = url.searchParams.get('t');

  if (url.searchParams.get('queue')) {
    if (!sameToken(t, await queueToken(env))) return denied();
    const waiting = (await env.DB.prepare("SELECT id, name, place, body, status, created_at FROM comments WHERE status IN ('pending','quarantined') ORDER BY created_at DESC LIMIT 200").all()).results;
    const recent = (await env.DB.prepare("SELECT id, name, place, body, status, created_at FROM comments WHERE status = 'public' ORDER BY created_at DESC LIMIT 30").all()).results;
    const item = async (c) =>
      `<li><a href="/api/moderate?id=${c.id}&t=${await modToken(env, c.id)}"><b>${esc(c.name)}</b> on ${esc(c.place || '')}</a> <span class="st ${c.status}">${STATE[c.status]}</span><br><span class="m">${esc(c.body.slice(0, 160))}${c.body.length > 160 ? '…' : ''} · ${when(c.created_at)}</span></li>`;
    const list = async (rows) => (rows.length ? `<ul>${(await Promise.all(rows.map(item))).join('')}</ul>` : '<p class="m">Nothing here.</p>');
    const voted = (await env.DB.prepare(
      `SELECT p.chapter, p.quote, SUM(v.value = 1) AS up, SUM(v.value = -1) AS down FROM passages p JOIN votes v ON v.key = p.key
       GROUP BY p.key ORDER BY COUNT(*) DESC LIMIT 30`
    ).all()).results;
    const votes = voted.length
      ? `<ul>${voted.map((v) => `<li><b>${v.up} up, ${v.down} down</b> · <a href="/#${esc(v.chapter)}">${esc(v.chapter.replace('book-', ''))}</a><br><span class="m">${esc(v.quote.slice(0, 220))}${v.quote.length > 220 ? '…' : ''}</span></li>`).join('')}</ul>`
      : '<p class="m">No votes yet.</p>';
    return page('Comments waiting', `<p class="k">Comments</p><h1>Waiting for you</h1>${await list(waiting)}<h2>Latest public</h2>${await list(recent)}<h2>Most voted passages</h2>${votes}`);
  }

  const id = url.searchParams.get('id') || '';
  if (!/^[a-f0-9]{16}$/.test(id) || !sameToken(t, await modToken(env, id))) return denied();
  const c = await env.DB.prepare('SELECT * FROM comments WHERE id = ?').bind(id).first();
  if (!c) return page('Gone', '<h1>That comment no longer exists</h1>', 404);
  const thread = (await env.DB.prepare("SELECT id, name, body, status, author, created_at FROM comments WHERE thread = ? AND status != 'removed' ORDER BY created_at").bind(c.thread).all()).results;
  const done = DONE[url.searchParams.get('done')] || '';
  const hidden = `<input type="hidden" name="id" value="${id}"><input type="hidden" name="t" value="${esc(t)}">`;
  const site = `${url.origin}/?comment=${c.thread}#${c.chapter}`;
  const others = thread.filter((x) => x.id !== c.id);

  return page(
    `Comment from ${c.name}`,
    `<p class="k">Comment · ${esc(c.place || c.chapter)}</p>
<h1>${esc(c.name)} <span class="st ${c.status}">${STATE[c.status]}</span></h1>
${done ? `<p class="note">${esc(done)}</p>` : ''}
<blockquote>${esc(c.quote)}</blockquote>
<div class="c this"><p>${esc(c.body)}</p><p class="m">${when(c.created_at)}${c.email ? ` · <a href="mailto:${esc(c.email)}">${esc(c.email)}</a> (not shown on the site)` : ' · no email left'}${c.flags ? ` · held because: ${esc(c.flags)}` : ''}</p></div>
<form method="post" action="/api/moderate" class="row">${hidden}
${c.status !== 'public' ? '<button name="action" value="publish">Approve</button>' : ''}
${c.status !== 'removed' ? `<button class="sec" name="action" value="remove">${c.status === 'public' ? 'Remove from the site' : 'Remove'}</button>` : ''}
</form>
<p>${c.status === 'public' || c.status === 'pending' ? `<a href="${esc(site)}">See it on the site</a> · ` : ''}<a href="/admin/">The moderation page</a></p>
${others.length ? `<h2>The rest of the thread</h2>${others.map((x) => `<div class="c"><p>${esc(x.body)}</p><p class="m"><b>${esc(x.name)}</b>${x.author ? ' · author' : ''} · ${when(x.created_at)} <span class="st ${x.status}">${STATE[x.status]}</span></p></div>`).join('')}` : ''}
<h2>Reply in public</h2>
<form method="post" action="/api/moderate">${hidden}
<label for="body">Your reply, shown on the site as ${esc(env.AUTHOR_NAME || 'Adam Mullen')}, author</label>
<textarea id="body" name="body" maxlength="${LIMITS.body}"></textarea>
<button name="action" value="reply">${c.status === 'public' ? 'Post the reply' : 'Approve the comment and post the reply'}</button>
</form>`
  );
}

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.MOD_SECRET) return page('Not set up', '<h1>Moderation is not set up</h1>', 503);
  const url = new URL(request.url);
  // no Origin check here: the page sends no referrer, so the browser reports the origin as "null".
  // The signed t value is what authorizes the action.
  const f = await request.formData();
  const id = String(f.get('id') || ''), t = String(f.get('t') || ''), action = String(f.get('action') || '');
  if (!/^[a-f0-9]{16}$/.test(id) || !sameToken(t, await modToken(env, id))) return denied();
  const c = await env.DB.prepare('SELECT * FROM comments WHERE id = ?').bind(id).first();
  if (!c) return page('Gone', '<h1>That comment no longer exists</h1>', 404);
  const now = new Date().toISOString();
  const set = (status) => env.DB.prepare('UPDATE comments SET status = ?, decided_at = ? WHERE id = ?').bind(status, now, id).run();
  let done = action;

  if (action === 'publish') await set('public');
  else if (action === 'remove') await set('removed');
  else if (action === 'reply') {
    const body = clean(f.get('body'), LIMITS.body, true);
    if (!body) done = 'empty';
    else {
      if (c.status !== 'public') await set('public');
      await env.DB.prepare(
        `INSERT INTO comments (id, thread, chapter, place, quote, prefix, suffix, name, body, status, author, mailed, created_at, decided_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'public', 1, 1, ?, ?)`
      ).bind(newId(), c.thread, c.chapter, c.place, c.quote, c.prefix, c.suffix, env.AUTHOR_NAME || 'Adam Mullen', body, now, now).run();
    }
  } else return denied();

  return Response.redirect(`${url.origin}/api/moderate?id=${id}&t=${t}&done=${done}`, 303);
}
