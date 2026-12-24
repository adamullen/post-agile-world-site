// Shared code for the comment functions (functions/api/*.js).
//
// Need:   the three functions clean reader input, sign moderation links and send the email
//         notice in the same way; this file is the one place for that. It also holds the rule
//         for when a waiting comment counts as approved (moderationMode, settle).
// Input:  the request's fields and the bindings listed below.
// Output: helpers (clean, suspicion, hmac, modToken, verifyTurnstile …) and notify(), which
//         builds the tagged email for a comment and hands it to the mailer Worker. The email also
//         says how the writer was identified and whether they ticked the consent box for social media.
//
// Bindings the functions expect:
//   DB                 D1 database with server/schema.sql applied
//   MAILER             service binding to the postagile-mailer worker (worker/mailer.js); optional, no mail without it
//   MOD_SECRET         secret that signs the moderation links in the emails
//   TURNSTILE_SITEKEY  public Turnstile key; with TURNSTILE_SECRET it turns the human check on
//   TURNSTILE_SECRET   secret Turnstile key
//   MODERATION         how a new comment is treated (the moderation page can override it, table settings):
//                      anything but "hold" (default): shown to everyone at once with a "Waiting for
//                      approval" badge and approved automatically after AUTO_APPROVE_HOURS
//                      "hold": hidden until someone approves it; nothing is approved automatically
//   COMMENTS           "off" switches comments and thumbs off on this deployment (the moderation page can
//                      override it, table settings); anything else, or unset, leaves them on
//   AUTO_APPROVE_HOURS hours a waiting comment keeps its badge before it counts as approved (default 48)
//   AUTHOR_NAME        name shown on the author's own replies (default "Adam Mullen")
//   MAIL_DOMAIN        domain the notices are sent from (default "postagile.net")
//   ENV_LABEL          e.g. "preview"; added to the subject so test mail is easy to tell apart

export const LIMITS = { name: 60, email: 200, body: 3000, quote: 1500, ctx: 64, place: 160 };

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

export const esc = (t) =>
  String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function hmac(secret, msg) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(msg))).slice(0, 40);
}

