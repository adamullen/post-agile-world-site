/* The moderation page's script (site/admin/index.html).
   Need:   one place where the owner and the moderators see every comment and act on it: approve,
           reply, remove, restore, delete, manage who may sign in, and read who did what.
   Input:  GET /admin/api/state (who is signed in, which sign-ins exist) and /admin/api/data
           (comments, votes, people, log, settings, as far as the role allows); the person's clicks;
           ?link=<token> from a sign-in link; #id_token=… when a federated sign-in returns.
   Social: the tab "Social" (admins only) is the place to manage the consent readers give with
           the box "I consent to my comment being shared on social media": who agreed, copy a
           comment as text for a post, note where it was shared, and withdraw a consent when a
           writer asks. It cannot switch a consent on; only the writer's own tick does that.
   Output: the page, drawn with DOM calls only (reader text is never parsed as HTML), and POSTs
           to /admin/api/* for every change. What a role may do is decided on the server; this
           script only hides what the server would refuse. */
(() => {
'use strict';
const app = document.getElementById('app'), meBox = document.getElementById('me');
const el = (tag, props, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
    else if (k in n && k !== 'list') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) n.append(kid);
  return n;
};
const api = async (path, body) => {
  const r = await fetch('/admin/api/' + path, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let d = {};
  try { d = await r.json(); } catch (e) { d = {}; }
  if (!r.ok) throw Object.assign(new Error(d.error || 'That did not work. Try again.'), { status: r.status, data: d });
  return d;
};
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const when = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
const until = (ms) => { const m = Math.round((ms - Date.now()) / 60e3); return m <= 1 ? 'within a minute' : m < 90 ? 'in ' + m + ' minutes' : 'in ' + Math.round(m / 60) + ' hours'; };
const device = () => { const u = navigator.userAgent;
  const os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : 'Device';
  const br = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : '';
  return os + (br ? ', ' + br : ''); };
const hasPasskeys = !!(window.PublicKeyCredential && navigator.credentials);
const OIDC = 'pa-admin-oidc';

let S = null, D = null, tab = 'waiting', query = '', linkToken = '', flash = '';
const can = (what) => !!(S && S.user && S.user.can.includes(what));
const say = (node, text, bad) => { node.textContent = text || ''; node.classList.toggle('bad', !!bad); };
/* runs one action behind a button: locks it, shows the server's words when it fails */
const run = async (btn, msg, fn) => {
  if (btn) btn.disabled = true;
  if (msg) say(msg, '');
  try { await fn(); } catch (e) {
    if (e && e.status === 401 && S && S.user) { S = await api('state'); D = null; draw(); return; }
    if (msg) say(msg, e && e.name === 'NotAllowedError' ? 'That was cancelled or timed out. Try again.' : (e && e.message) || 'That did not work. Try again.', true);
  } finally { if (btn && document.contains(btn)) btn.disabled = false; }
};

/* ---------- signing in ---------- */
const passkeySignIn = async () => {
  const o = await api('login/options', {});
  const cred = await navigator.credentials.get({ publicKey: { challenge: unb64(o.challenge), rpId: o.rpId, userVerification: 'required', timeout: 120000 } });
  const r = cred.response;
  await api('login/verify', { id: cred.id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.authenticatorData), signature: b64(r.signature) });
  await enter();
};
const passkeyAdd = async () => {
  const o = await api('passkey/options', {});
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: unb64(o.challenge), rp: { id: o.rpId, name: o.rpName },
    user: { id: unb64(o.userId), name: o.userName, displayName: o.userName },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    excludeCredentials: o.exclude.map((id) => ({ type: 'public-key', id: unb64(id) })),
    attestation: 'none', timeout: 120000 } });
  const r = cred.response;
  await api('passkey/register', { id: cred.id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.getAuthenticatorData()),
    publicKey: b64(r.getPublicKey()), alg: r.getPublicKeyAlgorithm(), name: device() });
  flash = 'Passkey saved. Next time, choose "Sign in with a passkey".';
  await enter();
};
const federated = async (provider) => {
  const o = await api('login/federated/start', { provider });
  sessionStorage.setItem(OIDC, o.state);
  location.assign(o.url);
};
/* a federated sign-in comes back with the signed token after the # of the address */
const federatedReturn = async () => {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has('id_token') && !h.has('error')) return null;
  history.replaceState(null, '', '/admin/');
  const expected = sessionStorage.getItem(OIDC);
  sessionStorage.removeItem(OIDC);
  if (h.has('error')) return 'That sign-in was cancelled.';
  if (!expected || h.get('state') !== expected) return 'That sign-in did not start on this page. Try again.';
  try { await api('login/federated', { provider: expected.split('.')[0], id_token: h.get('id_token') }); return null; }
  catch (e) { return e.message; }
};

