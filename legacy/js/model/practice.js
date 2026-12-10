// Warm-up and Practice sessions, saved rounds and lesson milestones.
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
 // Strong links' Find question in Practice names only the digit: any area where it has two notes is a right answer
 if(kind==='find'&&x.t===S.STRONG&&mode!=='learn')x.anyLink=true;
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
// (only the skills with a yes-or-no question have "no move" boards: the rest have an empty pool)
const pool=(t,k)=>catalog[t][k]??[];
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
   Sessions: warm-up and Practice rounds
   ============================================================ */
// A round's six questions. 'spot+' is a Find question (always on a board with the pattern); the slot a "none"
// question took ("Is there one?" with nothing there) is a why question now. The plain yes-or-no questions ('spot')
// are a yes ('spot+') or a no ('spot-') at random, so neither the order nor the answers can be learned by heart.
// A Find question asks what a 'find' one does, so a round has at most two of them (maxFinds; Scanning, whose why
// question is always the same idea, has three): the rest are why questions, and erasing notes where the skill has it.
const MAX_FINDS=2;
const maxFinds=t=>t===S.SCAN?3:MAX_FINDS;
const findLike=(t,k)=>k==='find'||spotTaps(t)&&k.startsWith('spot');
const findSwap=t=>lessonKinds(t).includes('cut')?'cut':'explain';
// Scanning: three Find questions and three why. Strong links: "Find a strong link on 7" (any area), "Is this a
// strong link?" (yes or no) and why, two of each. Putting it together: "What's next?" on four boards, two yes or no.
const drillPlanBase=t=>t===S.CORNER?['find','place','explain','find','place','explain']:t===S.CENTER?['notes','place','explain','notes','place','explain']:t===S.SCAN?['find','explain','spot+','explain','spot+','explain']:t===S.STRONG?['find','spot','explain','find','spot','explain']:t===S.NOTES?['notes','explain','spot','notes','spot','explain']:t===S.NAKED_SINGLE||t===S.HIDDEN_SINGLE?['place','explain','spot+','place','explain','explain']:t===S.ELIM?['cut','explain','spot','cut','spot','explain']:t===S.TOGETHER?['order','spot','order','spot','order','order']:['find','cut','explain','spot+','cut','explain'];
// A saved round from before MAX_FINDS: Find questions past the cap that are still to come take findSwap instead.
function capFinds(plan,from){
 let n=0;
 return plan.map(([t,k],j)=>findLike(t,k)&&++n>maxFinds(t)&&j>from?[t,findSwap(t)]:[t,k]);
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
   back through them. A finished round remains available until the learner starts another round. */
const drillKey=(t,mode)=>'drill:'+IDS[t]+':'+mode;
let liveDrills={};
const keepsDrill=s=>s&&s.mode==='drill';
const shownTask=s=>s?(s.view!=null?s.hist[s.view]:s.task):null;
const viewing=task=>!!session&&session.view!=null&&session.hist[session.view]===task;
const setArr=v=>[...v];
// Saved rounds name each question's board by pool and index, and (since round 3) by the board itself (h), so a
// board that changes in a later catalog is never answered with an old answer. ROUND_FORMAT marks those rounds.
const ROUND_FORMAT=3;
const boardHash=p=>hash(p.b).toString(36);
// Skills whose rounds or boards changed in round 3 (questions, pools): a round saved before that starts again.
const ROUND3_REMADE=new Set([S.SCAN,S.STRONG,S.TOGETHER,S.NAKED_SUBSET,S.HIDDEN_SUBSET]);
function serTask(task){
 if(!task)return null;
 const {t,...src}=task.src;
 return {src:{...src,id:IDS[t],h:boardHash(pool(t,src.pk)[src.idx])},qi:task.qi,retry:!!task.retry,counted:!!task.counted,hint:task.hint,state:task.state,correction:task.state==='open'&&task.fb?.ok===false,tries:task.tries,sel:setArr(task.sel),cell:task.cell,digit:task.digit,notes:setArr(task.notes),cuts:setArr(task.cuts),choice:task.choice,yes:task.yes,pick:task.pick,
  notesBy:task.notesBy?Object.fromEntries(Object.entries(task.notesBy).map(([k,v])=>[k,setArr(v)])):null};
}
function unserTask(o,mode){
 const {id,kind,pk,idx,h}=o.src,t=tIndex(id);
 if(t<0||!pool(t,pk)?.[idx]||h&&h!==boardHash(pool(t,pk)[idx]))throw new Error('stale');
 const task=buildDrillTask(t,kind,pk,idx,mode);
 Object.assign(task,{qi:o.qi,retry:o.retry,counted:!!o.counted,hint:o.hint||0,tries:o.tries||0,sel:new Set(o.sel),cell:o.cell,digit:o.digit,notes:new Set(o.notes),cuts:new Set(o.cuts),choice:o.choice,yes:o.yes,pick:o.pick});
 // a why question saved before round 3 changed the options: its choice points at the same kind of answer it was
 if(task.kind==='explain'&&!h&&o.state!=='open'){const all=task.opts.all,right=all.findIndex(a=>a.right);
  if(o.state==='right')task.choice=right;else if(o.state==='wrong'&&(task.choice===right||!all[task.choice]))task.choice=all.findIndex(a=>!a.right)}
 if(o.notesBy)task.notesBy=Object.fromEntries(Object.entries(o.notesBy).map(([k,v])=>[k,new Set(v)]));
 if(task.kind==='spot'&&spotTaps(t))task.how=progress.how.drill<HOW_BOARDS;
 if(o.state==='right'||o.state==='wrong'||o.correction){
  const tries=task.tries;
  if(o.correction&&tries>0)task.tries--;
  checkTask(task);
  task.tries=tries;task.state=o.state;
 }
 if(o.state==='shown')revealTask(task);
 return task;
}
function persistDrill(){
 const s=session;if(!keepsDrill(s))return;
 const key=drillKey(s.t,s.mode);
 progress.sessions[key]={r:ROUND_FORMAT,plan:s.plan.map(([t,k])=>[IDS[t],k]),i:s.i,retries:s.retries,seed:s.seed,used:[...s.used],hist:s.hist.map(serTask),cur:serTask(s.task),view:s.view,clean:s.clean,wasMastered:s.wasMastered};
 save();
}
function resumeDrill(t,mode){
 const key=drillKey(t,mode),live=liveDrills[key];
 if(live)return live;
 const o=progress.sessions[key];
 if(!o?.cur&&!(o?.i===o?.plan?.length&&o?.hist?.length))return null;
 try{
  // rounds saved before every Find question had its pattern: a "none" one still to come is a why question now, one
  // on screen gives way to a new question (the next board); a round that already answered one starts again
  const old=h=>!!h&&spotTaps(tIndex(h.src.id))&&h.src.kind.startsWith('spot')&&(h.src.pk==='none'||h.yes===0);
  if(o.hist.some(old)||o.r!==ROUND_FORMAT&&ROUND3_REMADE.has(t))throw new Error('stale');
  const s={t,mode,plan:capFinds(o.plan.map(([id,k])=>{const tt=tIndex(id);if(tt<0)throw new Error('stale');return [tt,spotTaps(tt)&&k==='spot-'?'explain':k]}),o.i),i:o.i,retries:o.retries,seed:o.seed,used:new Set(o.used),view:null};
  s.hist=o.hist.map(h=>unserTask(h,mode));
  s.task=o.cur?(old(o.cur)?makeDrillTask(...s.plan[s.i],s):unserTask(o.cur,mode)):null;
  s.view=Number.isInteger(o.view)&&o.view>=0&&o.view<s.hist.length?o.view:null;
  if(!s.task){s.clean=!!o.clean;s.wasMastered=!!o.wasMastered}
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
// cheer: mastered just now, from either route (a clean round, a Use it puzzle), and the Mastered screen not shown yet,
// so that route's recap leads there (enterStage clears it)
function checkMastered(t){const L=progress.lessons[t];if(!L.mastered&&L.passed&&applyMet(t)){L.mastered=true;L.cheer=true;return true}return false}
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
 // The older save held one step per skill. Use it if this step has no newer save.
 const key='warm:'+IDS[t],saved=progress.sessions[key];
 const o=saved?.steps?.[L.step]??saved,task=warmup.task;
 if(o&&o.step===L.step&&o.h===boardHash(p))try{
  Object.assign(task,{hint:o.hint||0,tries:o.tries||0,sel:new Set(o.sel),cell:o.cell,digit:o.digit,notes:new Set(o.notes),cuts:new Set(o.cuts),choice:o.choice,yes:o.yes,pick:o.pick});
  if(o.state==='right'){checkTask(task);task.state='right'}
  if(o.state==='shown')revealTask(task);
 }catch{delete progress.sessions[key]}
}
function persistWarm(){
 const task=warmup?.task;if(!task||task.mode!=='learn')return;
 const t=warmup.t,p=pool(t,'ex')[task.example];
 const step=progress.lessons[t].step,key='warm:'+IDS[t],saved=progress.sessions[key];
 const steps=saved?.steps??(Number.isInteger(saved?.step)?{[saved.step]:saved}:{});
 steps[step]={step,h:boardHash(p),hint:task.hint,state:task.state,tries:task.tries,sel:setArr(task.sel),cell:task.cell,digit:task.digit,notes:setArr(task.notes),cuts:setArr(task.cuts),choice:task.choice,yes:task.yes,pick:task.pick};
 progress.sessions[key]={steps};
 save();
}
