# Working in a Post-Agile World: the site

Static, single-file website for the book *Working in a Post-Agile World* by Adam Mullen,
served at https://www.postagile.net. This repository is the authoritative source. The
old claude.ai artifact address (https://claude.ai/artifact/EvSRAs6uB9jAsEjimRNGKf) now
forwards to the domain.

## Layout

- `site/index.html` – the built site, the file that gets published. Do not hand-edit; rebuild it.
- `site/base.html` – the site without the reader: pages, assessment, toolkit, 4·40·400, about.
  Edit this for anything outside the book text.
- `site/og.png` – the link-preview image (Open Graph) that LinkedIn and others show for shared links.
- `site/moved.html` – the forwarding page served at the old claude.ai artifact address.
- `site/index.navy.html` – the look before the Signal restyle (December 2026), kept so the
  restyle can be reverted by publishing this file as is.
- `build/ex.py` – extracts the manuscript PDF into `build/book.json` (needs `pymupdf`;
  pass the PDF path as the first argument). Only re-run when the manuscript changes.
- `build/book.json` – the extracted book text, committed so the site builds without the PDF.
- `build/fixes.py` – text corrections applied on top of `book.json`: rewritten notes,
  the annotated bibliography (`build/appendix_d.py`), the edits made on the live site
  (`build/live_pairs.json`), table repairs, American spelling, the Chapter 7 tone pass.
  New book-text edits go here.
- `build/build.py` – renders the book as HTML (`fragment.html`) and the section index.
- `build/inject.py` – puts the reader into the site.
- `build/responsive.py` – phone and tablet rules.
- `build/links.py` – the "In the book" links from every page to the exact book section.
- `build/signal.py` – the Signal design system (paper, ink, one orange block per page,
  Archivo + Inter). Drop it from `make.sh` to get the navy look back.
- `build/comments.py` – adds reader comments and thumbs to the page: it injects
  `build/comments.css` and `build/comments.js` and the invitations. Runs after `signal.py`.
- `build/badges.py` – adds reader badges to the page: it injects `build/badges.css` and
  `build/badges.js`. Runs after `comments.py`. Drawing code only, see "Reader badges".
- `functions/api/badges.js` – the door to the private badge service; it passes requests through.
- `functions/api/` – the server half of reader comments, run by Cloudflare Pages Functions:
  `comments.js` (read and post comments), `votes.js` (thumbs up and down on passages and on
  comments), `moderate.js` (the approval page opened from the comment emails),
  `auth/[[path]].js` (reader sign-in with LinkedIn; all logic is in `server/readers.js`).
- `functions/admin/api/` – the requests of the moderation page; all logic is in `server/admin.js`.
- `site/admin/` – the moderation page itself (shell, script, styles); `site/_headers` sets its security headers.
- `server/lib.js` – code the functions share (cleaning input, spam checks, signing, the email notice).
- `server/admin.js` – sign-in (passkeys, one-time links, Google) and roles for the moderation page.
- `server/readers.js` – sign-in for readers who comment under their LinkedIn name.
- `server/schema.sql` – the tables of the comments database (Cloudflare D1).
- `worker/mailer.js` – the small Worker that sends the comment emails.
- `make.sh` – runs the whole chain and checks the page scripts parse.
- `CHANGELOG.md` – every change with its need, input and output, back to the first version.

Each script opens with a docblock stating its need, input and output; commit messages
describe each change the same way.

From 23 December 2026 every edit is also commented at length (Adam's rule): the file's docblock
adds a "Problem space" (what makes this part hard, what it has to hold up against) and an
"Approach" (what the code does about each point, and why), and each block of code that is not
obvious carries its own short "Problem" and "Approach". Comments describe the approach that is
in the code; they are not a history of what was tried. Commit messages and `CHANGELOG.md`
entries follow the same form. The badge files (`build/badges.*`, `functions/api/badges.js`) are
written this way throughout.

## Build

```
./make.sh
```

Needs Python 3 and Node (Node only for the script check). The build is deterministic:
the same inputs give a byte-identical `site/index.html`.

## Publish

The site is served at https://www.postagile.net from the `site` folder; Cloudflare redeploys it
on every push to `main`, so a push is a publish. The claude.ai artifact above now serves `site/moved.html`, a forwarding page that
sends visitors of the old address on to www.postagile.net, keeping any #hash deep link. It is
no longer a mirror of the site.

## Reader comments

Need: visitors can highlight a passage of the book, give it a thumbs up or down and comment on it
in public, in the manner of Medium's highlights; every comment reaches the author's Gmail with a
tag he can sort and quarantine by.

How it runs:

1. In the reader, selecting text shows a small toolbar (thumbs up, thumbs down, Comment). Passages
   with votes or comments stay highlighted for everyone; clicking one opens a panel with the
   thumbs, the comments and a reply form (`build/comments.js`).
2. `POST /api/votes` stores a thumb. One vote per browser and passage, rate-limited per network.
   Votes need no approval and send no email. Every visible comment and reply has thumbs of its
   own (same endpoint with the comment's id, table `comment_votes`); the browser that wrote a
   comment cannot vote on it.
3. `POST /api/comments` stores a comment in D1 and emails the author through `worker/mailer.js`.
   - Normal comment: sender `comments@postagile.net`, subject starts `[postagile-comment]`.
   - Suspected spam (several links, spam wording, repeated text): stored as quarantined, sender
     `quarantine@postagile.net`, subject starts `[postagile-quarantine]`.
   - Both also carry an `X-Postagile-Tag` header. Gmail filters on the sender address turn the
     tags into labels (`from:comments@postagile.net`, `from:quarantine@postagile.net`).
   - If the commenter left an email address it is the Reply-To, and it is never sent to browsers.
4. A new comment is shown to everyone at once with a "Waiting for approval" badge. It is
   approved by hand (badge gone) or automatically 48 hours after it was posted, whichever comes
   first (Adam's rule, 23 December 2026; `AUTO_APPROVE_HOURS` changes the 48). Removing it takes
   it off the site. Suspected spam is quarantined: hidden, and never approved automatically.
   The other mode, `hold`, hides new comments until someone approves them and approves nothing
   automatically; switch on the moderation page (Settings) or with `MODERATION=hold`.
   The rule lives in `server/lib.js` (`moderationMode`, `settle`).
5. Each email links to `/api/moderate`, signed with `MOD_SECRET`: approve, remove, or reply in
   public as the author, without signing in. Everything else is on the moderation page, `/admin/`
   (next section).
6. A comment also stores the random id the reader's browser sends with its votes (`reader`), so
   that a reader's comments and votes can be counted together. It is never sent to browsers.
7. A passage is stored as its text plus about 40 characters before and after, so highlights
   survive edits elsewhere in the chapter. If the passage itself is reworded, its comments stay
   listed under the chapter title and its votes are hidden.
8. Who a comment is from (Adam, 23 December 2026: "either comment anonymously or with their
   LinkedIn account"). With LinkedIn sign-in switched on, the form offers "Anonymous" or the
   reader's LinkedIn name and takes no typed name; such a name carries a "LinkedIn" mark.
   LinkedIn states that this sign-in does not verify identities, so the site never says
   "verified". While sign-in is switched off, the name field is optional and an empty one is
   stored as "Anonymous". Details in "Reader sign-in with LinkedIn" below.
9. Consent for social media. Every form has the unticked box "I consent to my comment being
   shared on social media". The answer is stored in `comments.share`, named in the email notice
   and never sent to browsers. It is managed on the moderation page (tab Social, next section).

Cloudflare setup (account-side, not created by a push):

| What | Name | Used by |
|---|---|---|
| D1 database | `postagile-comments` | production, binding `DB` |
| D1 database | `postagile-comments-preview` | preview deployments, binding `DB` |
| D1 database | `postagile-comments-test` | the test site (Pages project `postagile-test`), binding `DB` |
| Worker | `postagile-mailer` (`worker/mailer.js`, bindings `EMAIL` send_email and `TO_ADDRESS`) | service binding `MAILER` |
| Turnstile widget | `postagile.net comments` | `TURNSTILE_SITEKEY`, `TURNSTILE_SECRET` |
| Pages variables | `MOD_SECRET`, `MODERATION` (unset or `badge`; `hold` hides new comments), `AUTO_APPROVE_HOURS` (optional, default 48), `COMMENTS` (`off` switches comments off), `PASSKEY_DOMAIN` (only on a second site under the same domain: the test site has `test.postagile.net`), `MAIL_DOMAIN`, `ENV_LABEL` (`preview`, `test`; unset on the live site), `GOOGLE_CLIENT_ID` (turns Google sign-in on), `OIDC_EXTRA` (optional), `LINKEDIN_CLIENT_ID` and the secret `LINKEDIN_CLIENT_SECRET` (together they turn reader sign-in on) | the functions |

The functions deploy with the site on every push (Pages reads `functions/` at the repository
root). The mailer Worker and the database tables do not: after changing `worker/mailer.js`
upload it again, and after changing `server/schema.sql` run the new statements on both
databases. To switch comments off, remove the `python3 build/comments.py` line from `make.sh`
and rebuild; stored comments stay in the database.

Local test: `npx wrangler pages dev site` from a folder with a `wrangler.toml` that binds a
local D1 database as `DB` and sets `MOD_SECRET`; without `MAILER` no email is sent.

### Switching comments on and off, and the test site

Need: Adam asked (24 December 2026) for a test site for QA, so that trying things out does not
clutter the live site, and for comments to be off on the live site for now.

The switch. Every site serves the same static page, so whether comments are on is decided by
the deployment at run time (`commentsOn` in `server/lib.js`): the row `comments` in table
`settings` (`on` or `off`), and without that row the variable `COMMENTS` (`off` switches them
off). When off, `GET /api/comments` answers `{ off: true }`, comments and thumbs are refused,
and the page shows no highlights, toolbar or invitations (the invitations are hidden until the
page gets the class `cm-on`). Stored comments stay, and the moderation page keeps working.
Change it on the moderation page (Settings, admins only), or in the database:

```sql
INSERT INTO settings (key, value) VALUES ('comments', 'off')   -- or 'on'
  ON CONFLICT(key) DO UPDATE SET value = excluded.value;
```

The test site. `https://test.postagile.net` is a second Cloudflare Pages project,
`postagile-test`, connected to this repository. It deploys `main` on every push, like the live
site, and builds no previews. It has its own database (`postagile-comments-test`), its own
`MOD_SECRET`, the same Turnstile widget and mailer, and `ENV_LABEL=test`, which puts a
"test site" label in a corner of the page and `[test]` in the subject of its emails. Its
moderation page is `https://test.postagile.net/admin/`, with its own passkeys and people. Its
variable `PASSKEY_DOMAIN=test.postagile.net` keeps those passkeys apart from the live site's:
without it both sites would ask a device for a passkey for `postagile.net`, and the newer one
would replace the older.
`site/_headers` keeps the test site and all `pages.dev` addresses out of search engines.
Work that is not on `main` yet is tried on the branch previews of the live project, which use
`postagile-comments-preview`.

### Reader sign-in with LinkedIn

Need: readers arrive from LinkedIn posts; one click on the account they are already signed in to
puts their own name on a comment.

How: LinkedIn offers OpenID Connect as the authorization code flow only, so the exchange runs on
the server with the app's client secret (`server/readers.js`, requests under `/api/auth/`).
"Sign in with LinkedIn" in the comment form is a full-page trip: `linkedin/start` sets a
10-minute state cookie and sends the browser to LinkedIn with the scope `openid profile`;
`linkedin/callback` checks the state, exchanges the code, reads the member's id and name from
LinkedIn's userinfo endpoint and sets a 30-day session cookie (`__Host-pa_reader`, HttpOnly,
SameSite=Lax; only its hash is stored). The half-written comment waits in the browser's
sessionStorage and is put back on return. Kept from LinkedIn: the member id LinkedIn issues for
this app and the name (tables `readers`, `reader_sessions`). No email, no picture, no token.
Nothing is posted to LinkedIn.

Setup: a LinkedIn developer app attached to a LinkedIn Page, with the product "Sign In with
LinkedIn using OpenID Connect" and these authorized redirect URLs:
`https://www.postagile.net/api/auth/linkedin/callback` and
`https://postagile.net/api/auth/linkedin/callback`. Its client id goes into the Pages variable
`LINKEDIN_CLIENT_ID`, its client secret into the Pages secret `LINKEDIN_CLIENT_SECRET`. Until
both exist the sign-in is off and the form falls back to the optional name field.

Local test: point `LINKEDIN_AUTH_URL`, `LINKEDIN_TOKEN_URL` and `LINKEDIN_USERINFO_URL` at a
stand-in that answers like LinkedIn.

## Moderation page

Need: Adam asked for a private page to moderate, answer and delete comments, signed in with a
passkey or his Google login, and then for more moderators who sign in with federated logins and
hold fewer rights than he does.

Where: `https://www.postagile.net/admin/`. The page is `site/admin/` (static shell, script,
styles; `site/_headers` keeps it out of frames, search engines and caches). Its requests go to
`/admin/api/*` (`functions/admin/api/[[path]].js`, all logic in `server/admin.js`).

Who may sign in (authentication):

- **Passkey.** Anyone on the list adds one after their first sign-in; only the public key is stored.
- **One-time link.** "Email the owner a sign-in link" writes to the owner's inbox through the
  mailer Worker, which cannot write to anyone else (at most 3 an hour, 8 a day). An admin can
  make a setup link for another person and hand it over; it works once, within 48 hours.
- **Federated login.** With `GOOGLE_CLIENT_ID` set, "Sign in with Google" appears. Google returns
  a signed ID token to the page; `server/admin.js` checks the signature against Google's
  published keys, then the audience, issuer, expiry and one-time nonce, and signs in the active
  person whose email matches the verified address. No client secret is used or stored. The
  OAuth client (type "Web application") needs these redirect URIs: `https://www.postagile.net/admin/`
  and `https://postagile.net/admin/`. Another OpenID Connect provider that can return an ID
  token to the page is one entry in `OIDC_EXTRA`
  (`[{"id","name","clientId","authorize","jwks","issuers":[…]}]`).

What each role may do (authorization, `CAN` in `server/admin.js`):

| | Admin | Moderator |
|---|---|---|
| See comments, votes | yes | yes |
| Approve, remove, restore | yes | yes (not the author's own replies) |
| Reply in public | as the author (owner) or under their name | under their name, tagged "Moderator" |
| See commenters' email addresses | yes | no |
| Edit staff replies, delete for good | yes | no |
| Change settings, manage people, read the log | yes | no |
| Social tab: see who consented to sharing, mark as shared, withdraw a consent | yes | no |

The person with id `owner` is the site owner: always an admin, cannot be removed or locked out.
Every change is written to `admin_log` with who made it. Sessions last 30 days (24 hours after a
link) in an HttpOnly, SameSite=Strict cookie; only a hash of it is stored.

Sharing on social media (tab Social, admins only). Need: Adam asked for the consent checkbox and
"a simple back end system for managing it", private to him, usable on the web and from his
Claude sessions. The tab lists approved comments whose writers ticked the box ("Ready to share")
and those already marked ("Shared"). Per comment: "Copy for a post" (the comment, the name or
"A reader", and the passage, as plain text without a link), "Copy link", "Mark as shared" with
a note on where, "Not shared after all", and "Withdraw consent" when a writer changes their
mind. A consent cannot be switched on here; only the writer's own tick does that. Every action
is in the log.

The same from the database (for a session with access to the Cloudflare account; table
`comments` in `postagile-comments`):

```sql
-- who agreed, and what is ready to share
SELECT id, name, via, place, quote, body, created_at FROM comments
 WHERE share = 1 AND status = 'public' AND shared_at = '' ORDER BY created_at;
-- mark one as shared (and write the same to the log the page shows)
UPDATE comments SET shared_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'), shared_note = 'LinkedIn post, 7 January' WHERE id = '<id>' AND share = 1 AND status = 'public';
INSERT INTO admin_log (at, user_id, user_name, action, target, detail)
 VALUES (strftime('%Y-%m-%dT%H:%M:%fZ','now'), 'owner', 'Adam Mullen (Claude session)', 'share.mark', '<id>', 'LinkedIn post, 7 January');
-- take the mark back, or withdraw a consent
UPDATE comments SET shared_at = '', shared_note = '' WHERE id = '<id>';
UPDATE comments SET share = 0 WHERE id = '<id>';
```

Setup: the tables are at the end of `server/schema.sql` (run it on both D1 databases after a
change). To switch the page off, delete `functions/admin/` and `site/admin/`.

Local test: as for comments; add a `[[services]]` binding `MAILER` to see the sign-in mail, and
an `OIDC_EXTRA` entry pointing at a test provider to try a federated sign-in.

## Reader badges

Need: readers who take part (thumbs, comments, replies) earn badges, shown to them and next to
their name on their comments. The badge system is kept apart from this repository on purpose:
if the rules could be read here, they could be played to.

What is here is the public half only:

- `build/badges.js` and `build/badges.css` draw what the service returns: a "Your badges" line
  under the invitation in the reader, a panel, a notice for a new badge, and small marks after
  commenters' names. The script knows a handful of shapes and three colour tiers, nothing else.
- `functions/api/badges.js` passes `GET /api/badges` to the service through the Pages service
  binding `BADGES` and returns its answer.

What is not here: which badges exist, what they are called, how they are earned, and the checks
against gaming. That is a private Worker with its own database, in a private repository. A reader
is the id their browser already keeps for thumbs (`pa-voter` in localStorage); comments carry the
same id to the server, and it is never sent to other browsers.

| What | Name | Used by |
|---|---|---|
| Service binding | `BADGES` (the private Worker; a separate one for preview deployments) | `functions/api/badges.js` |

Without the binding, or when the service does not answer, the page shows no badges and
everything else works as before. To switch badges off, remove the binding, or remove the
`python3 build/badges.py` line from `make.sh` and rebuild.

## Revert the restyle

Publish `site/index.navy.html`, or remove the `signal.py` line from `make.sh`, rebuild and publish.

## License

Code (the build scripts and the page markup, styles and scripts) is MIT. The book text
and all other content are © 2026 Adam Mullen, all rights reserved. See `LICENSE` and `NOTICE.md`.