const door = (note) => {
  meBox.textContent = '';
  const msg = el('p', { class: 'msg', role: 'status' });
  if (note) say(msg, note, true);
  const kids = [el('p', { class: 'k' }, 'Moderation'), el('h1', {}, 'Sign in'), el('p', {}, 'This page is for the site owner and the moderators.')];
  const row = el('div', { class: 'row' });
  if (hasPasskeys) row.append(el('button', { type: 'button', on: { click: (e) => run(e.currentTarget, msg, passkeySignIn) } }, 'Sign in with a passkey'));
  for (const p of S.providers) row.append(el('button', { type: 'button', class: 'sec', on: { click: (e) => run(e.currentTarget, msg, () => federated(p.id)) } }, 'Sign in with ' + p.name));
  kids.push(row, msg);
  kids.push(el('p', { class: 'or' }, 'First time, or no passkey on this device'));
  if (S.ownerLink) {
    const m2 = el('p', { class: 'msg', role: 'status' });
    kids.push(el('div', { class: 'row' }, el('button', { type: 'button', class: 'sec', on: { click: (e) => run(e.currentTarget, m2, async () => {
      await api('link', {}); say(m2, 'Sent. The link is in the owner\'s inbox and works for 15 minutes.'); }) } }, 'Email the owner a sign-in link')),
      m2, el('p', { class: 'quiet' }, 'The link goes to the site owner\'s inbox and nowhere else.'));
  }
  kids.push(el('p', { class: 'quiet' }, 'Moderators: ask the owner for a setup link, then add a passkey on this device.'));
  app.replaceChildren(el('div', { class: 'door' }, kids));
};
const redeemView = () => {
  const msg = el('p', { class: 'msg', role: 'status' });
  app.replaceChildren(el('div', { class: 'door' }, el('p', { class: 'k' }, 'Moderation'), el('h1', {}, 'Finish signing in'),
    el('p', {}, 'You opened a sign-in link. It works once.'),
    el('div', { class: 'row' }, el('button', { type: 'button', on: { click: (e) => run(e.currentTarget, msg, async () => {
      const t = linkToken; await api('link/redeem', { token: t }); linkToken = ''; await enter(); }) } }, 'Sign in')), msg,
    el('p', { class: 'quiet' }, el('button', { type: 'button', class: 'link', on: { click: () => { linkToken = ''; draw(); } } }, 'Use another way to sign in'))));
};

/* ---------- the signed-in page ---------- */
const reload = async () => { D = await api('data'); draw(); };
const act = (btn, msg, body) => run(btn, msg, async () => { const y = scrollY; await api('comment', body); await reload(); scrollTo(0, y); });

const STATUS = { pending: 'Waiting', public: 'Approved', quarantined: 'Held as spam', removed: 'Removed' };
const TABS = [['waiting', 'Waiting', 'pending'], ['approved', 'Approved', 'public'], ['spam', 'Held as spam', 'quarantined'], ['removed', 'Removed', 'removed']];

