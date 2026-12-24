/* COMMENTS-JS
   Need:   let a reader highlight a passage of the book and give it a thumbs up or down or comment
           on it in public, and read and answer what others wrote about a passage. The pattern
           follows Medium's highlights: select text, a small dark toolbar appears at the selection,
           and passages other readers marked stay highlighted for everyone.
   Input:  the reader's text selection inside a chapter of the reader (#v-read .rbody .chap);
           GET /api/comments (visible comments, vote totals per passage, and the settings: Turnstile
           key, moderation mode, hours until a waiting comment counts as approved); ?comment=<thread id> in the address, to open one thread directly.
   Output: <mark class="cmk"> highlights over the passages with votes or comments, each followed by
           a small badge with the counts; a count under each chapter title; a panel to vote, read
           and write; POST /api/votes for a thumb and POST /api/comments for a comment or reply.
           A passage is stored as its text plus a little text before and after it, so a highlight
           survives edits elsewhere in the chapter. Kept in this browser's localStorage and shown
           to this reader only: comments of theirs that are hidden for now, and which way this reader
           voted. A new comment is shown to everyone with a "Waiting for approval" badge until it is
           approved (Adam's rule, 23 December 2026); each comment's <li> carries data-c="<comment id>".
   Added 24 December 2026, each at Adam's request:
   Consent  every comment form has the unticked box "I consent to my comment being shared on social
           media"; its answer travels as share and is kept on the server for the author alone.
   Who     a comment is anonymous or carries the reader's LinkedIn name. While the site has LinkedIn
           sign-in switched on (config.linkedin), the form offers those two and no typed name. The
           sign-in is a full-page trip to LinkedIn (GET /api/auth/linkedin/start), because popups
           fail inside LinkedIn's own in-app browser; the half-written comment waits in
           sessionStorage and is put back when the reader returns with ?signin=… in the address.
           GET /api/auth/me says who is signed in; POST /api/auth/signout ends it. While sign-in
           is switched off, the form has an optional name field, and an empty one means Anonymous.
   On/off  each deployment decides at run time whether comments are on (the live site has them off
           for now, the test site on). The page asks once, on any view; only when the answer is yes
           does <html> get the class cm-on, which shows the invitations, and do highlights and the
           toolbar appear. A deployment that names itself (label in the answer: test, preview) gets
           a small label in a corner, so nobody mistakes it for the live site.
   Thumbs  every visible comment and reply has its own thumbs up and down (POST /api/votes with
           the comment's id); this browser's choices sit in localStorage next to the passage votes.
   Injected into the page script by build/comments.py. */
(()=>{
const rb=document.querySelector('#v-read .rbody');if(!rb)return;
const API='/api/comments',SKIP='.notes,.rnav,.fnpop,a.fnref,.cm-skip',BLOCK='p,li,td,th,h2,h3,.ck';
const VOTES='/api/votes',MAXQ=1200,CTX=40,MINE='pa-comments-mine',WHO='pa-comments-who',MYV='pa-votes',VID='pa-voter',HINT='pa-comments-hint',DRAFT='pa-comments-draft',AUTH='/api/auth/';
const h=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const day=iso=>{const d=new Date(iso);return isNaN(d)?'':d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})};
const plural=n=>n+(n===1?' comment':' comments');
const svg=d=>'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>';
/* icon outlines from Feather (MIT) */
const UP=svg('M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3'),
 DOWN=svg('M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17'),
 TALK=svg('M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z');
const pkey=t=>t.chapter+'\n'+t.quote;
const tally=new Map();     /* chapter + quote -> {chapter,quote,prefix,suffix,up,down} */
const myVote=t=>ls.get(MYV,{})[pkey(t)]||0;
const counts=t=>tally.get(pkey(t))||{up:0,down:0};
let cfg={turnstile:null,moderation:'hold',hours:48,linkedin:false},ready=false,busy=false,pub=[],me=null; /* me: {name} when signed in with LinkedIn */
const threads=new Map();   /* passage id -> {id,chapter,quote,prefix,suffix,items,pos,pending}; the id is the first comment's id, or v<n> for a passage with votes only */

/* ---- a chapter as one run of text, with every character mapped back to its text node ---- */
const models=new WeakMap();
const model=ch=>{let m=models.get(ch);if(m)return m;
 const nodes=[],offs=[];let txt='',last=null,n;
 const w=document.createTreeWalker(ch,NodeFilter.SHOW_TEXT);
 while(n=w.nextNode()){const p=n.parentElement;if(!p||p.closest(SKIP))continue;
  const b=p.closest(BLOCK)||ch;
  if(b!==last){if(txt&&!txt.endsWith(' ')){txt+=' ';nodes.push(null);offs.push(0);}last=b;}
  const v=n.nodeValue;
  for(let i=0;i<v.length;i++){const c=v.charCodeAt(i);
   if(c<32||c===127||(c>=0x200b&&c<=0x200f)||(c>=0x202a&&c<=0x202e)||(c>=0x2066&&c<=0x2069)){if(c!==9&&c!==10&&c!==13)continue;}
   if(c===32||c===9||c===10||c===13||c===160){if(!txt||txt.endsWith(' '))continue;txt+=' ';}else txt+=v[i];
   nodes.push(n);offs.push(i);}}
 m={txt,nodes,offs};models.set(ch,m);return m;};

