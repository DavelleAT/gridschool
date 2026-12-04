// Tasks (one question on one board), checking answers, hints, sessions (warm-up, Practice rounds) and the Apply coach.
'use strict';
/* ============================================================
   Tasks: one interactive question on one board.
   kinds: find, cut, place, notes, notesMulti, explain, spot, order
   ============================================================ */
const lessonKinds=t=>t===S.CORNER?['find','place']:t===S.CENTER?['notes','place']:t===S.SCAN||t===S.STRONG?['find']:t===S.NOTES?['notes']:t===S.NAKED_SINGLE||t===S.HIDDEN_SINGLE?['find','place']:t===S.ELIM?['cut']:t===S.TOGETHER?['order','act']:['find','cut'];
// Step 0 is the walkthrough; the rest is the Practice warm-up: two guided examples, three for naked and hidden
// groups (a pair, a triple and a quad).
function lessonSteps(t){
 const s=[{type:'intro'}];
 for(let e=0;e<(t===S.NAKED_SUBSET||t===S.HIDDEN_SUBSET?3:2);e++)for(const k of lessonKinds(t))s.push({type:'task',example:e,kind:k});
 return s;
}
function newTask(kind,x,mode,extra={}){
 const task={kind,x,mode,sel:new Set(),cell:-1,digit:0,notes:new Set(),cuts:new Set(),choice:null,yes:null,pick:null,state:'open',fb:null,hint:0,tries:0,example:0,...extra};
 if(kind==='act')task.kind=x.move.put?'place':'cut';
 // a guided place step has its square picked; Corner marks asks for the square, Center marks always has it
 if(task.kind==='place'&&(mode==='learn'&&x.t!==S.TOGETHER&&x.t!==S.CORNER||x.t===S.CENTER))task.cell=x.move.put[0];
 if(task.kind==='notes')task.cell=x.cell;
 if(kind==='explain')task.opts=explainSet(x);
 if(task.kind==='spot'&&x.t===S.NOTES){
  if(x.kind==='none')x.shownNotes=x.notes;
  else{const extra=digits.filter(d=>!x.notes.includes(d));const r=hash(x.id)%2;
   x.shownNotes=r&&x.notes.length>2?x.notes.filter((d,k)=>k!==hash(x.id+'d')%x.notes.length):[...x.notes,extra[hash(x.id+'e')%extra.length]].sort();
   x.wrongNote=x.shownNotes.find(d=>!x.notes.includes(d))??x.notes.find(d=>!x.shownNotes.includes(d));}
 }
 if(kind==='notesMulti'){task.cells=x.cells;task.notesBy=Object.fromEntries(x.cells.map(i=>[i,new Set()]));task.cell=x.cells[0]}
 return task;
}
// Pools of positions, by technique and purpose. Every board appears in exactly one pool.
const pool=(t,k)=>catalog[t][k];
// avoid: boards already in this round, never shown twice. used also holds the boards of recent rounds: once those
// run out, the one seen longest ago comes back first.
function pickPosition(t,k,used,seed,avoid=new Set()){
 const P=pool(t,k);
 // the last drill board is the worked example on the lesson's intro, so drills skip it
 const order=seededShuffle(P.map((_,i)=>i).filter(i=>k!=='drill'||i<P.length-1),seed);
 const free=order.filter(i=>!avoid.has(boardKey(t,k,i)));
 const age=[...used];
 const idx=free.find(i=>!used.has(boardKey(t,k,i)))??free.sort((a,b)=>age.indexOf(boardKey(t,k,a))-age.indexOf(boardKey(t,k,b)))[0]??order[0];
 used.delete(boardKey(t,k,idx));used.add(boardKey(t,k,idx));
 return {p:P[idx],idx};
}
// The boards a round has shown so far (answered ones, similar questions included).
const roundBoards=s=>new Set((s.hist||[]).map(task=>boardKey(task.src.t,task.src.pk,task.src.idx)));

/* ============================================================
   Tiered hints for questions (warm-up, Practice, Spot practice)
   ============================================================ */
