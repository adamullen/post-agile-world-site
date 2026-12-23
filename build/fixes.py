"""fixes.py: apply every text correction to the extracted book.

Need:   the published book differs from the PDF: notes rewritten after
        fact-checking, the annotated bibliography added, edits made on the live
        site ported back, broken table words repaired, American spelling, the
        Chapter 7 tone pass, and the new Introduction opening. Keeping them here
        means a rebuild from book.json reproduces the published text.
Input:  build/book.json (from ex.py), build/appendix_d.py (Appendix C text),
        build/live_pairs.json (old/new paragraph pairs from edits made on the
        live site, 2026-12-23).
Output: build/book2.json, same shape as book.json. Generated; not committed.
Edit:   add a new stage at the end for any further book-text change. Every
        stage checks that its targets were found and stops the build if not.
"""
import os as _os
_BK=_os.path.dirname(_os.path.abspath(__file__))
_SITE=_os.environ.get('SITE_OUT',_os.path.join(_BK,'..','site','index.html'))
import json, re, html
d=json.load(open(_os.path.join(_BK,'book.json')))
F={f['num']:f for f in d['foot']}
def setfn(n,txt): F[n]['html']=txt
setfn('18','Brooks, Frederick P. <i>The Mythical Man-Month: Essays on Software Engineering</i>. Addison-Wesley, 1975, chapter 2. Brooks introduces the law with the words “Oversimplifying outrageously, we state Brooks’s Law: Adding manpower to a late software project makes it later.”')
setfn('23','MoSCoW: Dai Clegg, 1994, via the DSDM method. WSJF: Reinertsen, Donald, The Principles of Product Development Flow (2009), adopted by SAFe from 2011. https://framework.scaledagile.com/wsjf ; ICE: Sean Ellis. https://itamargilad.com/ice-scores/ ; RICE: McBride, Sean. “RICE: Simple Prioritization for Product Managers.” Intercom blog. https://www.intercom.com/blog/rice-simple-prioritization-for-product-managers/')
setfn('26','Scrum Alliance describes itself as serving a community of nearly 1.5 million professionals, with more than 500,000 certified practitioners. https://www.scrumalliance.org/about-us A self-reported community count, used here as an order of magnitude.')
setfn('27','Analyst estimates of the enterprise agile transformation services market vary with scope and method: Allied Market Research put it at about $27.6 billion in 2022, IMARC at about $49 billion in 2025. Order of magnitude only.')
setfn('28','Thomas, Dave. “Agile is Dead (Long Live Agility).” pragdave.me, 4 March 2014: the word agile “has been subverted to the point where it is effectively meaningless.” Expanded in his GOTO 2015 talk of the same title. https://pragdave.me/thoughts/active/2014-03-04-time-to-kill-agile.html')
setfn('30','Capital One statement of January 2023 on eliminating its Agile job family, about 1,100 technology positions, as reported by Bloomberg and Reuters on 19 January 2023; see Banking Dive, “Capital One cuts 1,100 tech jobs as it folds agile roles into engineering.” https://www.bankingdive.com/news/capital-one-cuts-1100-tech-jobs-agile/640861/')
setfn('35','Midjourney: revenue of about $200 million in 2023, bootstrapped, as estimated by The Information and Bloomberg; headcount then roughly forty, up from about eleven in 2022 when revenue was near $50 million. Cursor (Anysphere): $100 million in annualized revenue in January 2025, fourteen months after launch, with a team reported in the low tens. Lovable: TechCrunch, 23 July 2025, $100 million ARR eight months after launch with 45 full-time employees. https://techcrunch.com/2025/07/23/eight-months-in-swedish-unicorn-lovable-crosses-the-100m-arr-milestone Company-reported figures throughout.')
setfn('40','DORA / Google Cloud. 2025 State of AI-assisted Software Development: AI’s primary role is that of an amplifier, which “magnifies the strengths of high-performing organizations and the dysfunctions of struggling ones.” https://dora.dev/dora-report-2025/')
setfn('45','Carta. State of Startup Compensation H2 2025, May 2026: average Series D headcount fell 29 percent from its 2023 peak to 131 employees in 2025; Series B averages fell from 53 to 45 over the same period. https://carta.com/data/startup-compensation-h2-2025/')
setfn('46','Midjourney: about $200 million in revenue in 2023 with roughly forty employees (The Information, Bloomberg), bootstrapped and never having raised outside capital; later estimates put revenue near $500 million in 2025 with headcount estimates ranging from about forty to about 160 depending on how contractors are counted (Sacra; LinkedIn-based counts). Company-reported and analyst figures.')
setfn('47','Cursor (Anysphere): $100 million in annualized revenue in January 2025, fourteen months after launch; the team was reported in the low tens at the time. Revenue-per-employee arithmetic: Dealroom, April 2025. https://x.com/dealroomco/status/1914264599505018989 Company-reported figures.')
setfn('48','TechCrunch, 23 July 2025: Lovable reached $100 million ARR within eight months of launch with 45 full-time employees. https://techcrunch.com/2025/07/23/eight-months-in-swedish-unicorn-lovable-crosses-the-100m-arr-milestone')
setfn('49','Gamma: $100 million ARR with a team of about fifty, profitable for more than two years, on $23 million of initial funding. Business Wire, 10 November 2025. https://www.businesswire.com/news/home/20251110805751/en')
setfn('50','Bolt (StackBlitz): about $20 million in annualized revenue within two months of its October 2024 launch, per founder Eric Simons; the team was reported at fifteen to twenty people. Lenny’s Newsletter, “Inside Bolt.” https://www.lennysnewsletter.com/p/inside-bolt-eric-simons')
setfn('52','Anthropic. “How AI is transforming work at Anthropic.” December 2025, drawing on staff surveys, 53 interviews and analysis of internal Claude Code transcripts: about 27 percent of tasks done with the tool would not otherwise have been done. https://www.anthropic.com/research/how-ai-is-transforming-work-at-anthropic A developer’s account of its own staff; treat as indicative.')
setfn('53','Cursor passed $1 billion in annualized revenue in November 2025 with a headcount of more than 300, per co-founder Aman Sanger. Business Today, 24 November 2025. https://www.businesstoday.in/latest/trends/story/paranoia-is-daily-life-cursor-cofounder-aman-sanger-on-scaling-silicon-valleys-hottest-ai-coding-startup-503512-2025-11-24')
setfn('55','ElevenLabs: more than $330 million ARR at the end of 2025, per the company’s February 2026 funding announcement; published headcount estimates for 2026 range from about 330 to more than 800, depending on source and date.')
setfn('54','TechCrunch, 11 March 2026: 146 full-time employees as Lovable passed $400 million ARR. https://techcrunch.com/2026/03/11/lovable-says-it-added-100m-in-revenue-last-month-alone-with-just-146-employees/')
setfn('57','Challapally, Aditya, Chris Pease, Ramesh Raskar, and Pradyumna Chari. The GenAI Divide: State of AI in Business 2025. MIT NANDA, July 2025: 95 percent of enterprise generative-AI pilots showed no measurable impact on profit and loss. Based on a review of more than 300 public AI initiatives, interviews at 52 organizations and a survey of 153 senior leaders.')
setfn('62','The classic ego-depletion result (Baumeister et al.) failed a major multi-lab preregistered replication: Hagger, Martin S., et al., “A Multilab Preregistered Replication of the Ego-Depletion Effect,” Perspectives on Psychological Science 11, no. 4 (2016): 546-573. The celebrated Israeli parole-judges study has a strong confound critique: Weinshall-Margel, Keren, and John Shapard, “Overlooked Factors in the Analysis of Parole Decisions,” PNAS 108, no. 42 (2011): E833, with a reply from the original authors in the same issue. The argument here rests on decision-load economics, not on the contested laboratory effects.')
setfn('71','McChesney, Chris, Sean Covey, and Jim Huling. The 4 Disciplines of Execution. Free Press, 2012, Discipline 1 (“Focus on the Wildly Important”): “There will always be more good ideas than you and your teams have the capacity to execute.”')
setfn('76','Thomke, Stefan. “Building a Culture of Experimentation.” Harvard Business Review, March-April 2020, drawing on Booking.com’s experimentation program (more than 1,000 concurrent tests, more than 25,000 a year by Thomke’s estimate); and Experimentation Works, Harvard Business Review Press, 2020. https://hbr.org/2020/03/building-a-culture-of-experimentation Booking.com’s own experimentation lead has put it more bluntly: predictions of customer behavior are “wrong nine out of 10 times” (HBS Working Knowledge, 2018).')
setfn('77','Vinted’s 2022 acquisition of Rebelle AB, the German luxury-resale platform whose Hamburg authentication hub became the backbone of Vinted’s item-verification service. Public cash offer of SEK 14.10 per share, about SEK 315 million or EUR 30 million, announced 25 July 2022 and declared unconditional on 22 August 2022. Vinted UAB offer announcement: https://news.cision.com/vinted-uab/r/vinted-uab-announces-a-recommended-public-offer-of-sek-14-10-in-cash-per-share-to-the-shareholders-o,c3604892 ; on the verification service built on Rebelle’s Hamburg team: Il Sole 24 Ore, “Vinted accelerates on luxury starting with authenticity verification service.” https://en.ilsole24ore.com/art/vinted-accelerates-luxury-start-authenticity-verification-service-AGoNsUw')
setfn('78','Torres, Teresa, on AI prototypes testing a single, specific assumption. Interview, Cieden podcast, “Teresa Torres on continuous discovery in B2B and AI.” https://cieden.com/podcast/teresa-torres-on-continuous-discovery-in-b2b-and-ai')
setfn('86','Knapp, Jake, and John Zeratsky, in conversation with Lenny Rachitsky on the Foundation Sprint, Lenny’s Podcast, 2025, the episode that asks why “building nothing first” can get you to product-market fit faster; companion to their book Click (2025) and to “Introducing the Foundation Sprint,” Lenny’s Newsletter, 28 January 2025. https://www.lennysnewsletter.com/p/the-foundation-sprint-jake-knapp-and-john-zeratsky')
setfn('87','Conway, Melvin E. “How Do Committees Invent?” Datamation, April 1968, pp. 28-31. The sentence, with its parenthetical, is quoted as Conway wrote it. https://www.melconway.com/Home/Committees_Paper.html')
setfn('96','Anthropic. “Lessons from Anthropic on building effective human-agent teams.” 24 June 2026. https://claude.com/resources/articles/building-effective-human-agent-teams (The written-context rule, and autonomy that grows as reliability is demonstrated.)')
setfn('111','McChrystal, Stanley, with Tantum Collins, David Silverman, and Chris Fussell. Team of Teams: New Rules of Engagement for a Complex World. Portfolio, 2015. (Empowered execution requires shared consciousness first; the book states the dependency in those terms.)')
setfn('126','Cockburn, Alistair. Crystal Clear: A Human-Powered Methodology for Small Teams. Addison-Wesley, 2004. (Osmotic communication: information flows into the background hearing of members of the team, so that they pick up relevant information as though by osmosis.)')
setfn('136','The cake threshold is attributed to Lucas Bernardi of Booking.com’s experimentation and machine-learning school: size an experiment against the smallest effect you would still celebrate, alongside its run cost and break-even. Talks and personal communication; no published source.')
setfn('139','Broza, Gil. The Agile Mind-Set: Making Agile Processes Work. 3P Vantage Media, 2015. https://3pvantage.com/the-agile-mindset-book/ (The mindset’s commitments as paraphrased here: people first, adaptation, early and frequent value delivery, close customer collaboration; and “doing agile” without “being agile.”)')
setfn('140','McKinsey &amp; Company. “The Secrets of Successful Organizational Redesigns: McKinsey Global Survey Results.” 2014. https://www.mckinsey.com/capabilities/people-and-organizational-performance/our-insights/the-secrets-of-successful-organizational-redesigns-mckinsey-global-survey-results (1 percent success where leaders were slightly or not at all aligned on objectives versus 49 percent where fully aligned.) The 23 percent and 44 percent figures are McKinsey’s own summary of the same survey in “Getting Organizational Redesign Right,” McKinsey Quarterly, June 2015: fewer than a quarter of redesigns met their objectives and improved performance, and 44 percent ran out of steam after getting under way.')
setfn('141','Kotter, John P. Leading Change. Harvard Business School Press, 1996; and “Leading Change: Why Transformation Efforts Fail.” Harvard Business Review 73, no. 2, March-April 1995. https://hbr.org/1995/05/leading-change-why-transformation-efforts-fail-2')
setfn('143','Betriebsverfassungsgesetz (BetrVG) §§111-113. https://www.gesetze-im-internet.de/betrvg/__111.html (Betriebsänderung, Interessenausgleich, Sozialplan, and compensation claims under §113); Kündigungsschutzgesetz (KSchG) §17, https://www.gesetze-im-internet.de/kschg/__17.html (mass-redundancy notification to the Federal Employment Agency). A practitioner’s reading, not legal advice.')
setfn('151','Internal IBM training presentation, 1979. The slide reads, in full: “A COMPUTER CAN NEVER BE HELD ACCOUNTABLE / THEREFORE A COMPUTER MUST NEVER MAKE A MANAGEMENT DECISION.” Provenance, flagged per this book’s practice: the page was photographed and first shared in February 2017 by the Twitter user @bumblebike, who dated it to 1979 internal IBM training; the physical original was destroyed in a 2019 flood, and the IBM Corporate Archives, on inquiry, could not locate the presentation (branch offices commonly produced training material that was never archived). The chain is documented in: Simon Willison, “A Computer Can Never Be Held Accountable,” 3 February 2025. https://simonwillison.net/2025/Feb/3/a-computer-can-never-be-held-accountable/ No archival original exists; the wording is the photograph’s.')
# html-escape bare ampersands not already entities
for f in d['foot']:
    f['html']=re.sub(r'&(?!amp;|lt;|gt;|#)', '&amp;', f['html'])

