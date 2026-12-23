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
import os, sys
BK = os.path.dirname(os.path.abspath(__file__))
P = os.environ.get('SITE_OUT', os.path.join(BK, '..', 'site', 'index.html'))
s = open(P).read()
if 'BADGES-CSS' in s: sys.exit('badges already applied')
if 'COMMENTS-JS' not in s: sys.exit('badges.py: run comments.py first, badges build on reader comments')

css = open(os.path.join(BK, 'badges.css')).read()
js = open(os.path.join(BK, 'badges.js')).read()
i = s.rindex('</style>')
s = s[:i] + css + s[i:]
START = "window.addEventListener('hashchange',route);route();"
if s.count(START) != 1: sys.exit('badges.py: expected exactly one place for the script, found ' + str(s.count(START)))
s = s.replace(START, js + START, 1)

open(P, 'w').write(s)
print('badges added', len(s))
