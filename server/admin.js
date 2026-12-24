// The moderation page's server side: who may sign in (authentication), what each role may do
// (authorization), and the actions themselves. The page is site/admin/ and talks to /admin/api/*.
//
// Need:   Adam asked (2026-12-23) for a private page to moderate, answer and delete comments,
//         signed in with a passkey or his Google login, and then for more moderators who sign in
//         with federated logins and hold fewer rights than he does.
// Input:  requests under /admin/api/ (functions/admin/api/[[path]].js hands them to handle()),
//         the tables at the end of server/schema.sql, and these bindings besides those in lib.js:
//           GOOGLE_CLIENT_ID  OAuth client id of the Google sign-in app; Google sign-in is on when set
//           OIDC_EXTRA        optional JSON list of further OpenID Connect providers, each
//                             { id, name, clientId, authorize, jwks, issuers: [..] } (see PROVIDERS)
// Output: JSON. Signing in sets a session cookie; every change is written to the admin_log table.
//
// Sharing on social media (added 2026-12-24). Adam asked for a consent checkbox on the comment form
// and "a simple back end system for managing it", private to him. The answer is comments.share.
// The right "social" (admins only) shows who agreed and allows three actions on a comment, all
// through POST comment: share-mark { note } records that it was shared and where, share-unmark
// takes that record back, share-withdraw sets the consent to "no" when a writer changes their mind.
// Nothing here can switch a consent on: only the writer's own tick does that.
//
// Ways to sign in:
//   passkey     WebAuthn. Only the public key is stored. Anyone on the list can add one once signed in.
//   link        a one-time link. The owner's is emailed through the mailer Worker, which can only
//               write to the owner's inbox. An admin can make one for another person to hand over
//               (so that person can add a passkey).
//   federated   an OpenID Connect provider (Google) vouches for an email address; that address has
//               to belong to an active person on the list. No client secret is needed: the provider
//               returns a signed ID token to the page, and the signature is checked here.
import { LIMITS, json, esc, clean, newId, moderationMode, autoHours, settle, commentsOn } from './lib.js';

// What each role may do. A new role is one more line here.
export const CAN = {
  admin: ['view', 'approve', 'remove', 'reply', 'edit', 'delete', 'emails', 'settings', 'people', 'log', 'social'],
  moderator: ['view', 'approve', 'remove', 'reply'],
};
const can = (me, what) => !!me && (CAN[me.role] || []).includes(what);

const COOKIE = '__Host-pa_admin';
const OWNER = 'owner';
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const b64u = (buf) => {
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64u = (str) => {
  const bin = atob(String(str || '').replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const sha = async (d) => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof d === 'string' ? enc.encode(d) : d));
const shaHex = async (d) => hex(await sha(d));
const rand = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const iso = (ms = Date.now()) => new Date(ms).toISOString();
const bad = (error, status = 400, extra = {}) => json({ error, ...extra }, status);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// The passkeys belong to the site's own domain, so one works on postagile.net and www.postagile.net.
// Problem: a device keeps one passkey per domain and person. A second deployment under the same
// domain with its own database (the test site, test.postagile.net) would ask for a passkey for
// "postagile.net" and "owner" too, and the device would put it in place of the live site's passkey,
// which the live database then no longer knows. Approach: such a deployment names its own passkey
// domain in PASSKEY_DOMAIN (the test site: test.postagile.net), so its passkeys are separate ones.
// Input: the request's host, PASSKEY_DOMAIN, else MAIL_DOMAIN. Output: { id, origin } for WebAuthn.
function relyingParty(request, env) {
  const url = new URL(request.url);
  const domain = (env.PASSKEY_DOMAIN || env.MAIL_DOMAIN || 'postagile.net').toLowerCase();
  const host = url.hostname.toLowerCase();
  return { id: host === domain || host.endsWith('.' + domain) ? domain : host, origin: url.origin };
}

// ---------- federated login (OpenID Connect, ID token returned to the page) ----------
export function PROVIDERS(env) {
  const list = [];
  if (env.GOOGLE_CLIENT_ID)
    list.push({
      id: 'google', name: 'Google', clientId: env.GOOGLE_CLIENT_ID,
      authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
      jwks: 'https://www.googleapis.com/oauth2/v3/certs',
      issuers: ['https://accounts.google.com', 'accounts.google.com'],
    });
  try {
    for (const p of JSON.parse(env.OIDC_EXTRA || '[]'))
      if (p && /^[a-z0-9-]{2,20}$/.test(p.id) && p.clientId && p.authorize && p.jwks && Array.isArray(p.issuers)) list.push(p);
  } catch { /* a broken OIDC_EXTRA adds no provider */ }
  return list;
}

// Checks an ID token: signature against the provider's published keys, then who it is for and
// whether it is still valid. Returns its claims or throws with the reason.
export async function verifyIdToken(token, { keys, audience, issuers, now = Date.now() }) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('not a token');
  const dec = (p) => JSON.parse(new TextDecoder().decode(unb64u(p)));
  const head = dec(parts[0]), claims = dec(parts[1]);
  if (head.alg !== 'RS256') throw new Error('unexpected signing method');
  const jwk = (keys || []).find((k) => k.kid === head.kid && k.kty === 'RSA');
  if (!jwk) throw new Error('signing key not found');
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(parts[2]), enc.encode(parts[0] + '.' + parts[1]));
  if (!ok) throw new Error('bad signature');
  if (!issuers.includes(claims.iss)) throw new Error('wrong issuer');
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(audience) || (aud.length > 1 && claims.azp !== audience)) throw new Error('made for another app');
  const sec = now / 1000;
  if (typeof claims.exp !== 'number' || claims.exp < sec - 60) throw new Error('expired');
  if (typeof claims.iat === 'number' && claims.iat > sec + 300) throw new Error('issued in the future');
  return claims;
}

