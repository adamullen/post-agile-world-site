"""build.py: render the corrected book as the HTML fragment the site embeds.

Need:   the reader view needs chapter sections with stable ids (for deep links
        and the "In the book" links), note markers that open popovers, a notes
        list after each chapter, tables that become cards on phones, and, since
        2026-12-23, inline source links on the phrase before each note marker.
Input:  build/book2.json (from fixes.py), build/anchors.py (note number to
        anchor phrase, plus URL overrides).
Output: build/fragment.html (the reader markup) and build/sections.json (section
        titles per chapter, used by links.py to label links). Both generated.
Fails:  if an anchor phrase in anchors.py no longer occurs before its marker.
Ids:    chapters are book-<id> (book-ch3, book-interlude-1, book-appendix-b),
        sections book-<id>-s<n>, notes book-fn-<n>, markers book-ref-<n>.
"""
import os as _os
_BK=_os.path.dirname(_os.path.abspath(__file__))
_SITE=_os.environ.get('SITE_OUT',_os.path.join(_BK,'..','site','index.html'))
import json, re, html
d=json.load(open(_os.path.join(_BK,'book2.json')))
blocks=d['blocks']; foot={f['num']:f['html'] for f in d['foot']}

def linkify(h):
    return re.sub(r'(?<!["\'>])(https?://[^\s<]+?)([).,;\]]*)(?=\s|$|<)',lambda m:f'<a href="{m.group(1)}" rel="noopener" target="_blank">{m.group(1)}</a>{m.group(2)}',h)
# ---- inline source links: the phrase before a note marker links to the note's URL ----
import importlib.util as _ilu
_spec=_ilu.spec_from_file_location('anchors',_os.path.join(_BK,'anchors.py')); _anch=_ilu.module_from_spec(_spec); _spec.loader.exec_module(_anch)
ANCH={str(k):v for k,v in _anch.ANCH.items()}; ANCHURL={str(k):v for k,v in _anch.URL.items()}
_URLRE=re.compile(r'https?://[^\s<>"\)\]]+')
_linked=set(); _missed=[]
def inline_links(h):
    out=h
    for m in reversed(list(re.finditer(r'<sup data-fn="(\d+)">\d+</sup>',h))):
        n=m.group(1)
        if n not in ANCH: continue
        url=ANCHURL.get(n) or (_URLRE.findall(foot.get(n,'')) or [None])[0]
        if not url: _missed.append((n,'no url')); continue
        ph=ANCH[n]; i=out.rfind(ph,0,m.start()) if m.start()<=len(out) else -1
        if i<0 or '<a ' in out[i:m.start()]: _missed.append((n,ph)); continue
        out=out[:i]+'<a class="srcx" href="%s" target="_blank" rel="noopener">%s</a>'%(html.escape(url,quote=True),ph)+out[i+len(ph):]
        _linked.add(n)
    return out

def tidy(h):
    h=re.sub(r'<(i|b)> ',r' <\1>',h); h=re.sub(r' </(i|b)>',r'</\1> ',h)
    h=re.sub(r'<(i|b)></\1>','',h); h=re.sub(r'\s+',' ',h).strip()
    h=inline_links(h)
    h=re.sub(r'<sup data-fn="(\d+)">\d+</sup>',r'<a class="fnref" href="#book-fn-\1" id="book-ref-\1" aria-label="Note \1">\1</a>',h)
    return h

# ---- split into sections at h1 ----
secs=[]; front=[]
cur=None
for b in blocks:
    if b['type']=='h1':
        cur=dict(title=re.sub('<[^>]+>','',b['html']).strip(), body=[]); secs.append(cur)
    elif cur is None: front.append(b)
    else: cur['body'].append(b)

