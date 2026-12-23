"""signal.py: restyle the built site in the Signal design system.

Need:   Adam chose the Signal theme on 2026-12-23 (paper #fafaf7, ink #111, one
        orange #ff4a1c block per page, Archivo 900 + Inter, square corners) and
        asked that it be revertible. It therefore runs last and touches only
        presentation: it replaces the stylesheet, the wordmark, the hero title
        markup and a few inline colors.
Input:  site/index.html after links.py.
Output: site/index.html in the Signal look. Leave this step out of make.sh (or
        publish site/index.navy.html) to get the previous navy look back.
"""
import os as _os
_BK=_os.path.dirname(_os.path.abspath(__file__))
_SITE=_os.environ.get('SITE_OUT',_os.path.join(_BK,'..','site','index.html'))
import re,sys,os
P=_SITE
s=open(P).read()
if 'SIGNAL-CSS' in s: sys.exit('already applied')

CSS=r'''
/* SIGNAL-CSS: tokens */
:root{color-scheme:light;
 --paper:#fafaf7;--paper-shade:#f0f0eb;--ink:#111111;--ink-soft:#44443f;--caption:#5c5c57;--hairline:#d4d4cd;--signal:#ff4a1c;--on-signal:#111111;--signal-text:#c7300a;--on-ink:#fafaf7;
 --font-display:Archivo,Arial,sans-serif;--font-sans:Inter,Helvetica,Arial,sans-serif;
 --space-1:4px;--space-2:8px;--space-3:12px;--space-4:20px;--space-5:28px;--space-6:40px;--space-7:56px;--space-8:72px;
 --border-hair:1px;--border-thin:2px;--border-heavy:6px;--page-max:1200px;--measure:66ch;--tap-min:44px;
 /* aliases for the site's older variable names, so inline styles and scripts keep working */
 --sea:var(--paper);--deep:var(--paper-shade);--panel:var(--paper);--line:var(--ink);--sky:var(--ink);--pink:var(--signal);--soft:var(--ink-soft);--mute:var(--caption)}
*{box-sizing:border-box;min-width:0}
html{scroll-padding-top:100px;scroll-behavior:smooth}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{animation:none!important;transition:none!important}}
body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.5 var(--font-sans);overflow-x:clip;-webkit-font-smoothing:antialiased}
a{color:var(--ink)}
img,svg{max-width:100%}
h1,h2,h3{font-family:var(--font-display);font-weight:900;margin:0 0 .5em;text-wrap:balance}
h1{font-size:clamp(40px,6vw,58px);line-height:1;letter-spacing:-.03em}
h1.display{font-size:clamp(40px,13vw,160px);line-height:.94;letter-spacing:-.035em;margin-bottom:.25em;text-wrap:initial}
h2{font-size:clamp(34px,4.5vw,54px);line-height:.98;letter-spacing:-.03em}
h3{font-size:26px;line-height:1.1;letter-spacing:-.02em}
p{margin:0 0 1em;max-width:68ch}
.band{padding-block:var(--space-7);padding-left:var(--space-7);padding-right:var(--space-7)}
.band+.band>.wrap,.band.alt>.wrap{border-top:0}
.view>.band+.band{border-top:var(--border-thin) solid var(--ink)}
.wrap{max-width:var(--page-max);margin:0 auto}
.alt{background:var(--paper)}
.lead{font-size:20px;line-height:1.5;color:var(--ink);max-width:600px}
.muted{color:var(--caption);font-size:14px}
.kicker{font-size:13px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;line-height:1.3;color:var(--ink);margin-bottom:var(--space-4)}
.sg-mark{background:var(--signal);color:var(--on-signal);padding:0 .11em .05em;margin:0 -.11em;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);min-height:48px;padding:0 var(--space-4);border:var(--border-thin) solid var(--ink);border-radius:0;background:var(--ink);color:var(--on-ink);text-decoration:none;font-family:var(--font-sans);font-weight:700;font-size:16px;line-height:1;cursor:pointer;white-space:nowrap}
.btn:hover{background:var(--signal);color:var(--on-signal);border-color:var(--ink);filter:none}
.btn.hot{background:var(--signal);color:var(--on-signal)}
.btn.hot:hover{background:var(--ink);color:var(--on-ink)}
.btn.sec{background:transparent;color:var(--ink)}
.btn.sec:hover{background:var(--ink);color:var(--on-ink)}
:focus-visible{outline:3px solid var(--ink);outline-offset:3px}

/* header */
header{position:sticky;top:0;z-index:20;background:var(--paper);border-bottom:var(--border-thin) solid var(--ink)}
.bar{display:flex;align-items:center;gap:var(--space-4);max-width:var(--page-max);margin:0 auto;padding:0 var(--space-7);min-height:88px;flex-wrap:wrap}
.logo{display:inline-flex;align-items:center;gap:var(--space-3);color:var(--ink);text-decoration:none;font-family:var(--font-display);font-weight:900;font-size:20px;line-height:1;letter-spacing:-.01em;white-space:nowrap}
.logo::before{content:"";flex:none;width:22px;height:22px;background:var(--signal)}
nav{display:flex;gap:var(--space-2) var(--space-5);flex-wrap:wrap;margin-left:auto;align-items:center}
nav a{display:inline-flex;align-items:center;min-height:var(--tap-min);color:var(--ink);text-decoration:none;padding:0;border-top:4px solid transparent;border-bottom:4px solid transparent;border-radius:0;font-size:15px;font-weight:600;white-space:nowrap}
nav a:hover{border-bottom-color:var(--ink)}
nav a[aria-current=page]{color:var(--ink);background:transparent;border-bottom-color:var(--signal)}
nav a.btn{border:var(--border-thin) solid var(--ink);padding:0 var(--space-4);min-height:48px;margin-left:var(--space-2);color:var(--on-signal)}
nav a.btn:hover{border-bottom-color:var(--ink)}

/* hero */
.hero{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:clamp(24px,4vw,56px);align-items:end}
@media(max-width:860px){.hero{grid-template-columns:minmax(0,1fr)}}@media(max-width:480px){h1.display{font-size:clamp(40px,11.2vw,56px)}}
.hero .ctas{display:flex;gap:var(--space-3);flex-wrap:wrap;margin-top:var(--space-5)}
#field{width:100%;aspect-ratio:1/0.86;display:block;border-radius:0;background:var(--paper-shade);border:var(--border-thin) solid var(--ink)}
.figcap{display:flex;justify-content:space-between;color:var(--caption);font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;margin-top:var(--space-2);gap:12px}

/* stats */
.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;border-top:var(--border-heavy) solid var(--ink);border-bottom:0}
.stats div{padding:var(--space-5) var(--space-5) var(--space-6) 0}
.stats div+div{padding-left:var(--space-5);border-left:var(--border-thin) solid var(--ink)}
.stats b{display:block;font-family:var(--font-display);font-size:clamp(56px,7.6vw,92px);font-weight:900;line-height:1;letter-spacing:-.03em;color:var(--ink)}
.stats b.p{color:var(--ink)}
.stats span{display:block;margin-top:var(--space-3);color:var(--ink);font-size:16px;line-height:1.45}
.stats small{display:block;color:var(--caption);font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;margin-top:var(--space-3)}
@media(max-width:760px){.stats{grid-template-columns:minmax(0,1fr)}.stats div+div{border-left:0;padding-left:0;border-top:var(--border-thin) solid var(--ink)}}

/* grids and cards */
.g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--space-4)}
.g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-4)}
@media(max-width:860px){.g3,.g2{grid-template-columns:minmax(0,1fr)}}
.card{background:var(--paper);border:var(--border-thin) solid var(--ink);border-radius:0;padding:var(--space-4);display:flex;flex-direction:column;align-items:flex-start}
.card p:last-child{margin-bottom:0}
.card p{font-size:15px;line-height:1.45}
.card h3{margin-bottom:var(--space-3)}
.card .tag{display:inline-block;padding:5px var(--space-2);background:var(--ink);color:var(--on-ink);font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;line-height:1.2;margin-bottom:var(--space-3)}
.card .srcs{margin-top:auto;padding-top:var(--space-3)}

/* constraint shift */
.shift{display:grid;grid-template-columns:minmax(0,1fr) 60px minmax(0,1.4fr);gap:var(--space-4);align-items:stretch;margin-top:var(--space-5)}
.shift .arrow{display:flex;align-items:center;justify-content:center;color:var(--ink);font-size:36px}
@media(max-width:760px){.shift{grid-template-columns:minmax(0,1fr)}.shift .arrow{transform:rotate(90deg);height:40px}}
.old{border:var(--border-thin) solid var(--ink);border-radius:0;padding:var(--space-4);color:var(--ink-soft);background-image:repeating-linear-gradient(135deg,var(--hairline) 0 2px,transparent 2px 12px)}
.old h3{color:var(--ink)!important}
.old s{color:var(--caption)}
.new{display:grid;gap:var(--space-2)}
.new div{background:var(--paper);border:var(--border-thin) solid var(--ink);border-left:var(--border-heavy) solid var(--ink);border-radius:0;padding:var(--space-3) var(--space-4)}
.new b{font-family:var(--font-display);font-weight:900;font-size:22px;letter-spacing:-.02em}

/* flows */
.flow{display:grid;gap:0;align-items:stretch;border:var(--border-thin) solid var(--ink);background:var(--paper)}
.flow.o{grid-template-columns:minmax(0,4fr) minmax(0,1.3fr) minmax(0,1.1fr) minmax(0,1.4fr)}
.flow.n{grid-template-columns:minmax(0,1.1fr) minmax(0,2.8fr) minmax(0,1.6fr) minmax(0,1.3fr)}
.fl{font-size:13px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;margin:var(--space-5) 0 var(--space-2)}
.flow>div{background:var(--paper);border-radius:0;padding:var(--space-4);line-height:1.3;position:relative}
.flow>div+div{border-left:var(--border-thin) solid var(--ink)}
.flow b{display:block;font-size:16px;font-weight:700;margin-bottom:var(--space-2);line-height:1.25}
.flow small{display:block;color:var(--ink);font-size:14px;line-height:1.4}
.flow .ghost{background:transparent;border-left:var(--border-thin) solid var(--ink);color:var(--ink-soft);background-image:repeating-linear-gradient(135deg,var(--hairline) 0 2px,transparent 2px 12px)}
.flow .ghost b,.flow .ghost small{color:var(--ink-soft)}
.flow .learn{background:var(--paper-shade);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--space-2)}
.flow .learn>div{background:var(--paper);border:var(--border-thin) solid var(--ink);border-radius:0;padding:var(--space-3)}
.flow .learn>small{grid-column:1/-1}
.flow .gate{background:var(--signal);color:var(--on-signal)}
.flow .gate small{color:var(--on-signal)}
.flow .light{background:var(--paper)}
@media(max-width:760px){.flow.o,.flow.n{grid-template-columns:minmax(0,1fr)}.flow>div+div{border-left:0;border-top:var(--border-thin) solid var(--ink)}.flow .learn{grid-template-columns:minmax(0,1fr)}}

/* trinity */
.part{border-top:var(--border-thin) solid var(--ink);padding-top:var(--space-4)}
.part.f,.part.pr{border-color:var(--ink)}
.part ol{padding-left:20px;margin:var(--space-3) 0 0;color:var(--ink-soft)}
.part li{margin-bottom:6px}

/* pulled lines */
blockquote{margin:0;padding:var(--space-4) 0;border-top:var(--border-heavy) solid var(--ink);border-bottom:var(--border-thin) solid var(--ink);font-family:var(--font-display);font-weight:900;font-size:clamp(28px,4vw,46px);line-height:1.05;letter-spacing:-.03em;max-width:28ch;text-wrap:balance}
blockquote cite{display:block;font-style:normal;font-family:var(--font-sans);font-weight:400;font-size:16px;color:var(--caption);margin-top:var(--space-4)}
.quotes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--space-5);margin-top:var(--space-6)}
.quotes p{font-family:var(--font-display);font-weight:900;font-size:22px;line-height:1.15;letter-spacing:-.02em;color:var(--ink);border-top:var(--border-thin) solid var(--ink);padding-top:var(--space-3)}
@media(max-width:860px){.quotes{grid-template-columns:minmax(0,1fr)}}

/* moves */
.moves a{display:block;text-decoration:none;color:var(--ink);background:var(--paper);border:var(--border-thin) solid var(--ink);border-radius:0;padding:var(--space-4);transition:none}
.moves a:hover{transform:none;background:var(--ink);color:var(--on-ink)}
.moves a:hover span{color:var(--on-ink)}
.moves b{display:block;font-family:var(--font-display);font-weight:900;font-size:24px;letter-spacing:-.02em;line-height:1.1;margin-bottom:var(--space-2)}
.moves span{color:var(--ink-soft);font-size:15px;line-height:1.45}

/* chapters */
.toc{display:grid;gap:var(--space-6)}
.toc h3{font-family:var(--font-sans);color:var(--ink);font-weight:700;font-size:13px;letter-spacing:.14em;text-transform:uppercase;margin-bottom:var(--space-2);border-bottom:var(--border-heavy) solid var(--ink);padding-bottom:var(--space-2)}
.ch{display:grid;grid-template-columns:auto minmax(0,1fr);gap:var(--space-4);padding:var(--space-4) 0;border-top:var(--border-hair) solid var(--hairline)}
.ch:first-of-type{border-top:0}
.ch .n{color:var(--caption);font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;padding-top:6px}
.ch b{font-family:var(--font-display);font-weight:900;font-size:24px;letter-spacing:-.02em;line-height:1.1;display:block;margin-bottom:var(--space-2)}
.ch p{color:var(--ink-soft);margin:0 0 var(--space-2);font-size:16px}
.ch.int b{color:var(--ink)}

/* ideas */
.filters{display:flex;gap:var(--space-2);flex-wrap:wrap;margin:var(--space-4) 0 var(--space-4)}
.chip{min-height:var(--tap-min);padding:0 16px;border-radius:0;border:var(--border-thin) solid var(--ink);background:transparent;color:var(--ink);font:600 15px var(--font-sans);cursor:pointer}
.chip:hover{background:var(--paper-shade)}
.chip[aria-pressed=true]{background:var(--ink);color:var(--on-ink);border-color:var(--ink)}
.search{min-height:var(--tap-min);padding:0 16px;border-radius:0;border:var(--border-thin) solid var(--ink);background:var(--paper);color:var(--ink);font:16px var(--font-sans);width:min(320px,100%)}
.idea h3{margin-bottom:var(--space-2)}

/* assessment */
.moveSel{display:flex;gap:var(--space-2);flex-wrap:wrap;margin:var(--space-3) 0 var(--space-2)}
.q{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) auto;gap:var(--space-4);padding:var(--space-4) 0;border-top:var(--border-thin) solid var(--ink);align-items:start}
.q.gating{box-shadow:none;padding-left:0;border-top-width:var(--border-heavy)}
.q>div>b{display:block;font-size:17px;font-weight:700;line-height:1.35;margin-bottom:var(--space-1)}.q .srcs a.src b{display:inline}
.q .ev{color:var(--ink-soft);font-size:15px;line-height:1.45}
.q .tell{color:var(--ink-soft);font-size:14px;line-height:1.45}
.q .tell span{color:var(--ink)!important;font-weight:700}
.seg{display:inline-flex;border:var(--border-thin) solid var(--ink);border-radius:0;overflow:hidden}
.seg button{min-height:var(--tap-min);padding:0 14px;border:0;background:transparent;color:var(--ink);font:600 14px var(--font-sans);cursor:pointer}
.seg button+button{border-left:var(--border-thin) solid var(--ink)}
.seg button:focus-visible{outline-offset:-5px}
.seg button[aria-pressed=true][data-v=b]{background:var(--paper-shade);color:var(--ink);font-weight:700;box-shadow:inset 0 -4px 0 var(--ink)}
.seg button[aria-pressed=true][data-v=f]{background:var(--signal);color:var(--on-signal)}
.seg button[aria-pressed=true][data-v=p]{background:var(--ink);color:var(--on-ink)}
@media(max-width:820px){.q{grid-template-columns:minmax(0,1fr)}}
.ptitle{margin-top:var(--space-6);color:var(--ink);font-size:13px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}
.ptitle a.src{text-transform:none;letter-spacing:0;font-weight:500;font-size:13px;color:var(--ink)!important;text-decoration:underline!important;text-decoration-thickness:2px;text-underline-offset:4px}
.readout{position:sticky;top:108px;background:var(--paper);border:var(--border-thin) solid var(--ink);border-radius:0;padding:var(--space-4)}
.readout h3{font-family:var(--font-sans);font-weight:700;font-size:13px!important;letter-spacing:.14em;text-transform:uppercase}
.alay{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(0,1fr);gap:var(--space-6);align-items:start}
@media(max-width:980px){.alay{grid-template-columns:minmax(0,1fr)}.readout{position:static}}
.verdict{font-family:var(--font-display);font-size:32px;font-weight:900;line-height:1.05;letter-spacing:-.02em;margin:var(--space-2) 0 var(--space-3)}
.verdict.go{color:var(--ink)}.verdict.no{color:var(--signal-text)}
.tally{display:flex;height:12px;border-radius:0;overflow:hidden;background:var(--paper-shade);margin:var(--space-3) 0 var(--space-2);border:var(--border-thin) solid var(--ink)}
.tally i{display:block;height:100%}

/* toolkit */
details{background:var(--paper);border:var(--border-thin) solid var(--ink);border-radius:0;margin-bottom:var(--space-3)}
summary{cursor:pointer;padding:var(--space-4);font-family:var(--font-display);font-size:22px;font-weight:900;letter-spacing:-.02em;list-style:none;display:flex;justify-content:space-between;gap:16px;align-items:center;min-height:var(--tap-min)}
summary:hover{background:var(--paper-shade)}
summary::-webkit-details-marker{display:none}
summary small{color:var(--caption);font-weight:400;font-size:14px}
summary:after{content:"+";color:var(--ink);font-size:28px;font-weight:400;font-family:var(--font-sans)}
details[open] summary:after{content:"−"}
.tbody{padding:0 var(--space-4) var(--space-4)}
.tbody ul{margin:0 0 var(--space-3);padding-left:20px;color:var(--ink-soft)}
.tbody li{margin-bottom:var(--space-2)}
.tbody li b{color:var(--ink)}

/* tables */
.scroll{overflow-x:auto}
table{border-collapse:collapse;width:100%;min-width:640px;font-size:15px;line-height:1.45}
th,td{text-align:left;padding:var(--space-3) var(--space-4) var(--space-3) 0;border-bottom:var(--border-hair) solid var(--hairline);vertical-align:top;font-size:15px}
th{font-weight:700;color:var(--ink);font-size:12px;letter-spacing:.1em;text-transform:uppercase;border-bottom:var(--border-heavy) solid var(--ink);vertical-align:bottom}
td{color:var(--ink-soft)}
td:first-child{color:var(--ink);font-weight:700;width:16%}
tr:last-child td{border-bottom:var(--border-thin) solid var(--ink)}
tr.kill td:not(:first-child){color:var(--ink)}
.rung{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--space-4);align-items:end;margin:var(--space-5) 0 var(--space-6)}
.rung div{background:var(--paper);border:var(--border-thin) solid var(--ink);border-radius:0;padding:var(--space-4)}
.rung .n{font-family:var(--font-display);font-size:clamp(56px,7.6vw,92px);font-weight:900;line-height:1;letter-spacing:-.03em;color:var(--ink);margin-bottom:var(--space-3)}
@media(max-width:760px){.rung{grid-template-columns:minmax(0,1fr)}}

/* author */
.author{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:var(--space-6);align-items:start}
@media(max-width:860px){.author{grid-template-columns:minmax(0,1fr)}}
.author svg{border-radius:0!important;background:var(--paper-shade)!important;border:var(--border-thin) solid var(--ink)}

footer{background:var(--paper);border-top:var(--border-thin) solid var(--ink)}
.foot{display:flex;justify-content:space-between;gap:var(--space-4);flex-wrap:wrap;font-size:15px}
.foot a{color:var(--ink);text-decoration:none;margin-right:16px;font-weight:600}
.foot a:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px}

.view{display:none}.view.on{display:block}

/* reader */
.rhead .lead{max-width:600px}
.reader{background:var(--paper);color:var(--ink);padding:var(--space-6) var(--space-7) var(--space-8);border-top:var(--border-thin) solid var(--ink)}
.rgrid{display:grid;grid-template-columns:260px minmax(0,1fr);gap:clamp(28px,4vw,64px);align-items:start}
.rtoc{position:sticky;top:108px;max-height:calc(100vh - 124px);overflow:auto;font-size:14px;scrollbar-width:thin;background:var(--paper-shade);padding:var(--space-3) var(--space-3) var(--space-4)}
.rtoc details{background:transparent;border:0;border-radius:0;margin:0}
.rtoc summary{list-style:none;cursor:default;font-family:var(--font-sans);font-weight:700;color:var(--ink);font-size:13px;letter-spacing:.14em;text-transform:uppercase;padding:6px 10px;min-height:0;display:flex;justify-content:space-between;align-items:center}
.rtoc summary:hover{background:transparent}
.rtoc summary::-webkit-details-marker{display:none}
.rtoc details summary:after{content:none}
.rtoc .rpart{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--caption);margin:var(--space-4) 10px var(--space-1);font-weight:700}
.rtoc a{display:block;color:var(--ink);text-decoration:none;padding:5px 10px;border-radius:0;border-left:4px solid transparent;line-height:1.35}
.rtoc a:hover{background:var(--paper);}
.rtoc a.cur{background:var(--paper);color:var(--ink);border-left-color:var(--signal);font-weight:700}
.rbody{font-size:19px;line-height:1.65;min-width:0}
.rbody>.chap{padding:var(--space-6) 0 var(--space-7);border-top:var(--border-thin) solid var(--ink);scroll-margin-top:100px}
.rbody>.chap:first-child,.rbody>.partdiv+.chap{border-top:0;padding-top:var(--space-3)}
.partdiv{margin:var(--space-7) 0 0;padding:var(--space-4) 0 0;border-top:var(--border-heavy) solid var(--ink);font-family:var(--font-display);font-weight:900;font-size:clamp(30px,3.6vw,46px);letter-spacing:-.03em;line-height:1;color:var(--ink);scroll-margin-top:100px}
.partdiv span{display:block;font-family:var(--font-sans);font-size:13px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;color:var(--ink);margin-bottom:var(--space-2)}
.rbody .ck{font-size:13px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;color:var(--ink);margin-bottom:var(--space-3)}
.rbody h2{font-size:clamp(32px,3.6vw,38px);font-weight:900;color:var(--ink);margin:0 0 var(--space-5);letter-spacing:-.025em;line-height:1.05;max-width:24ch}
.rbody h3{font-size:26px;font-weight:900;color:var(--ink);margin:var(--space-6) 0 var(--space-3);line-height:1.1;letter-spacing:-.02em;max-width:var(--measure)}
.rbody h3.mm{padding-left:14px;border-left:var(--border-heavy) solid var(--ink)}
.rbody p,.rbody ul{max-width:var(--measure);margin:0 0 1.1em}
.rbody ul{padding-left:1.25em}.rbody li{margin:0 0 .55em}
.rbody p.slide{text-align:left;font-weight:600;letter-spacing:.04em;font-size:16.5px;margin:.1em 0 .1em 1.5em;color:var(--ink)}
.rbody p.slide+p:not(.slide){margin-top:1.1em}
.rbody i{font-style:italic}
.rbody a.fnref{display:inline-block;min-width:1.5em;margin-left:2px;padding:0 3px;background:var(--paper-shade);color:var(--ink);font-size:12px;font-weight:700;line-height:1.5;text-align:center;text-decoration:none;vertical-align:super;border-radius:0}
.rbody a.fnref:hover,.rbody a.fnref.open{background:var(--signal);color:var(--on-signal)}
.rbody :is(p,li,blockquote,td) a:not(.fnref,.back){color:var(--ink);text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px}.rbody :is(p,li,blockquote,td) a:not(.fnref,.back):hover,.rbody :is(p,li,blockquote,td) a:not(.fnref,.back):focus-visible{background:var(--signal);color:var(--on-signal)}
.rbody .fnpop{background:var(--paper-shade);border:0;border-left:var(--border-heavy) solid var(--ink);padding:var(--space-3) var(--space-4);font-size:15px;line-height:1.5;margin:-.4em 0 1.2em;border-radius:0;color:var(--ink-soft);max-width:var(--measure);overflow-wrap:anywhere}
.rbody .fnpop b{color:var(--ink);margin-right:6px}
.rbody .fnpop a{color:var(--ink)}
.rbody .draftnote{background:var(--paper-shade);border-radius:0;padding:var(--space-3) var(--space-4);font-size:15.5px;line-height:1.55;color:var(--ink-soft);margin:0 0 var(--space-5);max-width:var(--measure)}
.rbody .notes{margin-top:var(--space-6);font-size:14.5px;line-height:1.5;color:var(--ink-soft);border-top:var(--border-thin) solid var(--ink);padding-top:var(--space-3);max-width:var(--measure)}
.rbody .notes h4{margin:0 0 var(--space-2);font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink);font-weight:700}
.rbody .notes ol{padding-left:2.2em;margin:0}.rbody .notes li{margin-bottom:.55em;overflow-wrap:anywhere;scroll-margin-top:110px}
.rbody .notes li:target{background:var(--paper-shade)}
.rbody .notes a{color:var(--ink)}.rbody .notes a.back{text-decoration:none;color:var(--ink);margin-left:4px}
.rbody .tscroll{margin:var(--space-4) 0 var(--space-5);overflow-x:auto;max-width:100%}
.rbody table.bt{width:100%;min-width:0;border-collapse:collapse;font-size:15px;line-height:1.45;max-width:var(--measure)}
.rbody table.bt.wide{max-width:none}
.bt th{text-align:left;font-weight:700;color:var(--ink);border-bottom:var(--border-heavy) solid var(--ink);padding:var(--space-2) var(--space-3) var(--space-2) 0;vertical-align:bottom}
.bt td{vertical-align:top;border-bottom:var(--border-hair) solid var(--hairline);padding:var(--space-2) var(--space-3) var(--space-2) 0;color:var(--ink-soft)}
.bt td:first-child{font-weight:700;color:var(--ink);width:auto}
.bt.wide td:first-child{width:18%}
.bt td:last-child,.bt th:last-child{padding-right:0}
.bt tr:last-child td{border-bottom:var(--border-thin) solid var(--ink)}
.rnav{display:flex;justify-content:space-between;gap:var(--space-4);margin-top:var(--space-6);font-size:15px;max-width:var(--measure)}
.rnav a{color:var(--ink);text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px;font-weight:700;border:0;padding:0;flex:1 1 0;min-width:0;overflow-wrap:anywhere;white-space:normal;display:block}
.rnav a:hover{background:var(--signal);color:var(--on-signal)}
.rnav a:last-child{text-align:right;margin-left:auto}
.rtoc,.rnav{margin-left:0;flex-wrap:nowrap}
.rtoc{display:block;gap:0;align-items:stretch}
@media(max-width:1000px){.rgrid{grid-template-columns:minmax(0,1fr)}.rtoc{position:static;max-height:none;padding:var(--space-2) var(--space-3)}.rtoc summary{cursor:pointer;padding:10px 10px}.rtoc details summary:after{content:"+";color:var(--ink);font-size:24px;font-weight:400;line-height:1}.rtoc details[open] summary:after{content:"−"}.rtoc .rtoc-list{columns:2;column-gap:20px;padding:0 0 8px}.rtoc .rpart{break-after:avoid}.rtoc a{break-inside:avoid}}

@media(max-width:520px){
 .bt thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
 .bt,.bt tbody,.bt tr,.bt td{display:block}
 .bt tr{border:var(--border-thin) solid var(--ink);border-radius:0;padding:6px 14px;margin-bottom:14px;background:var(--paper)}
 .bt td,.bt td:first-child,.bt tr:last-child td{border:0;padding:8px 0;width:auto}
 .bt td::before{content:attr(data-h);display:block;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--caption);font-weight:700;margin-bottom:2px}
 .bt td[data-h=""]::before{display:none}
 .bt td:first-child{font-size:17px;color:var(--ink)}
}
@media(max-width:760px){.rbody{font-size:17.5px}.rtoc .rtoc-list{columns:1}
 .bt.wide thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
 .bt.wide,.bt.wide tbody,.bt.wide tr,.bt.wide td{display:block}
 .bt.wide tr{border:var(--border-thin) solid var(--ink);border-radius:0;padding:6px 14px;margin-bottom:14px;background:var(--paper)}
 .bt.wide td,.bt.wide td:first-child,.bt.wide tr:last-child td{border:0;padding:8px 0;width:auto}
 .bt.wide td::before{content:attr(data-h);display:block;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--caption);font-weight:700;margin-bottom:2px}
 .bt.wide td:first-child{font-size:17px}
 .rnav{flex-direction:column;align-items:stretch;gap:var(--space-3)}
 .rnav a,.rnav a:last-child{margin:0;text-align:left;display:block}
 .rtoc a{min-height:40px;display:flex;align-items:center;padding:6px 10px}
 .rbody .notes{overflow-wrap:anywhere}}
@media(pointer:coarse){.rbody a.fnref{padding:4px 6px}}

/* responsive header and small screens */
.menu-btn{display:none}
@media(max-width:900px){
 .bar{flex-wrap:nowrap;justify-content:space-between;gap:12px;min-height:64px;padding:0 var(--space-4)}
 .menu-btn{display:inline-flex;align-items:center;gap:8px;background:transparent;border:var(--border-thin) solid var(--ink);color:var(--ink);border-radius:0;padding:0 14px;min-height:var(--tap-min);font:600 15px var(--font-sans);cursor:pointer;flex:none}
 .menu-btn:hover{background:var(--ink);color:var(--on-ink)}
 .menu-btn svg{display:block}
 .menu-btn[aria-expanded=true] .ico-open,.menu-btn:not([aria-expanded=true]) .ico-close{display:none}
 nav[aria-label=Main]{display:none;position:absolute;left:0;right:0;top:100%;background:var(--paper);border-bottom:var(--border-thin) solid var(--ink);flex-direction:column;align-items:stretch;padding:var(--space-2) var(--space-4) var(--space-4);gap:0;margin:0;width:auto;box-shadow:none}
 nav[aria-label=Main].open{display:flex}
 nav[aria-label=Main] a{padding:0;font-size:17px;min-height:48px;display:flex;align-items:center;border-radius:0;border-top:0;border-bottom:var(--border-hair) solid var(--hairline)}
 nav[aria-label=Main] a[aria-current=page]{border-bottom:var(--border-hair) solid var(--hairline);box-shadow:inset 4px 0 0 var(--signal);padding-left:var(--space-3)}
 nav[aria-label=Main] a.btn{margin:var(--space-3) 0 0;justify-content:center;min-height:48px;border:var(--border-thin) solid var(--ink)}
}
@media(max-width:760px){
 .band{padding-block:var(--space-6);padding-left:var(--space-4);padding-right:var(--space-4)}
 .reader{padding-left:var(--space-4);padding-right:var(--space-4)}
 h1{font-size:clamp(36px,10vw,48px)}
 h2{font-size:clamp(30px,8vw,38px)}
 .btn{min-height:48px;width:100%;justify-content:center;max-width:420px}
 .scroll{overflow:visible}
 .scroll table{min-width:0}
 #matrix thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
 #matrix,#matrix tbody,#matrix tr,#matrix td{display:block;width:auto}
 #matrix tr{border:var(--border-thin) solid var(--ink);border-radius:0;padding:6px 16px;margin-bottom:14px;background:var(--paper)}
 #matrix td,#matrix tr:last-child td{border:0;padding:10px 0;font-size:15px}
 #matrix td:first-child{width:auto;color:var(--ink);font-family:var(--font-display);font-weight:900;font-size:22px;letter-spacing:-.02em;padding-bottom:4px}
 #matrix td::before{content:attr(data-h);display:block;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--caption);font-weight:700;margin-bottom:2px}
 #matrix td[data-h=""]::before{display:none}
}

/* book links */
.srcs{display:flex;flex-wrap:wrap;align-items:baseline;gap:var(--space-1) var(--space-4);margin-top:var(--space-3);font-size:14px;line-height:1.45}
.srcs .srcl{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink);font-weight:700}
.srcs a.src{color:var(--ink);font-weight:500;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px;border:0;padding:0}
.srcs a.src:hover,.srcs a.src:focus-visible{background:var(--signal);color:var(--on-signal)}
.srcs a.src b{font-weight:700;color:inherit}
.q .srcs{margin-top:var(--space-2);display:block}.q .srcs .srcl{display:block;margin-bottom:3px}.q .srcs a.src{margin-right:12px}.tbody .srcs{margin:var(--space-3) 0 var(--space-2)}
.lead+.srcs{margin-top:-4px;margin-bottom:var(--space-4)}.srcs.tight{margin-top:var(--space-2)}
.rbody h3[id]{scroll-margin-top:28px}
.toc a.tocsrc{font-size:14px;color:var(--ink);text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px;border:0;font-weight:500}.toc a.tocsrc:hover{background:var(--signal);color:var(--on-signal)}
@media(pointer:coarse){.srcs a.src{padding:4px 0}}
'''

