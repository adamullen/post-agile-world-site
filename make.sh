#!/usr/bin/env sh
# make.sh: rebuild site/index.html from the extracted book text and the site base.
# Need:   one command that reproduces the published file byte for byte.
# Input:  build/book.json, build/*.py, site/base.html. Needs python3; node only for the script check.
# Output: site/index.html (committed and deployed), plus the generated build/book2.json,
#         build/fragment.html and build/sections.json (ignored by git).
# Steps: fixes.py (book.json -> book2.json: text corrections, Appendix C) ->
#        build.py (book2.json -> fragment.html, sections.json) ->
#        base.html copied to index.html -> inject.py (adds the reader) ->
#        responsive.py (phone/tablet rules) -> links.py ("In the book" links) ->
#        signal.py (Signal restyle; drop this line to get the navy look) ->
#        comments.py (reader comments: highlights, the comment panel, the invitations) ->
#        badges.py (reader badges: the drawing code only; the rules are in a private service).
set -e
cd "$(dirname "$0")"
python3 build/fixes.py
python3 build/build.py
cp site/base.html site/index.html
python3 build/inject.py
python3 build/responsive.py
python3 build/links.py
python3 build/signal.py
python3 build/comments.py
python3 build/badges.py
node -e '
const fs=require("fs");const h=fs.readFileSync("site/index.html","utf8");
const re=/<script>([\s\S]*?)<\/script>/g;let m,n=0;while((m=re.exec(h))){new Function(m[1]);n++}
console.log("js ok",n)'
echo "built site/index.html ($(wc -c < site/index.html) bytes)"
