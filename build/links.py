"""links.py: "In the book" links from every site section to the exact book section.

Need:   each concept on the site should point to where the book argues it, so
        readers can go from a card, a question or a template to the chapter.
Input:  site/index.html after responsive.py, build/sections.json (from build.py).
        The maps at the top (IDEASRC, QSRC, TSRC, PRSRC, PARTSRC) name the book
        section for each idea card, assessment question, template, principle and
        4/40/400 rung; static page sections are matched by their heading.
Output: site/index.html with the link rows and the deep-link scroll fix (an
        instant jump when switching views, smooth scrolling inside the reader).
Fails:  if a heading it expects is no longer present.
"""
import os as _os
_BK=_os.path.dirname(_os.path.abspath(__file__))
_SITE=_os.environ.get('SITE_OUT',_os.path.join(_BK,'..','site','index.html'))
import json,re,sys
P=_SITE
s=open(P).read()
if 'LINKS-CSS' in s: sys.exit('already applied')
S=json.load(open(_os.path.join(_BK,'sections.json')))
def clean(t):
    t=re.sub(r'^\d+\.\s+','',t); t=re.sub(r'^B\.\d+\s+','',t); t=re.sub(r'\s*\((?:Chapter|Chapters|interlude)[^)]*\)\s*$','',t)
    return t.strip()
sec={k:[clean(x) for x in v] for k,v in S['sections'].items()}
tit={k:v for k,v in S['titles'].items()}
tit.update({'part-i':['Part I','The argument'],'part-ii':['Part II','Structure'],'part-iii':['Part III','Function'],'part-iv':['Part IV','Process'],'part-v':['Part V','Scale and refusals']})
BK=json.dumps({'s':sec,'t':tit},ensure_ascii=False,separators=(',',':'))

IDEASRC={
 'Alignment comes before autonomy':['intro-s4','ch8-s1'],
 'The constraint moved':['ch1-s3'],
 'Empiricism vs. rationing':['ch1-s2','ch11-s5'],
 'The three taxes':['ch2-s3','ch1-s4'],
 'Leverage times conversion':['ch2-s2'],
 'Decision potential':['ch2-s3','ch8-s5'],
 "Mullen's Law":['ch3-s2'],
 'Selection over prediction':['ch3-s2','ch3-s4'],
 'Lovable is the new viable':['ch3-s3'],
 'Conway as force multiplier':['ch4-s1','ch4-s3'],
 'The agent corollary':['ch4-s4'],
 'Three humans plus a roster':['ch5-s2'],
 'The doer-verifier pattern':['ch5-s4','ch5-s2'],
 'The platform as commons':['ch6-s1'],
 'Collapse the seat, keep the craft':['ch7-s3'],
 'The apprentice verifier':['ch7-s6'],
 'Two alignment stacks':['ch8-s4'],
 'Graduated autonomy ladder':['ch8-s2','ch13-s5'],
 'Correction promotion review':['ch8-s6'],
 'Five-tier steering':['ch9-s2'],
 'Guardrails are refusals made measurable':['ch9-s2','ch15-s2'],
 'Three lanes':['ch10-s2'],
 'No, for now':['ch10-s5'],
 'Appetite, not estimate':['ch11-s2'],
 'Decide or park':['ch11-s3'],
 'Instrumented at birth':['ch12-s1'],
 'The cake threshold':['ch12-s3'],
 'Formation sprint':['ch13-s3'],
 'Interim tripwires':['ch13-s7'],
 'The human floor':['ch15-s3'],
 'Priced refusals':['ch15-s2'],
}
QSRC=[['ch1-s4'],['ch1-s3','ch2-s3'],['ch1-s4','ch2-s3'],['ch3-s4'],['ch3'],
 ['ch4-s5'],['ch4-s3','ch13-s7'],['ch5'],['ch5-s4'],['ch6-s1','ch6-s3'],['ch7-s2'],['ch7-s6'],
 ['ch8-s6'],['ch8-s4'],['ch8-s6'],['ch9-s3'],['ch9-s2','ch15-s2'],['ch9-s5'],['ch10-s1'],['ch10-s2'],
 ['ch11-s2'],['ch11-s3'],['ch12-s2'],['ch12-s1'],['ch13-s7'],['ch13-s6','ch10-s4'],
 ['ch14-s5'],['ch15-s2'],['ch15-s3'],['ch15-s4']]