# ---- remove Appendix C placeholder, replace Appendix D placeholder ----
blocks=d['blocks']; out=[]; i=0
while i<len(blocks):
    b=blocks[i]
    if b['type']=='h1' and 'Appendix C' in b['html']:
        i+=1
        while i<len(blocks) and blocks[i]['type']!='h1': i+=1
        continue
    if b['type']=='h1' and 'Appendix D' in b['html']:
        out.append(b); i+=1
        while i<len(blocks) and blocks[i]['type']!='h1': i+=1
        import importlib.util,sys
        spec=importlib.util.spec_from_file_location('ad',_os.path.join(_BK,'appendix_d.py')); ad=importlib.util.module_from_spec(spec); spec.loader.exec_module(ad)
        for p in ad.INTRO: out.append(dict(type='p',html=p,pno=150))
        for title,entries in ad.SECTIONS:
            out.append(dict(type='h2',html=title,pno=150))
            for cite,note in entries:
                out.append(dict(type='p',html=f'<b>{cite}</b> {note}',pno=150))
        continue
    out.append(b); i+=1
d['blocks']=out
json.dump(d,open(_os.path.join(_BK,'book2.json'),'w'))
flags=sum(1 for f in d['foot'] if re.search(r'\[(verify|Verify|Confirm|Fetch|Secondary|Company|Self-|Roundup|Same|Podcast|Quote|Analyst|RICE|No |Practitioner|Adam)',f['html']))
print('remaining bracket flags in notes:',flags, [f['num'] for f in d['foot'] if '[' in f['html']])
print(len(out),'blocks')

