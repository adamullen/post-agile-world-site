// Sign-in for readers who want their comment to carry their own name: LinkedIn's federated login.
//
// Need:   Adam asked (2026-12-23) that people comment either anonymously or with their LinkedIn
//         account, "using LinkedIn's federated login". Readers arrive from his LinkedIn posts, so
//         one click on an account they are already signed in to replaces typing a name.
// Problem space: LinkedIn offers OpenID Connect only as the authorization code flow
//         (https://www.linkedin.com/oauth/.well-known/openid-configuration lists "code" as the
//         one response type). The code has to be exchanged on a server with the app's client
//         secret, so unlike the moderation page's Google sign-in this cannot be done in the page.
//         LinkedIn states that this sign-in does not verify identities; the site therefore says
//         "LinkedIn" next to such a name and never "verified".
// Approach: a full-page redirect (LinkedIn's in-app browser has no dependable popups):
//           GET  /api/auth/linkedin/start?back=<path on this site>
//                sets a short-lived cookie holding a random state and the way back, then sends
//                the browser to LinkedIn with scope "openid profile" (name only, no email).
//           GET  /api/auth/linkedin/callback?code=…&state=…
//                checks the state against the cookie, exchanges the code for an access token,
//                reads the member's id and name from LinkedIn's userinfo endpoint, stores them in
//                table readers, sets the reader session cookie and returns to the page with
//                ?signin=linkedin (or cancelled | failed) so the page can restore the draft.
//           GET  /api/auth/me        { linkedin: is it switched on, reader: { name } | null }
//           POST /api/auth/signout   ends this browser's reader session
//         The access token is used once and thrown away. Nothing is ever posted to LinkedIn.
// Input:  the requests above (functions/api/auth/[[path]].js hands them to handle()), tables
//         readers and reader_sessions (server/schema.sql), and these bindings:
//           LINKEDIN_CLIENT_ID      client id of the LinkedIn app (product "Sign In with LinkedIn
//                                   using OpenID Connect"); with the secret it turns the sign-in on
//           LINKEDIN_CLIENT_SECRET  the app's client secret (a Pages secret, never in the repository)
//           LINKEDIN_AUTH_URL, LINKEDIN_TOKEN_URL, LINKEDIN_USERINFO_URL
//                                   only for tests against a stand-in; unset in real deployments
//         The app's "Authorized redirect URLs" must list <site>/api/auth/linkedin/callback for
//         every address the site is served on.
// Output: redirects, JSON and two cookies: __Host-pa_li (state, 10 minutes) and __Host-pa_reader
//         (session, 30 days, HttpOnly). readerSession() tells functions/api/comments.js who is signed in.
import { json, clean, newId, sameToken, commentsOn } from './lib.js';

const SESSION = '__Host-pa_reader', STATE = '__Host-pa_li';
const DAYS = 30;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const rand = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
const shaHex = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const iso = (ms = Date.now()) => new Date(ms).toISOString();
const cookie = (request, name) => {
  const m = new RegExp('(?:^|;\\s*)' + name + '=([^;]*)').exec(request.headers.get('cookie') || '');
  return m ? m[1] : '';
};
const setCookie = (name, value, maxAge) => `${name}=${value}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Lax`;

export const linkedinOn = (env) => !!(env.LINKEDIN_CLIENT_ID && env.LINKEDIN_CLIENT_SECRET);
const endpoints = (env) => ({
  auth: env.LINKEDIN_AUTH_URL || 'https://www.linkedin.com/oauth/v2/authorization',
  token: env.LINKEDIN_TOKEN_URL || 'https://www.linkedin.com/oauth/v2/accessToken',
  userinfo: env.LINKEDIN_USERINFO_URL || 'https://api.linkedin.com/v2/userinfo',
});

// The reader this browser is signed in as, or null. Used by the comment function.
export async function readerSession(request, env) {
  const token = cookie(request, SESSION);
  if (!/^[a-f0-9]{64}$/.test(token) || !env.DB) return null;
  try {
    const r = await env.DB.prepare(
      `SELECT r.id, r.name, r.provider, s.expires_at FROM reader_sessions s JOIN readers r ON r.id = s.reader_id WHERE s.hash = ?`
    ).bind(await shaHex(token)).first();
    return r && r.expires_at > iso() ? { id: r.id, name: r.name, provider: r.provider } : null;
  } catch { return null; } // tables not created yet: nobody is signed in
}