/* where a stored passage sits in the chapter now: every match is scored by its surroundings */
const locate=(m,t)=>{const q=t.quote;let best=-1,score=-1,i=m.txt.indexOf(q);
 while(i>=0){let s=0;
  if(t.prefix&&m.txt.slice(Math.max(0,i-CTX-2),i).trim().endsWith(t.prefix))s+=2;
  if(t.suffix&&m.txt.slice(i+q.length,i+q.length+CTX+2).trim().startsWith(t.suffix))s+=2;
  if(s>score){score=s;best=i;}
  i=m.txt.indexOf(q,i+1);}
 return best;};

/* wrap characters s..e of a chapter in <mark>, one mark per text node touched */
const paint=(ch,s,e,tid,cls)=>{const m=model(ch),segs=[];let cur=null;
 for(let i=s;i<e;i++){const n=m.nodes[i];if(!n){cur=null;continue;}
  if(cur&&cur.n===n)cur.b=m.offs[i]+1;else{cur={n,a:m.offs[i],b:m.offs[i]+1};segs.push(cur);}}
 const made=[];
 for(let k=segs.length-1;k>=0;k--){const g=segs[k];if(!g.n.nodeValue.slice(g.a,g.b).trim())continue;
  const r=document.createRange();r.setStart(g.n,g.a);r.setEnd(g.n,g.b);
  const mk=document.createElement('mark');mk.className='cmk'+(cls?' '+cls:'');mk.dataset.t=tid;
  try{r.surroundContents(mk);made.unshift(mk);}catch(err){}}
 models.delete(ch);return made;};
const unpaint=(sel,badges)=>{if(badges)rb.querySelectorAll('.cm-b').forEach(x=>x.remove());
 rb.querySelectorAll(sel).forEach(mk=>{const p=mk.parentNode,ch=mk.closest('.chap');
 while(mk.firstChild)p.insertBefore(mk.firstChild,mk);p.removeChild(mk);p.normalize();if(ch)models.delete(ch);});};

/* ---- data ---- */
const mine=()=>{const now=Date.now(),ids=new Set(pub.map(c=>c.id));
 const keep=ls.get(MINE,[]).filter(c=>c&&c.id&&!ids.has(c.id)&&now-Date.parse(c.at)<30*864e5);
 ls.set(MINE,keep);return keep;};
const build=()=>{threads.clear();
 const add=(c,pending)=>{let t=threads.get(c.thread);
  if(!t){if(c.thread!==c.id)return;t={id:c.id,chapter:c.chapter,quote:c.quote,prefix:c.prefix||'',suffix:c.suffix||'',items:[],pos:-1,pending:!!pending};threads.set(t.id,t);}
  t.items.push({id:c.id,name:c.name,body:c.body,author:+c.author||0,at:c.at,pending:!!pending,waiting:!!c.waiting,via:c.via||'',up:+c.up||0,down:+c.down||0});};
 pub.filter(c=>c.thread===c.id).forEach(c=>add(c));pub.filter(c=>c.thread!==c.id).forEach(c=>add(c));
 const own=mine();own.filter(c=>c.thread===c.id).forEach(c=>add(c,true));own.filter(c=>c.thread!==c.id).forEach(c=>add(c,true));
 const seen=new Set([...threads.values()].map(pkey));let i=0;
 tally.forEach((v,k)=>{if(v.up+v.down<1||seen.has(k))return;const id='v'+(i++);threads.set(id,{id,chapter:v.chapter,quote:v.quote,prefix:v.prefix||'',suffix:v.suffix||'',items:[],pos:-1,pending:false});});};