# front matter: pull the summary paragraphs and the status/placeholder notes
about=[]; summary=[]; mode=None
for b in front:
    t=re.sub('<[^>]+>','',b.get('html','')).strip()
    if b['type']=='h2':
        if t.startswith('Draft manuscript'): mode='about'
        elif t.startswith('A summary'): mode='summary'
        else: mode='skip'
        continue
    if mode=='about' and (t.startswith('Status of this document') or t.startswith('Placeholders')): about.append(b)
    elif mode=='summary': summary.append(b)
    elif mode=='skip' and t.startswith('The summary ends'): summary.append(b)

PARTS={1:('Part I','The argument'),4:('Part II','Structure'),8:('Part III','Function'),11:('Part IV','Process'),14:('Part V','Scale and refusals')}
def ident(title):
    m=re.match(r'Chapter (\d+)',title)
    if m: return 'ch'+m.group(1)
    if title.startswith('Introduction'): return 'intro'
    if title.startswith('Interlude'): ident.n+=1; return 'interlude-'+str(ident.n)
    if title.startswith('Epilogue'): return 'epilogue'
    m=re.match(r'Appendix ([A-D])',title)
    if m: return 'appendix-'+m.group(1).lower()
    return re.sub(r'[^a-z0-9]+','-',title.lower()).strip('-')
ident.n=0

order=[dict(id='summary',kicker='Before the book',title='A summary for the change-management reader',body=summary,about=[])]
for s in secs:
    sid=ident(s['title'])
    if ': ' in s['title']: k,t=s['title'].split(': ',1)
    else: k,t='',s['title']
    order.append(dict(id=sid,kicker=k,title=t,body=s['body']))

SECT={}
def render_blocks(body,sid=''):
    out=[]; i=0; refs=[]; sn=0
    while i<len(body):
        b=body[i]
        if b['type']=='li':
            items=[]
            while i<len(body) and body[i]['type']=='li':
                items.append('<li>'+tidy(body[i]['html'])+'</li>'); i+=1
            out.append('<ul>'+''.join(items)+'</ul>'); continue
        if b['type']=='table':
            rows=b['rows']; hdr=[re.sub('<[^>]+>','',c) for c in rows[0]]
            wide=' wide' if b['ncols']>=4 else ''
            t=['<div class="tscroll"><table class="bt'+wide+'"><thead><tr>'+''.join('<th scope="col">'+tidy(c)+'</th>' for c in rows[0])+'</tr></thead><tbody>']
            for r in rows[1:]:
                t.append('<tr>'+''.join(f'<td data-h="{html.escape(hdr[j],quote=True)}">{tidy(c)}</td>' for j,c in enumerate(r))+'</tr>')
            t.append('</tbody></table></div>'); out.append(''.join(t)); i+=1; continue
        h=tidy(b['html'])
        if b['type']=='h2':
            cls=' class="mm"' if h.strip()=='Monday morning' else ''
            sn+=1; SECT.setdefault(sid,[]).append(re.sub('<[^>]+>','',h).strip())
            out.append(f'<h3{cls} id="book-{sid}-s{sn}">{h}</h3>')
        elif b['type']=='slide': out.append(f'<p class="slide">{h}</p>')
        elif b['type']=='note': out.append(f'<p class="draftnote">{h}</p>')
        else: out.append(f'<p>{h}</p>')
        i+=1
    htmlout='\n'.join(out)
    refs=re.findall(r'id="book-ref-(\d+)"',htmlout)
    return htmlout,refs