TSRC={
 "Commander's intent one-pager":['appendix-b-s1','ch8-s1'],
 'Constitution file skeleton':['appendix-b-s2','ch8-s4'],
 'Graduated autonomy ladder':['appendix-b-s3','ch8-s2'],
 'Agent charter':['appendix-b-s4','ch5-s2'],
 'Context handoff':['appendix-b-s5','interlude-3'],
 'After-action capture':['appendix-b-s6','ch12-s4'],
 'Platform team charter':['appendix-b-s7','ch6-s1'],
 'Shaping session pack':['appendix-b-s8','ch11-s3'],
 'Experiment brief':['appendix-b-s9','ch12-s3'],
}
PRSRC=[['ch1-s1'],['ch1-s3'],['ch4-s1'],['intro-s4'],['ch3-s2'],['ch1-s4','ch3-s5']]
PARTSRC={'I':'appendix-a-s2','II':'appendix-a-s3','III':'appendix-a-s4','IV':'appendix-a-s5','V':'appendix-a-s6'}

CSS='''
/* LINKS-CSS */
.srcs{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;margin-top:14px;font-size:13.5px;line-height:1.45}
.srcs .srcl{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--mute);font-weight:600}
.srcs a.src{color:var(--sky);text-decoration:none;border-bottom:1px dotted rgba(143,211,255,.45);padding-bottom:1px}
.srcs a.src:hover,.srcs a.src:focus-visible{border-bottom-style:solid;border-bottom-color:var(--sky)}
.srcs a.src b{font-weight:600;color:#fff}
.card .srcs,.q .srcs{margin-top:12px}
.q .srcs{display:block}.q .srcs .srcl{display:block;margin-bottom:3px}.q .srcs a.src{margin-right:12px}.tbody .srcs{margin:14px 0 6px}
.lead+.srcs{margin-top:-6px;margin-bottom:22px}.srcs.tight{margin-top:10px}
.rbody h3[id]{scroll-margin-top:12px}
.toc a.tocsrc{font-size:13.5px;color:var(--sky);text-decoration:none;border-bottom:1px dotted rgba(143,211,255,.45)}.toc a.tocsrc:hover{border-bottom-style:solid}
@media(pointer:coarse){.srcs a.src{padding:6px 0}}
'''
JS='''
/* LINKS-JS */
const BK=%s;
const bkLabel=r=>{const m=r.match(/^(.*?)(?:-s(\\d+))?$/);const id=m[1],sn=m[2]?+m[2]:0;const t=BK.t[id]||['',id];
 let head=t[0]||t[1];if(/^Chapter /.test(head))head=head.replace('Chapter ','Ch. ');
 if(sn&&id==='appendix-b')head='Appendix B.'+sn;
 const sub=sn?(BK.s[id]||[])[sn-1]:(t[0]?t[1]:'');
 return `<b>${esc(head)}</b>${sub?' · '+esc(sub):''}`;};
const src=(refs,cls='')=>refs&&refs.length?`<div class="srcs ${cls}"><span class="srcl">In the book</span>${refs.map(r=>`<a class="src" href="#book-${r}">${bkLabel(r)}</a>`).join('')}</div>`:'';
const IDEASRC=%s,QSRC=%s,TSRC=%s,PRSRC=%s,PARTSRC=%s;
'''%(BK,json.dumps(IDEASRC,ensure_ascii=False),json.dumps(QSRC),json.dumps(TSRC,ensure_ascii=False),json.dumps(PRSRC),json.dumps(PARTSRC))

def sub1(pat,rep,flags=re.S):
    global s
    s2,n=re.subn(pat,rep,s,count=1,flags=flags)
    if n!=1: sys.exit('no match: '+pat[:60])
    s=s2
