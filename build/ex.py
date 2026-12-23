"""ex.py: extract the manuscript PDF into build/book.json.

Need:   the site shows the complete book, so the text has to leave the PDF as
        structured blocks (headings, paragraphs, lists, tables, slides, notes)
        rather than as page images.
Input:  the manuscript PDF, path given as the first argument (default book.pdf).
        Needs the pymupdf package; english-words is optional and only improves
        the repair of words the PDF broke across lines.
Output: build/book.json, a dict with "blocks" (ordered, each with a type, html
        and the page number it came from) and "foot" (the numbered notes).
Run:    only when the manuscript changes. book.json is committed so the site
        builds without the PDF.
"""
import pymupdf, re, html, json, collections, sys, os
doc=pymupdf.open(sys.argv[1] if len(sys.argv)>1 else 'book.pdf')  # path to the manuscript PDF
WORDS=None
try:
    from english_words import get_english_words_set
    WORDS=get_english_words_set(['web2'],lower=True)
except Exception as e:
    WORDS=set()
def esc(t): return html.escape(t,quote=False)

def page_frags(pno):
    p=doc[pno]; frags=[]
    for b in p.get_text('dict')['blocks']:
        if b['type']!=0: continue
        for l in b['lines']:
            spans=[]
            for s in l['spans']:
                if s['text']=='' : continue
                sz=round(s['size'],1); fl=s['flags']
                sup = sz in (7.0,5.7) or (bool(fl&1) and s['text'].strip()!='')
                spans.append(dict(t=s['text'],b=bool(fl&16),i=bool(fl&2),sup=sup,sz=sz,x0=s['bbox'][0],x1=s['bbox'][2],base=s['origin'][1]))
            if not spans or not ''.join(s['t'] for s in spans).strip(): continue
            main=[s for s in spans if not s['sup']]
            base = main[0]['base'] if main else spans[0]['base']+(3.5 if spans[0]['sz']==5.7 else 4.0)
            sz = max(s['sz'] for s in main) if main else spans[0]['sz']
            frags.append(dict(y=base,x0=l['bbox'][0],x1=l['bbox'][2],spans=spans,sz=sz))
    frags.sort(key=lambda f:(round(f['y']),f['x0']))
    return frags

def merge(frags, edges):
    out=[]
    for f in frags:
        if out:
            prev=out[-1]
            if abs(prev['y']-f['y'])<=4.5 and (prev['sz']>=9)==(f['sz']>=9):
                gap=f['x0']-prev['x1']
                crosses=any(prev['x1']-3<c<f['x0']+3 for c in edges)
                if gap<30 and not crosses:
                    prev['spans'].extend(f['spans']); prev['x1']=max(prev['x1'],f['x1']); prev['sz']=max(prev['sz'],f['sz'])
                    continue
        out.append(dict(f, spans=list(f['spans'])))
    return out

def spans_html(spans):
    """render spans to html with bold/italic/sup; insert spaces by geometry"""
    out=[]; prev=None
    for s in spans:
        t=s['t']
        if prev is not None:
            gap=s['x0']-prev['x1']
            if gap>1.2 and not prev['t'].endswith(' ') and not t.startswith(' ') and not s['sup']:
                out.append(' ')
        if s['sup']:
            n=t.strip()
            if n: out.append(f'<sup data-fn="{esc(n)}">{esc(n)}</sup>')
        else:
            h=esc(t)
            if s['b']: h=f'<b>{h}</b>'
            if s['i']: h=f'<i>{h}</i>'
            out.append(h)
        prev=s
    s=''.join(out)
    s=re.sub(r'</b><b>','',s); s=re.sub(r'</i><i>','',s); s=re.sub(r'</i></b><b><i>','',s)
    return re.sub(r'\s+',' ',s)

def plain(spans): return re.sub(r'\s+',' ',''.join(s['t'] for s in spans if not s['sup'])).strip()

LAYOUTS={5:[76.2,160.4,244.6,328.8,412.9],4:[76.2,181.1,285.9,390.7],2:[76.2,285.9]}
def near(a,b,tol=3): return abs(a-b)<=tol
def col_of(x,lefts):
    for i,L in enumerate(lefts):
        if near(x,L) or near(x,L+15.1): return i
    return None

def isword(w):
    w=w.lower()
    if w in WORDS: return True
    for suf,rep in (('s',''),('es',''),('ing',''),('ing','e'),('ed',''),('ed','e'),('ly',''),('ies','y')):
        if w.endswith(suf) and len(w)>len(suf)+2 and (w[:-len(suf)]+rep) in WORDS: return True
    return False