// A question's hint ladder, in order: 'look' (what to look for), 'area' (where: the area outlined), 'one' (one square
// of the pattern marked). A rung that would only repeat the question, or what the board already shows, is left out,
// and the last rung never gives the whole answer: "Show me the answer" does that, and Check stays until then.
// Yes-or-no questions, and tasks with no move to point at (writing notes in Use it), only get 'look'.
function hintRungs(task){
 const {kind,x,mode}=task,t=x.t,f=x.facts,learn=mode==='learn';
 if(!f||kind==='spot'&&!spotTaps(t))return ['look'];
 if(kind==='place'&&(t===S.CORNER||t===S.CENTER))return ['look','area'];
 const finding=kind==='find'||kind==='spot',ex0=learn&&task.example===0;
 const out=[];
 // what to look for: not when the pattern or the square is given, nor on the warm-up's first example, whose question
 // already says it (unless there's a way to count it, for one digit)
 const given=kind==='cut'||kind==='explain'||kind==='place'&&learn&&t!==S.TOGETHER;
 if(!given&&!(ex0&&finding&&!LOOK_ONE[t])&&!(ex0&&kind==='notes'))out.push('look');
 // where to look: not when the board already outlines it (or shades it, on the first notes example)
 const shown=boardView(task,{noHints:true}).outline;
 if(f.focus?.length&&!f.focus.every(u=>shown.includes(u))&&!(ex0&&kind==='notes'))out.push('area');
 if(hintCell(task)>=0)out.push('one');
 return out;
}
const maxHint=task=>hintRungs(task).length;
// Has the player been given this rung yet (and the question is still open)?
const hintHas=(task,r)=>task.state==='open'&&hintRungs(task).slice(0,task.hint).includes(r);
// The one square the last hint marks: a square of the pattern for Find questions (never when the answer is one
// square, as that would be the answer), a square with a note to erase when the erases span more than one square, a
// square of the pattern on Order questions. Never on Place questions. Picked per board, so it stays put.
function hintCell(task){
 const {kind,x,mode}=task,t=x.t,mv=x.move;
 if(!mv)return -1;
 const pick=a=>a.length?a[hash(x.id+'one')%a.length]:-1;
 if(kind==='find'||kind==='spot'&&spotTaps(t)){const k=findTarget(t,mv);return k.length>1?pick(k.filter(i=>!(mode==='learn'&&task.example===0&&((t===S.XYWING||t===S.XYZWING)&&i===x.facts.pivot||t===S.WWING&&x.facts.ww?.wings.includes(i))))):-1}
 // a Place question's square is its answer (a naked single) or the whole find (a hidden single): never marked
 if(kind==='place')return -1;
 // a square with a note to erase, unless they're all gold already (hidden groups erase inside the group), and never
 // when the erase is in one square: that square would be the answer
 if(kind==='cut'){const sq=[...new Set(mv.cut.map(c=>c[0]))];return sq.length>1?pick(sq.filter(i=>!mv.key.includes(i))):-1}
 if(kind==='order')return pick(mv.key);
 return -1;
}
// The marked square: gold, or a purple ring where gold already means something else on the board.
function hintMark(v,task){
 if(!hintHas(task,'one'))return;
 const i=hintCell(task);
 if(task.kind==='cut'||v.key.size&&!v.key.has(i)||v.roles?.size){v.miss.add(i);v.missLabel='Look here'}
 else{v.key.add(i);v.keyLabel=task.kind==='place'?'This square':'One of its squares'}
}
// "Where to look" for naked and hidden groups goes by the group's size (pair, triple, quad), as the question does.
// A Find question with several groups on the board asks for any of them, so its hint covers them all (LOOK).
const GROUP_LOOK={
 [S.NAKED_SUBSET]:k=>k===2?'Look for two squares in the same row, column or box with exactly the same two notes, like 4 7 and 4 7.'
  :'Look for '+numWord(k)+' squares in the same row, column or box that hold only '+numWord(k)+' digits between them, like '+(k===3?'4 7, 7 9 and 4 7 9':'1 4, 4 7, 7 9 and 1 9')+'. Not every square needs all '+numWord(k)+'.',
 [S.HIDDEN_SUBSET]:k=>'Pick a row, column or box and count where each digit can go. Look for '+numWord(k)+' digits that only fit in the same '+numWord(k)+' squares'+(k===2?'.':'. Each digit doesn’t have to be in all '+numWord(k)+'.')};
function lookText(task){
 const x=task.x,t=x.t,finding=task.kind==='find'||task.kind==='spot';
 if((t===S.XWING||t===S.SWORDFISH)&&x.move)return fishLook(t,x.facts.shape.baseKind);
 return GROUP_LOOK[t]&&x.move&&!(finding&&findInstances(x).length>1)?GROUP_LOOK[t](x.move.key.length):LOOK[t];
}
function hintText(task){
 const x=task.x,f=x.facts,r=hintRungs(task)[Math.min(task.hint,maxHint(task))-1];
 const marks=task.kind==='place'&&(x.t===S.CORNER||x.t===S.CENTER);
 if(r==='look'){
  // naming the technique is fine once the question is how to use it, never when it asks which one. With one digit
  // in view (a level-1 Spot board, the warm-up's first example) the hint counts that digit.
  const one=task.only||task.mode==='learn'&&task.example===0&&task.kind==='find'&&f?.digit;
  if(one&&LOOK_ONE[x.t])return LOOK_ONE[x.t](one,x);
  if(marks)return x.t===S.CORNER?'Look at the new '+x.digit+' (gold). Which corner mark can it see?':'Look at the new '+(x.land.length===1?'digit':'digits')+' (gold). Which center '+(x.land.length===1?'mark does it':'marks do they')+' rule out?';
  return (x.move&&x.t===S.TOGETHER&&(task.kind==='place'||task.kind==='cut')?'Look for '+aN(techLabel(x.move))+'. ':'')+lookText(task);
 }
 if(r==='area'){
  if(marks)return 'Look in '+list([...f.focus,...(f.line!=null?[f.line]:[])].map(unitName))+' (outlined).';
  return x.t===S.COLORING?'Try the '+f.digit+'s. Follow their strong links through the outlined areas.':'Look in '+list(f.focus.map(unitName))+' (outlined).';
 }
 if(r==='one'){
  if(task.kind==='cut')return 'One square with a note to erase is marked. Find the rest.';
  if(task.kind==='order')return 'One square of the pattern is marked.';
  return 'One of its squares is marked. Find the '+(findTarget(x.t,x.move).length===2?'other one':'rest')+'.';
 }
 return '';
}

