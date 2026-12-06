// Use it puzzle state, persistence and coach.
'use strict';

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
 const b=readBoard(p.b),key=applySessionKey(t,p);
 if(fresh&&progress.sessions[key]){delete progress.sessions[key];save()}
 if(t===S.NOTES){
  const cellsInBox=units[18+p.x].filter(i=>!b[i]);
  const x={t,p,kind:'apply',b,m:emptyNotes(),cells:cellsInBox,id:p.b+'|apply'};
  const multi=newTask('notesMulti',x,'apply'),saved=progress.sessions[key];
  if(cellsInBox.includes(saved?.cell))multi.cell=saved.cell;
  multi.hints=Math.max(0,saved?.hints|0);
  for(const i of cellsInBox){
   const mask=saved?.notesBy?.[i];
   if(Number.isInteger(mask)&&mask>=0&&mask<512)multi.notesBy[i]=new Set(values(mask));
  }
  multi.hint=Math.max(0,Math.min(maxHint(multi),saved?.hint|0));
  solve={t,idx,p,key,multi};
  return;
 }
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
  Object.assign(solve,{b:nb,m:nm,mistakes:Math.max(0,o.mistakes|0),hints:Math.max(0,o.hints|0),hint:Math.min(3,Math.max(0,o.hint|0)),order:(Array.isArray(o.order)?o.order:[]).filter(i=>Number.isInteger(i)&&nb[i]&&!b[i]),
   // erases a move already proved (never the square's answer)
   provenCuts:new Set((Array.isArray(o.cuts)?o.cuts:[]).filter(c=>{const m=/^(\d+):([1-9])$/.exec(c);return m&&+m[1]<81&&!nb[+m[1]]&&sol[+m[1]]!==+m[2]}))});
   if(solve.hint){
   solve.shown=solveNextMove();
   if(solve.shown)showSolveHint(solve.shown,solveHintFacts(solve.shown));
   else solve.hint=0;
  }
 }catch{
  // Keep the fresh board above and discard the incompatible saved moves.
  delete progress.sessions[key];save();
 }
}
// Full notes' Answer: the next square to fix gets its right notes, and the ladder starts again for the one after.
function notesMultiAnswer(task){
 const i=notesMultiTarget(task);
 if(i>=0){task.notesBy[i]=new Set(values(candidates(task.x.b)[i]));task.cell=i}
 task.hint=0;task.fb=null;task.issue='';
 persistApply();
}
function persistApply(){
 const s=solve;if(!s?.key)return;
 if(s.done||s.multi?.state==='right')delete progress.sessions[s.key];
 else if(s.multi){
  const {cell,notesBy,hints,hint}=s.multi;
  progress.sessions[s.key]={cell,hints,hint,notesBy:Object.fromEntries(Object.entries(notesBy).map(([i,notes])=>[i,maskOf([...notes])]))};
 }else progress.sessions[s.key]={b:s.b.join(''),m:s.t===S.SCAN?[]:encodeNotes(s.b,s.m),order:s.order.slice(-81),mistakes:s.mistakes,hints:s.hints,hint:s.hint<4?s.hint:0,cuts:[...s.provenCuts]};
 save();
}

/* ============================================================
   Apply: a real puzzle where the technique is needed, with the skills before it
   ============================================================ */
// The coach looks for moves with the skills taught up to this one (skill map order): every move the puzzle needs.
const solveTools=t=>t===S.SCAN||t===S.ELIM?[S.SCAN,S.NAKED_SINGLE]:t===S.NAKED_SINGLE||t===S.HIDDEN_SINGLE?[S.NAKED_SINGLE,S.HIDDEN_SINGLE]:t===S.TOGETHER?logicOrder:applyTools(t);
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
 return {tone:'',text:'Some notes are out of date. The purple '+n+' is placed, so the outlined '+n+(mine.length===1?'':'s')+' in its '+list(where)+' can go.'+(more?' Other old notes are outlined too.':''),marks:{key:[p],stale:ids,keyLabel:'Placed digit'}};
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
   const purple=units[bl[0]].find(j=>j!==i&&s.b[j]===d);
   s.msg={tone:'try',text:d+' can’t go there: there’s already '+aN(d)+' in its '+unitKind(bl[0])+' (purple), so that note was out of date. Out-of-date notes are outlined. Erase them as you go.',marks:{bad:[i],key:[purple],stale:staleNotes(),keyLabel:'Already placed'}};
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
 // a single from a later lesson is said in plain words (Scanning and Elimination come before the singles lessons)
 if(SINGLE_SQUARE_ANSWERS.has(mv.t)&&ORDER.indexOf(mv.t)>ORDER.indexOf(s.t))return mv.t===S.NAKED_SINGLE?'Look for a square where only one digit fits.':'Look for a digit with just one place left in a row, column or box.';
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
 const purple=one?'The purple '+ds[0]+(many(ds[0])?'s are':' is'):'The purple '+list(ds.map(d=>d+(many(d)?'s':'')))+' are';
 const what='the outlined '+list(ds)+(ids.length>1?' notes':' note');
 return {tone:'',text:'Some notes are out of date, and the next step needs them gone. '+purple+' placed, so '+what+' can go.',marks:{key:src,stale:ids,keyLabel:'Placed digit'}};
}
function solveHintFacts(mv){
 const s=solve,m=solveNotesClean();
 const unit=mv.t===S.SCAN?unitsOfCell(mv.put[0]).find(u=>units[u].filter(j=>!s.b[j]&&m[j]&bit(mv.put[1])).length===1):-1;
 return facts(mv,s.b,m,{unit});
}
function solveHint(){
 const s=solve;
 if(s.done)return;
 const mv=s.shown??solveNextMove();
 if(!mv){s.msg={tone:'try',text:'Something on the board doesn’t add up. Check your last few digits.',marks:{}};return}
 const f=solveHintFacts(mv);
 // the hint never describes notes the player can't see gone: out-of-date notes it depends on are pointed out first
 const block=staleFor(mv,f);
 if(block.length){s.msg=staleBlock(block);return}
 // other out-of-date notes come first too, once for each new digit that left some behind, and never in the middle of a hint
 if(s.hint===0){
  const stale=staleNotes(),src=staleSources(stale);
  if(src.some(i=>!s.nudged.has(i))){src.forEach(i=>s.nudged.add(i));s.msg=staleNudge(stale);return}
 }
 // one hint per move, however far down the ladder it goes (out-of-date nudges are free), as in Play. The count
 // and the rung are saved straight away, so a reload in the middle of a hint carries on with the same one.
 if(s.hint===0)s.hints++;
 s.shown=mv;proveCuts(mv);
 s.hint=Math.min(4,s.hint+1);
 if(s.hint<4)persistApply();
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
 showSolveHint(mv,f);
}
function showSolveHint(mv,f){
 const s=solve;
 // the second hint reads as it does in Play and Practice (Simple Coloring names its digit)
 s.msg={tone:'',text:s.hint===1?solveLook(mv):s.hint===2?(mv.t===S.COLORING?'Try the '+f.digit+'s. Follow their strong links through the outlined areas.':'Look in '+areaList(f.focus)+' (outlined).'):f.why,marks:s.hint===1?{}:s.hint===2?{outline:f.focus}:{key:mv.key,red:mv.cut.map(c=>c.join(':')),outline:f.focus}};
}