def joinlines(parts, cell=False):
    """join html line pieces; in narrow cells, repair words Word broke without a hyphen"""
    res=''
    for p in parts:
        p=p.strip()
        if not p: continue
        if not res: res=p; continue
        rt=re.sub(r'<[^>]+>','',res); pt=re.sub(r'<[^>]+>','',p)
        joined=False
        if cell and WORDS:
            m1=re.search(r'([A-Za-z]+)$',rt); m2=re.match(r'^([a-z]+)\b',pt)
            if m1 and m2:
                al=m1.group(1).lower(); b=m2.group(1)
                if len(al)>=5 and not isword(al) and (isword(al+b) or not isword(b) or len(b)<=2):
                    joined=True
        if re.search(r'https?://\S*$',rt) and not rt.endswith(' ') and re.match(r'^[\w./?=&#%-]',pt) and not re.match(r'^(and|or|the|accessed|see)\b',pt):
            joined=True
        res = res+p if joined else res+' '+p
    return res

# ---------- main pass ----------
blocks=[]   # list of dict(type, ...)
foot=[]     # footnotes: list of (num, html)
state=dict(para=None, table=None, lastkind=None)

def flush_para():
    if state['para']:
        blocks.append(dict(type=state['para']['type'], html=joinlines(state['para']['lines']), pno=state['para']['pno']))
        state['para']=None
def flush_table():
    t=state['table']
    if t:
        rows=[]
        for r in t['rows']:
            rows.append([joinlines(c,True) for c in r])
        blocks.append(dict(type='table', rows=rows, ncols=len(t['lefts']), pno=t['pno']))
        state['table']=None

