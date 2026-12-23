/* BADGES-JS
   Need:   show readers the badges they earn by taking part (thumbs, comments, replies), and show
           a commenter's badges next to their name. Adam asked (2026-12-23) for a badge system kept
           apart from this public repository, so this script only draws: which badges exist, what
           they are called and how they are earned is decided by a private service and arrives
           through GET /api/badges. Nothing here says how a badge is earned.
   Input:  GET /api/badges?reader=<id>[&now=1][&seen=1] (this browser's badges; the id is the one
           the comments script keeps in localStorage as pa-voter for thumbs) and
           GET /api/badges?comments=1 (badge ids per public comment). The comments panel marks
           each comment with data-c="<comment id>".
   Output: a "Your badges" line under the invitation in the reader, a panel listing earned badges
           and those still to earn, a notice when a new badge arrives, and small badge marks after
           commenters' names. If the service answers { off: true } or not at all, none of it shows.
   Injected into the page script by build/badges.py, after the comments script. */
(()=>{
const rb=document.querySelector('#v-read .rbody');if(!rb)return;
const API='/api/badges',VID='pa-voter',LAST='pa-badges-at';
const SHAPES={
 dot:'<circle cx="8" cy="8" r="3.4"/>',
 ring:'<circle cx="8" cy="8" r="4.2" fill="none" stroke="currentColor" stroke-width="2.2"/>',
 square:'<path d="M4.4 4.4h7.2v7.2H4.4z"/>',
 diamond:'<path d="M8 2.6 13.4 8 8 13.4 2.6 8z"/>',
 triangle:'<path d="M8 3 13.4 12.6H2.6z"/>',
 bars:'<path d="M3.4 9h2.4v3.8H3.4zM6.8 6h2.4v6.8H6.8zM10.2 3.2h2.4v9.6h-2.4z"/>',
 cross:'<path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6" fill="none" stroke="currentColor" stroke-width="2.4"/>',
 star:'<path d="M8 2l1.8 3.7 4 .6-2.9 2.8.7 4L8 11.2l-3.6 1.9.7-4L2.2 6.3l4-.6z"/>'};
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const reader=()=>{const v=store.get(VID);return typeof v==='string'&&/^[a-f0-9]{16}$/.test(v)?v:'';};
const tier=b=>b.tier===3?3:b.tier===2?2:1;
/* the mark of a badge: a small square with one of the shapes above; the tier sets its colours */
const mark=(b,cls)=>{const s=el('span','bg-g t'+tier(b)+(cls?' '+cls:''));
 s.innerHTML='<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">'+(SHAPES[b.shape]||SHAPES.dot)+'</svg>';return s;};
const get=q=>fetch(API+q,{headers:{accept:'application/json'}}).then(r=>r.ok?r.json():null).catch(()=>null);

let mine=null,by={},kinds={},off=false,timer=0;

/* ---- the line under the invitation ---- */
const entry=el('p','bg-entry');entry.hidden=true;
const openBtn=el('button','bg-open');openBtn.type='button';
entry.append(openBtn,el('span','bg-note','Taking part earns badges. How each one is earned is not published.'));
const inv=document.querySelector('#v-read .cm-invite');
if(inv)inv.after(entry);else rb.prepend(entry);

/* ---- the panel ---- */
const panel=el('aside','bgp');panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Your badges');
const head=el('div','bg-head'),closeBtn=el('button','bg-x','Close');closeBtn.type='button';
head.append(el('span','bg-k','Badges'),closeBtn);
const bodyEl=el('div','bg-body');panel.append(head,bodyEl);document.body.append(panel);
let back=null;
const row=(b,locked)=>{const li=el('li','bg-row'+(locked?' locked':'')+(b.fresh?' fresh':''));
 const t=el('div','bg-t');t.append(el('b',null,b.name));
 if(b.fresh)t.append(' ',el('span','bg-new','New'));
 t.append(el('span','bg-line',b.line));
 if(b.at){const d=new Date(b.at);if(!isNaN(d))t.append(el('span','bg-at','Earned '+d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})));}
 li.append(mark(b,'big'),t);return li;};
const draw=about=>{bodyEl.textContent='';
 if(about){const box=el('div','bg-about');box.append(el('p','bg-sub','This reader holds'));const ul=el('ul','bg-list');ul.append(row(about));box.append(ul);bodyEl.append(box);}
 const have=mine?mine.badges:[],locked=mine?mine.locked:[];
 bodyEl.append(el('p','bg-title',have.length?'Your badges':'No badges yet'));
 if(have.length){const ul=el('ul','bg-list');have.slice().reverse().forEach(b=>ul.append(row(b)));bodyEl.append(ul);}
 else bodyEl.append(el('p','bg-fine','Give a passage a thumbs up or down, or comment on one, and the first badge is yours.'));
 if(locked.length){bodyEl.append(el('p','bg-sub','Still to earn'));const ul=el('ul','bg-list');locked.forEach(b=>ul.append(row(b,true)));bodyEl.append(ul);}
 bodyEl.append(el('p','bg-fine','Badges belong to this browser: they follow the thumbs and comments you send from it, and they show next to your name on your comments. A comment that is removed takes its badge with it. How each badge is earned is not published.'));};
