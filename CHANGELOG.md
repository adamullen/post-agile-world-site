# Changelog

Every change to the site, with what prompted it (need), what went in (input) and what came
out (output). Commit messages carry the same for each commit; this file is the readable
history, including the work done before the repository existed.

## Before the repository (12 to 23 December 2026)

- **Site v1, 12 Dec.** Need: a website about the book's topic, modelled on teamtopologies.com.
  Input: the manuscript PDF. Output: one static page with hash-routed views (home, argument,
  key ideas, assessment, toolkit, 4·40·400, about), published as a claude.ai artifact.
- **Concepts, not promotion, 12 Dec.** Need: Adam wanted the site about the ideas rather than
  selling the book. Output: book framing and sign-up page removed.
- **Question flows, 23 Dec.** Need: Adam's framing that "should we build it" sits in both flows
  and that the old flow's foregone conclusion came from sunk cost and politics, not from agile's
  philosophy. Output: diagrams and text on the home page reworked; old "should we build it"
  highlighted like the new "should we scale it".
- **The whole book on the site, 23 Dec.** Need: Adam asked for the complete book laid out for
  the screen. Input: PDF extraction (`build/ex.py`). Output: the Read view with contents rail,
  per-chapter notes, note popovers, tables as tables (cards on phones).
- **Verification pass and Appendix C, 23 Dec.** Need: remove draft placeholders, verify flagged
  notes, add the annotated bibliography. Output: notes rewritten after web checks
  (`build/fixes.py`), Appendix C written (`build/appendix_d.py`), appendices re-lettered A to C.
- **Responsive, 23 Dec.** Need: phone and tablet use. Output: `build/responsive.py`.
- **"In the book" links, 23 Dec.** Need: every site section should point to its source section.
  Output: `build/links.py`; 416 links checked.
- **Handoff port, 23 Dec.** Need: edits made on the live site from outside the build had to
  survive rebuilds; Ch 14 matrix labels, 37 broken table words and British spellings fixed.
  Input: diff of the live page against the build (`build/live_pairs.json`). Output: `fixes.py`
  stages for all of it.
- **Chapter 7 tone, 23 Dec.** Need: Adam wanted the roles chapter not to read as disparaging.
  Output: 11 passages softened in `fixes.py`.

## In the repository

- **e6c05b8 Add the site, its build chain and the Signal restyle.** Need: Adam asked for a
  restyle he could revert, and for the site to live in his GitHub as the authoritative source.
  Input: the Signal design system he chose; the build scripts from the container. Output:
  `site/index.html` in the Signal look, `site/index.navy.html` for a one-step revert,
  `build/signal.py` as a removable last step, `make.sh`, README.
- **ae76af4 Add license.** Need: Adam's choice on the decision card. Output: `LICENSE` (MIT for
  code, all rights reserved for the book text) and `NOTICE.md`.
- **261fc30, 83ba1a9, 7f7a5f1, 7fd94e0, 33e2ee7, 0387787 Introduction opening.** Need: Adam's
  draft of a new opening (post-agile as post what "Agile" became, truer to the Manifesto,
  unlearning as the deciding ability), refined line by line in chat. Input: his messages,
  edited rather than regenerated. Output: seven new paragraphs before the dot-voting scene in
  `fixes.py`; "perverted" in bold at his request; "Engineers did not turn on agile. They turned
  on the thing wearing its name."; the smart-people, adversaries-versus-allies close.
- **77b61f6 Carry the opening into the home page.** Need: Adam asked for the message in the
  landing view and the first scrolls. Output: hero leads, stats lead and constraint section in
  `site/base.html` rewritten; hero links to the Introduction.
- **b60ab7b Inline source links; 161 notes.** Need: Adam asked for URLs inline in the text as
  well as references after each section, across the whole book. Input: a hand-picked anchor
  phrase per note (`build/anchors.py`). Output: 105 inline links; the Introduction's four new
  notes (Manifesto history, Bonchek, Toffler with the misattribution flagged, Hedberg); all
  other notes renumbered up by four; Appendix C entries for the three new sources.
- **7154e29 Home: the price of exploring.** Need: Adam's rewrite of the landing lead's ending.
  Output: "AI is collapsing the price of exploring…" and the second lead trimmed.
- **e9b8016 Forward the old artifact address.** Need: links Adam had already shared pointed at
  the claude.ai artifact; the site now lives at www.postagile.net. Output: `site/moved.html`,
  published at the old address, forwarding with the #hash kept. The artifact is no longer a
  mirror.
- **eae6f75 Contact.** Need: Adam asked for the new adam@postagile.net address on the site.
  Output: a line on the About page and a link in the footer.
- **Documentation standard.** Need: Adam asked that the repository itself explain the need,
  input and output of each change, retroactively too. Output: this file; a docblock at the top
  of every script and of `make.sh`; commit messages keep carrying the same.