const render=()=>{unpaint('mark.cmk:not(.draft)',true);rb.querySelectorAll('.cm-count').forEach(x=>x.remove());build();
 const by=new Map();threads.forEach(t=>{if(!by.has(t.chapter))by.set(t.chapter,[]);by.get(t.chapter).push(t);});
 by.forEach((list,id)=>{const ch=document.getElementById(id);if(!ch||!rb.contains(ch)){list.forEach(t=>t.pos=-1);return;}
  const m=model(ch);list.forEach(t=>t.pos=locate(m,t));
  list.forEach(t=>{if(t.pos<0)return;const n=t.items.length,v=counts(t),quiet=t.pending&&v.up+v.down<1;
   const made=paint(ch,t.pos,t.pos+t.quote.length,t.id,quiet?'pend':'');if(!made.length){t.pos=-1;return;}
   made[0].tabIndex=0;made[0].setAttribute('role','button');
   made[0].setAttribute('aria-label',(quiet?'Your comment, waiting for approval, on this passage':'Passage with '+plural(n)+', '+v.up+' thumbs up and '+v.down+' thumbs down'));
   const bd=document.createElement('span');bd.className='cm-b cm-skip';bd.dataset.t=t.id;bd.setAttribute('aria-hidden','true');
   bd.innerHTML=(n?'<i class="c">'+n+'</i>':'')+(v.up?'<i>'+UP+v.up+'</i>':'')+(v.down?'<i>'+DOWN+v.down+'</i>':'');
   if(bd.innerHTML)made[made.length-1].insertAdjacentElement('afterend',bd);});
  list.forEach(t=>{if(t.pos<0&&!t.items.length)threads.delete(t.id);});
  const count=list.reduce((a,t)=>a+t.items.length,0),h2=ch.querySelector('h2');
  if(h2&&count){const p=document.createElement('p');p.className='cm-count cm-skip';
   p.innerHTML='<button type="button" data-ch="'+h(id)+'">'+plural(count)+' on this chapter</button>';h2.insertAdjacentElement('afterend',p);}});};

/* the corner label of a site that is not the live one; its name comes from the deployment (ENV_LABEL: test, preview) */
const label=t=>{if(!t||document.querySelector('.cm-test'))return;const tag=document.createElement('div');tag.className='cm-test';tag.textContent=String(t).slice(0,20)+' site';document.body.appendChild(tag);};
const load=()=>{if(busy)return Promise.resolve();busy=true;
 return fetch(API,{headers:{accept:'application/json'}}).then(r=>{if(!r.ok)throw 0;return r.json();})
  .then(d=>{label(d.label);if(d.off)throw 0;pub=d.comments||[];cfg=d.config||cfg;tally.clear();(d.votes||[]).forEach(v=>tally.set(pkey(v),v));ready=true;document.documentElement.classList.add('cm-on');render();hint();})
  .then(()=>cfg.linkedin?fetch(AUTH+'me',{cache:'no-store'}).then(r=>r.json()).then(d=>{me=d.reader||null;}).catch(()=>{}):0)
  .catch(()=>{ready=false;}).finally(()=>{busy=false;});};

/* ---- the panel ---- */
const panel=document.createElement('aside');panel.className='cmp';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Comments');
document.body.appendChild(panel);
let back=null,draft=null;
const lit=id=>rb.querySelectorAll('mark.cmk').forEach(mk=>mk.classList.toggle('on',!!id&&mk.dataset.t===id));
const close=()=>{if(panel.hidden)return;panel.hidden=true;panel.innerHTML='';unpaint('mark.cmk.draft');draft=null;lit(null);
 if(back&&document.contains(back))back.focus({preventScroll:true});back=null;};
const open=(html,from)=>{if(panel.hidden)back=from||document.activeElement;
 panel.innerHTML='<div class="cm-head"><span class="cm-k">Comments</span><button type="button" class="cm-x">Close</button></div>'+html;
 panel.hidden=false;panel.scrollTop=0;};
const WAIT='<span class="cm-tag wait">Waiting for approval</span>';
/* thumbs on one comment or reply; the <li> around them carries the comment's id */
const thumbs=c=>{const m=ls.get(MYV,{})['c:'+c.id]||0;
 return '<div class="cm-cv"><button type="button" data-cv="1" aria-pressed="'+(m===1)+'" aria-label="Thumbs up for this comment, '+c.up+' so far">'+UP+'<span>'+c.up+'</span></button><button type="button" data-cv="-1" aria-pressed="'+(m===-1)+'" aria-label="Thumbs down for this comment, '+c.down+' so far">'+DOWN+'<span>'+c.down+'</span></button><span class="cm-msg" role="status" aria-live="polite"></span></div>';};
