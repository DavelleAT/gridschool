// Spot practice: a stream of boards for one skill (Spot practice) or for every finished skill (Keep sharp).
'use strict';
/* ============================================================
   Spot practice: an endless stream of boards for one skill (the stream lives in the engine: spotBoard).
   Every board has the skill's pattern, and asks you to find it ("Find the X-Wing"): tap its squares and Check.
   Three right in a row, first time and with no hint, moves you up a level. A wrong answer or "Show me" starts the streak again; the level never
   goes down. Saved per skill in progress.lessons[t].spot; it doesn't count toward mastery, but each board's
   first answer goes into the skill's attempts, which say when it's due (progress.js: isDue).
   Keep sharp deals boards from every finished skill with Spot practice, each at that skill's level, and moves
   on through that skill's own stream, so per-skill levels and streaks go on as usual. Due skills come up three
   times as often. It shows one shared streak, keeps its own place in progress.keep, and never ends.
   ============================================================ */
const SPOT_UP=3;
// An answered board is saved with its board (h), so if a later catalog changes the board at that place in the
// stream, the old answer is never shown on the new board: it moves on to the next board instead. Answers saved
// before round 3 have no h; the skills whose streams changed then (naked and hidden groups, and those that borrowed
// "no move" boards, which are gone) move on the same way.
const spotHash=B=>hash(B.b.join('')+'|'+B.m.join(',')).toString(36);
const SPOT_REMADE=new Set([S.NAKED_SUBSET,S.HIDDEN_SUBSET,S.POINTING,S.BOXLINE,S.XYWING,S.COLORING,S.WWING,S.ER]);
let spotRun=null;
const hasSpot=t=>SPOT_SKILLS.includes(t);
const freshSpot=()=>({level:1,best:1,streak:0,n:0,prev:'',spent:-1});
const spotOf=t=>progress.lessons[t].spot??=freshSpot();
// What each level is. Skills about one digit show only its notes on level 1; the others show every note at every
// level, so their levels go from late in the game to earlier (more empty squares, more notes).
// Test-only label for the Spot level assertions in tests/e2e.mjs.
const spotLevelName=(t,lv)=>lv===1?(spotOneDigit(t)?'one digit’s notes':'late in the game'):lv===2?(spotOneDigit(t)?'all notes':'mid-game'):'earlier in the game';
// What changes on the level you've just reached, in the level-up card.
const spotUpText=(t,lv)=>lv===3?'Next boards are from earlier in the game, with more notes.'
 :spotOneDigit(t)?'Next boards show every digit’s notes.'
 :'Next boards are from mid-game, with more notes.';
