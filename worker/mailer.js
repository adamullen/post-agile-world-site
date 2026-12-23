// postagile-mailer: sends the comment notices to the site owner's inbox.
//
// Need:   the site's functions (functions/api/) cannot send email themselves; a Worker with a
//         send_email binding can. This Worker is that one small piece.
// Input:  POST with JSON { from, fromName, subject, text, html, replyTo?, headers? } over the service
//         binding MAILER. It has no public address, so nothing else can reach it.
//         Bindings: EMAIL (send_email, limited to one verified destination address) and
//         TO_ADDRESS (that same address, kept out of this public repository).
// Output: one email to TO_ADDRESS; JSON { ok, id } or { ok: false, code, error }.
// Deployed by hand through the Cloudflare API, not by a push (see the README, "Reader comments").
export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
    let m;
    try { m = await request.json(); } catch { return Response.json({ ok: false, error: 'bad json' }, { status: 400 }); }
    try {
      const msg = {
        from: { email: m.from, name: m.fromName || 'Post-Agile comments' },
        to: env.TO_ADDRESS,
        subject: String(m.subject || '').slice(0, 300),
        text: m.text,
        html: m.html,
      };
      if (m.replyTo) msg.replyTo = m.replyTo;
      if (m.headers) msg.headers = m.headers;
      const r = await env.EMAIL.send(msg);
      return Response.json({ ok: true, id: r && r.messageId });
    } catch (e) {
      return Response.json({ ok: false, code: e && e.code, error: String((e && e.message) || e) }, { status: 502 });
    }
  },
};
