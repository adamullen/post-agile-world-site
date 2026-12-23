"""inject.py: put the rendered book into the site.

Need:   the site is one file; the reader view, its stylesheet and its scripts
        (contents rail, note popovers, chapter navigation) have to be spliced
        into the base page.
Input:  site/index.html, which make.sh has just copied from site/base.html, and
        build/fragment.html (from build.py).
Output: site/index.html with the reader view in place and the home-page book
        card updated (chapter and note counts).
"""
import os as _os
_BK=_os.path.dirname(_os.path.abspath(__file__))
_SITE=_os.environ.get('SITE_OUT',_os.path.join(_BK,'..','site','index.html'))
import re
p=_SITE
s=open(p).read()
frag=open(_os.path.join(_BK,'fragment.html')).read()
# remove previous injection if present
s=re.sub(r'<!-- READ:START -->.*?<!-- READ:END -->\n?','',s,flags=re.S)
s=re.sub(r'/\* READ-CSS \*/.*?/\* /READ-CSS \*/\n?','',s,flags=re.S)
s=re.sub(r'/\* READ-JS \*/.*?/\* /READ-JS \*/\n?','',s,flags=re.S)

css='''/* READ-CSS */
.rhead .lead{max-width:70ch}
.reader{background:#f6f3ed;color:#17304a;padding:clamp(28px,4vw,56px) max(5vw,16px) clamp(48px,6vw,96px)}
.rgrid{display:grid;grid-template-columns:250px minmax(0,1fr);gap:clamp(28px,4vw,64px);align-items:start}
.rtoc{position:sticky;top:84px;max-height:calc(100vh - 100px);overflow:auto;font-size:14px;scrollbar-width:thin}
.rtoc details{background:transparent;border-radius:0;margin:0}
.rtoc summary{list-style:none;cursor:default;font-weight:600;color:#0a2540;font-size:15px;padding:6px 10px;min-height:0;display:flex;justify-content:space-between;align-items:center}
.rtoc summary::-webkit-details-marker{display:none}
.rtoc details summary:after{content:none}
.rtoc .rpart{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:#6b7f95;margin:16px 10px 4px;font-weight:600}
.rtoc a{display:block;color:#2b4461;text-decoration:none;padding:5px 10px;border-radius:6px;border-left:2px solid transparent;line-height:1.35}
.rtoc a:hover{background:#ebe7df}
.rtoc a.cur{background:#e6ecf3;color:#0a2540;border-left-color:var(--pink);font-weight:600}
.rbody{font-size:18.5px;line-height:1.7;min-width:0}
.rbody>.chap{padding:40px 0 56px;border-top:1px solid #d9d2c5;scroll-margin-top:84px}
.rbody>.chap:first-child,.rbody>.partdiv+.chap{border-top:0;padding-top:12px}
.partdiv{margin:56px 0 0;padding:28px 0 0;border-top:3px solid #0a2540;font-size:clamp(26px,3vw,34px);font-weight:300;color:#0a2540;scroll-margin-top:84px}
.partdiv span{display:block;font-size:13px;letter-spacing:.1em;text-transform:uppercase;font-weight:600;color:#c2185b;margin-bottom:6px}
.rbody .ck{font-size:13px;letter-spacing:.1em;text-transform:uppercase;font-weight:600;color:#c2185b;margin-bottom:10px}
.rbody h2{font-size:clamp(30px,3.6vw,44px);font-weight:300;color:#0a2540;margin:0 0 22px;letter-spacing:-.015em;max-width:24ch}
.rbody h3{font-size:22px;font-weight:600;color:#0a2540;margin:44px 0 12px;line-height:1.3;max-width:70ch}
.rbody h3.mm{padding-left:14px;border-left:4px solid var(--pink)}
.rbody p,.rbody ul{max-width:70ch;margin:0 0 1.15em}
.rbody ul{padding-left:1.25em}.rbody li{margin:0 0 .55em}
.rbody p.slide{text-align:left;font-weight:600;letter-spacing:.04em;font-size:16.5px;margin:.1em 0 .1em 1.5em;color:#0a2540}
.rbody p.slide+p:not(.slide){margin-top:1.15em}
.rbody i{font-style:italic}
.rbody a.fnref{color:#c2185b;text-decoration:none;font-weight:700;font-size:.68em;vertical-align:super;line-height:0;padding:0 1px;border-radius:3px}
.rbody a.fnref:hover,.rbody a.fnref.open{background:#fde2ec}
.rbody a.srcx{color:inherit;text-decoration:underline;text-decoration-color:#c2185b;text-underline-offset:3px}.rbody a.srcx:hover{background:#fde2ec}
.rbody .fnpop{background:#fff;border:1px solid #d9d2c5;border-left:3px solid var(--pink);padding:12px 16px;font-size:15px;line-height:1.5;margin:-.4em 0 1.2em;border-radius:8px;color:#2b4461;max-width:70ch;overflow-wrap:anywhere}
.rbody .fnpop b{color:#c2185b;margin-right:6px}
.rbody .fnpop a{color:#0a2540}
.rbody .draftnote{background:#ebe7df;border-radius:10px;padding:14px 18px;font-size:15.5px;line-height:1.55;color:#2b4461;margin:0 0 28px;max-width:70ch}
.rbody .notes{margin-top:44px;font-size:14.5px;line-height:1.5;color:#3d5570;border-top:1px dashed #c9c1b2;padding-top:14px;max-width:70ch}
.rbody .notes h4{margin:0 0 10px;font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#6b7f95}
.rbody .notes ol{padding-left:2.2em;margin:0}.rbody .notes li{margin-bottom:.55em;overflow-wrap:anywhere;scroll-margin-top:90px}
.rbody .notes li:target{background:#fde2ec}
.rbody .notes a{color:#0a2540}.rbody .notes a.back{text-decoration:none;color:#c2185b;margin-left:4px}
.rbody .tscroll{margin:20px 0 30px;overflow-x:auto;max-width:100%}
.rbody table.bt{width:100%;min-width:0;border-collapse:collapse;font-size:15px;line-height:1.45;max-width:70ch}
.rbody table.bt.wide{max-width:none}
.bt th{text-align:left;font-weight:600;color:#0a2540;border-bottom:2px solid #0a2540;padding:8px 12px 8px 0;vertical-align:bottom}
.bt td{vertical-align:top;border-bottom:1px solid #d9d2c5;padding:10px 12px 10px 0}
.bt td:first-child{font-weight:600;color:#0a2540;width:auto}
.bt.wide td:first-child{width:18%}
.bt td:last-child,.bt th:last-child{padding-right:0}
.rnav{display:flex;justify-content:space-between;gap:16px;margin-top:44px;font-size:15px;max-width:70ch}
.rnav a{color:#0a2540;text-decoration:none;font-weight:600;border-bottom:1.5px solid #c9c1b2;padding-bottom:2px}
.rnav a:hover{border-color:var(--pink)}
.rnav a:last-child{text-align:right;margin-left:auto}
@media(max-width:1000px){.rgrid{grid-template-columns:minmax(0,1fr)}.rtoc{position:static;max-height:none;background:#ebe7df;border-radius:12px;padding:6px 8px}.rtoc summary{cursor:pointer;padding:10px 12px}.rtoc details summary:after{content:"+";color:#c2185b;font-size:24px;font-weight:300;line-height:1}.rtoc details[open] summary:after{content:"−"}.rtoc .rtoc-list{columns:2;column-gap:20px;padding:0 0 8px}.rtoc .rpart{break-after:avoid}.rtoc a{break-inside:avoid}}
@media(max-width:760px){.rbody{font-size:17.5px}.rtoc .rtoc-list{columns:1}
 .bt.wide thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
 .bt.wide,.bt.wide tbody,.bt.wide tr,.bt.wide td{display:block}
 .bt.wide tr{border:1px solid #d9d2c5;border-radius:10px;padding:6px 14px;margin-bottom:14px;background:#fff}
 .bt.wide td,.bt.wide td:first-child{border:0;padding:8px 0;width:auto}
 .bt.wide td::before{content:attr(data-h);display:block;font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:#6b7f95;font-weight:600;margin-bottom:2px}
 .bt.wide td:first-child{font-size:17px}}
/* /READ-CSS */
'''
s=s.replace('</style>',css+'</style>',1)