const keepOf=()=>progress.keep??=freshKeep();
// Skills Keep sharp deals from: finished (path done or mastered) and with Spot practice, in lesson order.
// Naked singles are spotted at a glance once you know them: two right first time ends their Spot practice, with a
// short card, and they leave Keep sharp (S.got counts boards right first time, no hint).
const SPOT_ENOUGH={[S.NAKED_SINGLE]:2};
const spotDone=t=>!!SPOT_ENOUGH[t]&&(progress.lessons[t].spot?.got||0)>=SPOT_ENOUGH[t];
const keepSkills=()=>ORDER.filter(t=>hasSpot(t)&&lessonFinished(t)&&!spotDone(t));
// Keep sharp opens once there's a mix: two or more finished skills.
const keepOpen=()=>keepSkills().length>=2;
// The skill for Keep sharp board number n: a seeded pick from the list (so a reload deals the same), where a due
// skill counts three times, never the same skill twice in a row.
function keepDeal(n,prev){
 const all=keepSkills();if(!all.length)return -1;
 const ks=all.length>1?all.filter(t=>t!==prev):all,w=ks.map(t=>isDue(t)?3:1);
 let r=hash('keep'+n)%w.reduce((a,b)=>a+b,0),k=0;
 while(r>=w[k])r-=w[k++];
 return ks[k];
}
function startKeep(){
 const K=keepOf(),ks=keepSkills(),t=tIndex(K.id);
 // the board on screen stays until Next, unless its skill’s stream moved on (Spot practice in between)
 if(!(t>=0&&ks.includes(t)&&K.sn===spotOf(t).n)){const nt=keepDeal(K.n,t);if(nt<0){spotRun=null;return}K.id=IDS[nt];K.sn=spotOf(nt).n;delete K.ans;save()}
 startSpot(tIndex(K.id),true);
}
// Spot practice and Keep sharp share a skill's stream. A board last shown by the other one is skipped, so Keep
// sharp doesn't open on the board you just saw in Spot practice (or the other way round).
function spotFresh(t,mixed){
 const S=spotOf(t),by=mixed?'keep':'spot',sn=S.seen;
 if(sn&&sn.n===S.n&&sn.by!==by){S.prev=spotBoard(catalog,t,sn.lv,S.n,S.prev).src;S.n++;delete S.ans}
}
function startSpot(t,mixed=false){
 spotFresh(t,mixed);
 if(mixed)keepOf().sn=spotOf(t).n;
 // a board answered before a reload comes back answered (on the level it was on), so it can't be answered twice
 const spot=spotOf(t),K=mixed?keepOf():null,A=mixed?(K.ans?.id===IDS[t]&&K.ans.n===spot.n?K.ans:null):spot.ans?.n===spot.n?spot.ans:null,lv=A?A.lv:spot.level;
 // a skill whose Spot practice is done (naked singles, two right): just its card, unless its last board is still up
 if(!mixed&&!A&&spotDone(t)){spotRun={t,mixed,enough:true};return}
 const B=spotBoard(catalog,t,lv,spot.n,spot.prev);
 // an answer saved before every board had its pattern (no find mark), on a board that had none or answered No (or
 // wrong, which only a No or a "no pattern" board could be): go on to the next board
 if(A&&!A.find&&(B.wasNone||A.yes===0||A.st==='wrong')){spotRun={t,board:B,mixed,how:false};spotNext();return}
 // an answer on a board that has changed since (see spotHash): go on to the next board
 if(A&&(A.h?A.h!==spotHash(B):SPOT_REMADE.has(t))){spotRun={t,board:B,mixed,how:false};spotNext();return}
 // level 1 on one-digit skills: the board only has that digit's notes, so feedback matches what's shown
 // (hidden singles keep every note: a lone note would read as a naked single to the engine; the view hides the rest)
 const m=B.only&&t!==S.HIDDEN_SINGLE?B.m.map(v=>v&bit(B.only)):B.m;
 const x=position(t,{b:B.b.join(''),d:encodeNotes(B.b,m)},'drill');
 const task=newTask('spot',x,'spot');task.t=t;task.only=B.only;
 // the first few boards in each place say how to answer
 // the ring's target is fixed when the board starts: a new best on this board is the next board's target
 spotRun={t,board:B,task,lv,up:0,broke:false,mixed,how:progress.how[mixed?'keep':'spot']<HOW_BOARDS,goal:Math.max(5,spot.fast||SPOT_GOAL)};
 const by=mixed?'keep':'spot';
 if(spot.seen?.n===spot.n&&spot.seen.by===by&&spot.seen.lv===lv)task.hint=spot.seen.hint??0;
 else spot.seen={n:spot.n,by,lv};
 if(A){
  task.sel=new Set(A.sel);
  if(A.st==='shown')revealTask(task);else if(A.st!=='open'||A.correction)spotJudge(task);
  Object.assign(task,{hint:A.hint,tries:A.tries,counted:A.counted});
  Object.assign(spotRun,{up:A.up,broke:A.broke});
 }
 // the timer ring (Spot practice only) starts with any open board, one with squares tapped before a reload too (its
 // clock starts again: no time is saved); a board answered before a reload shows no time
 if(!mixed&&task.state==='open')spotRun.t0=Date.now();
}
function spotNext(){
 const R=spotRun,S=spotOf(R.t),H=R.mixed?'keep':'spot';S.prev=R.board.src;S.n++;
 if(R.how)progress.how[H]=Math.min(HOW_BOARDS,progress.how[H]+1);
 if(R.mixed){const K=keepOf();K.n++;delete K.ans;const nt=keepDeal(K.n,R.t);K.id=IDS[nt<0?R.t:nt];K.sn=spotOf(tIndex(K.id)).n;startSpot(tIndex(K.id),true)}
 else{delete S.ans;startSpot(R.t)}
 save();
}
// Score a finished (or wrong) try: only right first time with no hint counts; a miss starts the streak again.
// A finished board is saved as answered (S.ans) until Next. The board's first answer goes into the skill's attempts
// (right means right first time, no hint), so Keep sharp knows when the skill is due.
function spotScore(task,ok){
 const R=spotRun,S=spotOf(R.t),K=R.mixed?keepOf():null;
 if(S.logged!==S.n){
  S.logged=S.n;
  logAttempt(R.t,!!ok&&task.state==='right'&&!task.hint&&!task.tries&&S.spent!==S.n);
 }
 if(!ok){if(K?K.streak:S.streak)R.broke=true;S.streak=0;if(K)K.streak=0;S.spent=S.n}
 else if(task.state==='right'){
  task.counted=!task.hint&&!task.tries&&S.spent!==S.n;
  if(task.counted){
   S.streak++;if(K)K.streak++;S.got=(S.got||0)+1;
   if(S.streak>=SPOT_UP&&S.level<3){S.level++;S.best=Math.max(S.best,S.level);S.streak=0;R.up=S.level}
  }
  S.spent=S.n;
 }
 // the timer stops once the board is finished; right first time with no hint can set a new best (Spot practice)
 if(task.state!=='open'&&R.t0&&R.stop==null){R.stop=spotSecs(R);
  if(task.counted&&!R.mixed){const secs=Math.max(1,Math.round(R.stop));if(!S.fast||secs<S.fast){S.fast=secs;R.best=true}}}
 // practice for the streak either way; the board is finished (its row in Today's three ticks) only when it's right
 markPractice(!!ok&&task.state==='right');persistSpot();
}
function persistSpot(){
 const R=spotRun,S=spotOf(R.t),task=R.task;
 const a={n:S.n,lv:R.lv,find:true,h:spotHash(R.board),sel:[...task.sel],st:task.state,
  correction:task.state==='open'&&task.fb?.ok===false,hint:task.hint,tries:task.tries,counted:!!task.counted,broke:R.broke,up:R.up};
 if(R.mixed)keepOf().ans={id:IDS[R.t],...a};else S.ans=a;
 save();
}
// Judge the answer and write the feedback (no scoring: a reload uses this to show an answered board again).
// Checked like a find question (any instance of the pattern counts), so a wrong square gets its reason.
function spotJudge(task){
 const ok=checkTask(task),x=task.x,mv=x.move;
 if(ok){
  task.state='right';task.fb.title='Right!';
  task.fb.text=mv.put?'That square has to be '+mv.put[1]+'.':'That’s the '+findName(x)+'. The notes it erases are in red.';
 }else{task.tries++;task.fb.title='Not quite.'}
 return ok;
}
function spotCheck(task){
 if(!task.sel.size){task.issue=cap(skillName(task.x.t,'spotTap'))+' first.';return}
 task.issue='';
 spotScore(task,spotJudge(task));
}
function spotDots(on,fresh=-1,n=SPOT_UP){return '<div class="spot-dots" aria-hidden="true">'+Array.from({length:n},(_,k)=>'<span class="spot-dot'+(k<on?' spot-dot-on':'')+(k===fresh?' spot-dot-new':'')+'"></span>').join('')+'</div>'}
function spotStreakHtml(){
 const R=spotRun,S=spotOf(R.t),task=R.task;
 // Keep sharp: a sticker on the card's corner, once there's a streak (it takes no room, so nothing moves when it shows)
 if(R.mixed){const n=keepOf().streak;return n?'<div class="keep-streak'+(task.counted?' keep-streak-new':'')+'" role="status"><b>'+n+'</b> in a row</div>':''}
 // naked singles end after a couple right, so they count toward that, not a level
 const E=SPOT_ENOUGH[R.t];
 if(E){const got=Math.min(S.got||0,E),fresh=task.counted&&task.state==='right'?got-1:-1;
  return '<div class="spot-streak">'+spotDots(got,fresh,E)+'<p>'+(got>=E?E+' right. Done here.':got?got+' right. '+(E-got)+' more and you’re done.':'Get '+E+' right and you’re done here.')+'</p></div>'}
 let on=Math.min(S.streak,SPOT_UP),fresh=task.counted?on-1:-1,text;
 if(R.up){on=SPOT_UP;fresh=SPOT_UP-1;text=SPOT_UP+' in a row!'}
 else if(S.level>=3)text=!S.streak?'Top level. Keep spotting.':S.streak===1?'Top level. 1 right so far.':'Top level. '+S.streak+' right in a row.';
 else{const left=SPOT_UP-S.streak;text=!S.streak?'Get '+SPOT_UP+' right in a row to level up.':(S.streak===1?'1 right. ':S.streak+' in a row. ')+left+' more to level up.'}
 const top=S.level>=3&&!R.up;
 return '<div class="spot-streak'+(top?' spot-top-streak':'')+'"><span class="spot-level">Level '+R.lv+'</span>'+
  (top?'':spotDots(on,fresh))+'<p>'+text+'</p></div>';
}
// The timer ring (vision 2, 3.7): it counts down from your best time on this skill (30 seconds until you have one),
// tang, then tomato and ticking for the last 3 seconds. Running out does nothing: it just rests at 0. Kind, not a test.
const SPOT_GOAL=30,RING=2*Math.PI*28;
const spotSecs=R=>R.stop??(R.t0?(Date.now()-R.t0)/1000:0);
function spotRing(R){
 // never under 5 seconds, so a lucky first board doesn't leave a ring that runs out at once
 const S=spotOf(R.t),goal=R.goal??Math.max(5,S.fast||SPOT_GOAL),run=!!R.t0&&R.stop==null&&R.task?.state==='open';
 // a board answered before a reload shows the full ring (no time kept); a finished one shows where it stopped
 const left=R.t0?Math.max(0,goal-spotSecs(R)):goal,n=Math.ceil(left-1e-6);
 return {n,off:(RING*(1-left/goal)).toFixed(1),low:run&&n>0&&n<=3,out:n===0};
}
function spotTimerHtml(R){
 const g=spotRing(R);
 return '<div class="ls-timer'+(g.low?' ls-timer-low':'')+(g.out?' ls-timer-out':'')+'" data-n="'+g.n+'" role="timer" aria-label="'+g.n+' '+plural(g.n,'second')+' left">'+
  '<svg viewBox="0 0 66 66" aria-hidden="true"><circle class="ls-timer-track" cx="33" cy="33" r="28"/><circle class="ls-timer-fill" cx="33" cy="33" r="28" stroke-dasharray="'+RING.toFixed(1)+'" style="stroke-dashoffset:'+g.off+'"/></svg>'+
  '<span class="ls-timer-n" aria-hidden="true">'+g.n+'</span></div>';
}
// the ring moves on its own between renders: a light tick that only touches the ring
setInterval(()=>{
 const R=spotRun;if(!R||!R.t0||R.stop!=null||document.hidden||R.task?.state!=='open')return;
 const el=document.querySelector('#app .ls-timer');if(!el)return;
 const g=spotRing(R),fill=el.querySelector('.ls-timer-fill');
 if(fill)fill.style.strokeDashoffset=g.off;
 if(el.dataset.n!==String(g.n)){
  el.dataset.n=g.n;el.querySelector('.ls-timer-n').textContent=g.n;el.setAttribute('aria-label',g.n+' '+plural(g.n,'second')+' left');
  el.classList.toggle('ls-timer-out',g.out);el.classList.toggle('ls-timer-low',g.low);
  // the last three seconds tick: a small pop each second (still with Motion off)
  if(g.low){el.classList.remove('ls-tick');void el.offsetWidth;el.classList.add('ls-tick')}
 }
},200);
// the clock doesn't run while the app is in the background
let spotAway=0;
document.addEventListener('visibilitychange',()=>{const R=spotRun;if(document.hidden){spotAway=Date.now();return}if(R?.t0&&R.stop==null&&spotAway)R.t0+=Date.now()-spotAway;spotAway=0});
const closeSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
// The header of Spot practice and Keep sharp (3.9): close, the title over the skill and its level, and on Spot
// practice a tilted tang flame with the streak once there is one. Spot practice keeps the lesson's stage pills.
function spotHeadHtml(t,{mixed=false,lv=1,note=''}={}){
 const sub=t<0?note:T[t].name+(SPOT_ENOUGH[t]&&!mixed?'':' · level '+lv);
 let flame='';
 if(!mixed&&spotRun?.task){const S=spotOf(t),n=spotRun.up?SPOT_UP:S.streak;if(n)flame='<span class="ls-flame" role="status">'+HOME_ICONS.flame+'<span>'+n+' in a row</span></span>'}
 return '<div class="lesson-top ls-head ls-spot-head'+(mixed?' ls-keep-head':'')+'"'+(t<0?'':' style="'+lvStyle(t)+'"')+'><div class="ls-bar"><button class="back-btn ls-back ls-close" data-a="'+(mixed?'home':'learn')+'" aria-label="Close">'+closeSvg+'</button>'+
  '<div class="ls-ttl"><h1 class="ls-name">'+(mixed?'Keep sharp':'Spot practice')+'</h1>'+(sub?'<p class="ls-sub">'+sub+'</p>':'')+'</div>'+flame+'</div>'+(mixed||t<0?'':pathHtml(t))+'</div>';
}
function spotHtml(){
 const R=spotRun;
 if(!R)return '<section class="panel lesson summary-card summary-empty ls-empty"><div class="ls-empty-art">'+emptyArtHtml()+'</div><h2>Nothing to practice yet</h2><p>Finish a lesson first.</p><div class="actions">'+btn('Back to Learn','learn')+'</div></section>';
 if(R.enough)return spotHeadHtml(R.t)+spotEnoughHtml(R.t);
 const t=R.t,S=spotOf(t),task=R.task,x=task.x,B=R.board,mv=x.move,done=task.state!=='open',lv=R.lv;
 const v=boardView(task);
 if(B.only)v.only=B.only;
 v.keyLabel??='Key squares';
 if(done&&mv){mv.cut.forEach(c=>v.red.add(c.join(':')));if(mv.put)v.ghost=mv.put}
 const q=findLine(x);
 const only=B.only?'Only the '+B.only+' notes are showing.':'',how=R.how?cap(skillName(t,'spotTap'))+', then Check.':'';
 // the prompt stays after you answer, so the card (and the board under it on a phone) doesn't move
 const line=only||how?'<p class="prompt">'+[only,how].filter(Boolean).join(' ')+'</p>':'';
 // Spot practice: the timer ring beside the question and your best time; Keep sharp (the quietest screen): the
 // skill's tile in sun beside the question, under the board
 const best=R.mixed?'':'<p class="ls-best">'+(R.best?'New best: ':'Your best: ')+(S.fast?S.fast+' '+plural(S.fast,'second'):'none yet')+'</p>';
 const brief='<section class="panel lesson practice-brief task-card spot-card'+(R.mixed?' ls-keep-card':' ls-spot-card')+'" id="task-card">'+
  (R.mixed?'<span class="ls-qtile" aria-hidden="true">'+glyphSvg(t)+'</span>':spotTimerHtml(R))+
  '<div class="ls-q"><h2 class="task-title">'+q+'</h2>'+line+best+'</div>'+spotStreakHtml()+'</section>';
 // the question bar: nothing to go back to here, so the chevron rests
 const bar={backLabel:'Previous board',backOff:true};
 let resp;
 if(!done){
  const fb=feedbackHtml(task);
  // Spot practice gives no help: Skip moves on; Keep sharp keeps its hint
  bar.mid=R.mixed?taskHintBtn(task):'<button class="button secondary qbar-skip" data-a="spot-skip">Skip</button>';bar.main=btn('Check','check');
  resp='<section class="panel lesson practice-response'+(fb?'':' practice-response-empty')+'">'+fb+'</section>';
 }else{
  const note=R.up&&R.mixed?'<p class="spot-note">'+T[t].name+': up to level '+R.up+'</p>'
   :R.broke?'<p class="spot-note">Your streak starts again.'+(R.mixed?'':' You stay on level '+S.level+'.')+'</p>'
   :task.state==='right'&&!task.counted?'<p class="spot-note">'+(task.hint?'Boards with a hint don’t count toward your streak.':'Only right first time counts toward your streak.')+'</p>':'';
  // a level up adds its own card under the answer, with Stay (Next is in the bar)
  const up=R.up&&!R.mixed?'<section class="panel lesson spot-up" role="status"><div class="spot-up-head"><div class="spot-badge"><span><small>Level</small>'+R.up+'</span></div><div><h2>Level up!</h2><p>'+spotUpText(t,R.up)+'</p></div></div><div class="actions"><button class="spot-stay" data-a="spot-stay">Stay on level '+(R.up-1)+'</button></div></section>':'';
  // naked singles, two right: the card that ends their Spot practice, and the bar's main button goes back to the skill map
  const enough=!R.mixed&&spotDone(t)?spotEnoughHtml(t,false):'';
  bar.main=enough?btn('Back to Learn','learn'):btn('Next','spot-next');
  resp='<section class="panel lesson practice-response">'+feedbackHtml(task,{after:note})+'</section>'+up+enough;
 }
 const board='<div class="board-wrap practice-board">'+boardHtml(v,{task})+'</div>';
 const head=R.mixed?'':spotHeadHtml(t,{lv});
 return head+'<div class="studio practice spot-practice q-screen'+(R.mixed?' ls-keep':' ls-spot')+'" data-key="spot-'+(R.mixed?'keep-':'')+t+'-'+S.n+'">'+(R.mixed?board+brief:brief+board)+'<div class="spot-answer">'+resp+'</div>'+qbarHtml(bar)+'</div>';
}
// The card that ends a skill's Spot practice (naked singles, after two right), with the way back to the skill map
// (in the question bar while its last board is still up).
const spotEnoughHtml=(t,own=true)=>'<section class="panel lesson spot-up spot-enough" role="status"><div class="spot-up-head"><div class="spot-badge spot-badge-tick" aria-hidden="true">'+tickSvg+'</div><div><h2>You’ve got this one</h2><p>You’ll meet '+skillRef(t)+' in every puzzle, so their Spot practice ends here. They leave Keep sharp too.</p></div></div>'+(own?'<div class="actions">'+btn('Back to Learn','learn')+'</div>':'')+'</section>';
// Spot practice buttons. Returns true when it handled the action.
function spotAction(id){
 const R=spotRun;
 if(!R||!(page==='keep'&&R.mixed||page==='lesson'&&!R.mixed&&progress.lessons[lesson].stage==='spot'))return false;
 if(R.enough)return false;
 const task=R.task,S=spotOf(R.t),A=R.mixed?keepOf().ans:S.ans;
 if(id==='spot-next'){spotNext();return true}
 // Skip (Spot practice): on to the next board; it counts as a miss (the streak starts again) but isn't practice
 if(id==='spot-skip'&&!R.mixed&&task.state==='open'){
  if(S.logged!==S.n){S.logged=S.n;logAttempt(R.t,false)}
  S.streak=0;S.spent=S.n;spotNext();return true;
 }
 if(id==='spot-stay'&&R.up&&!R.mixed){S.level=R.up-1;R.up=0;if(A)A.up=0;save();return true}
 if(task.state!=='open')return false;
 if(id==='hint'&&task.hint<maxHint(task)){
  S.spent=S.n;
  task.hint++;task.fb=null;task.issue='';
  S.seen.hint=task.hint;
  persistSpot();return true;
 }
 if(id==='reveal'){task.issue='';revealTask(task);spotScore(task,false);return true}
 return false;
}