# ---- Adam's corrections, 2026-12-23 ----
d=json.load(open(_os.path.join(_BK,'book2.json')))
for b in d['blocks']:
    if 'html' not in b: continue
    b['html']=b['html'].replace(
        'Midjourney reached around two hundred million dollars in revenue with eleven employees; Cursor',
        'Midjourney went from about fifty million dollars in revenue with eleven employees to around two hundred million with roughly forty; Cursor')
    b['html']=b['html'].replace(
        'Midjourney reached roughly two hundred million dollars in revenue with eleven employees, and took no venture capital on the way.',
        'Midjourney went from about fifty million dollars in revenue with eleven employees to roughly two hundred million with around forty, and took no venture capital on the way. Hold the second number next to the first: the revenue quadrupled while the team nearly quadrupled too, and a company that grows from eleven people to forty in a year absorbs about as much organizational change stress as a company can take. The multiple did not come from staying small. It came from staying structured while growing.')
F={f['num']:f for f in d['foot']}
F['47']['html']='Cursor (Anysphere): $100 million in annualized revenue in January 2025, fourteen months after launch. Revenue-per-employee arithmetic: Dealroom, April 2025. https://x.com/dealroomco/status/1914264599505018989'
F['46']['html']='Midjourney: about $50 million in revenue in 2022 with roughly eleven people, and about $200 million in 2023 with roughly forty (The Information, Bloomberg), bootstrapped and never having raised outside capital; later estimates put revenue near $500 million in 2025 with headcount estimates ranging from about forty to about 160 depending on how contractors are counted (Sacra; LinkedIn-based counts). Company-reported and analyst figures.'
json.dump(d,open(_os.path.join(_BK,'book2.json'),'w'))
print('midjourney fixed:', sum('with roughly forty' in b.get('html','') or 'with around forty, and took' in b.get('html','') for b in d['blocks']))

