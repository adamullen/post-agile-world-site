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
   Injected into the page script by build/badges.py, after the comments script.

   Problem space
     1. A reward only works if the reader notices it, so a badge has to show up where the reader
        already is (the book), at the moment they earn it, and again next to their name where
        other readers see it.
     2. This file is public, and it is shipped to every visitor inside the page. Anything written
        here can be read by someone who wants badges without taking part. So the page must be
        able to draw every badge without knowing what any badge means.
     3. Readers have no accounts. The only thing that says "this is the same reader as before" is
        the random id the comments script already keeps in this browser for thumbs.
     4. The site has to keep working when the badge service is missing, slow or switched off.
        Badges are an extra; the book and the comments are not.
     5. The comments script belongs to other work and changes on its own schedule. This script
        must not edit it or depend on its insides.

   Approach
     1. Draw from data only. The service sends, per badge, a name, one line of text, a shape name
        and a tier (1, 2 or 3). This script knows eight shapes and three colour tiers and nothing
        else. A new badge needs no change here.
     2. One request for the reader's own badges, one for the marks next to comments. Both go to
        the site's own /api/badges, which hands them on (functions/api/badges.js).
     3. Reuse the id in localStorage under pa-voter. This script reads it and never creates one:
        a visitor who has not voted or commented has no id, and sees only the list of badges.
     4. Fail quiet. Every request can come back empty; then the "Your badges" line stays hidden
        and no error is shown.
     5. Stay beside the comments script, not inside it. This script adds its own elements, finds
        the comments panel by its class, reads data-c on each comment, and watches the panel for
        redraws. Class names here start with bg- so they cannot collide with cm- names.
     6. All text from the service is put on the page with textContent. Only the shape drawings,
        which are constants in this file, are set as markup. */
