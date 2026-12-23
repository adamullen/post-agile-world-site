"""responsive.py: phone and tablet rules.

Need:   the site was designed desktop-first; under 900px the navigation becomes
        a Menu button with a dropdown, under 760px buttons go full width and
        the 4/40/400 matrix and the book tables become stacked cards.
Input:  site/index.html after inject.py.
Output: site/index.html with the responsive CSS and the menu script added.
"""
import os as _os
_BK=_os.path.dirname(_os.path.abspath(__file__))
_SITE=_os.environ.get('SITE_OUT',_os.path.join(_BK,'..','site','index.html'))
import re
p=_SITE
s=open(p).read()
s=re.sub(r'/\* RESP-CSS \*/.*?/\* /RESP-CSS \*/\n?','',s,flags=re.S)
s=re.sub(r'/\* RESP-JS \*/.*?/\* /RESP-JS \*/\n?','',s,flags=re.S)
# 1. drop the old horizontally-scrolling nav rule
s=s.replace('@media(max-width:820px){nav{width:100%;margin:0;overflow-x:auto;flex-wrap:nowrap}nav a{flex:none}nav{scrollbar-width:none}nav::-webkit-scrollbar{display:none}}\n','')
css='''/* RESP-CSS */
.menu-btn{display:none}
@media(max-width:900px){
 .bar{flex-wrap:nowrap;justify-content:space-between;gap:12px}
 .menu-btn{display:inline-flex;align-items:center;gap:8px;background:transparent;border:1.5px solid var(--line);color:var(--ink);border-radius:10px;padding:0 14px;min-height:44px;font:inherit;font-size:15px;font-weight:600;cursor:pointer;flex:none}
 .menu-btn svg{display:block}
 .menu-btn[aria-expanded=true] .ico-open,.menu-btn:not([aria-expanded=true]) .ico-close{display:none}
 nav[aria-label=Main]{display:none;position:absolute;left:0;right:0;top:100%;background:rgba(7,26,46,.98);border-bottom:1px solid var(--line);flex-direction:column;align-items:stretch;padding:8px max(5vw,16px) 18px;gap:2px;margin:0;width:auto;box-shadow:0 18px 30px rgba(0,0,0,.35)}
 nav[aria-label=Main].open{display:flex}
 nav[aria-label=Main] a{padding:13px 12px;font-size:17px;min-height:46px;display:flex;align-items:center;border-radius:10px}
 nav[aria-label=Main] a.btn{margin:10px 0 0;justify-content:center;min-height:48px}
}
@media(max-width:760px){
 .band{padding-block:clamp(30px,8vw,56px)}
 h1{font-size:clamp(34px,9.5vw,48px)}
 h2{font-size:clamp(27px,7.5vw,36px)}
 .btn{min-height:48px;width:100%;justify-content:center;max-width:420px}
 .scroll{overflow:visible}
 .scroll table{min-width:0}
 #matrix thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
 #matrix,#matrix tbody,#matrix tr,#matrix td{display:block;width:auto}
 #matrix tr{border:1px solid var(--line);border-radius:12px;padding:6px 16px;margin-bottom:14px;background:var(--panel)}
 #matrix td{border:0;padding:10px 0;font-size:16px}
 #matrix td:first-child{width:auto;color:var(--sky);font-size:18px;padding-bottom:4px}
 #matrix td::before{content:attr(data-h);display:block;font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--mute);font-weight:600;margin-bottom:2px}
 #matrix td[data-h=""]::before{display:none}
 .rnav{flex-direction:column;align-items:stretch;gap:14px}
 .rnav a,.rnav a:last-child{margin:0;text-align:left;display:block;overflow-wrap:anywhere}
 .rtoc a{min-height:40px;display:flex;align-items:center;padding:6px 10px}
 .rbody .notes{overflow-wrap:anywhere}
}
.rnav a{flex:1 1 0;min-width:0;overflow-wrap:anywhere}
.rtoc,.rnav{margin-left:0;flex-wrap:nowrap}
.rtoc{display:block;gap:0;align-items:stretch}
@media(pointer:coarse){.rbody a.fnref{padding:8px 5px;margin:-8px -3px}}
/* /RESP-CSS */
'''
s=s.replace('</style>',css+'</style>',1)
# 2. menu button in the header
if 'class="menu-btn"' not in s:
    s=s.replace('    <nav aria-label="Main">','''    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="mainnav">Menu
      <svg class="ico-open" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      <svg class="ico-close" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    </button>
    <nav aria-label="Main" id="mainnav">''',1)
# 3. matrix cells carry their column header
s=s.replace("${r.map(c=>`<td>${esc(c)}</td>`).join('')}","${r.map((c,j)=>`<td data-h=\"${esc(M[0][j])}\">${esc(c)}</td>`).join('')}",1)
# 4. menu JS
js='''/* RESP-JS */
const mb=document.querySelector('.menu-btn'),mn=document.getElementById('mainnav');
if(mb&&mn){const setOpen=o=>{mn.classList.toggle('open',o);mb.setAttribute('aria-expanded',o?'true':'false');};
 mb.addEventListener('click',()=>setOpen(!mn.classList.contains('open')));
 mn.addEventListener('click',e=>{if(e.target.closest('a'))setOpen(false);});
 window.addEventListener('hashchange',()=>setOpen(false));
 document.addEventListener('keydown',e=>{if(e.key==='Escape')setOpen(false);});
 document.addEventListener('click',e=>{if(!e.target.closest('header'))setOpen(false);});}
/* /RESP-JS */
'''
s=s.replace("window.addEventListener('hashchange',route);route();",js+"window.addEventListener('hashchange',route);route();",1)
open(p,'w').write(s); print('ok',len(s))