// Where to send the reader afterwards: only a path on this site, with the outcome added.
function wayBack(origin, back, outcome) {
  let u;
  try { u = new URL(typeof back === 'string' && back.startsWith('/') && !back.startsWith('//') && !back.includes('\\') ? back.slice(0, 400) : '/', origin); } catch { u = new URL('/', origin); }
  if (u.origin !== origin) u = new URL('/', origin);
  u.searchParams.delete('signin');
  if (outcome) u.searchParams.set('signin', outcome);
  return u.pathname + u.search + u.hash;
}
const redirect = (location, cookies = []) => {
  const h = new Headers({ location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
  for (const c of cookies) h.append('set-cookie', c);
  return new Response(null, { status: 302, headers: h });
};

export async function handle({ request, env }) {
  const url = new URL(request.url);
  const route = url.pathname.replace(/\/+$/, '').replace(/^\/api\/auth\/?/, '');
  // no sign-in while comments are switched off on this deployment
  const on = linkedinOn(env) && !!env.DB && (await commentsOn(env));
  try {
    if (request.method === 'GET' && route === 'me') {
      const me = on ? await readerSession(request, env) : null;
      return json({ linkedin: on, reader: me ? { name: me.name } : null });
    }
    if (request.method === 'GET' && route === 'linkedin/start') {
      if (!on) return redirect(wayBack(url.origin, url.searchParams.get('back'), 'off'));
      const state = rand(16);
      const back = wayBack(url.origin, url.searchParams.get('back'), '');
      const q = new URLSearchParams({ response_type: 'code', client_id: env.LINKEDIN_CLIENT_ID, redirect_uri: `${url.origin}/api/auth/linkedin/callback`, state, scope: 'openid profile' });
      return redirect(`${endpoints(env).auth}?${q}`, [setCookie(STATE, `${state}.${encodeURIComponent(back)}`, 600)]);
    }
    if (request.method === 'GET' && route === 'linkedin/callback') return callback(request, env, url, on);
    if (request.method === 'POST' && route === 'signout') {
      if (request.headers.get('origin') !== url.origin) return json({ error: 'This only works from the site itself.' }, 403);
      const token = cookie(request, SESSION);
      if (/^[a-f0-9]{64}$/.test(token) && env.DB) await env.DB.prepare('DELETE FROM reader_sessions WHERE hash = ?').bind(await shaHex(token)).run();
      return json({ ok: true }, 200, { 'set-cookie': setCookie(SESSION, '', 0) });
    }
    return json({ error: 'Not found.' }, 404);
  } catch (e) {
    console.log('reader sign-in error', route, String((e && e.stack) || e));
    return route.startsWith('linkedin/') ? redirect(wayBack(url.origin, '/', 'failed'), [setCookie(STATE, '', 0)]) : json({ error: 'That did not work. Try again.' }, 500);
  }
}

async function callback(request, env, url, on) {
  const raw = cookie(request, STATE);
  const dot = raw.indexOf('.');
  const state = dot > 0 ? raw.slice(0, dot) : '';
  let back = '/';
  try { back = decodeURIComponent(raw.slice(dot + 1)); } catch { back = '/'; }
  const done = (outcome, cookies = []) => redirect(wayBack(url.origin, back, outcome), [setCookie(STATE, '', 0), ...cookies]);
  // the state proves that this browser started the sign-in it is now finishing
  if (!on || !state || !sameToken(state, url.searchParams.get('state') || '')) return done('failed');
  if (url.searchParams.get('error')) return done(/^user_cancelled/.test(url.searchParams.get('error')) ? 'cancelled' : 'failed');
  const code = url.searchParams.get('code') || '';
  if (!code || code.length > 2000) return done('failed');

  const E = endpoints(env);
  const tr = await fetch(E.token, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: env.LINKEDIN_CLIENT_ID, client_secret: env.LINKEDIN_CLIENT_SECRET, redirect_uri: `${url.origin}/api/auth/linkedin/callback` }),
  });
  const tok = await tr.json().catch(() => ({}));
  if (!tr.ok || !tok.access_token) { console.log('linkedin token refused', tr.status, String(tok.error || '')); return done('failed'); }
  const ur = await fetch(E.userinfo, { headers: { authorization: `Bearer ${tok.access_token}`, accept: 'application/json' } });
  const info = await ur.json().catch(() => ({}));
  const sub = clean(info.sub, 200);
  if (!ur.ok || !sub) { console.log('linkedin userinfo refused', ur.status); return done('failed'); }
  const name = clean(info.name, 60) || clean(`${info.given_name || ''} ${info.family_name || ''}`, 60) || 'LinkedIn member';

  const now = Date.now(), token = rand(32);
  await env.DB.prepare(
    `INSERT INTO readers (id, provider, sub, name, created_at, seen_at) VALUES (?, 'linkedin', ?, ?, ?, ?)
     ON CONFLICT (provider, sub) DO UPDATE SET name = excluded.name, seen_at = excluded.seen_at`
  ).bind(newId(), sub, name, iso(now), iso(now)).run();
  const reader = await env.DB.prepare("SELECT id FROM readers WHERE provider = 'linkedin' AND sub = ?").bind(sub).first();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM reader_sessions WHERE expires_at <= ?').bind(iso(now)),
    env.DB.prepare('INSERT INTO reader_sessions (hash, reader_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await shaHex(token), reader.id, iso(now), iso(now + DAYS * 86400e3)),
  ]);
  return done('linkedin', [setCookie(SESSION, token, DAYS * 86400)]);
}