/* ============================================================
   Sessions: warm-up, Practice (drill) rounds, Apply (Use it)
   ============================================================ */
// A round's six questions. 'spot+' is a Find question (always on a board with the pattern); the slot a "none"
// question took ("Is there one?" with nothing there) is a why question now. The plain yes-or-no questions ('spot')
// are a yes ('spot+') or a no ('spot-') at random, so neither the order nor the answers can be learned by heart.
// A Find question asks what a 'find' one does, so a round has at most two of them (MAX_FINDS): the rest are why
// questions, and erasing notes where the skill has it.
const MAX_FINDS=2;
const findLike=(t,k)=>k==='find'||spotTaps(t)&&k.startsWith('spot');
const findSwap=t=>lessonKinds(t).includes('cut')?'cut':'explain';
const drillPlanBase=t=>t===S.CORNER?['find','place','explain','find','place','explain']:t===S.CENTER?['notes','place','explain','notes','place','explain']:t===S.SCAN||t===S.STRONG?['find','explain','spot+','explain','explain','explain']:t===S.NOTES?['notes','explain','spot','notes','spot','explain']:t===S.NAKED_SINGLE||t===S.HIDDEN_SINGLE?['place','explain','spot+','place','explain','explain']:t===S.ELIM?['cut','explain','spot','cut','spot','explain']:t===S.TOGETHER?['order','explain','spot','order','spot','explain']:['find','cut','explain','spot+','cut','explain'];
// A saved round from before MAX_FINDS: Find questions past the cap that are still to come take findSwap instead.
function capFinds(plan,from){
 let n=0;
 return plan.map(([t,k],j)=>findLike(t,k)&&++n>MAX_FINDS&&j>from?[t,findSwap(t)]:[t,k]);
}
const drillPlan=(t,seed)=>{const yes=hash('yes'+seed+':'+t)%3;let s=0;return seededShuffle(drillPlanBase(t).map(k=>k==='spot'?(s++<yes?'spot+':'spot-'):k),hash(seed+':plan'+t))};
function makeDrillTask(t,kind,s){
 const neg=kind==='spot-',pk=neg?'none':'drill';
 const k=kind.startsWith('spot')?'spot':kind;
 const avoid=roundBoards(s);
 let {p,idx}=pickPosition(t,pk,s.used,s.seed+s.i*31+s.retries*7,avoid);
 // explain for pencil marks needs a digit ruled out by exactly one area
 let x=position(t,p,pk);
 if(t===S.NOTES&&k==='explain'&&!x.missing.length){for(let a=0;a<pool(t,'drill').length&&!x.missing.length;a++){({p,idx}=pickPosition(t,'drill',s.used,s.seed+a,avoid));x=position(t,p,'drill')}}
 const task=buildDrillTask(t,kind,pk,idx,s.mode);
 task.qi=s.i;
 // the first few Find questions say how to answer
 if(task.kind==='spot'&&spotTaps(t))task.how=progress.how.drill<HOW_BOARDS;
 const L=progress.lessons[t],seen=boardKey(t,pk,idx);L.recent=[...(L.recent||[]).filter(k=>k!==seen),seen].slice(-RECENT_BOARD_LIMIT);
 return task;
}
function buildDrillTask(t,kind,pk,idx,mode){
 const task=newTask(kind.startsWith('spot')?'spot':kind,position(t,pool(t,pk)[idx],pk),mode);
 task.t=t;task.src={t,kind,pk,idx};
 return task;
}
/* Practice rounds are kept per lesson and saved, so leaving and coming back resumes
   the same question. Answered questions go into s.hist; s.view (null = the live question) steps
   back through them. Finished sessions are not resumed: going back to the stage starts a new round. */
