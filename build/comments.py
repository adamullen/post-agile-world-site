# comments.py: add reader comments on passages to the built site. Runs after signal.py.
#
# Need:   Adam asked (2026-12-23) that visitors can highlight a passage of the book, give it a thumbs
#         up or down and comment on it in public, and that the site invites them to. This step puts the browser half of that
#         into the page; the server half is functions/api/ (see the README, "Reader comments").
# Input:  site/index.html as left by signal.py; build/comments.css and build/comments.js.
# Output: site/index.html with
#           - the comment styles before the last </style>,
#           - the comment script inside the page script, just before the router starts,
#           - an invitation in the head of the reader and one sentence in the home page's book band.
#             Both are hidden until the page learns that comments are switched on for the site it
#             is served from (class cm-on on <html>, set by comments.js).
#         The step stops with an error if a place it writes to has changed, so a silent miss is not possible.
import os, sys
BK = os.path.dirname(os.path.abspath(__file__))
P = os.environ.get('SITE_OUT', os.path.join(BK, '..', 'site', 'index.html'))
s = open(P).read()
if 'COMMENTS-CSS' in s: sys.exit('comments already applied')

def put(old, new, what):
    global s
    if s.count(old) != 1: sys.exit('comments.py: expected exactly one place for ' + what + ', found ' + str(s.count(old)))
    s = s.replace(old, new, 1)

css = open(os.path.join(BK, 'comments.css')).read()
js = open(os.path.join(BK, 'comments.js')).read()
i = s.rindex('</style>')
s = s[:i] + css + s[i:]
put("window.addEventListener('hashchange',route);route();", js + "window.addEventListener('hashchange',route);route();", 'the script')

# the invitation in the reader head, after the lead paragraph
LEAD = 'the epilogue and the appendices, with every note in place.</p>\n'
INVITE = ('      <p class="cm-invite"><span><b>Argue with the book.</b> Select any passage to give it a thumbs up or down, or to comment on it in public. '
          '<mark>Highlighted passages</mark> already have votes or comments. Click one to add yours.</span></p>\n')
put(LEAD, LEAD + INVITE, 'the reader invitation')

# one sentence in the home page band that points to the book
HOME = 'with its notes, its tables and its Monday-morning moves.</p>'
put(HOME, HOME[:-4] + '<span class="cm-home"> Select any passage to give it a thumbs up or down, or to comment on it. Every comment goes to the author.</span></p>', 'the home invitation')

open(P, 'w').write(s)
print('comments added', len(s))