# ---- re-letter Appendix D -> C (2026-12-23) ----
d=json.load(open(_os.path.join(_BK,'book2.json')))
for b in d['blocks']:
    if 'html' not in b: continue
    if b['type']=='h1' and 'Appendix D' in b['html']: b['html']=b['html'].replace('Appendix D','Appendix C')
    if b.get('pno')==4 and 'Appendices A and B, with placeholders' in b['html']:
        b['html']='<i>The summary ends here. Everything that follows is the book in reading order: the introduction, fifteen chapters with three interludes between the parts, the epilogue, and Appendices A to C. Notes are listed at the end of each chapter.</i>'
json.dump(d,open(_os.path.join(_BK,'book2.json'),'w'))
print('relettered:', sum('Appendix C' in b.get('html','') for b in d['blocks'] if b['type']=='h1'))

# ---- 2026-12-23: port the edits Adam made on the live site (version 1798021995-17b2), then the three corrections ----
d=json.load(open(_os.path.join(_BK,'book2.json')))
def tidy(h):
    h=re.sub(r'<(i|b)> ',r' <\1>',h); h=re.sub(r' </(i|b)>',r'</\1> ',h)
    h=re.sub(r'<(i|b)></\1>','',h); h=re.sub(r'\s+',' ',h).strip()
    return h