def rep1(old,new,count=1):
    global s
    n=s.count(old)
    if n<1: sys.exit('signal: not found: '+old[:80])
    if count==1 and n!=1: sys.exit('signal: %d matches for: %s'%(n,old[:80]))
    s=s.replace(old,new)

# 1. stylesheet
a=s.index('<style>'); b=s.index('</style>')+len('</style>')
s=s[:a]+'<style>'+CSS+'</style>'+s[b:]
# 2. fonts
rep1('<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@300;400;500;600;700&display=swap" rel="stylesheet">',
     '<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@900&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">')
s=s.replace('Hanken Grotesk, sans-serif','Inter, sans-serif').replace('Hanken Grotesk,sans-serif','Inter,sans-serif')
# 3. wordmark
rep1(re.search(r'<a class="logo" href="#home" aria-label="Working in a Post-Agile World, home">.*?</a>',s,re.S).group(0),
     '<a class="logo" href="#home" aria-label="Working in a Post-Agile World, home">Post-Agile</a>')
# 4. home title with the one signal mark
s=s.replace('Deep navy pages with sky blue and pink accents, and a light paper-toned reading view.','Paper-white pages with black type, a single orange signal block per page, and a quiet reading view.',1)
s=s.replace('Rows that gate your move are marked in pink.','Rows that gate your move carry a heavy rule above them.',1)
s=s.replace('<h1>Working in a Post&#8209;Agile World</h1>','<h1 class="display">Working in a<br><span class="sg-mark">Post&#8209;Agile</span><br>World</h1>',1)  # the hero only; the reader header keeps the plain title
# 5. inline colors that assumed a dark page
s=s.replace('style="color:#fff"','style="color:var(--ink)"')
s=s.replace('<h3 style="color:var(--soft)">The old scarcity</h3>','<h3>The old scarcity</h3>')
s=s.replace('<p><b style="color:#fff">Developer time.</b>','<p><b>Developer time.</b>')
s=s.replace('background:#5a6f86','background:var(--caption)')
# the hero diagram and the About figure were drawn in navy-era colors
for old,new in [('#1f4468','#d4d4cd'),('#ff5c8a','#ff4a1c'),('#8aa6c3','#5c5c57'),('#8fd3ff','#111111'),('#c3d6ea','#44443f'),('fill="#ffffff"','fill="#111111"'),('background:#0f2f50','background:#f0f0eb')]:
    s=s.replace(old,new)
# 6. secondary buttons where two sit together (hero, home CTA, about)
s=s.replace('<a class="btn" href="#read">Open the book</a>','<a class="btn sec" href="#read">Open the book</a>')
rep1('<a class="btn hot" href="#assessment">Run the readiness assessment</a>\n          <a class="btn" href="#argument">Read the argument</a>',
     '<a class="btn" href="#assessment">Run the readiness assessment</a>\n          <a class="btn sec" href="#argument">Read the argument</a>')
# 7. meta
if '<meta name="theme-color"' in s: s=re.sub(r'<meta name="theme-color" content="[^"]*">','<meta name="theme-color" content="#fafaf7">',s)
else: s=s.replace('<title>','<meta name="theme-color" content="#fafaf7">\n<title>',1)
open(P,'w').write(s)
print('signal ok',len(s))