def esc_src(refs,cls=''):
    # static HTML version of src()
    def lab(r):
        m=re.match(r'^(.*?)(?:-s(\d+))?$',r);id_,sn=m.group(1),int(m.group(2) or 0);t=tit.get(id_,['',id_])
        head=t[0] or t[1]; head=head.replace('Chapter ','Ch. ')
        if sn and id_=='appendix-b': head='Appendix B.%d'%sn
        sub=sec.get(id_,[''])[sn-1] if sn else (t[1] if t[0] else '')
        return '<b>%s</b>%s'%(head,(' · '+sub) if sub else '')
    return '<div class="srcs %s"><span class="srcl">In the book</span>%s</div>'%(cls,''.join('<a class="src" href="#book-%s">%s</a>'%(r,lab(r)) for r in refs))

# CSS + JS
sub1(r'(</style>)',lambda m:CSS+m.group(1))
sub1(r'(const toc=\[)',lambda m:JS+m.group(1))
# principles, ideas, questions, templates, toc renders
def rep1(old,new):
    global s
    if s.count(old)!=1: sys.exit('literal not found once: '+old[:70])
    s=s.replace(old,new)
rep1("$('#principles').innerHTML=PR.map(([t,d])=>`<div class=\"card\"><h3>${esc(t)}</h3><p style=\"color:var(--soft)\">${esc(d)}</p></div>`",
     "$('#principles').innerHTML=PR.map(([t,d],i)=>`<div class=\"card\"><h3>${esc(t)}</h3><p style=\"color:var(--soft)\">${esc(d)}</p>${src(PRSRC[i])}</div>`")
rep1("<h3>${esc(t)}</h3><p style=\"color:var(--soft)\">${esc(d)}</p></div>`).join(''):'<p class=\"muted\">No ideas",
     "<h3>${esc(t)}</h3><p style=\"color:var(--soft)\">${esc(d)}</p>${src(IDEASRC[t])}</div>`).join(''):'<p class=\"muted\">No ideas")
rep1("<div class=\"ev\">${esc(q[2])}</div></div>","<div class=\"ev\">${esc(q[2])}</div>${src(QSRC[i])}</div>")
rep1("html+=`<div class=\"ptitle\">${PN[q[0]]}</div>`","html+=`<div class=\"ptitle\">${PN[q[0]]} <a class=\"src\" href=\"#book-${PARTSRC[q[0]]}\" style=\"font-size:12px;font-weight:400;margin-left:8px;color:var(--sky);text-decoration:none\">Appendix A →</a></div>`")
rep1("${f.map(([a,b])=>`<li><b>${esc(a)}:</b> ${esc(b)}</li>`).join('')}</ul>","${f.map(([a,b])=>`<li><b>${esc(a)}:</b> ${esc(b)}</li>`).join('')}</ul>${src(TSRC[n])}")
rep1("$('#toc').innerHTML=toc.map(s=>`<div><h3>${esc(s.p)}</h3>${s.c.map(([n,t,d])=>`<div class=\"ch ${n==='i'?'int':''}\">${n==='i'?'<div class=\"n\">Seam</div>':''}<div style=\"grid-column:${n==='i'?'2':'1 / -1'}\"><b>${esc(t)}</b><p>${esc(d)}</p></div>",
     "let il=0;$('#toc').innerHTML=toc.map(s=>`<div><h3>${esc(s.p)}</h3>${s.c.map(([n,t,d])=>`<div class=\"ch ${n==='i'?'int':''}\">${n==='i'?'<div class=\"n\">Seam</div>':''}<div style=\"grid-column:${n==='i'?'2':'1 / -1'}\"><b>${esc(t)}</b><p>${esc(d)}</p><p style=\"margin:0\"><a class=\"src tocsrc\" href=\"#book-${n==='i'?'interlude-'+(++il):'ch'+n}\">Read ${n==='i'?'the interlude':'chapter '+n} →</a></p></div>")