strip=lambda h:re.sub(r'\s+',' ',re.sub('<[^>]+>','',h)).strip()
def unrender(p):  # rendered <p>…</p> → block html
    inner=re.sub(r'^<p(?: class="[^"]*")?>|</p>$','',p.strip())
    return re.sub(r'<a class="fnref" href="#book-fn-(\d+)" id="book-ref-\1" aria-label="Note \1">\1</a>',r'<sup data-fn="\1">\1</sup>',inner)
pairs=json.load(open(_os.path.join(_BK,'live_pairs.json')))
ported=0
for pr in pairs:
    if pr['tag']=='insert':
        # the note under the Introduction title
        for i,b in enumerate(d['blocks']):
            if b['type']=='h1' and 'Introduction' in b['html']:
                d['blocks'].insert(i+1,{'type':'note','html':unrender(pr['new'][0])}); ported+=1; break
        continue
    for o,n in zip(pr['old'],pr['new']):
        key=strip(o).replace('<','&lt;')
        hit=[b for b in d['blocks'] if b.get('type')=='p' and strip(tidy(re.sub(r'<sup data-fn="(\d+)">\d+</sup>',r'\1',b['html'])))==strip(o)]
        if len(hit)!=1: raise SystemExit('port: %d matches for: %s'%(len(hit),strip(o)[:80]))
        hit[0]['html']=unrender(n); ported+=1