# ---- body + toc ----
body=[]; toc=[]; chapn=0
for idx,s in enumerate(order):
    m=re.match(r'ch(\d+)$',s['id'])
    if m and int(m.group(1)) in PARTS:
        pn,pt=PARTS[int(m.group(1))]
        body.append(f'<div class="partdiv" id="book-part-{pn.split()[1].lower()}"><span>{pn}</span>{pt}</div>')
        toc.append(f'<div class="rpart">{pn} · {pt}</div>')
    elif idx==0: toc.append('<div class="rpart">Front matter</div>')
    elif s['id'] in ('intro',): toc.append('<div class="rpart">Opening</div>')
    elif s['id'].startswith('interlude'): toc.append('<div class="rpart">Seam</div>')
    elif s['id']=='epilogue': toc.append('<div class="rpart">Closing</div>')
    elif s['id']=='appendix-a': toc.append('<div class="rpart">Appendices</div>')
    content,refs=render_blocks(s['body'],s['id'])
    notes=''
    if refs:
        notes='<section class="notes" aria-label="Notes"><h4>Notes</h4><ol>'+''.join(f'<li id="book-fn-{n}" value="{n}">{linkify(tidy(foot[n]))} <a class="back" href="#book-ref-{n}" aria-label="Back to text">↩</a></li>' for n in refs)+'</ol></section>'
    aboutbox=''
    if s.get('about'):
        aboutbox='<aside class="draftnote"><b>About this draft.</b> '+' '.join(re.sub(r'^<b>[^<]*</b>\s*','',tidy(b['html'])) for b in s['about'])+'</aside>'
    prev=order[idx-1] if idx>0 else None; nxt=order[idx+1] if idx+1<len(order) else None
    nav='<nav class="rnav" aria-label="Chapter navigation">'
    nav+=(f'<a href="#book-{prev["id"]}">← {html.escape((prev["kicker"]+": " if prev["kicker"] and not prev["kicker"].startswith("Before") else "")+prev["title"])}</a>' if prev else '<span></span>')
    nav+=(f'<a href="#book-{nxt["id"]}">{html.escape((nxt["kicker"]+": " if nxt["kicker"] else "")+nxt["title"])} →</a>' if nxt else '<a href="#read">Back to the contents ↑</a>')
    nav+='</nav>'
    kick=f'<div class="ck">{html.escape(s["kicker"])}</div>' if s['kicker'] else ''
    body.append(f'<article class="chap" id="book-{s["id"]}">{kick}<h2>{html.escape(s["title"])}</h2>{aboutbox}\n{content}\n{notes}{nav}</article>')
    label=s['title'] if not s['kicker'] or s['kicker'].startswith('Before') else (s['kicker'].replace('Chapter ','')+'. '+s['title'] if s['kicker'].startswith('Chapter') else s['kicker']+': '+s['title'])
    toc.append(f'<a href="#book-{s["id"]}" data-sec="book-{s["id"]}">{html.escape(label)}</a>')

fragment=f'''<!-- READ:START -->
<section class="view" id="v-read">
  <div class="band rhead">
    <div class="wrap">
      <div class="kicker">The book</div>
      <h1>Working in a Post&#8209;Agile World</h1>
      <p class="lead">The complete book, laid out for reading on screen: the introduction, fifteen chapters, three interludes, the epilogue and the appendices, with every note in place.</p>
      <p class="muted" style="max-width:70ch">Click a note number to read the note where you are; each chapter also lists its notes at the end. Appendix C is an annotated bibliography of everything the book cites.</p>
    </div>
  </div>
  <div class="reader">
    <div class="wrap rgrid">
      <nav class="rtoc" aria-label="Contents">
        <details class="rtoc-m" open>
          <summary>Contents</summary>
          <div class="rtoc-list">
{chr(10).join(toc)}
          </div>
        </details>
      </nav>
      <div class="rbody">
{chr(10).join(body)}
      </div>
    </div>
  </div>
</section>
<!-- READ:END -->'''
open(_os.path.join(_BK,'fragment.html'),'w').write(fragment)
print(len(fragment), 'bytes;', len(order), 'sections')

import json as _j
_j.dump({'sections':SECT,'titles':{o['id']:(o['kicker'],o['title']) for o in order}},open(_os.path.join(_BK,'sections.json'),'w'),ensure_ascii=False,indent=0)
print('inline links:',len(_linked),'missed:',_missed)
if _missed: raise SystemExit('inline link anchors not found: '+str(_missed))
