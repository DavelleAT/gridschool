// Review 2, lessons and copy (Lane B): one check per finding, named by its number in the review (B1, D5...).
//   node tests/review2-lessons.mjs            (every check)
//   node tests/review2-lessons.mjs D7 D14     (just those)
// APP_ROOT=/path/to/checkout runs the same checks against another copy of the app (to see one fail before a fix).
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import path from 'node:path';
import {root} from '../tools/engine.mjs';

const app='file://'+path.join(process.env.APP_ROOT||root,'index.html');
const only=process.argv.slice(2);
let passed=0,failed=0;
const ok=(name,cond,detail='')=>{console.log((cond?'  ok   ':'  FAIL ')+name+(cond||!detail?'':' — '+detail));cond?passed++:failed++;return cond};
const checks=new Map();

// A fresh app, past the welcome screen, with every lesson's progress empty.
async function fresh(browser,{w=402,h=760,theme='light'}={}){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:w<700,hasTouch:w<700,reducedMotion:'reduce',colorScheme:theme});
  const p=await ctx.newPage();p.setDefaultTimeout(5000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await p.goto(app);await p.evaluate(()=>localStorage.clear());await p.goto(app);
  await p.locator('[data-a="onboard-go"]').click();await p.locator('[data-a="welcome-skip"]').click();
  return {ctx,p,errors};
}

// ---- checks ----
// D31: Simple Coloring builds on Strong links only (Two-String Kite isn't needed for it).
checks.set('D31',async({p})=>{
  const r=await p.evaluate(()=>T[S.COLORING].builds.map(k=>T[k].name));
  ok('D31: Simple Coloring builds on Strong links only',r.join()==='Strong links',r.join());
});
// D29: Keep sharp doesn't count the skills (it counted only those with Spot practice).
checks.set('D29',async({p})=>{
  const r=await p.evaluate(()=>{for(const t of ORDER.slice(0,12))Object.assign(progress.lessons[t],{learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'done'});save();action('home');render();
    return document.querySelector('#app .today-task[data-a="keep"] small')?.textContent});
  // vision 2: Keep sharp is a row in Today's three now, with a shorter line (was a card on the skill map)
  ok('D29: Keep sharp says "Mixed boards from finished skills", no count',r==='Mixed boards from finished skills',r);
});
// D32 and D19: the Mastered card says how many Use it puzzles were solved, and names the skill as the map does.
checks.set('D32',async({p})=>{
  const r=await p.evaluate(()=>{const out={};
    for(const t of [S.SCAN,S.CORNER]){if(pool(t,'apply').length)markApplied(t,pool(t,'apply')[0]);Object.assign(progress.lessons[t],{learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'done'});save();
      action('lesson:'+t);render();const c=document.querySelector('#app .mastered-card');out[t]={head:c.querySelector('h2').textContent,facts:c.querySelector('.mastered-facts')?.textContent??''}}
    return out});
  // vision 2: the facts are tiles (number over its words: "1" "puzzle solved"), and the heading has no full stop
  ok('D32: Mastered card says "1 puzzle solved"',/(^|\D)1puzzle solved$/.test(r[0].facts)&&!/of \d/.test(r[0].facts),r[0].facts);
  ok('D19: Mastered heading uses the skill map name: "You’ve mastered Corner marks"',r[18].head==='You’ve mastered Corner marks'&&r[0].head==='You’ve mastered Scanning',JSON.stringify(r));
});
// D18: on a solved Use it puzzle, the button to the next one says Next puzzle (beside Next skill).
checks.set('D18',async({p})=>{
  const r=await p.evaluate(()=>{const t=S.POINTING;Object.assign(progress.lessons[t],{learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'drill'});save();action('lesson:'+t);action('stage:apply');
    for(let k=0;k<200&&!solve.done;k++)action('solve-hint');render();
    return [...document.querySelectorAll('#app .use-solved .actions .button')].map(b=>b.textContent)});
  ok('D18: solved Use it shows Next skill and Next puzzle',r.join('|')==='Next skill|Next puzzle',r.join('|'));
});