print('ported live edits:',ported,'of',sum(len(p['new']) for p in pairs))

# correction 6: the Chapter 14 matrix table had its row labels shifted up one row
for b in d['blocks']:
    if b['type']=='table' and len(b['rows'])==6 and strip(b['rows'][0][0])=='Centralize':
        # the PDF put each row label a line above its body, so labels landed one row early and "The 10x comes / from" split in two
        labels=['','Centralize','Platform','Leave to teams','The 10x comes from','The rung’s killer']
        b['rows']=[[labels[i]]+r[1:] for i,r in enumerate(b['rows'])]
        print('ch14 matrix table relabelled')

# correction 7: words broken across a line inside table cells
REP=[("decision-budg et","decision-budget"),("Single-ass umption","Single-assumption"),("Whole-org anizationonboarding","Whole-organization onboarding"),
("rubber-stamp ing","rubber-stamping"),("survived-argu ments","survived-arguments"),("Conform-a nd-coin","Conform-and-coin"),("underperform ing","underperforming"),
("technology-er a","technology-era"),("applicant-trac king","applicant-tracking"),("apprentice-ve rifier","apprentice-verifier"),("manager-emp loyee","manager-employee"),
("Transition s happening","Transitions happening"),("Calendar-g ated","Calendar-gated"),("contradiction s between","contradictions between"),
("consequences : bounds","consequences: bounds"),("consequences , waypoints","consequences, waypoints"),("consequences , they","consequences, they"),
("reconciliation . Give","reconciliation. Give"),("consequences ; financials","consequences; financials"),("improvement : process","improvement: process"),
("conversations , scale","conversations, scale"),("Derive-you r-own","Derive-your-own"),("executive-or-r efusal","executive-or-refusal"),("regulation-as- design","regulation-as-design"),
("Workshop s end","Workshops end"),("decide-or-par k","decide-or-park"),("hundred-perc ent","hundred-percent"),("Retro-deri ved","Retro-derived"),("effort-by-rew ard","effort-by-reward"),
("cheap-and-pr omising","cheap-and-promising"),("Kill-and-d elete","Kill-and-delete"),("prove-AI-can’ t","prove-AI-can’t"),("customer-faci ng","customer-facing"),
("Automatin g the","Automating the"),("capability-evi dence","capability-evidence"),("time-to-trusted-v erifier","time-to-trusted-verifier")]
found={a:0 for a,_ in REP}
for b in d['blocks']:
    if b['type']!='table': continue
    for r in b['rows']:
        for j,c in enumerate(r):
            for a,z in REP:
                if a in c: found[a]+=c.count(a); r[j]=c=c.replace(a,z)
missing=[a for a,n in found.items() if n==0]
print('table words repaired:',sum(found.values()),'not found:',missing)

# correction 8: American spelling in the author's prose ("rigour", Introduction); Appendix C is fixed in appendix_d.py
for b in d['blocks']:
    if b.get('type')=='p' and 'feeling of rigour' in b['html']: b['html']=b['html'].replace('feeling of rigour','feeling of rigor'); print('rigour -> rigor')
json.dump(d,open(_os.path.join(_BK,'book2.json'),'w'))