const LI=' <span class="cm-tag li" title="Signed in with LinkedIn">LinkedIn</span>';
const itemHtml=c=>'<li class="cm-item'+(c.author===1?' by-author':'')+(c.pending||c.waiting?' pend':'')+'" data-c="'+h(c.id)+'"><p class="cm-by"><b>'+h(c.name)+'</b>'+(c.author===1?' <span class="cm-tag">Author</span>':c.author?' <span class="cm-tag">Moderator</span>':c.via==='linkedin'?LI:'')+(c.at?' · '+day(c.at):'')+'</p><p class="cm-body">'+h(c.body)+'</p>'+(c.pending?'<p class="cm-wait">'+WAIT+' Only you can see this for now.</p>':c.waiting?'<p class="cm-wait">'+WAIT+'</p>':'')+(c.pending?'':thumbs(c))+'</li>';
const fine=()=>(cfg.moderation==='badge'?'Your comment appears on this page right away, marked as waiting for approval until the author has looked at it.':'Your comment appears on this page once the author has approved it.')+' Your email is never shown. It is only there so the author can write back. If you tick the box, the author may quote your comment in posts on social media, under the name shown with it.'+(cfg.linkedin?' From LinkedIn this site keeps your name and nothing else, and it posts nothing there.':'')+' To have a comment taken down or to take your consent back, write to <a href="mailto:adam@postagile.net">adam@postagile.net</a>.';
/* who the comment is from: LinkedIn name or Anonymous when sign-in is on, an optional typed name when it is off */
const idHtml=who=>{
 if(!cfg.linkedin)return '<label>Name <span>optional, leave it empty to stay anonymous</span><input name="name" maxlength="60" autocomplete="name" value="'+h(who.name||'')+'"></label>';
 if(me)return '<fieldset class="cm-as"><legend>Comment as</legend><label><input type="radio" name="as" value="linkedin"'+(who.as==='anon'?'':' checked')+'><span>'+h(me.name)+LI+'</span></label><label><input type="radio" name="as" value="anon"'+(who.as==='anon'?' checked':'')+'><span>Anonymous</span></label><button type="button" class="cm-lo">Sign out of LinkedIn</button></fieldset>';
 return '<fieldset class="cm-as"><legend>Comment as</legend><label><input type="radio" name="as" value="anon" checked><span>Anonymous</span></label><button type="button" class="btn sec cm-li">Sign in with LinkedIn to use your name</button></fieldset>';};
const formHtml=label=>{const who=ls.get(WHO,{});
 return '<form class="cm-form" novalidate><label>'+label+'<textarea name="body" rows="5" maxlength="3000" required></textarea></label>'
 +idHtml(who)
 +'<label>Email <span>optional</span><input name="email" type="email" maxlength="200" autocomplete="email" value="'+h(who.email||'')+'"></label>'
 +'<label class="cm-check"><input type="checkbox" name="share"><span>I consent to my comment being shared on social media.</span></label>'
 +'<div class="cm-hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>'
 +'<div class="cm-ts"></div><p class="cm-fine">'+fine()+'</p>'
 +'<button class="btn" type="submit">Post comment</button><p class="cm-msg" role="status" aria-live="polite"></p></form>';};

/* Turnstile, Cloudflare's check that the sender is a person: loaded only when a form opens */
let tsLib=null;
const tsLoad=()=>tsLib||(tsLib=new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.async=true;s.onload=()=>res(window.turnstile);s.onerror=()=>{tsLib=null;rej();};document.head.appendChild(s);}));
const arm=form=>{if(!form)return;const ta=form.querySelector('textarea');
 if(cfg.turnstile)tsLoad().then(ts=>{if(!document.contains(form))return;
  form._ts=ts.render(form.querySelector('.cm-ts'),{sitekey:cfg.turnstile,appearance:'interaction-only',callback:t=>{form._tok=t;},'expired-callback':()=>{form._tok='';},'error-callback':()=>{form._tok='';}});}).catch(()=>{});
 if(ta&&matchMedia('(min-width:761px)').matches)ta.focus({preventScroll:true});};

const voteBar=t=>{const v=counts(t),m=myVote(t);
 return '<div class="cm-votes" data-t="'+h(t.id)+'"><button type="button" data-v="1" aria-pressed="'+(m===1)+'" aria-label="Thumbs up, '+v.up+' so far">'+UP+'<span>'+v.up+'</span></button>'
  +'<button type="button" data-v="-1" aria-pressed="'+(m===-1)+'" aria-label="Thumbs down, '+v.down+' so far">'+DOWN+'<span>'+v.down+'</span></button><p class="cm-msg" role="status" aria-live="polite"></p></div>';};
const viewThread=(id,from)=>{const t=threads.get(id);if(!t)return;
 unpaint('mark.cmk.draft');draft=null;const live=t.items.some(c=>!c.pending);
 open('<blockquote class="cm-q">'+h(t.quote)+'</blockquote>'+(t.pos<0?'<p class="cm-fine">This passage has been reworded since the comment was written.</p>':voteBar(t))
  +(t.items.length?'<ol class="cm-list">'+t.items.map(itemHtml).join('')+'</ol>':'')
  +(live?'<div class="cm-acts"><button type="button" class="btn sec cm-reply" data-t="'+h(id)+'">Reply</button><button type="button" class="cm-link" data-t="'+h(id)+'">Copy a link to this thread</button></div><div class="cm-slot"></div>'
    :t.items.length?'':'<div class="cm-acts"><button type="button" class="btn sec cm-new" data-t="'+h(id)+'">Comment on this passage</button></div>'),from);
 lit(id);panel.querySelector('.cm-x').focus({preventScroll:true});};