const card = (c, roots) => {
  const root = roots.get(c.thread), isReply = c.thread !== c.id;
  const msg = el('p', { class: 'msg', role: 'status' }), slot = el('div', { class: 'slot' });
  const shown = (c.status === 'public' || (c.status === 'pending' && D.moderation === 'badge')) && root && (root.status === 'public' || (root.status === 'pending' && D.moderation === 'badge'));
  const by = el('p', { class: 'by' }, el('b', {}, c.name),
    c.author === 1 ? el('span', { class: 'tag' }, 'Author') : c.author ? el('span', { class: 'tag' }, 'Moderator') : c.via === 'linkedin' ? el('span', { class: 'tag pending', title: 'Signed in with LinkedIn. LinkedIn does not verify identities.' }, 'LinkedIn') : null,
    el('span', { class: 'tag ' + c.status }, STATUS[c.status] || c.status),
    c.share ? el('span', { class: 'tag pending', title: 'The writer agreed to sharing on social media' }, c.shared_at ? 'Shared' : 'May be shared') : null,
    el('span', {}, when(c.created_at)), el('span', {}, c.place || c.chapter),
    c.up || c.down ? el('span', {}, 'Thumbs: ' + c.up + ' up, ' + c.down + ' down') : null);
  let why = '';
  if (c.status === 'pending') why = D.moderation === 'badge' ? 'On the site with the "Waiting for approval" badge. Approved automatically ' + until(Date.parse(c.created_at) + D.hours * 3600e3) + '.' : 'Hidden until it is approved.';
  else if (c.status === 'quarantined') why = 'Hidden. Held because: ' + (c.flags || 'it looked like spam') + '. Never approved automatically.';
  if (isReply) why = 'Reply in the thread opened by ' + (root ? root.name : 'a deleted comment') + '. ' + (root && root.status === 'removed' ? 'That comment is removed, so this reply does not show. ' : '') + why;

  const openForm = (label, button, start, send) => {
    const ta = el('textarea', { maxLength: 3000, value: start || '' });
    slot.replaceChildren(el('label', {}, label, ta), el('div', { class: 'row' },
      el('button', { type: 'button', on: { click: (e) => act(e.currentTarget, msg, send(ta.value)) } }, button),
      el('button', { type: 'button', class: 'sec', on: { click: () => slot.replaceChildren() } }, 'Cancel')));
    ta.focus();
  };
  const acts = el('div', { class: 'acts' });
  const b = (label, cls, fn) => acts.append(el('button', { type: 'button', class: cls, on: { click: fn } }, label));
  const mayRemove = can('remove') && !(c.author === 1 && S.user.role !== 'admin');
  if (c.status === 'pending' || c.status === 'quarantined') { if (can('approve')) b('Approve', '', (e) => act(e.currentTarget, msg, { id: c.id, action: 'approve' })); }
  if (c.status === 'removed' && can('approve')) b('Restore', '', (e) => act(e.currentTarget, msg, { id: c.id, action: 'approve' }));
  if (c.status !== 'removed' && can('reply')) b(c.status === 'public' ? 'Reply' : 'Approve and reply', 'sec', () =>
    openForm('Your reply, shown on the site as ' + (S.user.owner ? D.authorName + ', author' : S.user.name + ', moderator'), 'Post the reply', '', (v) => ({ id: c.id, action: 'reply', body: v })));
  if (c.author && c.status !== 'removed' && can('edit')) b('Edit', 'sec', () => openForm('Edit this reply', 'Save', c.body, (v) => ({ id: c.id, action: 'edit', body: v })));
  if (c.status !== 'removed' && mayRemove) b('Remove', 'sec', (e) => act(e.currentTarget, msg, { id: c.id, action: 'remove' }));
  if (can('delete')) b('Delete for good', 'danger', (e) => { const t = e.currentTarget;
    if (t.dataset.sure) return act(t, msg, { id: c.id, action: 'delete' });
    t.dataset.sure = '1'; t.textContent = isReply ? 'Click again to delete it for good' : 'Click again: deletes it and its replies for good';
    setTimeout(() => { if (document.contains(t)) { delete t.dataset.sure; t.textContent = 'Delete for good'; } }, 5000); });
  if (shown) acts.append(el('a', { href: '/?comment=' + encodeURIComponent(c.thread) + '#' + encodeURIComponent(c.chapter), target: '_blank', rel: 'noopener' }, 'See it on the site'));

  return el('article', { class: 'c' + (c.author ? ' staff' : '') }, by,
    why ? el('p', { class: 'why' }, why) : null,
    el('blockquote', { class: 'q', title: c.quote }, c.quote.length > 260 ? c.quote.slice(0, 260) + '…' : c.quote),
    el('p', { class: 'body' }, c.body),
    c.email ? el('p', { class: 'why' }, 'Their email, not shown on the site: ', el('a', { href: 'mailto:' + c.email }, c.email)) : null,
    acts, msg, slot);
};