const openPanel=about=>{if(panel.hidden)back=document.activeElement;draw(about);panel.hidden=false;closeBtn.focus({preventScroll:true});
 if(mine&&mine.badges.some(b=>b.fresh))seen();};
const closePanel=()=>{if(panel.hidden)return;panel.hidden=true;if(back&&back.focus)back.focus({preventScroll:true});};
closeBtn.addEventListener('click',closePanel);
openBtn.addEventListener('click',()=>openPanel());
document.addEventListener('keydown',e=>{if(e.key==='Escape')closePanel();});

/* ---- the notice for a new badge ---- */
const toast=el('div','bg-toast');toast.hidden=true;toast.setAttribute('role','status');
const tText=el('span','bg-tt'),tSee=el('button',null,'See your badges'),tX=el('button','bg-tx','Close');tSee.type=tX.type='button';
document.body.append(toast);
tSee.addEventListener('click',()=>{toast.hidden=true;openPanel();});
tX.addEventListener('click',()=>{toast.hidden=true;});
const announce=fresh=>{toast.textContent='';tText.textContent='';
 tText.append(el('b',null,'New badge: '+fresh[0].name+(fresh.length>1?' and '+(fresh.length-1)+' more':'')),el('span',null,fresh[0].line));
 toast.append(mark(fresh[0],'big'),tText,tSee,tX);toast.hidden=false;};
const seen=()=>{const id=reader();if(!id)return;get('?reader='+id+'&seen=1');mine.badges.forEach(b=>{b.wasFresh=b.wasFresh||b.fresh;});};

/* ---- this browser's badges ---- */
const label=()=>{const n=mine?mine.badges.length:0,t=mine?mine.total:0;
 openBtn.textContent=n?'Your badges: '+n+' of '+t:'Badges: '+t+' to earn';};
const load=now=>{if(off)return Promise.resolve();const id=reader();
 return get(id?'?reader='+id+(now?'&now=1':''):'').then(d=>{
  if(!d||d.off||!d.ok||!Array.isArray(d.badges)||!Array.isArray(d.locked)){if(d&&d.off){off=true;entry.hidden=true;}return;}
  const known=new Set(mine?mine.badges.filter(b=>b.wasFresh).map(b=>b.id):[]);
  mine=d;label();entry.hidden=false;if(now)store.set(LAST,Date.now());
  const fresh=d.badges.filter(b=>b.fresh&&!known.has(b.id));
  if(fresh.length){if(panel.hidden){announce(fresh);seen();}else{draw();seen();}}
  else if(!panel.hidden)draw();});};

/* ---- marks next to commenters' names ---- */
const cpanel=()=>document.querySelector('aside.cmp');
const decorate=()=>{const p=cpanel();if(!p)return;
 p.querySelectorAll('li.cm-item[data-c]').forEach(li=>{if(li.querySelector('.bg-chips'))return;
  const ids=by[li.dataset.c],name=li.querySelector('.cm-by b');if(!ids||!name)return;
  const box=el('span','bg-chips');
  ids.forEach(id=>{const b=kinds[id];if(!b)return;const c=el('button','bg-chip');c.type='button';c.title=b.name+': '+b.line;c.setAttribute('aria-label','Badge: '+b.name);c.append(mark(b));
   c.addEventListener('click',()=>openPanel(b));box.append(c);});
  if(box.firstChild){const tag=li.querySelector('.cm-by .cm-tag');(tag||name).after(box);}});};
const loadMarks=again=>{if(off)return;get('?comments=1'+(again?'&v='+Date.now():'')).then(d=>{if(!d||d.off||!d.ok||!d.by||!d.badges)return;by=d.by;kinds=d.badges;decorate();});};
const watch=()=>{const p=cpanel();if(p)new MutationObserver(decorate).observe(p,{childList:true,subtree:true});};

/* ---- count again shortly after this reader votes or comments ---- */
const soon=ms=>{clearTimeout(timer);timer=setTimeout(()=>{load(true).then(()=>loadMarks(true));},ms);};
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('.cm-pop button,.cm-votes button'))soon(2500);},true);
document.addEventListener('submit',e=>{if(e.target.closest&&e.target.closest('aside.cmp'))soon(4000);},true);

watch();
load(Date.now()-(store.get(LAST)||0)>6e5);
loadMarks();
})();