/* a thumb on a comment or reply: id is the comment's, box the .cm-cv row; the same thumb twice takes the vote back */
const cvote=(id,val,box)=>{const k='c:'+id,value=(ls.get(MYV,{})[k]||0)===val?0:val,msg=box.querySelector('.cm-msg'),bs=box.querySelectorAll('button'),lock=on=>bs.forEach(x=>x.disabled=on);
 lock(true);msg.textContent='';
 fetch(VOTES,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({comment:id,value,voter:reader()})})
  .then(r=>r.json().then(d=>({ok:r.ok,d})).catch(()=>({ok:false,d:{}})))
  .then(({ok,d})=>{lock(false);if(!ok||!d.ok){msg.textContent=d.error||'That vote did not go through. Try again in a moment.';return;}
   const m=ls.get(MYV,{});if(value)m[k]=value;else delete m[k];ls.set(MYV,m);
   const c=pub.find(x=>x.id===id);if(c){c.up=d.up;c.down=d.down;}
   threads.forEach(t=>t.items.forEach(it=>{if(it.id===id){it.up=d.up;it.down=d.down;}}));
   bs[0].setAttribute('aria-pressed',value===1);bs[0].querySelector('span').textContent=d.up;bs[0].setAttribute('aria-label','Thumbs up for this comment, '+d.up+' so far');
   bs[1].setAttribute('aria-pressed',value===-1);bs[1].querySelector('span').textContent=d.down;bs[1].setAttribute('aria-label','Thumbs down for this comment, '+d.down+' so far');})
  .catch(()=>{lock(false);msg.textContent='That vote did not go through. Check your connection and try again.';});};
/* LinkedIn sign-in leaves the page: keep what the reader has written so far, then go */
const toLinkedIn=form=>{const tid=form.dataset.thread||'',t=tid&&threads.get(tid),d={body:form.elements.body.value,email:form.elements.email.value,share:form.elements.share.checked,thread:tid,at:Date.now()};
 if(!tid&&draft)d.a={chapter:draft.chapter,quote:draft.quote,prefix:draft.prefix,suffix:draft.suffix};
 try{sessionStorage.setItem(DRAFT,JSON.stringify(d));}catch(e){}
 const u=new URL(location.href);u.searchParams.delete('signin');u.searchParams.delete('comment');
 const ch=t?t.chapter:draft?draft.chapter:'';
 location.href=AUTH+'linkedin/start?back='+encodeURIComponent(u.pathname+u.search+(ch?'#'+ch:u.hash));};
const byKey=a=>[...threads.values()].find(t=>t.chapter===a.chapter&&t.quote===a.quote);
/* a thumb: a is a passage {chapter,quote,prefix,suffix}; the same thumb twice takes the vote back */
const reader=()=>{let who=ls.get(VID,'');if(!/^[a-f0-9]{16}$/.test(who)){who=[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16).padStart(2,'0')).join('');ls.set(VID,who);}return who;};
const vote=(a,val,say)=>{const who=reader();
 const k=pkey(a),value=myVote(a)===val?0:val;
 return fetch(VOTES,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chapter:a.chapter,quote:a.quote,prefix:a.prefix,suffix:a.suffix,value,voter:who})})
  .then(r=>r.json().then(d=>({ok:r.ok,d})).catch(()=>({ok:false,d:{}})))
  .then(({ok,d})=>{if(!ok||!d.ok){if(say)say(d.error||'That vote did not go through. Try again in a moment.');return false;}
   tally.set(k,{chapter:a.chapter,quote:a.quote,prefix:a.prefix,suffix:a.suffix,up:d.up,down:d.down});
   const m=ls.get(MYV,{});if(value)m[k]=value;else delete m[k];ls.set(MYV,m);
   unpaint('mark.cmk.draft');draft=null;render();const t=byKey(a);if(t)viewThread(t.id);else close();return true;})
  .catch(()=>{if(say)say('That vote did not go through. Check your connection and try again.');return false;});};
const viewCompose=a=>{unpaint('mark.cmk.draft');draft=a;paint(a.ch,a.s,a.e,'draft','draft');
 const sel=getSelection();if(sel)sel.removeAllRanges();
 open('<blockquote class="cm-q">'+h(a.quote)+'</blockquote>'+formHtml('Your comment on this passage'));arm(panel.querySelector('form'));};