# nav + footer links
s=s.replace('      <a href="#scale">4 · 40 · 400</a>\n      <a href="#about">About</a>','      <a href="#scale">4 · 40 · 400</a>\n      <a href="#read">Read the book</a>\n      <a href="#about">About</a>',1)
s=s.replace('<a href="#scale">4 · 40 · 400</a><a href="#about">About</a></div>','<a href="#scale">4 · 40 · 400</a><a href="#read">Read the book</a><a href="#about">About</a></div>',1)

# home CTA band before the quotes band of the home view
cta='''  <div class="band">
    <div class="wrap g2" style="align-items:center">
      <div>
        <div class="kicker">The book</div>
        <h2>Read the whole book on screen</h2>
        <p class="lead">Everything on this site is drawn from one book. It is here to read in full, chapter by chapter, with its notes, its tables and its Monday-morning moves.</p>
        <a class="btn" href="#read">Open the book</a>
      </div>
      <div class="card">
        <span class="tag">Reading order</span>
        <p style="margin:0 0 10px">Introduction · Part I The argument · Part II Structure · Part III Function · Part IV Process · Part V Scale and refusals · Epilogue · Appendices A to C</p>
        <p class="muted" style="margin:0">Fifteen chapters, three interludes between the parts, and 161 notes.</p>
      </div>
    </div>
  </div>

'''
marker='  <div class="band">\n    <div class="wrap">\n      <blockquote>Autonomy is the prize.'
assert marker in s
s=s.replace(marker,cta+marker.replace('class="band"','class="band alt"'),1)