const commentsView = (status) => {
  const roots = new Map(D.comments.filter((c) => c.thread === c.id).map((c) => [c.id, c]));
  const q = query.trim().toLowerCase();
  const list = D.comments.filter((c) => c.status === status && (!q || [c.name, c.body, c.quote, c.place, c.email || ''].join('\n').toLowerCase().includes(q)));
  const empty = { pending: 'Nothing is waiting.', public: 'No approved comments yet.', quarantined: 'Nothing is held as spam.', removed: 'Nothing has been removed.' }[status];
  return [el('div', { class: 'tools' },
      el('input', { type: 'search', placeholder: 'Search names and text', value: query, 'aria-label': 'Search comments', on: { input: (e) => { query = e.target.value; const box = document.getElementById('list'); box.replaceWith(listBox()); } } }),
      el('button', { type: 'button', class: 'sec', on: { click: (e) => run(e.currentTarget, null, reload) } }, 'Refresh')),
    listBox()];
  function listBox() {
    const qq = query.trim().toLowerCase();
    const rows = D.comments.filter((c) => c.status === status && (!qq || [c.name, c.body, c.quote, c.place, c.email || ''].join('\n').toLowerCase().includes(qq)));
    return el('div', { id: 'list' }, rows.length ? rows.map((c) => card(c, roots)) : el('p', { class: 'empty' }, qq ? 'Nothing matches that search.' : empty));
  }
};