// D13: a wrong answer's title fits it (Not quite first, Close only for a partial pick, never on yes-or-no), and
// the reply never starts with "Look again:" or "Count again:".
checks.set('D13',async({p})=>{
  const r=await p.evaluate(()=>{const bad=[],titles=new Set();let n=0;
    for(const t of ORDER)for(let idx=0;idx<pool(t,'drill').length-1;idx++){if(!drillPlanBase(t).includes('explain'))break;
      const task=buildDrillTask(t,'explain','drill',idx,'drill');
      task.opts.all.forEach((o,k)=>{if(o.right)return;const c={...task,choice:k,tries:0,fb:null};checkTask(c);n++;titles.add(c.fb.title);if(/^(Look|Count) again/.test(c.fb.text))bad.push(T[t].name+': '+c.fb.text)})}
    const yn=buildDrillTask(S.ELIM,'spot+','drill',0,'drill');yn.yes=0;checkTask(yn);
    const fish=buildDrillTask(S.XWING,'find','drill',0,'drill');fish.x.move.key.slice(0,2).forEach(i=>fish.sel.add(i));checkTask(fish);
    const firstPartial=fish.fb.title;fish.tries=1;checkTask(fish);
    const off=buildDrillTask(S.XWING,'find','drill',0,'drill');off.sel.add(cells.find(i=>!off.x.b[i]&&!off.x.move.key.includes(i)));checkTask(off);
    off.tries=1;off.state='open';checkTask(off);
    return {n,bad:bad.slice(0,4),titles:[...titles],yesNo:yn.fb.title,firstPartial,laterPartial:fish.fb.title,miss:off.fb.title}});
  ok('D13: no wrong-answer reply starts with "Look again:" or "Count again:" ('+r.n+' wrong why-answers)',r.n>100&&!r.bad.length,r.bad.join(' / '));
  ok('D13: a first wrong why-answer and a wrong yes-or-no answer are "Not quite."',r.titles.join()==='Not quite.'&&r.yesNo==='Not quite.',JSON.stringify(r));
  ok('D13: a first partial pick is "Not quite."; a later partial pick is "Close, but not yet."',
    r.firstPartial==='Not quite.'&&r.laterPartial==='Close, but not yet.'&&r.miss==='Let’s look again.',JSON.stringify(r));
});
// D28: a wrong "What's next?" pick from Singles, when an Intermediate pattern works, names what to try next.
checks.set('D28',async({p})=>{
  const r=await p.evaluate(()=>{const t=S.TOGETHER;
    for(let idx=0;idx<pool(t,'drill').length;idx++){const task=buildDrillTask(t,'order','drill',idx,'drill');const live=logicOrder.filter(k=>movesFor(task.x.b,task.x.m,k).length);
      if(!live.every(k=>orderSection(k)===1))continue;task.pick=S.NAKED_SINGLE;checkTask(task);return task.fb.text}
    return null});
  ok('D28: Singles pick says "Singles first: none here. Next try pointing, box/line, then pairs."',r==='Singles first: none here. Next try pointing, box/line, then pairs.',r);
});
// B1: when an earlier move erased one of its digits, a naked single's reason says so (the coach in Play and Use it
// read the board with those notes gone), in the notes wording and in the digits wording.
checks.set('B1',async({p})=>{
  const r=await p.evaluate(()=>{const P=pool(S.HIDDEN_SINGLE,'drill')[0],b=readBoard(P.b),c=candidates(b);
    const i=cells.find(j=>!b[j]&&size(c[j])===2),[n,o]=values(c[i]),m=c.slice();m[i]&=~bit(o);
    const mv=movesFor(b,m,S.NAKED_SINGLE).find(v=>v.put[0]===i),f=facts(mv,b,m);
    const q=pool(S.NAKED_SINGLE,'drill')[0],qb=readBoard(q.b),qm=decodeNotes(qb,q.d),clean=facts(movesFor(qb,qm,S.NAKED_SINGLE)[0],qb,qm);
    return {why:f.why,digits:marksWhy(mv,f),o,n,cleanWhy:clean.why}});
  ok('B1: the reason names the digit an earlier move ruled out',r.why.includes('An earlier move ruled out the '+r.o+'.')&&!r.why.includes('already use every digit except'),r.why);
  ok('B1: the digits wording (marks style or notes off) says it too',r.digits.includes('An earlier move ruled out the '+r.o+'.')&&r.digits.endsWith('Only one digit fits: '+r.n+'.'),r.digits);
  ok('B1: with nothing erased earlier, the reason stays as it was',/already use every digit except/.test(r.cleanWhy),r.cleanWhy);
});
// D12: "area" is said from Scanning's first step on, and Scanning's off-area reply names the row, column or box.
checks.set('D12',async({p})=>{
  const r=await p.evaluate(()=>{const x=position(S.SCAN,pool(S.SCAN,'drill').at(-1),'drill'),first=tutFrames(S.SCAN,x)[0].cap;
    const task=buildDrillTask(S.SCAN,'find','drill',0,'drill'),out=cells.find(i=>!task.x.b[i]&&!units[task.x.unit].includes(i));
    return {first,reply:whyNotCell(task.x,out).text,kind:unitKind(task.x.unit)}});
  ok('D12: Scanning’s first Watch step says what an area is',/^Every area \(a row, column or box\) holds 1 to 9/.test(r.first),r.first);
  ok('D12: Scanning’s off-area reply says "Stay inside the outlined '+r.kind+'."',r.reply.endsWith('Stay inside the outlined '+r.kind+'.'),r.reply);
});
// B11: Skyscraper (and the Kite) say at least one roof square (free end) holds the digit: both can.
checks.set('B11',async({p})=>{
  const r=await p.evaluate(()=>{const caps=t=>tutFrames(t,position(t,pool(t,'drill').at(-1),'drill')).map(f=>f.cap).join(' | ');
    const ex=t=>{const o=[];for(let i=0;i<pool(t,'drill').length-1;i++)buildDrillTask(t,'explain','drill',i,'drill').opts.all.forEach(a=>o.push(a.text+' '+(a.why||'')));return o.join(' | ')};
    return {sky:caps(S.SKYSCRAPER),kite:caps(S.KITE),skyEx:ex(S.SKYSCRAPER),kiteEx:ex(S.KITE)}});
  ok('B11: Skyscraper Watch says "So at least one roof square is n. Both can be."',/So at least one roof square is \d\. Both can be\./.test(r.sky)&&!/one roof square is always/.test(r.sky),r.sky.slice(0,200));
  ok('B11: Two-String Kite Watch says at least one free end',/at least one free end is \d\. Both can be\./.test(r.kite)&&!/one free end is always/.test(r.kite));
  ok('B11: their why answers say at least one too',!/(^|\| |: )(One roof square must|One free end must|one roof square is \d|one free end is \d)/.test(r.skyEx+' | '+r.kiteEx)&&/At least one roof square must be/.test(r.skyEx),r.skyEx.slice(0,300));
});
// D5, D26, D27: the hint ladders. The first hint starts from the digit and area a question already names; a wrong
// pick's advice does too; every Erase question has a hint; a naked single's Place hint points at its notes.
checks.set('D5',async({p})=>{
  const r=await p.evaluate(()=>{const all=[];
    const look=task=>{const rs=hintRungs(task),k=rs.indexOf('look');if(k<0)return null;task.hint=k+1;const s=hintText(task);task.hint=0;return s};
    for(const t of ORDER){const cache={};
      lessonSteps(t).forEach((st,k)=>{if(st.type!=='task')return;const x=cache[st.example]??=position(t,pool(t,'ex')[st.example],'ex');all.push({t,where:'warm'+k,task:newTask(st.kind,x,'learn',{example:st.example})})});
      for(const kind of new Set(drillPlanBase(t))){const pk=kind==='spot-'?'none':'drill';if(pool(t,pk).length)all.push({t,where:kind,task:buildDrillTask(t,kind,pk,0,'drill')})}}
    const bad=[],named=[],cutNone=[],place=[];
    for(const {t,where,task} of all){const x=task.x,s=look(task),d=task.mode==='learn'&&task.kind==='find'&&task.example<=1&&SPOT_ONE_DIGIT.has(t)?x.facts.digit:0;
      if((t===S.SCAN||t===S.CORNER)&&['find','spot'].includes(task.kind)&&s!==null){named.push(s);if(!s?.startsWith('Find the '+x.digit+'s in the '))bad.push(T[t].name+' '+where+': '+s)}
      if(d&&s){named.push(s);if(/Pick (a|one) digit|Pick a digit/.test(s)||!s.includes(String(d)))bad.push(T[t].name+' '+where+': '+s)}
      if(task.mode==='learn'&&task.example===0&&task.kind==='find'&&s&&/^(Go box by box|Pick a box|Look for (columns|rows))/.test(s))bad.push(T[t].name+' '+where+' names its area: '+s);
      if(task.kind==='cut'&&!hintRungs(task).length)cutNone.push(T[t].name+' '+where);
      if(t===S.NAKED_SINGLE&&task.kind==='place'&&task.mode==='learn')place.push(hintRungs(task).join()+': '+s)}
    const fish=all.find(a=>a.t===S.XWING&&a.where==='warm3').task,stray=cells.find(i=>!fish.x.b[i]&&!fish.x.move.key.includes(i)&&!idleShapes(fish.x).some(k=>k.includes(i)));
    fish.sel.add(stray);checkTask(fish);
    return {bad,named:named.length,cutNone,place,reply:fish.fb.text,d:fish.x.facts.digit}});
  ok('D5: the first hint starts from the digit and area the question names ('+r.named+' hints)',r.named>=20&&!r.bad.length,r.bad.slice(0,4).join(' / '));
  ok('D5: a wrong pick on "Find the X-Wing on the '+r.d+'s" looks for the '+r.d+'s, not "a digit"',r.reply.includes('where the '+r.d+' has only two notes')&&!/a digit/.test(r.reply),r.reply);
  ok('D26: every Erase question in the warm-ups and Practice has at least one hint',!r.cutNone.length,r.cutNone.join(', '));
  ok('D27: a naked single’s warm-up Place hint points at the square’s notes',r.place.length===2&&r.place.every(s=>s==='look: Look at the outlined square’s notes. Only one is left.'),r.place.join(' / '));
});
// D8: a why question doesn't draw its own answer: Scanning and Corner marks show the blockers, and Strong links
// circles the notes, only with the hint (and in the answer).
checks.set('D8',async({p})=>{
  const r=await p.evaluate(()=>{const out={};
    for(const t of [S.SCAN,S.CORNER,S.STRONG]){const task=buildDrillTask(t,'explain','drill',0,'drill'),drawn=v=>t===S.STRONG?v.hiNotes?.size||0:v.key.size+v.ruled.size+v.links.length;
      const a=drawn(boardView(task));task.hint=1;const b=drawn(boardView(task));task.hint=0;revealTask(task);const c=drawn(boardView(task));out[T[t].name]=[a,b,c]}
    return out});
  ok('D8: Scanning, Corner marks and Strong links why questions start without the reason drawn, and show it with the hint and the answer',
    Object.values(r).every(([a,b,c])=>a===0&&b>0&&c>0),JSON.stringify(r));
});
// D21: one name for each thing: the button "Try another" opens an "Another question" (the button stays whole at 320,
// even on the last question beside See results), and an empty Check on a Find question says the same in Practice
// as in Spot practice.
checks.set('D21',async({p})=>{
  const out=[];
  for(const [w,h] of [[320,568],[402,760]]){await p.setViewportSize({width:w,height:h});
    out.push(await p.evaluate(()=>{const t=S.XWING;Object.assign(progress.lessons[t],{learned:true,warm:true,drilled:true,passed:true});save();action('lesson:'+t);action('stage:drill');
      session.i=session.plan.length-1;session.task=buildDrillTask(t,'find','drill',0,'drill');render();action('check');const empty=session.task.issue;
      action('reveal');render();const bs=[...document.querySelectorAll('#app .qbar .button')],b=document.querySelector('#app .qbar [data-a="retry"]');
      const fit=bs.length>0&&bs.every(x=>x.scrollWidth<=x.clientWidth+1&&x.getBoundingClientRect().right<=innerWidth);
      const word=b?.textContent;action('retry');render();const label=document.querySelector('#app .eyebrow').textContent;
      action('stage:spot');render();action('check');return {empty,word,fit,label,spot:spotRun.task.issue,bar:bs.map(x=>x.textContent).join('|')}}));}
  ok('D21: "Try another" opens an "Another question", and the bar fits at 320 and 402 on the last question',out.every(o=>o.word==='Try another'&&o.fit&&/Another question/.test(o.label)&&!/Similar/.test(o.label)),JSON.stringify(out));
  ok('D21: an empty Check says the same in Practice and Spot practice ("Tap its four squares first.")',out.every(o=>o.empty==='Tap its four squares first.'&&o.spot===o.empty),JSON.stringify(out));
});
// D7: Elimination comes right after Full notes in Basics, before the singles that lean on it. Lesson ids don't
// change, so saved progress keeps every lesson's state; Elimination's Use it doesn't name the untaught singles.
checks.set('D7',async({p})=>{
  const r=await p.evaluate(()=>({basics:GROUPS[0][2].map(k=>T[k].id),ids:T.map(l=>l.id),next:T[nextLesson(S.NOTES)].id}));
  ok('D7: Basics runs Scanning, Corner marks, Center marks, Full notes, Elimination, Naked singles, Hidden singles',r.basics.join()==='scan,corner,center,notes,elim,nakedsingle,hiddensingle',r.basics.join());
  ok('D7: Next skill after Full notes is Elimination',r.next==='elim',r.next);
  ok('D7: lesson ids keep their places',r.ids.slice(0,5).join()==='scan,notes,nakedsingle,hiddensingle,elim'&&r.ids.length===22,r.ids.join());
  // saved progress from before the move: the singles mastered, Elimination half done
  await p.evaluate(()=>{for(const k of [S.SCAN,S.CORNER,S.CENTER,S.NOTES,S.NAKED_SINGLE,S.HIDDEN_SINGLE])Object.assign(progress.lessons[k],{learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'done'});
    Object.assign(progress.lessons[S.ELIM],{learned:true,warm:true,stage:'drill'});save()});
  const before=await p.evaluate(()=>JSON.stringify(T.map((l,k)=>[l.id,progress.lessons[k].mastered,progress.lessons[k].stage])));
  await p.reload();await p.waitForFunction(()=>typeof progress!=='undefined'&&typeof T!=='undefined');
  const after=await p.evaluate(()=>({st:JSON.stringify(T.map((l,k)=>[l.id,progress.lessons[k].mastered,progress.lessons[k].stage])),cont:T[resumeInfo().t].id}));
  ok('D7: saved progress keeps every lesson’s state after reload, and Continue goes to Elimination',after.st===before&&after.cont==='elim',after.cont+' '+(after.st===before?'':after.st));
  const h=await p.evaluate(()=>{const t=S.ELIM,out=new Set();Object.assign(progress.lessons[t],{passed:true,drilled:true});save();action('lesson:'+t);action('stage:apply');
    for(let k=0;k<300&&!solve.done;k++){action('solve-hint');if(solve.msg?.text)out.add(solve.msg.text)}
    return {intro:applyIntro(t),texts:[...out]}});
  ok('D7: Elimination’s Use it never says "naked single" or "hidden single" or "singles"',h.texts.length>3&&!/single/i.test(h.intro+h.texts.join(' ')),h.intro+' / '+h.texts.filter(x=>/single/i.test(x)).slice(0,3).join(' / '));
});
// D6: every lesson has one shape: the extra examples come before the Tip, In short is the last step, the Tip and
// In short show the board the lesson ended on, and a step that goes back in time says so.
checks.set('D6',async({p})=>{
  const r=await p.evaluate(()=>{const bad=[],rew=[];
    for(const t of ORDER){const x=(typeof watchPosition==='function'?watchPosition:t=>position(t,pool(t,'drill').at(-1),'drill'))(t),F=tutFrames(t,x),last=F.length-1,tip=F.findIndex(f=>f.tip);
      const view=k=>{const v=blankView([...x.b],x.m?[...x.m]:emptyNotes());v.gone=new Set();if(t===S.CORNER||t===S.CENTER)Object.assign(v,{corner:emptyNotes(),center:emptyNotes(),markNew:new Set(),markCut:new Set(),markMissing:new Set()});for(let j=0;j<=k;j++)F[j].fx(v);return v};
      if(!F[last].short)bad.push(T[t].name+': last step is "'+F[last].cap.slice(0,40)+'"');
      if(tip!==last-1)bad.push(T[t].name+': Tip is step '+(tip+1)+' of '+F.length);
      const ex=F.map((f,k)=>f.conn||f.rot?k:-1).filter(k=>k>=0);if(ex.some(k=>k>tip))bad.push(T[t].name+': an extra example after the Tip');
      // the board on In short = the board on the lesson's last ordinary step (with its erased notes in red)
      const end=F.findLastIndex((f,k)=>k<tip&&!f.aside&&!f.conn&&!f.rot),a=view(end),b=view(last);
      const same=a.b.join()===b.b.join()&&[...a.gone,...a.red].sort().join()===[...b.red].sort().join();if(!same)bad.push(T[t].name+': In short shows a different board');
      // a placed digit taken back off the board is announced
      // (coming back from another board's example isn't going back in time)
      F.forEach((f,k)=>{if(!k||F[k-1].other)return;const p=view(k-1),q=view(k);const has=(v,i)=>v.b[i]||v.ghost?.[0]===i;if(cells.some(i=>p.b[i]&&!has(q,i))&&!/^Back to before/.test(f.cap)&&!f.why&&!f.aside)rew.push(T[t].name+' step '+(k+1)+': '+f.cap.slice(0,50))});
    }
    return {bad,rew,corner:tutFrames(S.CORNER,position(S.CORNER,pool(S.CORNER,'drill').at(-1),'drill')).map(f=>f.sec+': '+f.cap.slice(0,30))}});
  ok('D6: every lesson ends extra examples → Tip → In short, and In short shows the board the lesson ended on',!r.bad.length,r.bad.slice(0,6).join(' / '));
  ok('D6: a step that takes a placed digit back off says "Back to before…"',!r.rew.length,r.rew.slice(0,6).join(' / '));
  ok('D6: Corner marks’ look-alike keeps the landed 2 on the board (no silent rewind)',/^careful: Careful/.test(r.corner.find(s=>s.startsWith('careful'))),r.corner.join(' | '));
});
// D16: Hidden pairs shows only the group's digits while it asks you to see where they go, then brings the rest back.
checks.set('D16',async({p})=>{
  const r=await p.evaluate(()=>{const t=S.HIDDEN_SUBSET;action('lesson:'+t);tutStart(t);const F=tut.frames,D=tut.x.facts.group.map(String);
    const shown=k=>{action('tut-go:'+k);render();return [...document.querySelectorAll('#app .tut-player .cell .notes')].flatMap(e=>[...e.children].map(c=>c.textContent.trim()).filter(Boolean))};
    const at=F.findIndex(f=>/can only go in these/.test(f.cap)),back=F.findIndex(f=>f.back);
    return {D,at:shown(at),back:back>at?shown(back):[]}});
  ok('D16: on "… can only go in these squares", only the group’s digits are showing',r.at.length>0&&r.at.every(d=>r.D.includes(d)),JSON.stringify(r).slice(0,300));
  ok('D16: then "All the notes are back" shows the rest',r.back.some(d=>!r.D.includes(d)),JSON.stringify(r).slice(0,300));
});
// D17: Hidden singles shows one in a box too (the Tip says boxes are easiest), and it's a true hidden single.
checks.set('D17',async({p})=>{
  const r=await p.evaluate(()=>{const t=S.HIDDEN_SINGLE,x=watchPosition(t),F=tutFrames(t,x),k=F.findIndex(f=>/^Boxes work the same way/.test(f.cap)),tip=F.findIndex(f=>f.tip);
    if(k<0)return {k,tip};
    const v=blankView([...x.b],[...x.m]);v.gone=new Set();for(let j=0;j<=k;j++)F[j].fx(v);
    const [j]=v.answer,d=v.only,u=v.outline[0],sp=units[u].filter(c=>!v.b[c]&&v.m[c]&bit(d)),sol=solutions(x.b,2)[0];
    return {k,tip,box:u>=18,one:sp.length===1&&sp[0]===j,right:sol[j]===d,cap:F[k].cap}});
  ok('D17: a box example comes before the Tip, with one square left for its digit, and the right one',r.k>0&&r.k<r.tip&&r.box&&r.one&&r.right,JSON.stringify(r));
});
// D30: Strong links shows a link inside a box, and it's a true one (the digit has just two places in that box).
checks.set('D30',async({p})=>{
  const r=await p.evaluate(()=>{const t=S.STRONG,x=watchPosition(t),F=tutFrames(t,x),k=F.findIndex(f=>/^Boxes have strong links too/.test(f.cap));
    if(k<0)return {k};
    const v=blankView([...x.b],[...x.m]);v.gone=new Set();for(let j=0;j<=k;j++)F[j].fx(v);
    const u=v.outline[0],[[a,c,d]]=v.chains,sp=units[u].filter(i=>!x.b[i]&&x.m[i]&bit(d));
    return {k,tip:F.findIndex(f=>f.tip),box:u>=18,two:sp.length===2&&sp.includes(a)&&sp.includes(c)&&row(a)!==row(c)&&col(a)!==col(c),rot:F.some(f=>f.rot),cap:F[k].cap}});
  ok('D30: Strong links’ closing example is a link inside a box, before the Tip, in place of "turned on its side"',r.k>0&&r.k<r.tip&&r.box&&r.two&&!r.rot,JSON.stringify(r));
});
// D15: the Skyscraper is taught upright (walls are columns, floor below the roof), then shown sideways at the end.
checks.set('D15',async({p})=>{
  const r=await p.evaluate(()=>{const t=S.SKYSCRAPER;action('lesson:'+t);tutStart(t);const x=tut.x,s=x.facts.sky,F=tut.frames;
    return {kind:s.baseKind,below:s.floor.every(i=>s.roof.every(j=>row(i)>row(j))),one:solutions(x.b,2).length,moves:movesFor(x.b,x.m,t).length,
      rot:F.findIndex(f=>f.rot),tip:F.findIndex(f=>f.tip),walls:F.filter(f=>/wall/.test(f.cap)).map(f=>f.cap).slice(0,2)}});
  ok('D15: Skyscraper Watch has its walls in columns and the floor below the roof',r.kind==='column'&&r.below,JSON.stringify(r));
  ok('D15: the turned board is still a one-solution sudoku with the Skyscraper on it',r.one===1&&r.moves>=1,JSON.stringify(r));
  ok('D15: the sideways view comes at the end, before the Tip',r.rot>0&&r.rot<r.tip,JSON.stringify(r));
});
// D14: Naked and Hidden pairs, triples & quads show a real triple and a real quad after the pair, each on its own
// board: the group in gold is the move on that board, its erases in red; the naked triple has no square holding all
// three digits. Then the lesson's own board comes back.
checks.set('D14',async({p})=>{
  const r=await p.evaluate(()=>{const out={};
    for(const t of [S.NAKED_SUBSET,S.HIDDEN_SUBSET]){const x=watchPosition(t),F=tutFrames(t,x),res=[];
      const view=k=>{const v=blankView([...x.b],[...x.m]);v.gone=new Set();for(let j=0;j<=k;j++)F[j].fx(v);return v};
      F.forEach((f,k)=>{if(!/^(Another board: a triple|And a quad)/.test(f.cap))return;const v=view(k),g=movesFor(v.b,v.m,t);
        const ok=g.length===1&&[...v.key].sort().join()===[...g[0].key].sort().join()&&[...v.red].sort().join()===g[0].cut.map(c=>c.join(':')).sort().join()&&solutions(v.b,2).length===1;
        res.push({k,size:v.key.size,ok,shape:[...v.key].map(i=>values(v.m[i]).join('')).join(' ')})});
      const after=res.length?view(res.at(-1).k+1):null;
      out[T[t].name]={res,back:!!after&&after.b.join()===x.b.join()}}
    return out});
  for(const [name,o] of Object.entries(r)){
    ok('D14: '+name+' shows a real triple, then a real quad, gold group and red erases',o.res.map(x=>x.size).join()==='3,4'&&o.res.every(x=>x.ok),JSON.stringify(o));
    ok('D14: '+name+' brings its own board back after them',o.back,JSON.stringify(o));
  }
  const tri=r['Naked pairs, triples & quads']?.res[0]?.shape.split(' ')??[];
  ok('D14: the naked triple is two digits in each square, no square with all three',tri.length===3&&tri.every(s=>s.length===2),tri.join(' '));
});
checks.set('F1',async({p})=>{
  await p.setViewportSize({width:320,height:568});
  await p.evaluate(async()=>{
    history.scrollRestoration='manual';
    action('set-theme:dark');openLesson(S.SCAN,'drill');action('warm-done');
    session.task=buildDrillTask(S.SCAN,'explain','drill',0,'drill');
    action('hint');action('reveal');
    await new Promise(requestAnimationFrame);
  });
  await p.reload();
  const r=await p.evaluate(async()=>{
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const tick=document.querySelector('.correct-choice')?.getBoundingClientRect();
    return {top:tick?.top,bottom:tick?.bottom,dock:dockTop()};
  });
  ok('F1: the restored Why answer shows its tick above the dock without browser scroll restoration',
    r.top>=0&&r.bottom<=r.dock,JSON.stringify(r));
});
checks.set('F2',async({p})=>{
  const r=await p.evaluate(()=>{
    const out=[];
    for(const t of [...ERASE_ZONE_SKILLS,S.ELIM,S.COLORING,S.SKYSCRAPER,S.KITE,S.STRONG]){
      const task=buildDrillTask(t,'explain','drill',0,'drill'),mv=task.x.move;
      const take=()=>{
        const v=boardView(task);
        return {gold:[...v.key],roles:v.roles?.size??0,chains:v.chains?.length??0,
          red:[...v.red].sort().join(),area:v.outline.length};
      };
      const open=take();task.hint=1;const hint=take();revealTask(task);const answer=take();
      out.push({name:T[t].name,strong:t===S.STRONG,cuts:mv.cut.map(c=>c.join(':')).sort().join(),
        ends:mv.key.join(),open,hint,answer});
    }
    return out;
  });
  const bad=r.filter(({strong,cuts,ends,open,hint,answer})=>open.red!==cuts||
    open.gold.join()!==(strong?ends:'')||open.roles||(!strong&&open.chains)||
    (!strong&&open.area)||hint.red!==cuts||answer.red!==cuts||
    (strong?!hint.chains||!answer.chains:!(hint.gold.length||hint.roles)||!(answer.gold.length||answer.roles)));
  // Strong links: the question is about the link itself, so its line shows from the start.
  ok('F2: Why boards start with the prompt targets and add the pattern with Hint and Answer',
    r.length>=10&&!bad.length,JSON.stringify(bad.slice(0,3)));
});
checks.set('F3',async({p})=>{
  const r=await p.evaluate(()=>pool(S.COLORING,'drill').map((_,i)=>{
    const task=buildDrillTask(S.COLORING,'find','drill',i,'drill');
    task.hint=1;
    return {prompt:promptFor(task).text,digit:task.x.facts.digit,hint:hintText(task)};
  }));
  const bad=r.filter(({prompt,digit,hint})=>!prompt.includes('chain on the '+digit+'s')||
    !hint.startsWith('Look for a strong link on '+digit+'.'));
  ok('F3: Simple Coloring Practice starts its Find hint with a strong link on the digit in the prompt',
    r.length>1&&!bad.length,JSON.stringify(bad.slice(0,2)));
});
checks.set('F5',async({p})=>{
  await p.setViewportSize({width:320,height:568});
  await p.evaluate(()=>document.fonts.ready);
  const r=await p.evaluate(()=>{
    const out=[];
    for(const t of SUBSET_SKILLS){
      for(const stage of ['learn','apply','spot','drill']){
        openLesson(t,stage);render();
        // vision 2: the header's name is the h1 itself (no sticker span); a long name may take two lines at 320px
        const title=document.querySelector('.lesson-top h1'),rg=document.createRange();rg.selectNodeContents(title);
        const rects=[...rg.getClientRects()].filter(b=>b.width>0),lineTops=new Set(rects.map(b=>Math.round(b.top)));
        const skip=document.querySelector('.warm-skip')?.getBoundingClientRect();
        const conflicts=skip&&Array.from(rects).some(box=>box.bottom>skip.top&&box.top<skip.bottom&&box.right>skip.left);
        out.push({skill:T[t].name,stage,lines:lineTops.size,right:rects[0].right,skip:skip?.left,
          fits:[...rects].every(box=>box.left>=0&&box.right<=innerWidth)&&document.documentElement.scrollWidth<=innerWidth,
          clear:!conflicts&&(!skip||skip.width>=44&&skip.height>=44)});
      }
    }
    return out;
  });
  const bad=r.filter(o=>o.lines<1||o.lines>2||!o.fits||!o.clear);
  ok('F5: both group titles fit at 320px across stages (two lines at most, nothing cut off) and leave room for Skip warm-up',
    r.length===8&&!bad.length,JSON.stringify(bad));
});
checks.set('F6',async({p})=>{
  const legacy=[
    ['corner',8,'tip'],['corner',9,'short'],['corner',10,'Back to before'],
    ['center',10,'Back to before'],['hiddensingle',8,'tip'],
    ['nakedsubset',9,'tip'],['nakedsubset',13,'turned on its side'],
    ['hiddensubset',1,'That’s the group'],['hiddensubset',11,'short'],
    ['pointing',14,'You’ve seen this with corner marks'],['boxline',15,'turned on its side'],
    ['xwing',16,'turned on its side'],['swordfish',14,'A Swordfish is an X-Wing'],
    ['xywing',10,'turned on its side'],['strong',13,'Boxes have strong links too'],
    ['skyscraper',15,'If the roof squares lined up'],['kite',17,'turned on its side'],
    ['colouring',21,'turned on its side'],['xyzwing',15,'turned on its side'],
    ['wwing',14,'turned on its side'],['er',19,'It’s pointing with a twist'],
  ];
  const bad=await p.evaluate(legacy=>legacy.filter(([id,k,want])=>{
    const t=tIndex(id);
    delete progress.lessons[t].watchStep;
    progress.lessons[t].watchFrame=k;tutStart(t);
    const f=tut.frames[tut.k];
    return f.sec!==want&&!f.cap.includes(want);
  }),legacy);
  ok('F6: old Watch positions resume on their corresponding steps',!bad.length,JSON.stringify(bad));
  await p.evaluate(()=>{
    openLesson(S.CORNER,'learn');render();
    const stored=JSON.parse(localStorage.getItem(STORE));
    delete stored.lessons.corner.watchStep;
    stored.lessons.corner.watchFrame=8;
    localStorage.setItem(STORE,JSON.stringify(stored));
  });
  await p.reload();
  const migrated=await p.evaluate(()=>tut?.frames[tut.k].tip&&progress.lessons[S.CORNER].watchStep);
  await p.evaluate(()=>{
    const stored=JSON.parse(localStorage.getItem(STORE));
    stored.lessons.corner.watchFrame=1;
    localStorage.setItem(STORE,JSON.stringify(stored));
  });
  await p.reload();
  const r=await p.evaluate(()=>{
    const stored=JSON.parse(localStorage.getItem(STORE)).lessons.corner;
    const bad=ORDER.filter(t=>{
      const ids=tutFrames(t,watchPosition(t)).map(f=>f.id);
      return ids.some(id=>!id)||new Set(ids).size!==ids.length;
    });
    const tip=tut?.frames[tut.k].tip;
    action('tut-step:1');
    const next=JSON.parse(localStorage.getItem(STORE)).lessons.corner.watchStep;
    return {step:stored.watchStep,tip,bad,next};
  });
  ok('F6: each Watch frame has a unique ID within its lesson, and reload prefers it over the numeric position',
    !!migrated&&r.step===migrated&&r.tip&&r.next==='in-short'&&!r.bad.length,JSON.stringify({migrated,...r}));
});
checks.set('F7',async({p})=>{
  const time=Date.UTC(2026,0,1);
  await p.clock.install({time});
  await p.clock.pauseAt(time+1000);
  await p.reload();
  await p.evaluate(()=>{
    action('play');action('play-pick:0');action('play-start');
    const last=game.given.findIndex(n=>!n);
    game.data.b=game.solution.map((n,i)=>i===last?0:n);
    clickCell(last);action('note-mode');
    document.querySelector('.play-board [data-a="pad:'+game.solution[last]+'"]').dispatchEvent(
      new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch'}));
  });
  await p.clock.runFor(400);
  const r=await p.evaluate(()=>({elapsed:game.elapsed,saved:progress.sessions[game.key].elapsed,finished:!!game.data.finished}));
  ok('F7: placing the last digit with a hold saves the 400ms before the next clock tick',
    r.finished&&r.elapsed===400&&r.saved===400,JSON.stringify(r));
});
// ---- end of checks ----

const browser=widenText(await chromium.launch());
for(const [id,test] of checks){
  if(only.length&&!only.includes(id))continue;
  const {ctx,p,errors}=await fresh(browser);
  try{await test({p,browser,fresh})}catch(e){ok(id+': ran without throwing',false,e.message.split('\n')[0])}
  ok(id+': no console errors',!errors.length,errors.join(' | '));
  await ctx.close();
}
await browser.close();
console.log('\n'+passed+' passed, '+failed+' failed');
process.exit(failed?1:0);