const drillKey=(t,mode)=>'drill:'+IDS[t]+':'+mode;
let liveDrills={};
const keepsDrill=s=>s&&s.mode==='drill';
const shownTask=s=>s?(s.view!=null?s.hist[s.view]:s.task):null;
const viewing=task=>!!session&&session.view!=null&&session.hist[session.view]===task;
const setArr=v=>[...v];
function serTask(task){
 if(!task)return null;
 const {t,...src}=task.src;
 return {src:{...src,id:IDS[t]},qi:task.qi,retry:!!task.retry,counted:!!task.counted,hint:task.hint,state:task.state,tries:task.tries,sel:setArr(task.sel),cell:task.cell,digit:task.digit,notes:setArr(task.notes),cuts:setArr(task.cuts),choice:task.choice,yes:task.yes,pick:task.pick,
  notesBy:task.notesBy?Object.fromEntries(Object.entries(task.notesBy).map(([k,v])=>[k,setArr(v)])):null};
}
function unserTask(o,mode){
 const {id,kind,pk,idx}=o.src,t=tIndex(id);
 if(t<0||!pool(t,pk)?.[idx])throw new Error('stale');
 const task=buildDrillTask(t,kind,pk,idx,mode);
 Object.assign(task,{qi:o.qi,retry:o.retry,counted:!!o.counted,hint:o.hint||0,tries:o.tries||0,sel:new Set(o.sel),cell:o.cell,digit:o.digit,notes:new Set(o.notes),cuts:new Set(o.cuts),choice:o.choice,yes:o.yes,pick:o.pick});
 if(o.notesBy)task.notesBy=Object.fromEntries(Object.entries(o.notesBy).map(([k,v])=>[k,new Set(v)]));
 if(task.kind==='spot'&&spotTaps(t))task.how=progress.how.drill<HOW_BOARDS;
 if(o.state==='right'||o.state==='wrong'){checkTask(task);task.state=o.state}
 if(o.state==='shown')revealTask(task);
 return task;
}
function persistDrill(){
 const s=session;if(!keepsDrill(s))return;
 const key=drillKey(s.t,s.mode);
 if(!s.task){delete progress.sessions[key];delete liveDrills[key]}
 else progress.sessions[key]={plan:s.plan.map(([t,k])=>[IDS[t],k]),i:s.i,retries:s.retries,seed:s.seed,used:[...s.used],hist:s.hist.map(serTask),cur:serTask(s.task)};
 save();
}
function resumeDrill(t,mode){
 const key=drillKey(t,mode),live=liveDrills[key];
 if(live?.task){live.view=null;return live}
 const o=progress.sessions[key];
 if(!o?.cur)return null;
 try{
  // rounds saved before every Find question had its pattern: a "none" one still to come is a why question now, one
  // on screen gives way to a new question (the next board); a round that already answered one starts again
  const old=h=>!!h&&spotTaps(tIndex(h.src.id))&&h.src.kind.startsWith('spot')&&(h.src.pk==='none'||h.yes===0);
  if(o.hist.some(old))throw new Error('stale');
  const s={t,mode,plan:capFinds(o.plan.map(([id,k])=>{const tt=tIndex(id);if(tt<0)throw new Error('stale');return [tt,spotTaps(tt)&&k==='spot-'?'explain':k]}),o.i),i:o.i,retries:o.retries,seed:o.seed,used:new Set(o.used),view:null};
  s.hist=o.hist.map(h=>unserTask(h,mode));s.task=old(o.cur)?makeDrillTask(...s.plan[s.i],s):unserTask(o.cur,mode);
  return liveDrills[key]=s;
 }catch{
  // A stale or corrupt round can be rebuilt from the catalog.
  delete progress.sessions[key];return null;
 }
}
const MASTERY_PASS=5;
const hasApply=t=>pool(t,'apply').length>0;
/* Apply puzzles count toward mastery. Skills with a full set of real puzzles (5) need 3 solved; the basics and
   Putting it together keep their 2 short ones and need 1. Solved puzzles are remembered by their board, so a
   changed catalog never credits a puzzle you didn't solve. Saves from before this kept one 'applied' flag: the
   short puzzles didn't change, so for those skills it still counts as one solve. */
const applyKey=p=>hash(p.b).toString(36);
const applyNeed=t=>pool(t,'apply').length>=5?3:1;
function applySolved(t){
 const L=progress.lessons[t],done=new Set(L.applyDone||[]);
 const n=pool(t,'apply').filter(p=>done.has(applyKey(p))).length;
 return applyNeed(t)===1&&L.applied?Math.max(n,1):n;
}
const applyMet=t=>!hasApply(t)||applySolved(t)>=applyNeed(t);
const applyIsSolved=(t,p)=>(progress.lessons[t].applyDone||[]).includes(applyKey(p));
function checkMastered(t){const L=progress.lessons[t];if(!L.mastered&&L.passed&&applyMet(t)){L.mastered=true;return true}return false}
/* The lesson path: Watch (the walkthrough seen to the end), Practice (a round finished), Use it (a puzzle solved).
   A clean Practice round (MASTERY_PASS of 6 right first time, no hint, nothing shown) sets passed, as the old
   mastery round did; mastered still needs passed and the Use it puzzles. Saves from before the path count a
   passed or mastered skill as having done Watch and Practice. The path's ticks mean what mastery needs (pathDone). */