export function sameToken(a, b) {
  a = String(a || ''); b = String(b || '');
  if (!a || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export const newId = () => hex(crypto.getRandomValues(new Uint8Array(8)));

// Plain text only: drop control characters, tidy whitespace, cap the length.
export function clean(v, max, multiline = false) {
  let s = typeof v === 'string' ? v : '';
  s = s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '');
  s = multiline ? s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  return s.trim().slice(0, max);
}

const SPAMMY = /\b(casino|viagra|cialis|porn|escorts?|betting|payday loans?|crypto (?:giveaway|investment)|forex|backlinks?|seo (?:service|agency|expert)s?|buy followers|onlyfans|whatsapp me|telegram me)\b/i;

// Reasons to keep a comment out of sight until someone has looked at it.
export function suspicion({ name, body }) {
  const flags = [];
  const links = (body.match(/https?:\/\/|www\.[a-z0-9-]+\.[a-z]/gi) || []).length;
  if (links >= 2) flags.push('several links');
  if (/https?:|www\.|\.(?:com|net|org|ru|cn|xyz|top)\b/i.test(name)) flags.push('link in the name');
  if (SPAMMY.test(body) || SPAMMY.test(name)) flags.push('spam wording');
  if (links && body.replace(/https?:\/\/\S+/gi, '').trim().length < 20) flags.push('little besides a link');
  if (/<\s*(a|script|iframe|img)\b|\[url=/i.test(body)) flags.push('markup');
  return flags;
}

// Adam's rule (2026-12-23): a new comment is visible to everyone with a "Waiting for approval"
// badge, and it is approved automatically after 48 hours unless someone decided before then.
// "badge" is that rule; "hold" hides new comments until they are approved.
export async function moderationMode(env) {
  try {
    const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'moderation'").first();
    if (r && (r.value === 'badge' || r.value === 'hold')) return r.value;
  } catch { /* table not created yet: fall back to the variable */ }
  return env.MODERATION === 'hold' ? 'hold' : 'badge';
}
// The switch for the whole feature (Adam, 24 December 2026: comments off on the live site for
// now, on for a test site). Problem space: every site serves the same static page, so the page
// cannot carry the answer; it has to come from the deployment at run time. The answer is the row
// "comments" in table settings ("on" | "off", set on the moderation page or straight in the
// database), and without that row the variable COMMENTS. When it is off, the functions hand out
// no comments and take none, and the page shows neither highlights nor invitations. Stored
// comments stay in the database, and the moderation page keeps working.
export async function commentsOn(env) {
  try {
    const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'comments'").first();
    if (r && (r.value === 'on' || r.value === 'off')) return r.value === 'on';
  } catch { /* table not created yet: fall back to the variable */ }
  return env.COMMENTS !== 'off';
}
export const autoHours = (env) => { const n = Number(env.AUTO_APPROVE_HOURS); return n > 0 && n <= 720 ? n : 48; };
export const autoCutoff = (env, at = Date.now()) => new Date(at - autoHours(env) * 3600e3).toISOString();
// Writes the automatic approvals down: waiting comments older than the limit become public.
// Suspected spam (quarantined) is never approved this way.
export async function settle(env) {
  if ((await moderationMode(env)) !== 'badge') return 0;
  const r = await env.DB.prepare("UPDATE comments SET status = 'public', decided_at = ? WHERE status = 'pending' AND created_at <= ?")
    .bind(new Date().toISOString(), autoCutoff(env)).run();
  return (r.meta && r.meta.changes) || 0;
}

export const modToken = (env, id) => hmac(env.MOD_SECRET, 'mod:' + id);
export const queueToken = (env) => hmac(env.MOD_SECRET, 'queue');

export async function verifyTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
    if (ip) body.set('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const d = await r.json();
    return !!d.success;
  } catch {
    return false;
  }
}

// The two tags the notices carry. Each one is in three places a Gmail filter can match:
// the sender address, the start of the subject and an X-Postagile-Tag header.
export const TAGS = {
  comment: { local: 'comments', subject: '[postagile-comment]' },
  quarantine: { local: 'quarantine', subject: '[postagile-quarantine]' },
};

export async function notify(env, origin, c) {
  if (!env.MAILER) return { ok: false, error: 'no mailer bound' };
  const tag = c.status === 'quarantined' ? 'quarantine' : 'comment';
  const T = TAGS[tag];
  const domain = env.MAIL_DOMAIN || 'postagile.net';
  const label = env.ENV_LABEL ? `[${env.ENV_LABEL}] ` : '';
  const isReply = c.thread !== c.id;
  const where = c.place || c.chapter;
  let modUrl = '', queueUrl = '';
  if (env.MOD_SECRET) {
    modUrl = `${origin}/api/moderate?id=${c.id}&t=${await modToken(env, c.id)}`;
    queueUrl = `${origin}/api/moderate?queue=1&t=${await queueToken(env)}`;
  }
  const hours = autoHours(env);
  const state =
    c.status === 'quarantined'
      ? `Held back as suspected spam and not on the site. Reason: ${c.flags}. It is never approved automatically.`
      : c.status === 'public'
      ? 'Approved and on the site.'
      : c.shown
      ? `On the site now with a "Waiting for approval" badge. It is approved automatically ${hours} hours after it was posted unless someone approves or removes it first.`
      : 'Waiting for you. It is not on the site until it is approved.';
  // who it is from, and whether they ticked the consent box for social media
  const who = c.via === 'linkedin' ? 'Signed in with LinkedIn (LinkedIn does not verify identities).' : c.name === 'Anonymous' ? 'Posted anonymously.' : 'The name was typed in by the writer.';
  const sharing = c.share ? 'They agreed that this comment may be shared on social media.' : 'They did not agree to sharing on social media.';
  const action = c.status === 'public' ? 'Reply in public or remove it' : 'Approve, reply or remove it';
  const subject = `${label}${T.subject} ${c.name} ${isReply ? 'replied' : 'commented'} on ${where}`;

  const text = [
    `${c.name} ${isReply ? 'replied in a thread' : 'commented on a passage'} in ${where}.`,
    state,
    '',
    'The passage:',
    `"${c.quote}"`,
    '',
    'The comment:',
    c.body,
    '',
    `${who} ${sharing}`,
    c.email ? `Their email (not shown on the site): ${c.email}. Replying to this message writes to them directly.` : 'They left no email address.',
    modUrl ? `${action}: ${modUrl}` : '',
    queueUrl ? `Everything waiting: ${queueUrl}` : '',
    `The moderation page: ${origin}/admin/`,
    '',
    `Tag: ${T.subject.slice(1, -1)}`,
  ].filter((l) => l !== null).join('\n');

  const btn = 'display:inline-block;background:#111111;color:#fafaf7;font:700 15px Arial,sans-serif;text-decoration:none;padding:12px 18px;margin:0 8px 8px 0';
  const html = `<div style="font:16px/1.5 Arial,Helvetica,sans-serif;color:#111111;max-width:620px">
<p style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;font-weight:700;margin:0 0 6px">${esc(label)}${tag === 'quarantine' ? 'Quarantined comment' : isReply ? 'New reply' : 'New comment'} · ${esc(where)}</p>
<p style="margin:0 0 14px"><b>${esc(c.name)}</b> ${isReply ? 'replied in a thread' : 'commented on a passage'}. ${esc(state)}</p>
<blockquote style="margin:0 0 14px;padding:10px 14px;border-left:6px solid #ff4a1c;background:#f0f0eb;color:#44443f">${esc(c.quote)}</blockquote>
<p style="margin:0 0 18px;white-space:pre-wrap">${esc(c.body)}</p>
${modUrl ? `<p style="margin:0 0 10px"><a href="${esc(modUrl)}" style="${btn}">${esc(action)}</a></p>` : ''}
<p style="margin:0 0 6px;color:#5c5c57;font-size:14px">${esc(who)} <b>${esc(sharing)}</b></p>
<p style="margin:0 0 6px;color:#5c5c57;font-size:14px">${c.email ? `Their email, not shown on the site: <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>. Replying to this message writes to them directly.` : 'They left no email address.'}</p>
<p style="margin:0 0 6px;color:#5c5c57;font-size:14px">${queueUrl ? `<a href="${esc(queueUrl)}" style="color:#5c5c57">Everything waiting</a> · ` : ''}<a href="${esc(origin)}/admin/" style="color:#5c5c57">The moderation page</a></p>
<p style="margin:14px 0 0;color:#5c5c57;font-size:12px">Tag: ${esc(T.subject.slice(1, -1))}</p>
</div>`;

  const msg = {
    from: `${T.local}@${domain}`,
    fromName: tag === 'quarantine' ? 'Post-Agile quarantine' : 'Post-Agile comments',
    subject, text, html,
    headers: { 'X-Postagile-Tag': T.subject.slice(1, -1) },
  };
  if (c.email) msg.replyTo = c.email;
  try {
    const r = await env.MAILER.fetch('https://mailer.internal/send', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(msg),
    });
    const d = await r.json().catch(() => ({ ok: false, error: 'bad reply from mailer' }));
    if (d.ok) await env.DB.prepare('UPDATE comments SET mailed = 1 WHERE id = ?').bind(c.id).run();
    else console.log('mail failed', JSON.stringify(d));
    return d;
  } catch (e) {
    console.log('mail failed', String(e));
    return { ok: false, error: String(e) };
  }
}