/* ---------- Social: comments whose writers agreed to sharing on social media ---------- */
/* the text for a post: the comment, who said it and the passage. No link: the owner adds links himself. */
const postText = (c) => '"' + c.body + '"\n\n' + (c.name === 'Anonymous' ? 'A reader' : c.name) + ', on this passage from ' + (c.place || 'the book') + ':\n"' + c.quote + '"';
const threadLink = (c) => location.origin + '/?comment=' + encodeURIComponent(c.thread) + '#' + encodeURIComponent(c.chapter);
const socialCard = (c) => {
  const msg = el('p', { class: 'msg', role: 'status' }), slot = el('div', { class: 'slot' });
  const acts = el('div', { class: 'acts' });
  const b = (label, cls, fn) => acts.append(el('button', { type: 'button', class: cls, on: { click: fn } }, label));
  /* copies, and also shows the text so it can be selected by hand where copying is blocked */
  const copy = (text) => async () => {
    const box = el('textarea', { readOnly: true, value: text, rows: Math.min(10, text.split('\n').length + 3) });
    slot.replaceChildren(box);
    try { await navigator.clipboard.writeText(text); say(msg, 'Copied.'); } catch (e) { box.select(); say(msg, 'Select the text and copy it.'); }
  };
  b('Copy for a post', '', copy(postText(c)));
  b('Copy link', 'sec', copy(threadLink(c)));
  if (!c.shared_at) {
    if (c.status === 'public') b('Mark as shared', 'sec', () => {
      const note = el('input', { maxLength: 200, placeholder: 'For example: LinkedIn post, 7 January' });
      slot.replaceChildren(el('label', {}, 'Where it was shared (optional)', note), el('div', { class: 'row' },
        el('button', { type: 'button', on: { click: (e) => act(e.currentTarget, msg, { id: c.id, action: 'share-mark', note: note.value }) } }, 'Save'),
        el('button', { type: 'button', class: 'sec', on: { click: () => slot.replaceChildren() } }, 'Cancel')));
      note.focus();
    });
  } else b('Not shared after all', 'sec', (e) => act(e.currentTarget, msg, { id: c.id, action: 'share-unmark' }));
  if (c.share) b('Withdraw consent', 'danger', (e) => { const t = e.currentTarget;
    if (t.dataset.sure) return act(t, msg, { id: c.id, action: 'share-withdraw' });
    t.dataset.sure = '1'; t.textContent = 'Click again: the writer no longer agrees';
    setTimeout(() => { if (document.contains(t)) { delete t.dataset.sure; t.textContent = 'Withdraw consent'; } }, 5000); });
  return el('article', { class: 'c' },
    el('p', { class: 'by' }, el('b', {}, c.name), c.via === 'linkedin' ? el('span', { class: 'tag pending' }, 'LinkedIn') : null,
      c.status !== 'public' ? el('span', { class: 'tag ' + c.status }, STATUS[c.status] || c.status) : null,
      !c.share ? el('span', { class: 'tag off' }, 'Consent withdrawn') : null,
      el('span', {}, when(c.created_at)), el('span', {}, c.place || c.chapter), c.up || c.down ? el('span', {}, 'Thumbs: ' + c.up + ' up, ' + c.down + ' down') : null),
    c.shared_at ? el('p', { class: 'why' }, 'Shared on ' + when(c.shared_at) + (c.shared_note ? ': ' + c.shared_note : '.') + (!c.share ? ' The writer has since withdrawn consent, so take the post down.' : '')) : null,
    el('blockquote', { class: 'q', title: c.quote }, c.quote.length > 260 ? c.quote.slice(0, 260) + '…' : c.quote),
    el('p', { class: 'body' }, c.body), acts, msg, slot);
};
const socialView = () => {
  const readers = D.comments.filter((c) => !c.author), agreed = readers.filter((c) => c.share);
  const ready = agreed.filter((c) => c.status === 'public' && !c.shared_at), done = D.comments.filter((c) => c.shared_at);
  const waiting = agreed.filter((c) => c.status === 'pending' && !c.shared_at).length;
  return [el('p', { class: 'quiet' }, agreed.length + ' of ' + readers.length + ' reader comments carry the tick "I consent to my comment being shared on social media". Only admins see this tab. A consent can be withdrawn here; it cannot be given here.'),
    el('h2', {}, 'Ready to share'),
    ready.length ? ready.map(socialCard) : el('p', { class: 'empty' }, 'No approved comment with consent is waiting to be shared.'),
    waiting ? el('p', { class: 'quiet' }, waiting + (waiting === 1 ? ' more comment with consent is' : ' more comments with consent are') + ' still waiting for approval. Approved ones move up here.') : null,
    el('h2', {}, 'Shared'),
    done.length ? done.map(socialCard) : el('p', { class: 'empty' }, 'Nothing is marked as shared yet.')].flat().filter(Boolean);
};

const votesView = () => [el('h2', {}, 'Most voted passages'),
  D.votes.length ? el('div', { class: 'scroll' }, el('table', { class: 'cards' }, el('thead', {}, el('tr', {}, el('th', {}, 'Up'), el('th', {}, 'Down'), el('th', {}, 'Chapter'), el('th', {}, 'Passage'))),
    el('tbody', {}, D.votes.map((v) => el('tr', {}, el('td', { 'data-l': 'Up' }, String(v.up)), el('td', { 'data-l': 'Down' }, String(v.down)),
      el('td', {}, el('a', { href: '/#' + encodeURIComponent(v.chapter), target: '_blank', rel: 'noopener' }, v.chapter.replace('book-', ''))),
      el('td', {}, v.quote.length > 240 ? v.quote.slice(0, 240) + '…' : v.quote))))))
  : el('p', { class: 'empty' }, 'No votes yet.')];