const viewList=(chId,from)=>{const ch=document.getElementById(chId),list=[...threads.values()].filter(t=>t.chapter===chId).sort((a,b)=>(a.pos<0?1e9:a.pos)-(b.pos<0?1e9:b.pos));
 const title=ch&&ch.querySelector('h2')?ch.querySelector('h2').textContent:'';
 open('<p class="cm-title">'+h(title)+'</p><ol class="cm-threads">'+list.map(t=>'<li><button type="button" data-open="'+h(t.id)+'"><span class="cm-q">'+h(t.quote.length>150?t.quote.slice(0,150)+'…':t.quote)+'</span><span class="cm-by"><b>'+h(t.items[0].name)+'</b> · '+(t.pending?'waiting for approval':plural(t.items.length))+'</span></button></li>').join('')+'</ol>',from);
 panel.querySelector('.cm-x').focus({preventScroll:true});};
const jump=id=>{const mk=rb.querySelector('mark.cmk[data-t="'+id+'"]');if(mk)mk.scrollIntoView({block:'center'});return mk;};

const send=form=>{const msg=form.querySelector('.cm-msg'),btn=form.querySelector('button[type=submit]');
 const f=n=>form.elements[n].value.trim(),say=(t,bad)=>{msg.textContent=t;msg.classList.toggle('bad',!!bad);};
 const tid=form.dataset.thread||'',a=draft;
 if(f('body').length<2){say('Write a comment first.',1);form.elements.body.focus();return;}
 const nameEl=form.elements.name,typed=nameEl?nameEl.value.trim():'',asEl=form.elements.as,as=asEl?(asEl.value==='linkedin'&&me?'linkedin':'anon'):'';
 if(typed.length===1){say('That name is too short. Leave the field empty to stay anonymous.',1);nameEl.focus();return;}
 if(!tid&&!a){say('Select a passage in the book first.',1);return;}
 if(cfg.turnstile&&!form._tok){say('Still checking that you are a person. Try again in a moment.',1);return;}
 const data={email:f('email'),body:f('body'),share:form.elements.share.checked,website:form.elements.website.value,turnstile:form._tok||'',reader:reader()};
 if(as==='linkedin')data.as='linkedin';else if(nameEl)data.name=typed;
 if(tid)data.thread=tid;else{const k=a.ch.querySelector('.ck'),h2=a.ch.querySelector('h2');
  Object.assign(data,{chapter:a.chapter,place:((k?k.textContent+': ':'')+(h2?h2.textContent:'')).slice(0,160),quote:a.quote,prefix:a.prefix,suffix:a.suffix});}
 btn.disabled=true;say('Sending…');
 fetch(API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)})
  .then(r=>r.json().then(d=>({ok:r.ok,d})).catch(()=>({ok:false,d:{}})))
  .then(({ok,d})=>{if(!ok||!d.ok){btn.disabled=false;say(d.error||'That did not go through. Try again in a moment.',1);
    if(form._ts!==undefined&&window.turnstile){form._tok='';window.turnstile.reset(form._ts);}
    if(d.signedOut){me=null;const box=form.querySelector('.cm-as');if(box)box.outerHTML=idHtml({});}
    const fld=d.field&&form.elements[d.field];if(fld&&fld.focus)fld.focus();return;}
   ls.set(WHO,{name:typed,email:data.email,as});
   const t=tid?threads.get(tid):null;
   const rec={id:d.id,thread:tid||d.id,chapter:t?t.chapter:data.chapter,quote:t?t.quote:data.quote,prefix:t?t.prefix:data.prefix,suffix:t?t.suffix:data.suffix,name:d.name||typed||'Anonymous',via:d.via||'',body:data.body,at:d.at||new Date().toISOString()};
   const after=()=>{unpaint('mark.cmk.draft');draft=null;render();viewThread(rec.thread);};
   if(d.status==='waiting'){rec.waiting=1;pub.push(rec);after();}else if(d.status==='public'){pub.push(rec);after();}else{ls.set(MINE,ls.get(MINE,[]).concat(rec));after();}})
  .catch(()=>{btn.disabled=false;say('That did not go through. Check your connection and try again.',1);});};