(()=>{
const rb=document.querySelector('#v-read .rbody');if(!rb)return;
/* API   the site's own door to the badge service.
   VID   where the comments script keeps this browser's reader id. Read here, never written.
   LAST  when this browser last asked for a fresh count, so a page load does not ask every time. */
const API='/api/badges',VID='pa-voter',LAST='pa-badges-at';
/* Problem:  the service must be able to add a badge without this file changing, and this file
             must not reveal what a badge stands for.
   Approach: a small fixed vocabulary of drawings on a 16 by 16 grid. The service picks one by
             name. An unknown name falls back to the dot, so an older page still draws a badge
             the service added later. */
const SHAPES={
 dot:'<circle cx="8" cy="8" r="3.4"/>',
 ring:'<circle cx="8" cy="8" r="4.2" fill="none" stroke="currentColor" stroke-width="2.2"/>',
 square:'<path d="M4.4 4.4h7.2v7.2H4.4z"/>',
 diamond:'<path d="M8 2.6 13.4 8 8 13.4 2.6 8z"/>',
 triangle:'<path d="M8 3 13.4 12.6H2.6z"/>',
 bars:'<path d="M3.4 9h2.4v3.8H3.4zM6.8 6h2.4v6.8H6.8zM10.2 3.2h2.4v9.6h-2.4z"/>',
 cross:'<path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6" fill="none" stroke="currentColor" stroke-width="2.4"/>',
 star:'<path d="M8 2l1.8 3.7 4 .6-2.9 2.8.7 4L8 11.2l-3.6 1.9.7-4L2.2 6.3l4-.6z"/>'};
/* el: make an element with a class and plain text. Text always goes in as textContent, so
   nothing the service sends can become markup. */
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
/* store: localStorage that cannot throw. Private browsing and full storage make it throw;
   badges then simply behave as for a first-time visitor. */
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
/* reader: this browser's id, or '' when it has none or the stored value is not in the form
   the server accepts (16 hex characters). The comments script creates the id at the first
   thumb or comment. */
const reader=()=>{const v=store.get(VID);return typeof v==='string'&&/^[a-f0-9]{16}$/.test(v)?v:'';};
/* tier: 1, 2 or 3; anything else the service might send is treated as 1. */
const tier=b=>b.tier===3?3:b.tier===2?2:1;
/* mark: the picture of a badge, a small square with one of the shapes above.
   Problem:  the same badge is drawn in three places (panel, notice, next to a name) at two sizes.
   Approach: one function; the tier becomes a class (t1 outline, t2 ink, t3 signal orange) and
             the size is a second class, so the look lives in build/badges.css only. */
const mark=(b,cls)=>{const s=el('span','bg-g t'+tier(b)+(cls?' '+cls:''));
 s.innerHTML='<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">'+(SHAPES[b.shape]||SHAPES.dot)+'</svg>';return s;};
/* get: one GET to the badge door.
   Problem:  the service may be unbound, slow or failing, and badges must never break the page.
   Approach: every failure (network, bad status, bad JSON) becomes null, and callers treat null
             as "nothing to show". */
const get=q=>fetch(API+q,{headers:{accept:'application/json'}}).then(r=>r.ok?r.json():null).catch(()=>null);

/* State. mine: the last answer about this reader. by: comment id -> badge ids. kinds: badge id
   -> what to draw. off: the service said it is switched off, stop asking. timer: the pending
   re-count after the reader did something. */
let mine=null,by={},kinds={},off=false,timer=0;

/* ---- the line under the invitation ----
   Problem:  readers need one obvious place to find their badges, and visitors who have not taken
             part need to learn that badges exist, without a new item in the site navigation.
   Approach: one line directly under the "Argue with the book" invitation, where the reader has
             just been told how to take part. It is built here, at run time, so build/badges.py
             does not have to edit the page text. It stays hidden until the service has answered,
             so a site without badges shows nothing. */
const entry=el('p','bg-entry');entry.hidden=true;
const openBtn=el('button','bg-open');openBtn.type='button';
entry.append(openBtn,el('span','bg-note','Taking part earns badges. How each one is earned is not published.'));
const inv=document.querySelector('#v-read .cm-invite');
if(inv)inv.after(entry);else rb.prepend(entry);

/* ---- the panel ----
   Problem:  show what the reader holds and what is still to earn, on a phone as well as a desk,
             without telling how anything is earned.
   Approach: a side panel in the same place and shape as the comments panel, so it feels like
             part of the same feature. Earned badges first, newest on top, then the rest with a
             dashed mark. Each row shows the name and the one soft line the service sends. The
             closing note says plainly that badges belong to this browser and that the rules are
             not published, so nobody looks for them here. Escape and the Close button close it
             and give the focus back to where it was. */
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
/* draw(about): fill the panel. about is set when the reader tapped a mark next to someone's
   name; that badge is then explained at the top ("This reader holds"). */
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

/* ---- the notice for a new badge ----
   Problem:  a badge earned silently rewards nobody; a badge announced twice is noise.
   Approach: a small notice in the corner, shown once per badge. The service keeps a "seen" flag
             per badge; the page sets it (seen=1) as soon as the notice or the panel has shown the
             badge. Because that request may still be on its way when the next answer arrives,
             the page also remembers locally which badges it has already announced (wasFresh). */
const toast=el('div','bg-toast');toast.hidden=true;toast.setAttribute('role','status');
const tText=el('span','bg-tt'),tSee=el('button',null,'See your badges'),tX=el('button','bg-tx','Close');tSee.type=tX.type='button';
document.body.append(toast);
tSee.addEventListener('click',()=>{toast.hidden=true;openPanel();});
tX.addEventListener('click',()=>{toast.hidden=true;});
const announce=fresh=>{toast.textContent='';tText.textContent='';
 tText.append(el('b',null,'New badge: '+fresh[0].name+(fresh.length>1?' and '+(fresh.length-1)+' more':'')),el('span',null,fresh[0].line));
 toast.append(mark(fresh[0],'big'),tText,tSee,tX);toast.hidden=false;};
const seen=()=>{const id=reader();if(!id)return;get('?reader='+id+'&seen=1');mine.badges.forEach(b=>{b.wasFresh=b.wasFresh||b.fresh;});};

/* ---- this browser's badges ----
   Problem:  the reader should see a new badge within seconds of earning it, but a count on every
             page view would load the service for nothing.
   Approach: load(now). With now, the service counts this reader again before answering; without,
             it only reads what is stored. A fresh count is asked for after the reader's own
             thumb or comment, and on a page load only if the last one is more than ten minutes
             old. Badges that depend on other people arrive through the service's own schedule. */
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

/* ---- marks next to commenters' names ----
   Problem:  the comments panel is drawn, and redrawn, by another script that knows nothing about
             badges, and this script must not change that one.
   Approach: the comments script puts data-c="<comment id>" on each comment. This script asks the
             service once which comments carry which badges, then adds the marks after the name
             (after the Author or Moderator tag when there is one). A MutationObserver on the
             panel repeats that after every redraw. A mark is a button: tapping it opens the panel
             with that badge explained, because a title tooltip does not exist on a phone.
   Problem:  a comment's marks can change while the panel stays open. A new comment waits for
             approval, so it is drawn with the marks its writer had then; when a later answer
             from the service lists more (or fewer), the marks already on the page are stale.
   Approach: each set of marks remembers which badges it shows (data-b). On every pass a comment
             whose marks match the latest answer is skipped, which is also what keeps the
             observer from looping; one whose marks differ has them removed and drawn again.
             The answer for all comments is the same for every visitor, so the browser may keep
             it for a minute. After the reader's own action it is asked for again with a changing
             query (v=<time>) to get past that stored copy. */
const cpanel=()=>document.querySelector('aside.cmp');
const decorate=()=>{const p=cpanel();if(!p)return;
 p.querySelectorAll('li.cm-item[data-c]').forEach(li=>{
  /* the badges the latest answer gives this comment, as one string to compare with what is drawn */
  const ids=(by[li.dataset.c]||[]).filter(id=>kinds[id]),sig=ids.join(' '),old=li.querySelector('.bg-chips');
  if(old){if(old.dataset.b===sig)return;old.remove();}
  const name=li.querySelector('.cm-by b');if(!ids.length||!name)return;
  const box=el('span','bg-chips');box.dataset.b=sig;
  ids.forEach(id=>{const b=kinds[id],c=el('button','bg-chip');c.type='button';c.title=b.name+': '+b.line;c.setAttribute('aria-label','Badge: '+b.name);c.append(mark(b));
   c.addEventListener('click',()=>openPanel(b));box.append(c);});
  const tag=li.querySelector('.cm-by .cm-tag');(tag||name).after(box);});};
const loadMarks=again=>{if(off)return;get('?comments=1'+(again?'&v='+Date.now():'')).then(d=>{if(!d||d.off||!d.ok||!d.by||!d.badges)return;by=d.by;kinds=d.badges;decorate();});};
const watch=()=>{const p=cpanel();if(p)new MutationObserver(decorate).observe(p,{childList:true,subtree:true});};

/* ---- count again shortly after this reader votes or comments ----
   Problem:  this script cannot be told by the comments script that a thumb or a comment was sent.
   Approach: listen, at the document, for clicks on the thumb buttons and for the comment form
             being submitted, both recognised by the comments script's class names. Then wait a
             few seconds, so the vote or comment is stored before the count, and ask once. Several
             actions in a row restart the wait instead of sending several requests. */
const soon=ms=>{clearTimeout(timer);timer=setTimeout(()=>{load(true).then(()=>loadMarks(true));},ms);};
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('.cm-pop button,.cm-votes button'))soon(2500);},true);
document.addEventListener('submit',e=>{if(e.target.closest&&e.target.closest('aside.cmp'))soon(4000);},true);

/* ---- start ---- */
watch();
load(Date.now()-(store.get(LAST)||0)>6e5);
loadMarks();
})();