const ROLE = { admin: 'Admin', moderator: 'Moderator' };
const personForm = (p, done) => {
  const msg = el('p', { class: 'msg', role: 'status' });
  const name = el('input', { value: p ? p.name : '', maxLength: 60, autocomplete: 'off' });
  const email = el('input', { type: 'email', value: p ? p.email : '', maxLength: 200, autocomplete: 'off' });
  const role = el('select', {}, Object.entries(ROLE).map(([v, t]) => el('option', { value: v, selected: p ? p.role === v : v === 'moderator' }, t)));
  const active = el('input', { type: 'checkbox', checked: p ? !!p.active : true });
  const locked = p && (p.id === 'owner' || p.id === S.user.id);
  if (locked) { role.disabled = true; active.disabled = true; }
  return el('div', { class: 'box' }, el('div', { class: 'grid' },
      el('label', {}, 'Name, shown on their public replies', name),
      el('label', {}, 'Email of the account they sign in with (Google), if any', email),
      el('label', {}, 'Role', role),
      el('label', { class: 'choice' }, active, el('span', {}, el('b', {}, 'May sign in'), 'Untick to lock them out without removing them.'))),
    el('div', { class: 'row' },
      el('button', { type: 'button', on: { click: (e) => run(e.currentTarget, msg, async () => {
        await api('people/save', { id: p ? p.id : '', name: name.value, email: email.value, role: role.value, active: active.checked }); await reload(); }) } }, p ? 'Save' : 'Add this person'),
      done ? el('button', { type: 'button', class: 'sec', on: { click: done } }, 'Cancel') : null), msg);
};
const peopleView = () => {
  const out = el('div', {});
  const rows = D.people.map((p) => {
    const slot = el('td', { colSpan: 6 }), slotRow = el('tr', { hidden: true }, slot), msg = el('span', { class: 'msg', role: 'status' });
    const show = (node) => { slot.replaceChildren(node); slotRow.hidden = false; };
    const acts = el('div', { class: 'acts' },
      el('button', { type: 'button', class: 'link', on: { click: () => show(personForm(p, () => { slotRow.hidden = true; })) } }, 'Edit'),
      p.active ? el('button', { type: 'button', class: 'link', on: { click: (e) => run(e.currentTarget, msg, async () => {
        const r = await api('people/link', { id: p.id }); const box = el('input', { readOnly: true, value: r.url, 'aria-label': 'Setup link' });
        const m = el('p', { class: 'msg', role: 'status' });
        show(el('div', { class: 'box' }, el('p', {}, 'Send this link to ' + p.name + ' yourself. It works once, within ' + r.hours + ' hours, and signs them in so they can add a passkey.'),
          el('div', { class: 'copy' }, box, el('button', { type: 'button', on: { click: async () => { try { await navigator.clipboard.writeText(r.url); say(m, 'Copied.'); } catch (x) { box.select(); say(m, 'Select the link and copy it.'); } } } }, 'Copy')), m)); }) } }, 'Setup link') : null,
      p.id !== 'owner' && p.id !== S.user.id ? el('button', { type: 'button', class: 'link', on: { click: (e) => { const t = e.currentTarget;
        if (t.dataset.sure) return run(t, msg, async () => { await api('people/remove', { id: p.id }); await reload(); });
        t.dataset.sure = '1'; t.textContent = 'Click again to remove'; setTimeout(() => { if (document.contains(t)) { delete t.dataset.sure; t.textContent = 'Remove'; } }, 5000); } } }, 'Remove') : null, msg);
    return [el('tr', {}, el('td', {}, el('b', {}, p.name), p.id === 'owner' ? ' (owner)' : ''), el('td', { 'data-l': 'Role' }, ROLE[p.role] || p.role, p.active ? '' : ' ', p.active ? null : el('span', { class: 'tag off' }, 'Locked out')),
      el('td', { 'data-l': 'Sign-in email' }, p.email || 'none'), el('td', { 'data-l': 'Passkeys' }, String(p.passkeys)), el('td', { 'data-l': 'Last sign-in' }, p.last_seen ? when(p.last_seen) : 'never'), el('td', {}, acts)), slotRow];
  });
  out.append(el('p', { class: 'note' }, 'Admins can do everything here. Moderators can approve, remove, restore and reply under their own name with a "Moderator" tag. They cannot see commenters\' email addresses, delete for good, change settings or manage people.'),
    el('div', { class: 'scroll' }, el('table', { class: 'cards' }, el('thead', {}, el('tr', {}, ['Name', 'Role', 'Sign-in email', 'Passkeys', 'Last sign-in', ''].map((t) => el('th', {}, t)))), el('tbody', {}, rows))),
    el('h2', {}, 'Add a person'),
    el('p', { class: 'quiet' }, S.providers.length ? 'With an email address they can sign in with ' + S.providers.map((x) => x.name).join(' or ') + ' right away. Without one, make them a setup link after adding them.' : 'After adding them, make them a setup link so they can add a passkey.'),
    personForm(null));
  return [out];
};