panel.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.classList.contains('cm-x'))close();
 else if(b.dataset.cv){const li=b.closest('.cm-item');if(li)cvote(li.dataset.c,+b.dataset.cv,b.closest('.cm-cv'));}
 else if(b.classList.contains('cm-li'))toLinkedIn(b.closest('form'));
 else if(b.classList.contains('cm-lo')){const box=b.closest('.cm-as');b.disabled=true;
  fetch(AUTH+'signout',{method:'POST'}).catch(()=>{}).then(()=>{me=null;if(document.contains(box))box.outerHTML=idHtml({});});}
 else if(b.dataset.v){const box=b.closest('.cm-votes'),t=threads.get(box.dataset.t),msg=box.querySelector('.cm-msg');
  if(t){box.querySelectorAll('button').forEach(x=>x.disabled=true);vote(t,+b.dataset.v,m=>{msg.textContent=m;msg.classList.add('bad');box.querySelectorAll('button').forEach(x=>x.disabled=false);});}}
 else if(b.classList.contains('cm-new')){const t=threads.get(b.dataset.t),ch=t&&document.getElementById(t.chapter);
  if(ch&&t.pos>=0)viewCompose({ch,chapter:t.chapter,s:t.pos,e:t.pos+t.quote.length,quote:t.quote,prefix:t.prefix,suffix:t.suffix});}
 else if(b.classList.contains('cm-reply')){const slot=panel.querySelector('.cm-slot');slot.innerHTML=formHtml('Your reply');const f=slot.querySelector('form');f.dataset.thread=b.dataset.t;b.hidden=true;arm(f);f.scrollIntoView({block:'nearest'});}
 else if(b.classList.contains('cm-link')){const t=threads.get(b.dataset.t);const u=location.origin+location.pathname+'?comment='+t.id+'#'+t.chapter;
  const ok=()=>{b.textContent='Link copied';};(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(ok).catch(()=>{prompt('Copy this link',u);});}
 else if(b.dataset.open){const id=b.dataset.open;const mk=jump(id);viewThread(id,mk||undefined);}});
panel.addEventListener('submit',e=>{e.preventDefault();send(e.target);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)close();});

/* ---- highlights and the chapter counts in the text ---- */
rb.addEventListener('click',e=>{const cb=e.target.closest('.cm-count button');if(cb){viewList(cb.dataset.ch,cb);return;}
 const bd=e.target.closest('.cm-b');if(bd){viewThread(bd.dataset.t);return;}
 const mk=e.target.closest('mark.cmk');if(!mk||mk.classList.contains('draft')||e.target.closest('a[href]'))return;
 const sel=getSelection();if(sel&&!sel.isCollapsed)return;viewThread(mk.dataset.t,mk);});
rb.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const mk=e.target.closest&&e.target.closest('mark.cmk[role=button]');if(!mk)return;e.preventDefault();viewThread(mk.dataset.t,mk);});

/* ---- selecting a passage: a small dark toolbar at the selection, as on Medium ---- */
const pop=document.createElement('div');pop.className='cm-pop';pop.hidden=true;pop.setAttribute('role','toolbar');pop.setAttribute('aria-label','React to the selected passage');
pop.innerHTML='<button type="button" data-act="1" aria-label="Thumbs up" title="Thumbs up">'+UP+'</button><button type="button" data-act="-1" aria-label="Thumbs down" title="Thumbs down">'+DOWN+'</button><button type="button" data-act="c">'+TALK+'<span>Comment</span></button><span class="cm-long">Pick a shorter passage</span>';
document.body.appendChild(pop);
let picked=null,held=false,timer=0;
const grab=()=>{const sel=getSelection();if(!sel||sel.isCollapsed||!sel.rangeCount)return null;const r=sel.getRangeAt(0);
 const top=r.commonAncestorContainer,el=top.nodeType===1?top:top.parentElement;
 const ch=el&&el.closest('.chap');if(!ch||!rb.contains(ch))return null;
 const m=model(ch);let s=-1,e=-1;
 for(let i=0;i<m.txt.length;i++){const n=m.nodes[i];if(!n)continue;
  if(s<0){if(r.comparePoint(n,m.offs[i])<0)continue;s=i;}
  if(r.comparePoint(n,m.offs[i]+1)<=0)e=i+1;else break;}
 if(s<0||e<=s)return null;
 while(s<e&&m.txt[s]===' ')s++;while(e>s&&m.txt[e-1]===' ')e--;
 if(e-s<2)return null;
 const rects=r.getClientRects();if(!rects.length)return null;
 return{ch,chapter:ch.id,s,e,quote:m.txt.slice(s,e),prefix:m.txt.slice(Math.max(0,s-CTX),s).trim(),suffix:m.txt.slice(e,e+CTX).trim(),first:rects[0],last:rects[rects.length-1]};};
const offer=()=>{if(!ready){pop.hidden=true;return;}const a=grab();
 if(!a){if(!held)pop.hidden=true;picked=null;return;}
 picked=a;pop.classList.toggle('long',a.quote.length>MAXQ);pop.hidden=false;
 const w=pop.offsetWidth,ht=pop.offsetHeight,vw=document.documentElement.clientWidth,coarse=matchMedia('(pointer:coarse)').matches;
 /* above the selection, as on Medium; below it on touch screens, where the system menu sits above */
 const above=!coarse&&a.first.top-ht-10>90;
 pop.style.top=(above?a.first.top+scrollY-ht-10:a.last.bottom+scrollY+(coarse?28:10))+'px';
 const mid=above?a.first.left+a.first.width/2:a.last.right-a.last.width/2;
 pop.style.left=Math.max(8,Math.min(mid+scrollX-w/2,scrollX+vw-w-8))+'px';};