# fragment before </main>
s=s.replace('</main>',frag+'\n\n</main>',1)

# router: add 'read' view and book-* anchors; footnote popovers; toc highlight
old_router=s[s.index("/* ---------- router ---------- */"):s.index("window.addEventListener('hashchange',route);route();")]
new_router='''/* ---------- router ---------- */
const views=['home','argument','ideas','assessment','toolkit','scale','about','read'];
const route=()=>{let h=location.hash.slice(1);let target=null;
 if(h.startsWith('book-')){target=document.getElementById(h);h='read';}
 if(!views.includes(h))h='home';
 document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+h));
 document.querySelectorAll('nav[aria-label=Main] a').forEach(a=>{if(a.getAttribute('href')==='#'+h)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 if(target){target.scrollIntoView();}else window.scrollTo(0,0);};
'''
s=s.replace(old_router,new_router,1)
readjs='''/* READ-JS */
/* footnote popovers: click a note number to read it in place */
const rb=$('#v-read .rbody');
if(rb){
 rb.addEventListener('click',e=>{const a=e.target.closest('a.fnref');if(!a)return;e.preventDefault();
  const n=a.id.replace('book-ref-','');const blk=a.closest('p,li,td,th,h3');
  const open=blk.nextElementSibling&&blk.nextElementSibling.classList.contains('fnpop')?blk.nextElementSibling:null;
  if(open&&open.dataset.n===n){open.remove();a.classList.remove('open');return;}
  if(open){open.remove();rb.querySelectorAll('a.fnref.open').forEach(x=>x.classList.remove('open'));}
  const src=document.getElementById('book-fn-'+n);if(!src)return;
  const pop=document.createElement('aside');pop.className='fnpop';pop.dataset.n=n;
  pop.innerHTML='<b>'+n+'</b>'+src.innerHTML.replace(/<a class="back"[^>]*>[^<]*<\\/a>/,'');
  blk.insertAdjacentElement('afterend',pop);a.classList.add('open');});
 /* highlight the current chapter in the contents */
 const links=[...document.querySelectorAll('.rtoc a[data-sec]')];const byId={};links.forEach(l=>byId[l.dataset.sec]=l);
 const chaps=[...rb.querySelectorAll('.chap')];
 const setCur=id=>{links.forEach(l=>l.classList.toggle('cur',l.dataset.sec===id));};
 const io=new IntersectionObserver(es=>{const vis=es.filter(x=>x.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top);if(vis.length)setCur(vis[0].target.id);},{rootMargin:'-80px 0px -60% 0px',threshold:0});
 chaps.forEach(c=>io.observe(c));
 /* collapse the contents on small screens */
 const det=document.querySelector('.rtoc details');const mq=matchMedia('(max-width:1000px)');
 const sync=()=>{det.open=!mq.matches;};sync();mq.addEventListener('change',sync);
 det.addEventListener('click',e=>{if(e.target.closest('a')&&mq.matches)det.open=false;});
}
/* /READ-JS */
'''
s=s.replace("window.addEventListener('hashchange',route);route();",readjs+"window.addEventListener('hashchange',route);route();",1)

# search meta
s=re.sub(r'<meta name="claude:search" content="[^"]*">','<meta name="claude:search" content="A concept site on working in a post-agile world: how organizations redesign structure, function and process when AI makes building cheap. Visitors explore the core argument and key ideas, read the complete book chapter by chapter with notes, tables and an annotated bibliography, run an interactive readiness assessment, copy artifact templates, and compare playbooks for four, forty and four hundred person organizations. Deep navy pages with sky blue and pink accents, and a light paper-toned reading view.">',s,1)
open(p,'w').write(s)
print('written',len(s))