const LOG = { approve: 'approved', restore: 'restored', remove: 'removed', reply: 'replied', edit: 'edited a reply', delete: 'deleted for good', settings: 'changed a setting', 'share.mark': 'marked as shared', 'share.unmark': 'took back a shared mark', 'share.withdraw': 'withdrew a consent', 'person.add': 'added a person', 'person.change': 'changed a person', 'person.remove': 'removed a person', 'person.link': 'made a setup link', 'passkey.add': 'added a passkey', 'passkey.remove': 'removed a passkey', 'signin.link': 'signed in with a link' };
const logView = () => [D.log.length ? el('div', { class: 'scroll' }, el('table', { class: 'cards' }, el('thead', {}, el('tr', {}, ['When', 'Who', 'What', 'Detail'].map((t) => el('th', {}, t)))),
  el('tbody', {}, D.log.map((l) => el('tr', {}, el('td', {}, when(l.at)), el('td', { 'data-l': 'Who' }, l.user_name), el('td', { 'data-l': 'What' }, LOG[l.action] || l.action), el('td', {}, l.action === 'settings' ? l.target + ': ' + l.detail : l.detail))))))
  : el('p', { class: 'empty' }, 'Nothing has been done here yet.')];

const youView = () => {
  const out = [];
  const m1 = el('p', { class: 'msg', role: 'status' });
  const choice = (value, title, text) => el('label', { class: 'choice' },
    el('input', { type: 'radio', name: 'mod', value, checked: D.moderation === value, disabled: !can('settings'), on: { change: (e) => run(null, m1, async () => { await api('settings', { moderation: e.target.value }); await reload(); }) } }),
    el('span', {}, el('b', {}, title), text));
  /* the switch for the whole feature on this site; the test site and the live site each have their own */
  const m0 = el('p', { class: 'msg', role: 'status' });
  const sw = (value, title, text) => el('label', { class: 'choice' },
    el('input', { type: 'radio', name: 'onoff', value, checked: (D.commentsOn ? 'on' : 'off') === value, disabled: !can('settings'), on: { change: (e) => run(null, m0, async () => { await api('settings', { comments: e.target.value }); await reload(); }) } }),
    el('span', {}, el('b', {}, title), text));
  out.push(el('h2', {}, 'Comments on ' + location.hostname), el('div', { class: 'box' },
    sw('on', 'On', 'Readers can vote and comment, and highlights and invitations show.'),
    sw('off', 'Off', 'No highlights, thumbs, comments or invitations on the site. Stored comments are kept, and this page keeps working.'),
    el('p', { class: 'quiet' }, 'This switch is for ' + location.hostname + ' only.' + (can('settings') ? ' A change shows on the site within a minute.' : ' Only an admin can change it.')), m0));
  out.push(el('h2', {}, 'New comments'), el('div', { class: 'box' },
    choice('badge', 'Show them at once with a "Waiting for approval" badge', 'A comment is approved automatically after ' + D.hours + ' hours unless someone approves or removes it first.'),
    choice('hold', 'Hide them until someone approves them', 'Nothing is approved automatically. Use this during a wave of unwanted comments.'),
    el('p', { class: 'quiet' }, 'Suspected spam is hidden either way and is never approved automatically.' + (can('settings') ? '' : ' Only an admin can change this.')), m1));

  const m2 = el('p', { class: 'msg', role: 'status' });
  out.push(el('h2', {}, 'Your passkeys'), el('div', { class: 'box' },
    D.passkeys.length ? el('table', {}, el('tbody', {}, D.passkeys.map((k) => el('tr', {}, el('td', {}, el('b', {}, k.name)), el('td', {}, 'added ' + when(k.created_at)), el('td', {}, k.last_used ? 'last used ' + when(k.last_used) : 'not used yet'),
      el('td', {}, el('button', { type: 'button', class: 'link', on: { click: (e) => run(e.currentTarget, m2, async () => { await api('passkey/remove', { id: k.id }); S = await api('state'); await reload(); }) } }, 'Remove'))))))
      : el('p', {}, 'You have no passkey yet.'),
    hasPasskeys ? el('div', { class: 'row' }, el('button', { type: 'button', on: { click: (e) => run(e.currentTarget, m2, passkeyAdd) } }, 'Add a passkey on this device')) : el('p', { class: 'quiet' }, 'This browser does not support passkeys.'), m2));

  const m3 = el('p', { class: 'msg', role: 'status' });
  const out2 = (all) => (e) => run(e.currentTarget, m3, async () => { await api('signout', { all }); S = await api('state'); D = null; draw(); });
  out.push(el('h2', {}, 'Signing out'), el('div', { class: 'row' }, el('button', { type: 'button', class: 'sec', on: { click: out2(false) } }, 'Sign out here'),
    el('button', { type: 'button', class: 'sec', on: { click: out2(true) } }, 'Sign out on every device')), m3);
  return out;
};