const later=ms=>{clearTimeout(timer);timer=setTimeout(offer,ms);};
document.addEventListener('mouseup',e=>{if(!pop.contains(e.target))later(10);});
document.addEventListener('keyup',e=>{if(e.shiftKey||e.key==='Shift')later(10);});
document.addEventListener('selectionchange',()=>later(350));
pop.addEventListener('pointerdown',e=>{held=true;e.preventDefault();});
document.addEventListener('pointerup',()=>setTimeout(()=>{held=false;},0));
pop.addEventListener('click',e=>{const b=e.target.closest('button');held=false;const a=picked;if(!b||!a||pop.classList.contains('long'))return;
 pop.hidden=true;ls.set(HINT,1);hint();
 if(b.dataset.act==='c'){viewCompose(a);return;}
 const sel=getSelection();if(sel)sel.removeAllRanges();
 vote(a,+b.dataset.act,m=>{open('<blockquote class="cm-q">'+h(a.quote)+'</blockquote><p class="cm-msg bad">'+h(m)+'</p>');});});

/* ---- a one-time pointer for readers who arrive deep in the book and never see the reader head ---- */
const tip=document.createElement('div');tip.className='cm-hint';tip.hidden=true;
tip.innerHTML='<span>Select any passage to give it a thumbs up or down, or to comment on it.</span><button type="button">Got it</button>';
document.body.appendChild(tip);
tip.querySelector('button').addEventListener('click',()=>{ls.set(HINT,1);hint();});
function hint(){tip.hidden=!(ready&&!ls.get(HINT,0)&&document.getElementById('v-read').classList.contains('on'));}

/* ---- start when the reader is on screen; ?comment=<id> opens that thread ---- */
const view=document.getElementById('v-read'),want=new URLSearchParams(location.search).get('comment'),signin=new URLSearchParams(location.search).get('signin');
/* back from LinkedIn (?signin=linkedin | cancelled | failed | off): tidy the address, reopen the form and put the draft back */
const resume=()=>{const u=new URL(location.href);u.searchParams.delete('signin');history.replaceState(null,'',u.pathname+u.search+u.hash);
 let d=null;try{d=JSON.parse(sessionStorage.getItem(DRAFT));sessionStorage.removeItem(DRAFT);}catch(e){}
 if(!d||Date.now()-d.at>36e5)return;
 let form=null;
 if(d.thread&&threads.get(d.thread)){const mk=jump(d.thread);viewThread(d.thread,mk||undefined);const rp=panel.querySelector('.cm-reply');if(rp){rp.click();form=panel.querySelector('.cm-slot form');}}
 else if(d.a){const ch=document.getElementById(d.a.chapter),pos=ch?locate(model(ch),d.a):-1;
  if(pos>=0){viewCompose({ch,chapter:d.a.chapter,s:pos,e:pos+d.a.quote.length,quote:d.a.quote,prefix:d.a.prefix,suffix:d.a.suffix});form=panel.querySelector('form');
   const mk=rb.querySelector('mark.cmk.draft');if(mk)mk.scrollIntoView({block:'center'});}}
 if(!form)return;
 form.elements.body.value=d.body||'';form.elements.email.value=d.email||'';form.elements.share.checked=!!d.share;
 const ok=signin==='linkedin'&&me,m=form.querySelector('.cm-msg');
 m.textContent=ok?'Signed in as '+me.name+'. Your comment is not posted yet.':signin==='cancelled'?'The LinkedIn sign-in was cancelled. You can still post anonymously.':'The LinkedIn sign-in did not work. You can still post anonymously, or try again.';
 m.classList.toggle('bad',!ok);};
let started=false;
/* asked on every view, because the home page carries an invitation too */
const start=()=>{if(started)return;started=true;
 load().then(()=>{if(signin){setTimeout(resume,400);return;}const t=want&&threads.get(want);if(!t)return;
  if(location.hash.slice(1)!==t.chapter&&!location.hash.startsWith('#book-'))location.hash=t.chapter;
  else if(!view.classList.contains('on'))location.hash=t.chapter;
  setTimeout(()=>{const mk=jump(t.id);viewThread(t.id,mk||undefined);},400);});};
addEventListener('hashchange',()=>setTimeout(()=>{start();hint();if(!view.classList.contains('on')){close();pop.hidden=true;}},0));
setTimeout(start,0);
})();
/* /COMMENTS-JS */