// ---------- passkeys (WebAuthn) ----------
// An ECDSA signature arrives in DER; Web Crypto wants the two 32-byte numbers side by side.
function derToRaw(sig) {
  let i = 0;
  const need = (c) => { if (!c) throw new Error('bad signature encoding'); };
  need(sig[i++] === 0x30);
  if (sig[i] & 0x80) i += 1 + (sig[i] & 0x7f); else i++;
  const out = new Uint8Array(64);
  for (let part = 0; part < 2; part++) {
    need(sig[i++] === 0x02);
    let len = sig[i++];
    let v = sig.slice(i, i + len);
    i += len;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    need(v.length <= 32);
    out.set(v, part * 32 + (32 - v.length));
  }
  return out;
}
async function verifySignature(cred, data, sig) {
  try {
    const spki = unb64u(cred.spki);
    if (cred.alg === -7) {
      const key = await crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, derToRaw(sig), data);
    }
    if (cred.alg === -257) {
      const key = await crypto.subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
      return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, data);
    }
  } catch { /* an unreadable key or signature does not verify */ }
  return false;
}
// The browser's own account of the ceremony: what kind it was, for which challenge, on which origin.
function clientData(b64, type, origin) {
  const raw = unb64u(b64);
  const d = JSON.parse(new TextDecoder().decode(raw));
  if (d.type !== type || d.origin !== origin || d.crossOrigin === true || typeof d.challenge !== 'string') throw new Error('client data');
  return { raw, challenge: d.challenge };
}
// The authenticator's part: which site it signed for, whether the person was verified, the counter.
async function authData(b64, rpId) {
  const ad = unb64u(b64);
  if (ad.length < 37) throw new Error('authenticator data');
  if (!same([...ad.slice(0, 32)], [...(await sha(rpId))])) throw new Error('made for another site');
  const flags = ad[32];
  if (!(flags & 0x01) || !(flags & 0x04)) throw new Error('the person was not verified');
  const counter = new DataView(ad.buffer, ad.byteOffset + 33, 4).getUint32(0);
  let credId = null;
  if (flags & 0x40 && ad.length >= 55) {
    const len = new DataView(ad.buffer, ad.byteOffset + 53, 2).getUint16(0);
    credId = b64u(ad.slice(55, 55 + len));
  }
  return { raw: ad, counter, credId };
}