for pno in range(len(doc)):
    fr=page_frags(pno)
    # split the page into segments at headings; pick a table layout per segment
    fr_sorted=fr
    seg_edges=set()
    for L in (76.2,160.4,244.6,328.8,412.9,181.1,285.9,390.7): pass
    lines=merge(fr,[L-2 for L in (160.4,244.6,328.8,412.9,181.1,285.9,390.7)])
    # merging with all edges can split a body line at a column edge if a word gap straddles it; re-merge body-wide lines later
    segs=[]; cur=[]
    for i,l in enumerate(lines):
        if l['sz']>=14 and cur: segs.append(cur); cur=[]
        cur.append(i)
    if cur: segs.append(cur)
    tab_idx=set(); seg_layout={}
    for si,seg in enumerate(segs):
        xs=[lines[i]['x0'] for i in seg if lines[i]['sz']==11.6]
        layout=None
        cands=[]
        if si==0 and state['table']: cands.append(state['table']['lefts'])
        cands+= [LAYOUTS[n] for n in sorted(LAYOUTS)]
        for lefts in cands:
            exact=[x for x in xs if any(abs(x-L)<0.6 or abs(x-(L+15.1))<0.6 for L in lefts[1:])]
            firsts=[x for x in exact if any(abs(x-(L+15.1))<0.6 for L in lefts[1:])]
            carried = si==0 and state['table'] and lefts==state['table']['lefts'] and len(exact)>=1
            if (len(exact)>=3 and len(firsts)>=2 or carried) and all(near(x,76.2) or near(x,91.3) or near(x,101.6) or col_of(x,lefts) is not None for x in xs):
                layout=lefts; break
        # carried-over table: leading narrow col-1 lines at the top of the page
        if si==0 and state['table']:
            L1=state['table']['lefts'][1]
            for i in seg:
                l=lines[i]
                if l['sz']==11.6 and near(l['x0'],76.2) and l['x1']<L1-4: tab_idx.add(i)
                else: break
        if not layout: continue
        colpos=[i for i in seg if lines[i]['sz']==11.6 and col_of(lines[i]['x0'],layout) not in (None,0)]
        if not colpos: continue
        lo,hi=min(colpos),max(colpos)
        for i in seg: seg_layout[i]=layout
        k=lo-1
        while k>=seg[0] and lines[k]['sz']==11.6 and lines[k]['x1']<layout[1]-4 and lines[lo]['y']-lines[k]['y']<2.5:
            tab_idx.add(k); k-=1
        for i in range(lo,hi+1):
            l=lines[i]
            if l['sz']==11.6 and (col_of(l['x0'],layout) not in (None,0) or l['x1']<layout[1]-4): tab_idx.add(i)
        k=hi+1
        while k<=seg[-1] and lines[k]['sz']==11.6 and lines[k]['x1']<layout[1]-4 and col_of(lines[k]['x0'],layout)==0:
            tab_idx.add(k); k+=1
    # re-merge body lines that the column edges split
    fixed=[]
    for i,l in enumerate(lines):
        if fixed and i not in tab_idx and fixed[-1][0] not in tab_idx and abs(fixed[-1][1]['y']-l['y'])<=4.5 and (fixed[-1][1]['sz']>=9)==(l['sz']>=9) and l['x0']-fixed[-1][1]['x1']<30:
            p=fixed[-1][1]; p['spans'].extend(l['spans']); p['x1']=max(p['x1'],l['x1']); p['sz']=max(p['sz'],l['sz'])
            continue
        fixed.append((i,l))
    remap={old:new for new,(old,_) in enumerate(fixed)}
    tab_idx={remap[i] for i in tab_idx if i in remap}
    seg_layout={remap[i]:v for i,v in seg_layout.items() if i in remap}
    lines=[l for _,l in fixed]
    small=[l for l in lines if l['sz']<11]
    fn_lines=[l for l in small if not (l['y']>785)]
    for i,l in enumerate(lines):
        if l['sz']<11: continue
        txt=plain(l['spans'])
        if i in tab_idx:
            flush_para()
            lefts=seg_layout.get(i) or state['table']['lefts']
            if not state['table'] or state['table']['lefts']!=lefts:
                flush_table(); state['table']=dict(lefts=lefts,rows=[[[] for _ in lefts]],pno=pno+1,started=set())
            t=state['table']; c=col_of(l['x0'],lefts)
            if c is None: c=0
            first=near(l['x0'],lefts[c]+15.1)
            row=t['rows'][-1]
            if first and row[c]:
                t['rows'].append([[] for _ in lefts]); row=t['rows'][-1]
            row[c].append(spans_html(l['spans']))
            continue
        # not a table line
        if state['table'] and (i not in tab_idx):
            flush_table()
        if l['sz']>=14:
            flush_para()
            kind='h1' if l['sz']>16 else 'h2'
            if blocks and blocks[-1]['type']==kind and blocks[-1]['pno']==pno+1 and state['lastkind']==kind and l['y']-state.get('lasty',0)<24:
                blocks[-1]['html']+=' '+spans_html(l['spans'])
            else:
                blocks.append(dict(type=kind,html=spans_html(l['spans']),pno=pno+1))
            state['lastkind']=kind; state['lasty']=l['y']; continue
        # body
        x=l['x0']; h=spans_html(l['spans'])
        letters=[ch for ch in txt if ch.isalpha()]
        if len(letters)>12 and sum(ch.isupper() for ch in letters)/len(letters)>0.9:
            flush_para(); blocks.append(dict(type='slide',html=h,pno=pno+1)); state['lastkind']='body'; state['lasty']=l['y']; state['lastpno']=pno; continue
        if txt.startswith('•'):
            flush_para(); h=re.sub(r'^•\s*','',h); state['para']=dict(type='li',lines=[h],pno=pno+1)
        elif near(x,101.6) and state['para'] and state['para']['type']=='li':
            state['para']['lines'].append(h)
        elif near(x,91.3) or state['para'] is None or state['lastkind'] in ('h1','h2') and False:
            flush_para(); state['para']=dict(type='p',lines=[h],pno=pno+1)
        else:
            gap=l['y']-state.get('lasty',0) if state.get('lastpno')==pno else 0
            if gap>24 and state['para']['type']=='p':
                flush_para(); state['para']=dict(type='p',lines=[h],pno=pno+1)
            else:
                state['para']['lines'].append(h)
        state['lastkind']='body'; state['lasty']=l['y']; state['lastpno']=pno
    # footnotes on this page
    cur=None
    for l in fn_lines:
        sp=l['spans']
        if sp and sp[0]['sup'] and near(l['x0'],76.2):
            num=sp[0]['t'].strip()
            cur=dict(num=num,lines=[spans_html(sp[1:])],pno=pno+1); foot.append(cur)
        elif cur is not None:
            cur['lines'].append(spans_html(sp))
        else:
            # continuation from previous page
            if foot: foot[-1]['lines'].append(spans_html(sp))
flush_para(); flush_table()
json.dump(dict(blocks=blocks,foot=[dict(num=f['num'],html=joinlines(f['lines']),pno=f['pno']) for f in foot]),open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'book.json'),'w'))
print(len(blocks),'blocks',len(foot),'footnotes')
print(collections.Counter(b['type'] for b in blocks))
