# badges.py: add reader badges to the built site. Runs after comments.py.
#
# Need:   Adam asked (2026-12-23) for badges for readers who take part. The rules live in a private
#         service, apart from this repository; this step only puts the drawing code into the page.
#         The server half here is functions/api/badges.js, a pass-through to that service
#         (see the README, "Reader badges").
# Input:  site/index.html as left by comments.py; build/badges.css and build/badges.js.
# Output: site/index.html with
#           - the badge styles before the last </style>,
#           - the badge script inside the page script, after the comments script and just before
#             the router starts.
#         The script adds its own elements when the page runs, so no page text is changed here.
#         The step stops with an error if the place it writes to has changed.
#
# Problem space
#   1. The site is one built file, site/index.html, made by a chain of steps in make.sh. Badges
#      have to enter through that chain, or the next rebuild would silently drop them.
#   2. The step before this one (comments.py) belongs to other work and is still changing. A step
#      that edits the same page text as it does would break whenever that text is reworded.
#   3. The build must stay deterministic: the same inputs give the same file, byte for byte.
#   4. A step that cannot find its place must not produce a page that merely lacks badges.
#
# Approach
#   1. One more step at the end of the chain, shaped like comments.py: read the page, add, write.
#   2. Add only two things, at two anchors that do not depend on any wording: the styles before
#      the last </style>, the script just before the line that starts the router. Everything a
#      reader sees is created by the script when the page runs.
#   3. No dates, random values or network calls; the two files are inserted as they are.
#   4. Stop with a clear message if the step ran twice, if comments.py has not run (badges build
#      on its panel and its reader id), or if the router line is not there exactly once.
import os, sys
BK = os.path.dirname(os.path.abspath(__file__))
P = os.environ.get('SITE_OUT', os.path.join(BK, '..', 'site', 'index.html'))
s = open(P).read()
# Running twice would insert everything twice; the marker comment in the styles tells.
if 'BADGES-CSS' in s: sys.exit('badges already applied')
if 'COMMENTS-JS' not in s: sys.exit('badges.py: run comments.py first, badges build on reader comments')

css = open(os.path.join(BK, 'badges.css')).read()
js = open(os.path.join(BK, 'badges.js')).read()
# Styles go last in the last style block, so they come after the Signal and comment rules.
i = s.rindex('</style>')
s = s[:i] + css + s[i:]
# The script goes immediately before the router starts. comments.py inserts at the same line,
# and ran first, so the badge script lands after the comments script, whose panel it looks for.
START = "window.addEventListener('hashchange',route);route();"
if s.count(START) != 1: sys.exit('badges.py: expected exactly one place for the script, found ' + str(s.count(START)))
s = s.replace(START, js + START, 1)

open(P, 'w').write(s)
print('badges added', len(s))