// ---------- sessions, one-time values, log ----------
async function session(request, env) {
  const m = /(?:^|;\s*)__Host-pa_admin=([A-Za-z0-9_-]{30,})/.exec(request.headers.get('cookie') || '');
  if (!m) return null;
  const hash = await shaHex(m[1]);
  const r = await env.DB.prepare(
    `SELECT s.hash, s.via, s.expires_at, u.id, u.name, u.email, u.role, u.active
     FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id WHERE s.hash = ?`
  ).bind(hash).first();
  if (!r || r.expires_at <= iso() || !r.active || !CAN[r.role]) return null;
  return r;
}
async function signIn(env, userId, via) {
  const token = rand(32);
  const hours = via === 'link' ? 24 : 24 * 30;
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO admin_sessions (hash, user_id, via, created_at, expires_at) VALUES (?, ?, ?, ?, ?)').bind(await shaHex(token), userId, via, iso(now), iso(now + hours * 3600e3)),
    env.DB.prepare('UPDATE admin_users SET last_seen = ? WHERE id = ?').bind(iso(now), userId),
  ]);
  return { 'set-cookie': `${COOKIE}=${token}; Path=/; Max-Age=${hours * 3600}; Secure; HttpOnly; SameSite=Strict` };
}
const signedOut = { 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict` };

async function newChallenge(env, kind, userId = '') {
  const now = iso();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM admin_challenges WHERE expires_at <= ?').bind(now),
    env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').bind(now),
    env.DB.prepare('DELETE FROM admin_links WHERE expires_at <= ?').bind(iso(Date.now() - 30 * 86400e3)),
  ]);
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_challenges').first();
  if (n.n >= 300) return null;
  const challenge = rand(32);
  await env.DB.prepare('INSERT INTO admin_challenges (challenge, kind, user_id, expires_at) VALUES (?, ?, ?, ?)').bind(challenge, kind, userId, iso(Date.now() + 10 * 60e3)).run();
  return challenge;
}
// A one-time value is used up by the same statement that checks it.
const useChallenge = async (env, challenge, kind, userId = '') =>
  !!(await env.DB.prepare('DELETE FROM admin_challenges WHERE challenge = ? AND kind = ? AND user_id = ? AND expires_at > ? RETURNING challenge').bind(String(challenge), kind, userId, iso()).first());

const log = (env, me, action, target = '', detail = '') =>
  env.DB.prepare('INSERT INTO admin_log (at, user_id, user_name, action, target, detail) VALUES (?, ?, ?, ?, ?, ?)').bind(iso(), me.id, me.name, action, target, String(detail).slice(0, 300)).run();

const ensureOwner = (env) =>
  env.DB.prepare("INSERT OR IGNORE INTO admin_users (id, name, role, created_at) VALUES ('owner', ?, 'admin', ?)").bind(env.AUTHOR_NAME || 'Adam Mullen', iso()).run();

async function newLink(env, origin, userId, kind, minutes) {
  const token = rand(32);
  const now = Date.now();
  await env.DB.prepare('INSERT INTO admin_links (hash, user_id, kind, created_at, expires_at) VALUES (?, ?, ?, ?, ?)').bind(await shaHex(token), userId, kind, iso(now), iso(now + minutes * 60e3)).run();
  return { token, url: `${origin}/admin/?link=${token}` };
}

// ---------- the requests ----------
export async function handle({ request, env }) {
  const url = new URL(request.url);
  const route = url.pathname.replace(/\/+$/, '').replace(/^\/admin\/api\/?/, '');
  if (!env.DB) return bad('The moderation page is not set up here.', 503);
  try {
    const me = await session(request, env);
    if (request.method === 'GET') {
      if (route === 'state') return state(env, me);
      if (route === 'data') return me ? data(env, me, url) : bad('Sign in first.', 401);
      return bad('Not found.', 404);
    }
    if (request.method !== 'POST') return bad('Not allowed.', 405);
    // the page is same-origin, so every change has to name this site as its origin
    if (request.headers.get('origin') !== url.origin) return bad('This page only takes requests from itself.', 403);
    if (Number(request.headers.get('content-length') || 0) > 20000) return bad('That is too long.', 413);
    let b = {};
    try { b = await request.json(); } catch { b = {}; }
    if (!b || typeof b !== 'object') b = {};
    const R = relyingParty(request, env);

    switch (route) {
      case 'login/options': return loginOptions(env, R);
      case 'login/verify': return loginVerify(env, R, b);
      case 'login/federated/start': return federatedStart(env, R, b);
      case 'login/federated': return federatedFinish(env, b);
      case 'link': return ownerLink(env, R);
      case 'link/redeem': return redeem(env, b);
    }
    if (!me) return bad('Sign in first.', 401);
    switch (route) {
      case 'comment': return commentAction(env, me, b);
      case 'passkey/options': return passkeyOptions(env, R, me);
      case 'passkey/register': return passkeyRegister(env, R, me, b);
      case 'passkey/remove': return passkeyRemove(env, me, b);
      case 'people/save': return personSave(env, me, b);
      case 'people/link': return personLink(env, R, me, b);
      case 'people/remove': return personRemove(env, me, b);
      case 'settings': return saveSettings(env, me, b);
      case 'signout': return signOut(env, me, b);
    }
    return bad('Not found.', 404);
  } catch (e) {
    console.log('admin error', route, String((e && e.stack) || e));
    return bad('That did not work. Try again.', 500);
  }
}

async function state(env, me) {
  const providers = PROVIDERS(env).map((p) => ({ id: p.id, name: p.name }));
  if (!me) return json({ user: null, providers, ownerLink: !!env.MAILER });
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_passkeys WHERE user_id = ?').bind(me.id).first();
  return json({ user: { id: me.id, name: me.name, role: me.role, can: CAN[me.role], owner: me.id === OWNER, passkeys: n.n }, via: me.via, providers, ownerLink: !!env.MAILER });
}

// ----- passkey sign-in -----
async function loginOptions(env, R) {
  const challenge = await newChallenge(env, 'auth');
  if (!challenge) return bad('Too many sign-ins are in progress. Try again in a few minutes.', 429);
  return json({ challenge, rpId: R.id });
}
async function loginVerify(env, R, b) {
  const refuse = () => bad('That passkey could not be verified here.', 401);
  const cred = await env.DB.prepare(
    'SELECT p.*, u.active, u.role FROM admin_passkeys p JOIN admin_users u ON u.id = p.user_id WHERE p.id = ?'
  ).bind(clean(b.id, 1400)).first();
  let cd, ad, sig;
  try { cd = clientData(b.clientDataJSON, 'webauthn.get', R.origin); ad = await authData(b.authenticatorData, R.id); sig = unb64u(b.signature); } catch { return refuse(); }
  if (!(await useChallenge(env, cd.challenge, 'auth'))) return bad('That sign-in took too long. Try again.', 401);
  if (!cred || !cred.active || !CAN[cred.role]) return refuse();
  const signed = new Uint8Array(ad.raw.length + 32);
  signed.set(ad.raw); signed.set(await sha(cd.raw), ad.raw.length);
  if (!(await verifySignature(cred, signed, sig))) return refuse();
  // a counter that goes backwards means the key was copied
  if (cred.counter > 0 && ad.counter > 0 && ad.counter <= cred.counter) return refuse();
  await env.DB.prepare('UPDATE admin_passkeys SET counter = ?, last_used = ? WHERE id = ?').bind(ad.counter, iso(), cred.id).run();
  return json({ ok: true }, 200, await signIn(env, cred.user_id, 'passkey'));
}

// ----- federated sign-in -----
async function federatedStart(env, R, b) {
  const p = PROVIDERS(env).find((x) => x.id === b.provider);
  if (!p) return bad('That sign-in is not switched on here.', 404);
  const nonce = await newChallenge(env, 'oidc:' + p.id);
  if (!nonce) return bad('Too many sign-ins are in progress. Try again in a few minutes.', 429);
  const state = rand(16);
  const q = new URLSearchParams({ client_id: p.clientId, redirect_uri: `${R.origin}/admin/`, response_type: 'id_token', response_mode: 'fragment', scope: 'openid email profile', nonce, state: `${p.id}.${state}`, prompt: 'select_account' });
  return json({ url: `${p.authorize}?${q}`, state: `${p.id}.${state}` });
}
const keyCache = new Map(); // provider id -> { at, keys }
async function providerKeys(p, fresh) {
  const hit = keyCache.get(p.id);
  if (hit && !fresh && Date.now() - hit.at < 3600e3) return hit.keys;
  const r = await fetch(p.jwks, { headers: { accept: 'application/json' } });
  const keys = ((await r.json()) || {}).keys || [];
  keyCache.set(p.id, { at: Date.now(), keys });
  return keys;
}
async function federatedFinish(env, b) {
  const p = PROVIDERS(env).find((x) => x.id === b.provider);
  if (!p) return bad('That sign-in is not switched on here.', 404);
  const check = (keys) => verifyIdToken(b.id_token, { keys, audience: p.clientId, issuers: p.issuers });
  let claims;
  try {
    try { claims = await check(await providerKeys(p)); }
    catch (e) { if (String(e.message) !== 'signing key not found') throw e; claims = await check(await providerKeys(p, true)); }
  } catch (e) {
    console.log('federated sign-in refused', p.id, String(e && e.message));
    return bad(`${p.name} did not confirm that sign-in. Try again.`, 401);
  }
  if (!(await useChallenge(env, claims.nonce, 'oidc:' + p.id))) return bad('That sign-in took too long. Try again.', 401);
  const email = String(claims.email || '').toLowerCase();
  if (!email || claims.email_verified !== true) return bad(`${p.name} has not verified that email address.`, 403);
  const u = await env.DB.prepare('SELECT id, role, active FROM admin_users WHERE email = ?').bind(email).first();
  if (!u || !u.active || !CAN[u.role]) return bad('That account is not on the list for this page. Ask the site owner to add you.', 403);
  return json({ ok: true }, 200, await signIn(env, u.id, p.id));
}

// ----- one-time links -----
async function ownerLink(env, R) {
  if (!env.MAILER) return bad('Email is not set up here.', 503);
  const hour = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_links WHERE kind = 'owner' AND created_at > ?").bind(iso(Date.now() - 3600e3)).first();
  const day = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_links WHERE kind = 'owner' AND created_at > ?").bind(iso(Date.now() - 86400e3)).first();
  if (hour.n >= 3 || day.n >= 8) return bad('Several links were sent already. Use the newest one, or try again later.', 429);
  await ensureOwner(env);
  const link = await newLink(env, R.origin, OWNER, 'owner', 15);
  const label = env.ENV_LABEL ? `[${env.ENV_LABEL}] ` : '';
  const domain = env.MAIL_DOMAIN || 'postagile.net';
  const text = `Someone asked for a sign-in link to the moderation page of ${domain}.\n\nIf that was you, open it within 15 minutes. It works once:\n${link.url}\n\nIf it was not you, ignore this message. Nothing happens without the link.`;
  const html = `<div style="font:16px/1.5 Arial,Helvetica,sans-serif;color:#111111;max-width:620px">
<p style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;font-weight:700;margin:0 0 6px">${esc(label)}Moderation page</p>
<p style="margin:0 0 14px">Someone asked for a sign-in link to the moderation page of ${esc(domain)}. If that was you, open it within 15 minutes. It works once.</p>
<p style="margin:0 0 14px"><a href="${esc(link.url)}" style="display:inline-block;background:#111111;color:#fafaf7;font:700 15px Arial,sans-serif;text-decoration:none;padding:12px 18px">Sign in</a></p>
<p style="margin:0;color:#5c5c57;font-size:14px">If it was not you, ignore this message. Nothing happens without the link.</p></div>`;
  let sent = { ok: false };
  try {
    const r = await env.MAILER.fetch('https://mailer.internal/send', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ from: `signin@${domain}`, fromName: 'Post-Agile sign-in', subject: `${label}[postagile-admin] Your sign-in link`, text, html, headers: { 'X-Postagile-Tag': 'postagile-admin' } }),
    });
    sent = await r.json().catch(() => ({ ok: false }));
  } catch (e) { console.log('sign-in mail failed', String(e)); }
  if (!sent.ok) {
    await env.DB.prepare('DELETE FROM admin_links WHERE hash = ?').bind(await shaHex(link.token)).run();
    return bad('The email could not be sent. Try again in a moment.', 502);
  }
  return json({ ok: true });
}
async function redeem(env, b) {
  const token = clean(b.token, 100);
  if (!/^[A-Za-z0-9_-]{40,}$/.test(token)) return bad('That link does not work.', 400);
  const now = iso();
  const l = await env.DB.prepare('UPDATE admin_links SET used_at = ? WHERE hash = ? AND used_at IS NULL AND expires_at > ? RETURNING user_id, kind').bind(now, await shaHex(token), now).first();
  if (!l) return bad('That link was used already or is too old. Ask for a new one.', 401);
  const u = await env.DB.prepare('SELECT id, name, role, active FROM admin_users WHERE id = ?').bind(l.user_id).first();
  if (!u || !u.active || !CAN[u.role]) return bad('That link does not work any more.', 401);
  await log(env, u, 'signin.link', u.id, l.kind);
  return json({ ok: true }, 200, await signIn(env, u.id, 'link'));
}

// ----- everything the page shows -----
async function data(env, me) {
  await settle(env);
  const mode = await moderationMode(env);
  const cols = `id, thread, chapter, place, quote, name, body, status, author, flags, created_at, decided_at, via,
    (SELECT COUNT(*) FROM comment_votes v WHERE v.comment = comments.id AND v.value = 1) AS up,
    (SELECT COUNT(*) FROM comment_votes v WHERE v.comment = comments.id AND v.value = -1) AS down${can(me, 'emails') ? ', email' : ''}${can(me, 'social') ? ', share, shared_at, shared_note' : ''}`;
  const [comments, votes, keys] = await env.DB.batch([
    env.DB.prepare(`SELECT ${cols} FROM comments ORDER BY created_at DESC LIMIT 2000`),
    env.DB.prepare(
      `SELECT p.chapter, p.quote, SUM(v.value = 1) AS up, SUM(v.value = -1) AS down FROM passages p JOIN votes v ON v.key = p.key
       GROUP BY p.key ORDER BY COUNT(*) DESC, p.created_at DESC LIMIT 100`),
    env.DB.prepare('SELECT id, name, created_at, last_used FROM admin_passkeys WHERE user_id = ? ORDER BY created_at').bind(me.id),
  ]);
  const out = { comments: comments.results, votes: votes.results, passkeys: keys.results, moderation: mode, commentsOn: await commentsOn(env), site: env.ENV_LABEL || '', hours: autoHours(env), authorName: env.AUTHOR_NAME || 'Adam Mullen' };
  if (can(me, 'people'))
    out.people = (await env.DB.prepare(
      `SELECT u.id, u.name, u.email, u.role, u.active, u.created_at, u.last_seen,
              (SELECT COUNT(*) FROM admin_passkeys p WHERE p.user_id = u.id) AS passkeys
       FROM admin_users u ORDER BY (u.id = 'owner') DESC, u.created_at`).all()).results;
  if (can(me, 'log'))
    out.log = (await env.DB.prepare('SELECT at, user_name, action, target, detail FROM admin_log ORDER BY id DESC LIMIT 300').all()).results;
  return json(out);
}

// ----- comments -----
async function commentAction(env, me, b) {
  const id = clean(b.id, 32), action = clean(b.action, 20);
  if (!/^[a-f0-9]{16}$/.test(id)) return bad('That comment could not be found.', 404);
  const c = await env.DB.prepare('SELECT * FROM comments WHERE id = ?').bind(id).first();
  if (!c) return bad('That comment no longer exists.', 404);
  const no = () => bad('Your role does not allow that.', 403);
  const now = iso();
  const set = (status) => env.DB.prepare('UPDATE comments SET status = ?, decided_at = ? WHERE id = ?').bind(status, now, id).run();
  const who = `${c.name}: ${c.body.slice(0, 80)}`;

  if (action === 'approve') {
    if (!can(me, 'approve')) return no();
    if (c.status !== 'public') { await set('public'); await log(env, me, c.status === 'removed' ? 'restore' : 'approve', id, who); }
  } else if (action === 'remove') {
    // a moderator may not take down what the author wrote
    if (!can(me, 'remove') || (c.author === 1 && me.role !== 'admin')) return no();
    if (c.status !== 'removed') { await set('removed'); await log(env, me, 'remove', id, who); }
  } else if (action === 'reply') {
    if (!can(me, 'reply')) return no();
    const body = clean(b.body, LIMITS.body, true);
    if (body.length < 2) return bad('Write a reply first.', 400);
    if (c.status === 'removed') return bad('Restore the comment before replying to it.', 400);
    const root = c.thread === c.id ? c : await env.DB.prepare('SELECT status FROM comments WHERE id = ?').bind(c.thread).first();
    if (!root || root.status === 'removed') return bad('The comment that opened this thread was removed, so a reply would not show.', 400);
    if (c.status !== 'public') { await set('public'); await log(env, me, 'approve', id, who); }
    const rid = newId();
    const asAuthor = me.id === OWNER;
    await env.DB.prepare(
      `INSERT INTO comments (id, thread, chapter, place, quote, prefix, suffix, name, body, status, author, mailed, created_at, decided_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'public', ?, 1, ?, ?)`
    ).bind(rid, c.thread, c.chapter, c.place, c.quote, c.prefix, c.suffix, asAuthor ? env.AUTHOR_NAME || me.name : me.name, body, asAuthor ? 1 : 2, now, now).run();
    await log(env, me, 'reply', rid, `to ${c.name}: ${body.slice(0, 80)}`);
  } else if (action === 'edit') {
    if (!can(me, 'edit')) return no();
    if (!c.author) return bad('Only replies written on this page can be edited.', 400);
    const body = clean(b.body, LIMITS.body, true);
    if (body.length < 2) return bad('Write the reply first.', 400);
    await env.DB.prepare('UPDATE comments SET body = ? WHERE id = ?').bind(body, id).run();
    await log(env, me, 'edit', id, body.slice(0, 80));
  } else if (action === 'delete') {
    if (!can(me, 'delete')) return no();
    // deleting the comment that opened a thread deletes the thread
    // its thumbs go with it
    if (c.thread === c.id) await env.DB.batch([
      env.DB.prepare('DELETE FROM comment_votes WHERE comment IN (SELECT id FROM comments WHERE thread = ?)').bind(id),
      env.DB.prepare('DELETE FROM comments WHERE thread = ?').bind(id)]);
    else await env.DB.batch([
      env.DB.prepare('DELETE FROM comment_votes WHERE comment = ?').bind(id),
      env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(id)]);
    await log(env, me, 'delete', id, who);
  } else if (action === 'share-mark') {
    // record that the comment went out on social media, and where
    if (!can(me, 'social')) return no();
    if (!c.share) return bad('The writer did not agree to sharing this comment.', 400);
    if (c.status !== 'public') return bad('Approve the comment before sharing it.', 400);
    const note = clean(b.note, 200);
    await env.DB.prepare('UPDATE comments SET shared_at = ?, shared_note = ? WHERE id = ?').bind(now, note, id).run();
    await log(env, me, 'share.mark', id, `${note ? note + ' · ' : ''}${who}`);
  } else if (action === 'share-unmark') {
    if (!can(me, 'social')) return no();
    await env.DB.prepare("UPDATE comments SET shared_at = '', shared_note = '' WHERE id = ?").bind(id).run();
    await log(env, me, 'share.unmark', id, who);
  } else if (action === 'share-withdraw') {
    // the writer changed their mind; a record of an earlier share stays, so it can still be taken down
    if (!can(me, 'social')) return no();
    if (c.share) { await env.DB.prepare('UPDATE comments SET share = 0 WHERE id = ?').bind(id).run(); await log(env, me, 'share.withdraw', id, who); }
  } else return bad('Not found.', 404);
  return json({ ok: true });
}

// ----- passkeys of the signed-in person -----
async function passkeyOptions(env, R, me) {
  const have = (await env.DB.prepare('SELECT id FROM admin_passkeys WHERE user_id = ?').bind(me.id).all()).results;
  if (have.length >= 10) return bad('Ten passkeys is the limit. Remove one first.', 400);
  const challenge = await newChallenge(env, 'reg', me.id);
  if (!challenge) return bad('Too many sign-ins are in progress. Try again in a few minutes.', 429);
  return json({ challenge, rpId: R.id, rpName: 'Post-Agile moderation', userId: b64u(enc.encode('pa:' + me.id)), userName: me.name, exclude: have.map((k) => k.id) });
}
async function passkeyRegister(env, R, me, b) {
  const refuse = () => bad('That passkey could not be saved. Try again.', 400);
  let cd, ad;
  try { cd = clientData(b.clientDataJSON, 'webauthn.create', R.origin); ad = await authData(b.authenticatorData, R.id); } catch { return refuse(); }
  if (!(await useChallenge(env, cd.challenge, 'reg', me.id))) return bad('That took too long. Try again.', 401);
  const id = clean(b.id, 1400), alg = Number(b.alg);
  if (!id || ad.credId !== id || (alg !== -7 && alg !== -257)) return refuse();
  // The page hands over the public key as the browser decoded it. That is safe to trust here:
  // only a signed-in person reaches this point, and they could add any key of their own anyway.
  const cred = { spki: clean(b.publicKey, 4000), alg };
  try {
    await crypto.subtle.importKey('spki', unb64u(cred.spki), alg === -7 ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  } catch { return refuse(); }
  const name = clean(b.name, 60) || 'Passkey';
  try {
    await env.DB.prepare('INSERT INTO admin_passkeys (id, user_id, spki, alg, counter, name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, me.id, cred.spki, alg, ad.counter, name, iso()).run();
  } catch { return bad('That passkey is already saved.', 409); }
  await log(env, me, 'passkey.add', me.id, name);
  return json({ ok: true });
}
async function passkeyRemove(env, me, b) {
  const r = await env.DB.prepare('DELETE FROM admin_passkeys WHERE id = ? AND user_id = ? RETURNING name').bind(clean(b.id, 1400), me.id).first();
  if (r) await log(env, me, 'passkey.remove', me.id, r.name);
  return json({ ok: true });
}

// ----- people (admins only) -----
async function personSave(env, me, b) {
  if (!can(me, 'people')) return bad('Your role does not allow that.', 403);
  const name = clean(b.name, 60), email = clean(b.email, LIMITS.email).toLowerCase();
  let role = clean(b.role, 20), active = b.active === false ? 0 : 1;
  if (name.length < 2) return bad('Add a name.', 400, { field: 'name' });
  if (email && !/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(email)) return bad('That email address does not look right.', 400, { field: 'email' });
  if (!CAN[role]) return bad('Pick a role.', 400, { field: 'role' });
  const id = clean(b.id, 32);
  // the owner and the person making the change keep their way in
  if (id === OWNER || id === me.id) { active = 1; if (id === OWNER || me.role === 'admin') role = 'admin'; }
  try {
    if (id) {
      const u = await env.DB.prepare('SELECT id FROM admin_users WHERE id = ?').bind(id).first();
      if (!u) return bad('That person is no longer on the list.', 404);
      await env.DB.prepare('UPDATE admin_users SET name = ?, email = ?, role = ?, active = ? WHERE id = ?').bind(name, email, role, active, id).run();
      if (!active) await env.DB.prepare('DELETE FROM admin_sessions WHERE user_id = ?').bind(id).run();
      await log(env, me, 'person.change', id, `${name}, ${role}${active ? '' : ', switched off'}`);
      return json({ ok: true, id });
    }
    const nid = newId();
    await env.DB.prepare('INSERT INTO admin_users (id, name, email, role, active, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(nid, name, email, role, active, iso()).run();
    await log(env, me, 'person.add', nid, `${name}, ${role}`);
    return json({ ok: true, id: nid });
  } catch (e) {
    if (/UNIQUE/i.test(String(e && e.message))) return bad('Someone on the list already has that email address.', 409, { field: 'email' });
    throw e;
  }
}
async function personLink(env, R, me, b) {
  if (!can(me, 'people')) return bad('Your role does not allow that.', 403);
  const u = await env.DB.prepare('SELECT id, name, active FROM admin_users WHERE id = ?').bind(clean(b.id, 32)).first();
  if (!u || !u.active) return bad('That person is not on the list, or is switched off.', 404);
  const link = await newLink(env, R.origin, u.id, 'setup', 48 * 60);
  await log(env, me, 'person.link', u.id, u.name);
  return json({ ok: true, url: link.url, hours: 48 });
}
async function personRemove(env, me, b) {
  if (!can(me, 'people')) return bad('Your role does not allow that.', 403);
  const id = clean(b.id, 32);
  if (id === OWNER || id === me.id) return bad('The owner and your own entry cannot be removed.', 400);
  const u = await env.DB.prepare('SELECT name FROM admin_users WHERE id = ?').bind(id).first();
  if (!u) return json({ ok: true });
  await env.DB.batch([
    env.DB.prepare('DELETE FROM admin_sessions WHERE user_id = ?').bind(id),
    env.DB.prepare('DELETE FROM admin_passkeys WHERE user_id = ?').bind(id),
    env.DB.prepare('DELETE FROM admin_links WHERE user_id = ?').bind(id),
    env.DB.prepare('DELETE FROM admin_users WHERE id = ?').bind(id),
  ]);
  await log(env, me, 'person.remove', id, u.name);
  return json({ ok: true });
}

// ----- settings and signing out -----
async function saveSettings(env, me, b) {
  if (!can(me, 'settings')) return bad('Your role does not allow that.', 403);
  // two settings, one per request: how new comments are treated, and whether the feature is on at all
  const key = b.comments !== undefined ? 'comments' : 'moderation', value = b[key];
  if (key === 'comments' ? value !== 'on' && value !== 'off' : value !== 'badge' && value !== 'hold') return bad('Pick one of the two.', 400);
  await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value).run();
  await log(env, me, 'settings', key, value);
  return json({ ok: true });
}
async function signOut(env, me, b) {
  if (b.all) await env.DB.prepare('DELETE FROM admin_sessions WHERE user_id = ?').bind(me.id).run();
  else await env.DB.prepare('DELETE FROM admin_sessions WHERE hash = ?').bind(me.hash).run();
  return json({ ok: true }, 200, signedOut);
}