# static HTML: home
sub1(r'(alignment comes before autonomy\.</strong></p>)',lambda m:m.group(1)+esc_src(['intro'],'tight'))
sub1(r'(conversion gap\.</p>)',lambda m:m.group(1)+esc_src(['ch1-s4','ch2-s1'],'tight'))
sub1(r'(<h2>The constraint moved\. The machinery did not\.</h2>\s*<p class="lead">.*?</p>)',lambda m:m.group(1)+esc_src(['ch1-s2','ch1-s3']))
sub1(r'(<h2>Same first question, different weight</h2>\s*<p class="lead">.*?</p>)',lambda m:m.group(1)+esc_src(['ch3-s1','ch3-s2','ch3-s4']))
sub1(r'(<h2>Structure, function, process</h2>\s*<p class="lead">.*?</p>)',lambda m:m.group(1)+esc_src(['interlude-1']))
sub1(r'(<div class="part"><h3>Structure</h3>.*?</ol>)',lambda m:m.group(1)+esc_src(['part-ii'],'tight'))
sub1(r'(<div class="part f"><h3>Function</h3>.*?</ol>)',lambda m:m.group(1)+esc_src(['part-iii'],'tight'))
sub1(r'(<div class="part pr"><h3>Process</h3>.*?</ol>)',lambda m:m.group(1)+esc_src(['part-iv'],'tight'))
sub1(r'(<h2>Where are you starting\?</h2>\s*<p class="lead">.*?</p>)',lambda m:m.group(1)+esc_src(['appendix-a']))
# argument
sub1(r'(<div class="kicker">The argument</div>\s*<h1>.*?</h1>\s*<p class="lead">.*?</p>)',lambda m:m.group(1)+esc_src(['ch1'],'tight'))
sub1(r'(<div class="g3" style="margin-top:30px" id="principles">)',lambda m:esc_src(['ch1-s6'],'tight')+m.group(1))
# ideas
sub1(r'(<div class="kicker">Key ideas</div>\s*<h1>.*?</h1>\s*<p class="lead">.*?</p>)',lambda m:m.group(1)+esc_src(['intro-s5']))
# assessment
sub1(r'(<p class="muted">Rows that gate your move are marked in pink\..*?</p>)',lambda m:m.group(1)+esc_src(['appendix-a','appendix-a-s7'],'tight'))
# toolkit
sub1(r'(<div class="kicker">Toolkit</div>\s*<h1>.*?</h1>\s*<p class="lead">.*?</p>)',lambda m:m.group(1)+esc_src(['appendix-b','interlude-3']))
# scale
sub1(r'(<div class="n">4</div><h3>Breadth</h3><p[^>]*>.*?</p>)',lambda m:m.group(1)+esc_src(['ch14-s1'],'tight'))
sub1(r'(<div class="n">40</div><h3>Focus</h3><p[^>]*>.*?</p>)',lambda m:m.group(1)+esc_src(['ch14-s2'],'tight'))
sub1(r'(<div class="n">400</div><h3>Conversion efficiency</h3><p[^>]*>.*?</p>)',lambda m:m.group(1)+esc_src(['ch14-s3'],'tight'))
sub1(r'(<p class="muted" style="margin-top:16px">The ladder is a heuristic.*?</p>)',lambda m:m.group(1)+esc_src(['ch14-s4','ch14-s5'],'tight'))
# about
sub1(r'(<p style="color:var\(--soft\)">The habit underneath.*?</p>)',lambda m:m.group(1)+esc_src(['intro-s3','epilogue']))
# deep links from other pages jump instantly (a 40,000px smooth scroll is slow and gets interrupted); re-aim once fonts settle
rep1("const route=()=>{let h=location.hash.slice(1);let target=null;","let prevView=null;const route=()=>{let h=location.hash.slice(1);let target=null;")
rep1(" if(target){target.scrollIntoView();}else window.scrollTo(0,0);};",
     " if(target){const inst=prevView!==h;target.scrollIntoView(inst?{behavior:'instant',block:'start'}:{block:'start'});if(inst&&document.fonts&&document.fonts.status!=='loaded')document.fonts.ready.then(()=>{if(location.hash.slice(1)===target.id)target.scrollIntoView({behavior:'instant',block:'start'})});}else window.scrollTo(0,0);prevView=h;};")
open(P,'w').write(s)
print('links ok',len(s))