const learnDone=t=>{const L=progress.lessons[t];return !!(L.learned||L.passed||L.mastered)};
const drillDone=t=>{const L=progress.lessons[t];return !!(L.drilled||L.passed||L.mastered)};
const useDone=t=>!hasApply(t)||applySolved(t)>0;
// The ticks on the lesson path: Watch seen, a clean Practice round, every Use it puzzle mastery needs. So every
// step ticked is the same as mastered.
const pathDone=(t,st)=>{const L=progress.lessons[t];return st==='learn'?learnDone(t):st==='drill'?!!(L.passed||L.mastered):applyMet(t)};
const lessonFinished=t=>progress.lessons[t].mastered||learnDone(t)&&drillDone(t)&&useDone(t);
// The warm-up (the guided examples, hints on) opens Practice until it's been done once
// (a round already under way, from before the warm-up, counts as done).
const warmDone=t=>{const L=progress.lessons[t];return !!(L.warm||L.drilled||L.passed||L.mastered||L.attempts.length||progress.sessions[drillKey(t,'drill')])};
// Right first time: a question's first Check was right, with no hint (similar questions don't count). Read from the
// answers, so a round saved before hints stopped counting shows the same tally.
const firstTime=(s,hinted=false)=>s.hist.filter(task=>!task.retry&&task.state==='right'&&!task.tries&&(hinted||!task.hint)).length;
const cleanRound=s=>firstTime(s)>=MASTERY_PASS&&!s.hist.some(task=>task.hint>0||task.state==='shown');
// Clean but for a hint: enough right first time if hinted answers counted, and nothing shown.
const hintOnly=s=>!cleanRound(s)&&firstTime(s,true)>=MASTERY_PASS&&!s.hist.some(task=>task.state==='shown')&&s.hist.some(task=>task.hint>0);
function startSession(t,mode){
 const seed=(Date.now()%100000)+t*977;
 const plan=drillPlan(t,seed).map(k=>[t,k]);
 // start from the boards seen in recent rounds so a new round shows fresh ones
 const recent=progress.lessons[t].recent||[];
 session={t,mode,plan,i:0,retries:0,seed,used:new Set(recent),hist:[],view:null};
 session.task=makeDrillTask(...plan[0],session);
 if(keepsDrill(session)){liveDrills[drillKey(t,mode)]=session;persistDrill()}
}
function sessionNext(retry=false){
 const s=session;
 if(s.task.how)progress.how.drill=Math.min(HOW_BOARDS,progress.how.drill+1);
 s.hist.push(s.task);s.view=null;
 if(retry){s.retries++;const [t,k]=s.plan[s.i];s.task=makeDrillTask(t,k,s);s.task.retry=true;persistDrill();return}
 s.i++;s.retries=0;
 if(s.i<s.plan.length)s.task=makeDrillTask(...s.plan[s.i],s);
 else{
  s.task=null;
  if(s.mode==='drill'){
   const L=progress.lessons[s.t];L.drilled=true;
   s.clean=cleanRound(s);s.wasMastered=L.mastered;
   if(s.clean){L.passed=true;checkMastered(s.t)}
   save();
  }
 }
 persistDrill();
}
function startLearn(t){
 const L=progress.lessons[t],steps=lessonSteps(t);
 L.step=Math.min(Math.max(0,L.step||0),steps.length-1);
 warmup={t,steps,task:null};
 buildLearnTask();
}
function buildLearnTask(){
 const L=progress.lessons[warmup.t],st=warmup.steps[L.step];
 // step 0 is the walkthrough; the warm-up is steps 1 and on
 if(st.type==='intro'){warmup.task=null;return}
 const t=warmup.t,p=pool(t,'ex')[st.example];
 // examples keep one position across their steps
 const x=warmup.cache?.[st.example]??position(t,p,'ex');
 warmup.cache??={};warmup.cache[st.example]=x;
 warmup.task=newTask(st.kind,x,'learn',{example:st.example});
}
// Which Apply puzzle is open, and moving between them. An unfinished puzzle is saved in progress.sessions under
// 'apply:<skill id>:<board key>', so switching puzzles or leaving the page keeps your place in each one.
const applyIndex=t=>{const n=pool(t,'apply').length;return n?((progress.lessons[t].applyIdx??0)%n+n)%n:0};
const applySessionKey=(t,p)=>'apply:'+IDS[t]+':'+applyKey(p);
// From Elimination on, notes never tidy themselves: a new digit leaves its row, column and box for you to erase.
const selfTidy=t=>ORDER.indexOf(t)>=ORDER.indexOf(S.ELIM);
// step: +1 / -1, or 'unsolved' for the next puzzle you haven't solved yet
function applyGo(t,step){
 const ps=pool(t,'apply'),n=ps.length;if(!n)return;
 let k=applyIndex(t);
 if(step==='unsolved')k=[...Array(n).keys()].map(j=>(k+1+j)%n).find(j=>!applyIsSolved(t,ps[j]))??(k+1)%n;
 else k=(k+step+n)%n;
 progress.lessons[t].applyIdx=k;save();startApply(t);
}
function markApplied(t,p){
 const L=progress.lessons[t];
 L.applied=true;L.applyDone=[...new Set([...(L.applyDone||[]),applyKey(p)])].slice(-APPLY_DONE_LIMIT);
 checkMastered(t);markPractice();save();
}
function startApply(t,fresh=false){
 const ps=pool(t,'apply');
 if(!ps.length){solve={t,empty:true};return}
 const idx=applyIndex(t),p=ps[idx];
 const b=readBoard(p.b);
 if(t===S.NOTES){
  const cellsInBox=units[18+p.x].filter(i=>!b[i]);
  const x={t,p,kind:'apply',b,m:emptyNotes(),cells:cellsInBox,id:p.b+'|apply'};
  solve={t,idx,p,multi:newTask('notesMulti',x,'apply')};
  return;
 }
 const key=applySessionKey(t,p);
 if(fresh&&progress.sessions[key]){delete progress.sessions[key];save()}
 const m=t===S.SCAN?emptyNotes():decodeNotes(b,p.d);
 const sol=solutions(b,1)[0];
 solve={t,idx,p,key,b,m,given:[...b],sol,sel:-1,mode:'place',msg:null,hint:0,hints:0,shown:null,mistakes:0,done:false,placed:-1,order:[],nudged:new Set(),provenCuts:new Set()};
 // carry on where you left this puzzle; anything that doesn't fit the puzzle is dropped
 const o=progress.sessions[key];
 if(o)try{
  const nb=readBoard(String(o.b));
  if(nb.length!==81||nb.some((n,i)=>!(n>=0&&n<=9)||b[i]&&n!==b[i]||n&&n!==sol[i]))throw 0;
  const nm=t===S.SCAN?emptyNotes():decodeNotes(nb,(Array.isArray(o.m)?o.m:[]).filter(e=>Array.isArray(e)&&Number.isInteger(e[0])&&e[0]>=0&&e[0]<81&&Number.isInteger(e[1])&&e[1]>=0&&e[1]<512));
  if(t!==S.SCAN&&nm.some((x,i)=>!nb[i]&&!(x&bit(sol[i]))))throw 0;
  for(const i of cells)if(nb[i])nm[i]=0;
  Object.assign(solve,{b:nb,m:nm,mistakes:Math.max(0,o.mistakes|0),hints:Math.max(0,o.hints|0),order:(Array.isArray(o.order)?o.order:[]).filter(i=>Number.isInteger(i)&&nb[i]&&!b[i]),
   // erases a move already proved (never the square's answer)
   provenCuts:new Set((Array.isArray(o.cuts)?o.cuts:[]).filter(c=>{const m=/^(\d+):([1-9])$/.exec(c);return m&&+m[1]<81&&!nb[+m[1]]&&sol[+m[1]]!==+m[2]}))});
 }catch{
  // Keep the fresh board above and discard the incompatible saved moves.
  delete progress.sessions[key];save();
 }
}
function persistApply(){
 const s=solve;if(!s?.key)return;
 if(s.done)delete progress.sessions[s.key];
 else progress.sessions[s.key]={b:s.b.join(''),m:s.t===S.SCAN?[]:encodeNotes(s.b,s.m),order:s.order.slice(-81),mistakes:s.mistakes,hints:s.hints,cuts:[...s.provenCuts]};
 save();
}