# ---- 2026-12-23: Chapter 7 tone pass (Adam: "make sure chapter 7 doesn't come off as disparaging") ----
d=json.load(open(_os.path.join(_BK,'book2.json')))
CH7=[
 ("1. The fake job and the real one","1. The job underneath the job"),
 ("the roles of the scarcity era were, to a degree we rarely admitted, administrators of rationing. The backlog-grooming product manager, the ticket-routing engineering manager, the report-writing analyst, the mockup-producing designer: each of those jobs contains a craft, and each spent most of its hours operating the queue machinery that Chapter 1 described.",
  "the roles of the scarcity era were shaped, more than we usually admitted, by the rationing they had to administer. The product manager grooming the backlog, the engineering manager routing tickets, the analyst writing reports, the designer producing mockups: each of those jobs contains a real craft, and each was asked to spend most of its hours operating the queue machinery that Chapter 1 described."),
 ("But the seat that was mostly routine layer will not survive</b> <b>on craft it rarely practiced.</b>",
  "But a seat that was mostly routine layer will not survive on craft alone, because the hours to practice that craft were never granted.</b>"),
 ("The engineering manager whose week was ticket routing and status synthesis is looking at an empty week; the one whose week was growing people and holding the technical line is looking at a bigger one.",
  "The engineering manager whose week was filled with ticket routing and status synthesis is watching that week empty out; the one whose week went to growing people and holding the technical line is watching it grow."),
 ("<b> managing people is a dying profession, outside of growing them</b> <b>and enabling them.</b>",
  "<b> managing people, in the supervisory sense, is a dying profession; growing them and enabling them is not.</b>"),
 ("the one irreplaceable duty the title always implied and too rarely meant:",
  "the one irreplaceable duty the title always implied and too rarely left time for:"),
 ("The designer who produced mockups is outproduced by any PM with a prompt; the designer who owns evidence",
  "Mockup production is now something any PM with a prompt can do; the designer who owns evidence"),
 ("the Head of Data read it and made a counter-argument: three-quarters of this is analyst work, and if you staff it as design, you get design opinions with analyst confidence. The critique held,",
  "the Head of Data read it and raised a fair counter-argument: three-quarters of this is analyst work, and if you staff it as design, you risk design judgment being presented with an analytical certainty it has not earned. The critique held,"),
 ("The naming fights sound like vanity and are not, and we ended them with evidence rather than seniority.",
  "The naming debates sound like vanity and are not, and we settled them with evidence."),
 ("gives every value stream a single throat to choke, single-threaded accountability in the old Amazon phrase,",
  "gives every value stream one named owner, single-threaded accountability in the old Amazon phrase,"),
 ("and the resistance is not laziness. It is fear with good manners: the judgment feels like",
  "and the reluctance is understandable: the judgment feels like"),
]
on=False; done=0
for b in d['blocks']:
    if b['type']=='h1': on='Chapter 7' in b['html']; continue
    if not on or 'html' not in b: continue
    for a,z in CH7:
        if a in b['html']: b['html']=b['html'].replace(a,z); done+=1
if done!=len(CH7): raise SystemExit('ch7 tone: applied %d of %d'%(done,len(CH7)))
json.dump(d,open(_os.path.join(_BK,'book2.json'),'w'))
print('ch7 tone edits:',done)