- **Link previews for LinkedIn.** Need: Adam will invite readers from LinkedIn posts; a shared
  link should render a proper card and land on the passage. Input: the Signal look and the
  Introduction's first line. Output: `site/og.png` (1200×630), Open Graph and Twitter card tags,
  a canonical URL and a refreshed meta description in `site/base.html`. Passage deep links
  (`#book-ch3-s2`, `#book-fn-12`) were already stable and shareable. The passage comment and
  vote feature is built in its own thread and lands as its own commits.
- **Phone width fix in the reader.** Need: at 500px and below the page laid out 600px wide, so
  phones showed it zoomed out (reported by the comments thread). Input: measurement at 360px:
  three-column book tables were not becoming cards (only four-column ones did), and the
  previous/next chapter links inherited the top nav's no-wrap rule. Output: on phones every
  book table becomes cards, table wrappers can scroll instead of widening the page, and
  chapter links wrap; page width at 360px is now 360px on every view checked.
- **Reader comments and thumbs on passages.** Need: Adam asked that visitors can highlight
  passages and comment on them in public, each comment reaching his Gmail with a tag for sorting
  and quarantining; then for thumbs up and down on highlighted text in the manner of Medium, ready
  for readers arriving from his LinkedIn posts. Input: the reader's text selection; a Cloudflare D1
  database, a mailer Worker and a Turnstile widget on the account. Output: `build/comments.py`
  (with `comments.css` and `comments.js`) as the last build step; `functions/api/comments.js`,
  `votes.js` and `moderate.js`; `server/lib.js` and `server/schema.sql`; `worker/mailer.js`;
  the "Reader comments" section of the README. On the live site comments are public at once
  (Adam's choice, `MODERATION=open`); suspected spam is quarantined until published by hand.
- **Waiting badge and 48-hour approval.** Need: Adam asked that a comment waiting for approval
  is shown to all readers with a "Waiting for approval" badge, and that it counts as approved
  after 48 hours unless he decides first. Input: his screenshot of the old sender-only notice.
  Output: `server/lib.js` (`moderationMode`, `settle`), `functions/api/comments.js` (waiting
  comments are listed with `waiting: 1`; the 48 hours are applied when the list is read and
  then written down), the badge in `build/comments.js` and `comments.css`. Suspected spam stays
  hidden and is never approved automatically. This replaces the earlier `MODERATION=open`.
- **Moderation page with sign-in and roles.** Need: Adam asked for a private page to moderate,
  answer and delete comments with his Google login or a passkey, then for an authentication
  and authorization framework with federated logins so that more moderators can manage the
  community with fewer rights than an admin. Input: the comment tables; a Google OAuth client
  id once it exists. Output: `site/admin/` (page), `site/_headers`, `functions/admin/api/`,
  `server/admin.js` (passkeys, one-time links, OpenID Connect sign-in, the roles admin and
  moderator, people management, action log), new tables at the end of `server/schema.sql`, the
  "Moderation page" section of the README. Moderator replies show a "Moderator" tag on the site.
- **Reader id on comments.** Need: the participation badges (built in their own thread) have to
  know which browser wrote a comment; until now only votes carried that. Output: column
  `comments.reader`, sent by `build/comments.js` with each comment and never returned;
  `data-c="<comment id>"` on each comment in the panel.
- **Consent for social media and the Social tab.** Need: Adam asked for a checkbox along the
  lines of "I consent to my comment being shared on social media" and a simple back end for
  managing it, private to him, usable on the web and from his Claude sessions. Input: the
  reader's tick. Output: the unticked box on every comment form (`build/comments.js`), columns
  `comments.share`, `shared_at`, `shared_note`, a line in the email notice (`server/lib.js`),
  the right `social` and the actions share-mark, share-unmark and share-withdraw
  (`server/admin.js`), the tab Social on `/admin/` with "Copy for a post" (no link in the text),
  and the SQL for the same in the README. The answer is never sent to browsers, and no one but
  the writer can switch a consent on.
- **Anonymous or LinkedIn.** Need: Adam asked that people comment either anonymously or with
  their LinkedIn account, using LinkedIn's federated login. Input: a LinkedIn developer app
  (client id and secret as Pages variables), once it exists. Output: `server/readers.js` and
  `functions/api/auth/[[path]].js` (authorization code flow, name only), tables `readers` and
  `reader_sessions`, columns `comments.via` and `account`, the "Comment as" choice and the
  LinkedIn mark in `build/comments.js`; the draft survives the trip to LinkedIn. Without the
  variables the sign-in is off: the name field is optional and an empty one posts as Anonymous.
- **Thumbs on comments and replies.** Need: Adam asked that comments and replies can be voted
  on as well. Input: a reader's click on a thumb under a comment. Output: table `comment_votes`,
  `functions/api/votes.js` takes `{ comment, value, voter }`, `GET /api/comments` carries `up`
  and `down` per comment, the thumbs in the panel, the counts on the moderation page. The
  browser that wrote a comment cannot vote on it; deleting a comment deletes its thumbs.
- **Switch for comments, and a test site.** Need: Adam asked for a test instance so that QA does
  not clutter the live site, and for comments to be off on the live site for now. Input: the row
  `comments` in table `settings` of each deployment's database, or the variable `COMMENTS`; a
  second Cloudflare Pages project. Output: `commentsOn` in `server/lib.js`, checked by
  `functions/api/comments.js`, `votes.js` and `server/readers.js`; the switch on the moderation
  page (Settings); invitations that stay hidden until the page learns comments are on
  (`build/comments.py`, `comments.css`, `comments.js`); a corner label on deployments that name
  themselves (`ENV_LABEL`); `noindex` for test.postagile.net and pages.dev addresses in
  `site/_headers`; the README section "Switching comments on and off, and the test site". The
  log on the moderation page now names the setting that changed and the sharing actions.
- **Separate passkeys for the test site.** Need: the test site shares the domain postagile.net
  with the live site but has its own database; a passkey made on one would have replaced the
  other's on the same device. Input: the variable `PASSKEY_DOMAIN` (test site:
  `test.postagile.net`). Output: `relyingParty` in `server/admin.js` uses it before `MAIL_DOMAIN`.
  The live site has no such variable and behaves as before.