const appView = () => {
  const u = S.user;
  meBox.replaceChildren(el('span', {}, u.name + ' · ' + (ROLE[u.role] || u.role)), el('button', { type: 'button', class: 'link', on: { click: async () => { try { await api('signout', {}); } catch (e) { /* signed out anyway */ } S = await api('state'); D = null; draw(); } } }, 'Sign out'));
  const count = (st) => D.comments.filter((c) => c.status === st).length;
  const tabs = TABS.map(([id, label, st]) => [id, label, st === 'pending' || st === 'quarantined' ? count(st) : 0]);
  if (can('social')) tabs.push(['social', 'Social', D.comments.filter((c) => c.share && c.status === 'public' && !c.shared_at).length]);
  tabs.push(['votes', 'Votes', 0]);
  if (can('people')) tabs.push(['people', 'People', 0]);
  if (can('log')) tabs.push(['log', 'Log', 0]);
  tabs.push(['you', 'Settings', 0]);
  if (!tabs.some((t) => t[0] === tab)) tab = 'waiting';
  const bar = el('div', { class: 'tabs', role: 'tablist' }, tabs.map(([id, label, n]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === id), on: { click: () => { tab = id; query = ''; draw(); } } }, label, n ? el('span', { class: 'n' }, String(n)) : null)));
  const st = (TABS.find((t) => t[0] === tab) || [])[2];
  const body = st ? commentsView(st) : tab === 'social' ? socialView() : tab === 'votes' ? votesView() : tab === 'people' ? peopleView() : tab === 'log' ? logView() : youView();
  const top = [];
  if (flash) { top.push(el('p', { class: 'note', role: 'status' }, flash)); flash = ''; }
  if (!u.passkeys && hasPasskeys && tab !== 'you') {
    const m = el('p', { class: 'msg', role: 'status' });
    top.push(el('div', { class: 'note hot' }, el('p', {}, 'You have no passkey yet. Add one, and next time you sign in with your fingerprint, face or screen lock.'),
      el('button', { type: 'button', on: { click: (e) => run(e.currentTarget, m, passkeyAdd) } }, 'Add a passkey on this device'), m));
  }
  app.replaceChildren(...top, bar, ...body);
};

const draw = () => { if (linkToken) return redeemView(); if (!S || !S.user) return door(); if (!D) return; appView(); };
const enter = async () => { S = await api('state'); if (S.user) D = await api('data'); draw(); };

(async () => {
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('link')) { linkToken = q.get('link'); history.replaceState(null, '', '/admin/'); }
    const note = await federatedReturn();
    S = await api('state');
    if (S.user && !linkToken) D = await api('data');
    if (linkToken) redeemView(); else if (S.user) appView(); else door(note);
  } catch (e) {
    app.replaceChildren(el('p', { class: 'note hot' }, 'The moderation page could not load. Reload to try again.'));
  }
})();
})();