# ---- 2026-12-23: new opening for the Introduction (Adam's draft, edited; placed before the dot-voting scene)
d=json.load(open(_os.path.join(_BK,'book2.json')))
OPEN=[
 "I’m calling this era post-agile, but I want to come clean about the prefix before I lean on it. I’m a cynic, by which I mean a frustrated idealist, and the prefix is the frustration talking. It is only post the thing that “agile” has become. The idealist gets the next sentence: what this book describes is, I believe, truer to the tenets of the Agile Manifesto than most of what we have practiced in the twenty-five years since seventeen people signed it at a ski lodge in Utah.<sup data-fn=\"1\">1</sup>",
 "In the past two years, living up to those tenets has stopped being the privilege of a lucky few organizations and become practical, and practicable, for the vast majority of them. Whether you benefit or get left behind hinges, critically, on two abilities. The first is the ability to <a href=\"https://hbr.org/2016/11/why-the-problem-with-learning-is-unlearning\" target=\"_blank\" rel=\"noopener\">unlearn</a>.<sup data-fn=\"2\">2</sup> The second is the ability to take the past for what it was, examine it against first principles, and make plans anew against what is and what will probably be.",
 "Alvin Toffler saw the first of those coming in 1970. In <i>Future Shock</i> he argued that teaching people how to learn, unlearn and relearn would add a new dimension to education, and he quoted the psychologist Herbert Gerjuoy’s warning that tomorrow’s illiterate would be the person who had not learned how to learn.<sup data-fn=\"3\">3</sup> A decade later Bo Hedberg, writing on how organizations learn, supplied the uncomfortable half of the point: new ways of working need room, the room is made by discarding old ones, and the old ones live on in an organization’s procedures long after the people who wrote them have moved on.<sup data-fn=\"4\">4</sup> Individuals unlearn in months. Organizations, left to themselves, take years.",
 "None of this means abandoning agile or its premises. The opposite, in fact. What we need to abandon is what “Agile”, capital A, certified and scaled, has become, and then adapt what is left to our new normal.",
 "How it got there is no mystery. Agile arrived just as plan-and-control project management was running out of road, and it did not die. It changed its clothes. The Gantt chart became a burndown, the status meeting became a stand-up, the deadline became a sprint commitment, and the certificate on the wall got a new logo. Underneath, the instincts never moved: fix the scope, police the dates, manage the room upward. Something built on trusting the people who do the work was <b>perverted</b> into a system for supervising them. Engineers did not turn on agile. They turned on the thing wearing its name. These are smart people. We pay them a great deal of money to be smart. Somewhere along the way we started treating them as adversaries to be managed instead of allies to be trusted.",
 "Undoing that is the hard part this introduction is named for. The tools can be bought in an afternoon. The unlearning cannot, and the best way I know to show what it asks of us is to start in a room full of capable people who had not yet begun.",
]
B=d['blocks']; h=[i for i,b in enumerate(B) if b['type']=='h1' and 'Introduction: The Hard Part' in b['html']][0]
p=next(i for i in range(h+1,h+10) if B[i]['type']=='p')
assert 'spring morning' in B[p]['html'], B[p]['html'][:80]
NEWNOTES=[
 "“History: The Agile Manifesto.” The seventeen signatories met at Snowbird, Utah, 11 to 13 February 2001. https://agilemanifesto.org/history.html",
 "Bonchek, Mark. “Why the Problem with Learning Is Unlearning.” <i>Harvard Business Review</i>, November 2016. https://hbr.org/2016/11/why-the-problem-with-learning-is-unlearning",
 "Toffler, Alvin. <i>Future Shock</i>. Random House, 1970, ch. 18, “Education in the Future Tense.” The learn, unlearn and relearn passage and the Herbert Gerjuoy quotation sit in adjacent paragraphs; the one-sentence version that circulates under Toffler’s name alone splices the two. See https://kottke.org/23/12/learning-unlearning-and-relearning",
 "Hedberg, Bo. “How Organizations Learn and Unlearn.” In Paul C. Nystrom and William H. Starbuck (eds.), <i>Handbook of Organizational Design</i>, vol. 1. Oxford University Press, 1981, pp. 3-27. Record: https://bibbase.org/network/publication/hedberg-nystrom-starbuck-howorganizationslearnandunlearn-1981",
]
if not any('come clean about the prefix' in b['html'] for b in B[h:p]):
    SH=len(NEWNOTES)  # the new notes go first, so every existing note moves up by SH
    for b in B:
        if 'html' in b: b['html']=re.sub(r'<sup data-fn="(\d+)">\d+</sup>',lambda m:'<sup data-fn="%d">%d</sup>'%(int(m.group(1))+SH,int(m.group(1))+SH),b['html'])
        if b.get('type')=='table': b['rows']=[[re.sub(r'<sup data-fn="(\d+)">\d+</sup>',lambda m:'<sup data-fn="%d">%d</sup>'%(int(m.group(1))+SH,int(m.group(1))+SH),c) for c in r] for r in b['rows']]
    for f in d['foot']: f['num']=str(int(f['num'])+SH)
    pno=B[p].get('pno')
    d['foot'][0:0]=[{'num':str(i+1),'html':t,'pno':pno} for i,t in enumerate(NEWNOTES)]
    B[p:p]=[{'type':'p','html':t,'pno':pno} for t in OPEN]
json.dump(d,open(_os.path.join(_BK,'book2.json'),'w'))
print('intro opening: inserted at',p)