- **Reader badges (the public half).** Need: Adam asked for a badge system for readers who take
  part, kept apart from this repository so that the rules cannot be read here and gamed. Input:
  the id each browser already keeps for its thumbs; a private badge service bound to the Pages
  project as `BADGES`. Output: `functions/api/badges.js`, a pass-through to that service;
  `build/badges.py` (with `badges.css` and `badges.js`) as the last build step, which draws a
  "Your badges" line under the invitation in the reader, a panel of earned and still-to-earn
  badges, a notice for a new badge and small marks after commenters' names; the "Reader badges"
  section of the README. Which badges exist, their names and how they are earned come from the
  service and are not in this repository. Without the binding nothing shows.
  Problem space: a reward has to be seen where the reader is and when it is earned; this
  repository is public and its script is shipped to every visitor, so nothing here may say what a
  badge means; readers have no accounts; the book must keep working when the badge service does
  not; the comments script belongs to other work and must not be edited for this.
  Approach: the page draws from data only (a name, one line, one of eight shapes, one of three
  tiers), so a new badge needs no change here; the reader is the id the browser already keeps
  for thumbs, read and never created by the badge script; `/api/badges` is a door with nothing
  behind it, connected to the private Worker by a Cloudflare service binding, so that Worker
  needs no web address; every failure turns into "show no badges"; the marks next to names are
  added from outside the comments panel, found by `data-c` and re-added after each redraw.
- **Comments at length in the badge files.** Need: Adam asked (23 Dec) for verbose comments that
  set out the problem space and the approach followed, retroactively and for every edit from now
  on, without a record of discarded attempts. Input: the four badge files as merged so far.
  Output: each file's docblock gains "Problem space" and "Approach"; each block of code in
  `build/badges.js`, `build/badges.css`, `build/badges.py` and `functions/api/badges.js` carries
  its own problem and approach; the README states the rule; `site/index.html` rebuilt (it carries
  the script and styles with their comments). No code changed: with the comments stripped, the
  four files are identical to the previous commit.
- **Badge marks next to a name keep up, 24 Dec.** Need: after main gained the rule that a new
  comment is shown at once with a "Waiting for approval" tag, the walk-through of the badges on a
  local copy showed the marks next to a commenter's name going stale: they were drawn once per
  comment and never again while the panel stayed open. Input: the answer of `/api/badges?comments=1`,
  which the page already fetches again after the reader's own action. Output: `build/badges.js`
  (`decorate`) redraws a comment's marks when the latest answer lists different badges for it, and
  removes them when it lists none; `site/index.html` rebuilt.

  Problem space: the marks are added to a panel that another script draws, and a
  MutationObserver repeats the pass after every change to the panel, including the changes this
  script makes itself. "Skip a comment that already has marks" kept that from looping, but it
  also meant a comment could never show a newer set. Approach: each set of marks records which
  badges it shows (`data-b`). A pass skips a comment whose record equals the latest answer and
  replaces the marks of one whose record differs, so the observer still comes to rest after one
  extra pass. Checked in a browser against a local copy of the site and the badge service: one
  mark while the comment waited, two after it was approved and counted, no errors from the page.
- **Badges keep quiet where comments are off, 24 Dec.** Need: comments can now be switched off
  per site, and are off on the live site for now. With them off a reader has no thumbs and no
  comment form, so the "Your badges" line would invite people to something they cannot do. Input:
  the class `cm-on` that `build/comments.js` puts on `<html>` only where comments are on. Output:
  one rule in `build/badges.css` that keeps the "Your badges" line and the new-badge notice hidden
  without that class; `site/index.html` rebuilt.

  Problem space: the badges script and the comments script are separate and neither calls the
  other, yet the badges only make sense where the comments are available. Approach: use the
  signal the comments script already gives to its own invitations rather than add a second
  switch. The panel and the marks next to names need no rule, because they can only be reached
  through that line, the notice or a comment. Checked in a browser on a local copy with comments
  switched off and on.