/* ============================================================
   Apply: a real puzzle where the technique is needed, with the skills before it
   ============================================================ */
// The coach looks for moves with the skills taught up to this one (skill map order): every move the puzzle needs.
const solveTools=t=>t===S.SCAN?[S.SCAN,S.NAKED_SINGLE]:t===S.ELIM||t===S.NAKED_SINGLE||t===S.HIDDEN_SINGLE?[S.NAKED_SINGLE,S.HIDDEN_SINGLE]:t===S.TOGETHER?logicOrder:applyTools(t);
function solveNotesClean(){return solve.t===S.SCAN?candidates(solve.b):solve.m.map((x,i)=>solve.b[i]?0:x&candidates(solve.b)[i])}
// Out-of-date notes: a note for a digit already placed in the square's row, column or box. As 'square:digit'.
function staleNotes(){
 const s=solve;
 if(!s||s.t===S.SCAN||!selfTidy(s.t))return [];
 const c=candidates(s.b);
 return cells.flatMap(j=>s.b[j]?[]:values(s.m[j]&~c[j]).map(n=>j+':'+n));
}
// The placed digits that left those notes behind, newest first.
function staleSources(ids){
 const s=solve,src=new Set();
 for(const id of ids){const [j,n]=id.split(':').map(Number);for(const i of peers[j])if(s.b[i]===n)src.add(i)}
 return [...src].sort((a,b)=>s.order.lastIndexOf(b)-s.order.lastIndexOf(a)||a-b);
}
// "Some notes are out of date": names the newest digit that left notes behind and outlines every old note.
function staleNudge(ids){
 const s=solve,p=staleSources(ids)[0],n=s.b[p];
 const kind=j=>sharedKind(j,p);
 const mine=ids.map(id=>id.split(':').map(Number)).filter(([j,d])=>d===n&&peers[p].includes(j));
 const where=['row','column','box'].filter(k=>mine.some(([j])=>kind(j)===k));
 const more=ids.length>mine.length;
 return {tone:'',text:'Some notes are out of date. The gold '+n+' is placed, so the outlined '+n+(mine.length===1?'':'s')+' in its '+list(where)+' can go.'+(more?' Other old notes are outlined too.':''),marks:{key:[p],stale:ids,keyLabel:'Placed digit'}};
}
function solveNextMove(){
 const m=solveNotesClean();
 for(const k of solveTools(solve.t)){const mv=movesFor(solve.b,m,k)[0];if(mv)return mv}
 return null;
}
function justified(i,d){
 const m=solveNotesClean();
 const ks=solve.t===S.SCAN?[S.SCAN,S.NAKED_SINGLE]:[S.NAKED_SINGLE,S.HIDDEN_SINGLE];
 return ks.some(k=>movesFor(solve.b,m,k).some(mv=>mv.put&&mv.put[0]===i&&mv.put[1]===d));
}
// Write a digit in. Before Elimination the notes it rules out go by themselves; from Elimination on they stay for you to erase.
function solvePut(i,d){
 const s=solve;
 s.b[i]=d;s.m[i]=0;s.order.push(i);
 // a new digit starts a new step: what the last pattern proved has to be found again
 s.provenCuts.clear();
 if(!selfTidy(s.t))for(const j of peers[i])s.m[j]&=~bit(d);
 s.placed=i;
}
function solveFinish(){
 const s=solve;
 // solved: the selection and the coach's tints go, so the finished board reads clean
 if(!s.b.includes(0)){s.done=true;s.sel=-1;s.msg=null;s.shown=null;s.hint=0;markApplied(s.t,s.p)}
 persistApply();
}
function solvePlace(i,d){
 const s=solve;
 if(s.done||s.given[i]||s.b[i])return;
 s.placed=-1;
 const bl=blockersOf(s.b,i,d);
 // wrong for all to see: its row, column or box already has one, or the square's notes ruled it out
 if(bl.length||s.t!==S.SCAN&&!(solveNotesClean()[i]&bit(d))){
  s.mistakes++;
  // a digit that only looked possible because its note was never erased
  if(bl.length&&selfTidy(s.t)&&s.m[i]&bit(d)){
   const gold=units[bl[0]].find(j=>j!==i&&s.b[j]===d);
   s.msg={tone:'try',text:d+' can’t go there: there’s already '+aN(d)+' in its '+unitKind(bl[0])+' (gold), so that note was out of date. Out-of-date notes are outlined. Erase them as you go.',marks:{bad:[i],key:[gold],stale:staleNotes(),keyLabel:'Already placed'}};
  }
  else s.msg={tone:'try',text:bl.length?d+' can’t go there: there’s already '+aN(d)+' in its '+unitKind(bl[0])+'.':d+' isn’t one of this square’s notes, so it can’t go there.',marks:{bad:[i]}};
  persistApply();
  return;
 }
 // anything not proven yet gets the same words, right digit or wrong, so a guess never learns the answer
 if(!justified(i,d)){s.msg={tone:'try',text:'You can’t prove that one yet.',marks:{}};return}
 solvePut(i,d);
 s.hint=0;s.shown=null;s.msg=null;
 solveFinish();
}
function solveErase(i,d){
 const s=solve;
 if(s.done||s.b[i]||!(s.m[i]&bit(d)))return;
 // a note goes only when something proves it: the same words for every other note, the answer's included
 if(!eraseProven(i,d)){s.msg={tone:'try',text:'You can’t rule that one out yet.',marks:{}};return}
 s.m[i]&=~bit(d);s.msg=null;s.hint=0;s.shown=null;
 persistApply();
}
// A note is proven out when a placed digit sees it (out of date), or a technique on the board right now erases it.
// A move's other erases stay proven after its first one, even when erasing that note breaks the pattern on the board,
// until the next digit goes in.
function eraseProven(i,d){
 const s=solve;
 if(!(candidates(s.b)[i]&bit(d))||s.provenCuts.has(i+':'+d))return true;
 return canProveErase(s.b,solveNotesClean(),i,d,proveCuts);
}
function proveCuts(mv){for(const [j,e] of mv?.cut||[])solve.provenCuts.add(j+':'+e)}
// The first hint names the skill needed right now. It may be an earlier one than this lesson's. Apply puzzles only need
// skills taught by then, so "later on" is only a safety net.
function solveLook(mv){
 const s=solve,name=aN(skillName(mv.t,'solve',mv.key.length));
 if(SINGLE_SQUARE_ANSWERS.has(mv.t))return 'Look for '+name+'.';
 if(mv.t===s.t||s.t===S.TOGETHER)return 'Singles have run out. Look for '+name+'.';
 return 'Singles have run out. Look for '+name+(ORDER.indexOf(mv.t)<ORDER.indexOf(s.t)?', from an earlier lesson.':'. It has its own lesson later on.');
}
// The out-of-date notes a move's hint would talk about: the coach reads the board with them gone, so until they're
// erased the hint wouldn't match what's on screen. A naked single needs its own square clean; a single by area needs
// that digit clean in the area; a pattern needs its own squares clean, and its digits clean in the areas it uses.
function staleFor(mv,f){
 const st=staleNotes();
 if(!st.length)return [];
 const own=new Set(mv.t===S.NAKED_SINGLE?[mv.put[0]]:AREA_SINGLES.has(mv.t)?[]:mv.key);
 const ds=new Set([mv.put?.[1],...mv.cut.map(c=>c[1]),...(f.group||[])].filter(Boolean));
 const area=new Set(mv.t===S.NAKED_SINGLE?[]:f.focus.flatMap(u=>units[u]||[]));
 return st.filter(id=>{const [j,d]=id.split(':').map(Number);return own.has(j)||area.has(j)&&ds.has(d)});
}
// "Some notes are out of date, and the next step needs them gone": outlines just those notes and the digits behind them.
function staleBlock(ids){
 const s=solve,src=staleSources(ids),ds=[...new Set(src.map(i=>s.b[i]))].sort((a,b)=>a-b),one=ds.length===1;
 staleSources(staleNotes()).forEach(i=>s.nudged.add(i));
 const many=d=>src.filter(i=>s.b[i]===d).length>1;
 const gold=one?'The gold '+ds[0]+(many(ds[0])?'s are':' is'):'The gold '+list(ds.map(d=>d+(many(d)?'s':'')))+' are';
 const what='the outlined '+list(ds)+(ids.length>1?' notes':' note');
 return {tone:'',text:'Some notes are out of date, and the next step needs them gone. '+gold+' placed, so '+what+' can go.',marks:{key:src,stale:ids,keyLabel:'Placed digit'}};
}
function solveHint(){
 const s=solve;
 if(s.done)return;
 const mv=s.shown??solveNextMove();
 if(!mv){s.msg={tone:'try',text:'Something on the board doesn’t add up. Check your last few digits.',marks:{}};return}
 const f=facts(mv,s.b,solveNotesClean(),{unit:mv.t===S.SCAN?units.findIndex((u,k)=>u.includes(mv.put[0])&&mv.key.length):-1});
 if(mv.t===S.SCAN){const u=unitsOfCell(mv.put[0]).find(u=>units[u].filter(j=>!s.b[j]&&candidates(s.b)[j]&bit(mv.put[1])).length===1);f.focus=[u];f.why=facts(mv,s.b,null,{unit:u}).why}
 // the hint never describes notes the player can't see gone: out-of-date notes it depends on are pointed out first
 const block=staleFor(mv,f);
 if(block.length){s.msg=staleBlock(block);return}
 // other out-of-date notes come first too, once for each new digit that left some behind, and never in the middle of a hint
 if(s.hint===0){
  const stale=staleNotes(),src=staleSources(stale);
  if(src.some(i=>!s.nudged.has(i))){src.forEach(i=>s.nudged.add(i));s.msg=staleNudge(stale);return}
 }
 // one hint per move, however far down the ladder it goes (out-of-date nudges are free), as in Play
 // (saved straight away, so a reload in the middle of a hint still counts it)
 if(s.hint===0){s.hints++;persistApply()}
 s.shown=mv;proveCuts(mv);
 s.hint=Math.min(4,s.hint+1);
 if(s.hint===4){
  // making the move also erases the notes a new digit makes out of date in its row, column and box
  let tidied=[];
  if(mv.put){
   const [i,n]=mv.put;
   if(selfTidy(s.t))tidied=peers[i].filter(j=>!s.b[j]&&s.m[j]&bit(n));
   solvePut(i,n);
   tidied.forEach(j=>s.m[j]&=~bit(n));
  }
  for(const [i,n] of mv.cut)s.m[i]&=~bit(n);
  const kind=j=>sharedKind(j,mv.put[0]);
  const where=['row','column','box'].filter(k=>tidied.some(j=>kind(j)===k));
  s.msg={tone:'',text:'Done: '+f.why+(tidied.length?' The '+mv.put[1]+' notes in its '+list(where)+' are erased too.':''),marks:{answer:mv.put?[mv.put[0]]:[]}};
  s.hint=0;s.shown=null;
  solveFinish();
  return;
 }
 s.msg={tone:'',text:s.hint===1?solveLook(mv):s.hint===2?'Look in '+list(f.focus.map(unitName))+' (outlined).':f.why,marks:s.hint===1?{}:s.hint===2?{outline:f.focus}:{key:mv.key,red:mv.cut.map(c=>c.join(':')),outline:f.focus}};
}
