// Spot practice: a stream of boards for one skill (Extra practice) or for every finished skill (Keep sharp).
'use strict';
/* ============================================================
   Spot practice: an endless stream of boards for one skill (the stream lives in the engine: spotBoard).
   Each board asks "Is there one?": tap its squares and Check, or tap No. Three right in a row, first time
   and with no hint, moves you up a level. A wrong answer, Skip or "Show me" starts the streak again; the
   level never goes down. Saved per skill in progress.lessons[t].spot; it doesn't count toward mastery.
   Keep sharp deals boards from every finished skill with Spot practice, each at that skill's level, and moves
   on through that skill's own stream, so per-skill levels and streaks go on as usual. It shows one shared
   streak, and keeps its own place in progress.keep.
   ============================================================ */
const SPOT_UP=3;
let spotRun=null;
const hasSpot=t=>SPOT_SKILLS.includes(t);
const freshSpot=()=>({level:1,best:1,streak:0,n:0,prev:'',spent:-1});
const spotOf=t=>progress.lessons[t].spot??=freshSpot();
// What each level is. Skills about one digit show only its notes on level 1; the others show every note at every
// level, so their levels go from late in the game to earlier (more empty squares, more notes).
const spotLevelName=(t,lv)=>lv===1?(spotOneDigit(t)?'one digit’s notes':'late in the game'):lv===2?(spotOneDigit(t)?'all notes':'mid-game'):'earlier in the game';
// What changes on the level you've just reached, in the level-up card.
const spotUpText=(t,lv)=>lv===3?'Next boards are from earlier in the game, with more notes.'
 :spotOneDigit(t)?'Next boards show every digit’s notes.'
 :'Next boards are from mid-game, with more notes.';
// What a skill's pattern is called in a question, and how many squares to tap.
const spotWhat=t=>t===16?'a Simple Colouring chain':spotName[t];
const spotTap=t=>t===2||t===3?'tap its square':[9,14,15].includes(t)?'tap its four squares':t===11||t===17?'tap its three squares':'tap its squares';
const spotTheName=t=>t===16?'the Simple Colouring chain':spotName[t].replace(/^an? /,'the ');
// "Where to look" on a level-1 board that shows one digit's notes: name the digit instead of "pick a digit".
const LOOK_ONE={3:d=>'Pick a box (or row, or column) and count its '+d+' notes. If there is just one, that is your hidden single.',
 7:d=>'Go box by box. Check whether all the '+d+' notes inside the box sit on one row or one column.',
 8:d=>'Go row by row (then column by column). Check whether all the '+d+' notes on that line sit inside one box.',
 9:d=>'Look for rows where '+d+' has exactly two notes. Then look for a second row with the same two columns.',
 10:d=>'Look for three rows where '+d+' has only two or three notes, all inside the same three columns.',
 14:d=>'Find two rows (or columns) where '+d+' has exactly two notes. Check whether one end of each lines up and the other doesn’t.',
 15:d=>'Find a row and a column with exactly two '+d+' notes each. Check whether one end of each sits in the same box.',
 16:d=>'Follow the strong links of '+d+', colour them in two colours, then look for a square that sees both.'};
const keepOf=()=>progress.keep??=freshKeep();
// Skills Keep sharp deals from: finished (path done or mastered) and with Spot practice, in lesson order.
const keepSkills=()=>ORDER.filter(t=>hasSpot(t)&&lessonFinished(t));
// Keep sharp opens once there's a mix: two or more finished skills.
const keepOpen=()=>keepSkills().length>=2;
// The skill for Keep sharp board number n: a seeded pick from the list, never the same skill twice in a row.
function keepDeal(n,prev){
 const ks=keepSkills();if(!ks.length)return -1;
 let k=hash('keep'+n)%ks.length;
 if(ks.length>1&&ks[k]===prev)k=(k+1)%ks.length;
 return ks[k];
}
function startKeep(){
 const K=keepOf(),ks=keepSkills(),t=tIndex(K.id);
 // the board on screen stays until Next, unless its skill's stream moved on (Extra practice in between)
 if(!(t>=0&&ks.includes(t)&&K.sn===spotOf(t).n)){const nt=keepDeal(K.n,t);if(nt<0){spotRun=null;return}K.id=IDS[nt];K.sn=spotOf(nt).n;delete K.ans;save()}
 startSpot(tIndex(K.id),true);
}
// Extra practice and Keep sharp share a skill's stream. A board last shown by the other one is skipped, so Keep
// sharp doesn't open on the board you just saw in Extra practice (or the other way round).
function spotFresh(t,mixed){
 const S=spotOf(t),by=mixed?'keep':'spot',sn=S.seen;
 if(sn&&sn.n===S.n&&sn.by!==by){S.prev=spotBoard(catalog,t,sn.lv,S.n,S.prev).src;S.n++;delete S.ans}
}
function startSpot(t,mixed=false){
 spotFresh(t,mixed);
 if(mixed)keepOf().sn=spotOf(t).n;
 // a board answered before a reload comes back answered (on the level it was on), so it can't be answered twice
 const S=spotOf(t),K=mixed?keepOf():null,A=mixed?(K.ans?.id===IDS[t]&&K.ans.n===S.n?K.ans:null):S.ans?.n===S.n?S.ans:null,lv=A?A.lv:S.level,B=spotBoard(catalog,t,lv,S.n,S.prev);
 // level 1 on one-digit skills: the board only has that digit's notes, so feedback and near misses match what's shown
 // (hidden singles keep every note: a lone note would read as a naked single to the engine; the view hides the rest)
 const m=B.only&&t!==3?B.m.map(v=>v&bit(B.only)):B.m;
 const x=position(t,{b:B.b.join(''),d:encodeNotes(B.b,m)},B.none?'none':'drill');
 const task=newTask('spot',x,'spot');task.t=t;task.only=B.only;
 spotRun={t,board:B,task,lv,up:0,broke:false,mixed};
 S.seen={n:S.n,by:mixed?'keep':'spot',lv};
 if(A){
  task.yes=A.yes;task.sel=new Set(A.sel);
  if(A.st==='shown')revealTask(task);else spotJudge(task);
  Object.assign(task,{hint:A.hint,tries:A.tries,counted:A.counted});
  Object.assign(spotRun,{up:A.up,broke:A.broke});
 }
}
function spotNext(){
 const R=spotRun,S=spotOf(R.t);S.prev=R.board.src;S.n++;
 if(R.mixed){const K=keepOf();K.n++;delete K.ans;const nt=keepDeal(K.n,R.t);K.id=IDS[nt<0?R.t:nt];K.sn=spotOf(tIndex(K.id)).n;startSpot(tIndex(K.id),true)}
 else{delete S.ans;startSpot(R.t)}
 save();
}
// Score a finished (or wrong) try: only right first time with no hint counts; a miss starts the streak again.
// A finished board is saved as answered (S.ans) until Next.
function spotScore(task,ok){
 const R=spotRun,S=spotOf(R.t),K=R.mixed?keepOf():null;
 if(!ok){if(K?K.streak:S.streak)R.broke=true;S.streak=0;if(K)K.streak=0;S.spent=S.n}
 else if(task.state==='right'){
  task.counted=!task.hint&&!task.tries&&S.spent!==S.n;
  if(task.counted){
   S.streak++;if(K)K.streak++;
   if(S.streak>=SPOT_UP&&S.level<3){S.level++;S.best=Math.max(S.best,S.level);S.streak=0;R.up=S.level}
  }
  S.spent=S.n;
 }
 if(task.state!=='open'){const a={n:S.n,lv:R.lv,yes:task.yes,sel:[...task.sel],st:task.state,hint:task.hint,tries:task.tries,counted:!!task.counted,broke:R.broke,up:R.up};if(K)K.ans={id:IDS[R.t],...a};else S.ans=a}
 markPractice();save();
}
// Judge the answer and write the feedback (no scoring: a reload uses this to show an answered board again).
function spotJudge(task){
 const x=task.x,has=!!x.move;
 let ok;
 if(task.yes!==0&&has){
  // tapping squares on a board that has one: checked like a find question, so a wrong square gets its reason
  const f={...task,kind:'find'};ok=checkTask(f);task.fb=f.fb;
  if(ok)task.state='right';else task.tries++;
 }else{ok=checkTask(task);task.state=ok?'right':'wrong'}
 if(ok){
  const mv=x.move;
  task.fb.title='Right!';
  task.fb.text=!has?'There isn’t one.'+(task.fb.marks?.near?' '+nearMissText(x,task.fb.marks.near):'')
   :mv.put?'That square has to be '+mv.put[1]+'.':'That’s '+spotTheName(x.t)+'. The notes it erases are in red.';
 }else task.fb.title='Not quite.';
 return ok;
}
function spotCheck(task){
 if(task.yes!==0&&!task.sel.size){task.issue='Tap its squares first, or tap No.';return}
 task.issue='';
 spotScore(task,spotJudge(task));
}
function spotDots(on,fresh=-1){return '<div class="spot-dots" aria-hidden="true">'+Array.from({length:SPOT_UP},(_,k)=>'<span class="spot-dot'+(k<on?' spot-dot-on':'')+(k===fresh?' spot-dot-new':'')+'"></span>').join('')+'</div>'}
function spotStreakHtml(){
 const R=spotRun,S=spotOf(R.t),task=R.task;
 if(R.mixed){const n=keepOf().streak;return '<div class="spot-streak keep-streak"><b class="keep-count'+(task.counted?' keep-count-new':'')+'">'+n+'</b><p>'+(n===1?'right in a row':'in a row')+'</p></div>'}
 let on=Math.min(S.streak,SPOT_UP),fresh=task.counted?on-1:-1,text;
 if(R.up){on=SPOT_UP;fresh=SPOT_UP-1;text=SPOT_UP+' in a row!'}
 else if(S.level>=3)text=!S.streak?'Top level. Keep spotting.':S.streak===1?'Top level. 1 right so far.':'Top level. '+S.streak+' right in a row.';
 else{const left=SPOT_UP-S.streak;text=!S.streak?'Get '+SPOT_UP+' right in a row to level up.':(S.streak===1?'1 right. ':S.streak+' in a row. ')+left+' more to level up.'}
 return '<div class="spot-streak">'+(S.level>=3&&!R.up?'':spotDots(on,fresh))+'<p>'+text+'</p></div>';
}
function spotHtml(){
 const R=spotRun;
 if(!R)return '<section class="panel lesson summary-card"><h2>Nothing to practise yet</h2><p>Finish a lesson first.</p><div class="actions">'+btn('Back to skill map','home')+'</div></section>';
 const t=R.t,S=spotOf(t),task=R.task,x=task.x,B=R.board,mv=x.move,done=task.state!=='open',lv=R.lv;
 const v=boardView(task);
 if(B.only)v.only=B.only;
 v.keyLabel??='Key squares';
 if(done&&mv){mv.cut.forEach(c=>v.red.add(c.join(':')));if(mv.put)v.ghost=mv.put}
 if(task.state==='shown')v.missLabel='The answer';
 const q=t===2||t===3?'Is there '+spotWhat(t)+'?':'Is there '+spotWhat(t)+' that erases a note?';
 const only=B.only?'Only the '+B.only+' notes are showing. ':'';
 // the prompt stays after you answer, so the card (and the board under it on a phone) doesn't move
 const brief='<section class="panel lesson practice-brief task-card spot-card" id="task-card"><div class="eyebrow">'+(R.mixed?T[t].name+' · Level '+lv:'Level '+lv+' · '+spotLevelName(t,lv))+'</div><h2 class="task-title">'+q+'</h2><p class="prompt">'+only+'If there is, '+spotTap(t)+' and Check. If not, tap No.</p>'+spotStreakHtml()+'</section>';
 let resp;
 if(!done){
  const out=[btn(task.tries?'Check again':'Check','check'),btn('No','spot-no','secondary'),
   task.hint<maxHint(task)?btn('Hint','hint','secondary'):btn('Show me','reveal','secondary'),btn('Skip this board','spot-skip','ghost')];
  resp='<section class="panel lesson practice-response">'+feedbackHtml(task)+'<div class="actions spot-actions">'+out.join('')+'</div></section>';
 }else{
  const note=R.up&&R.mixed?'<p class="spot-note">'+T[t].name+': up to level '+R.up+'</p>'
   :R.broke?'<p class="spot-note">Your streak starts again.'+(R.mixed?'':' You stay on level '+S.level+'.')+'</p>'
   :task.state==='right'&&!task.counted?'<p class="spot-note">'+(task.hint?'Boards with a hint don’t count toward your streak.':'Only right first time counts toward your streak.')+'</p>':'';
  // a level up adds its own card under the answer, with Next board and Stay
  const up=R.up&&!R.mixed?'<section class="panel lesson spot-up" role="status"><div class="spot-up-head"><div class="spot-badge"><span><small>Level</small>'+R.up+'</span></div><div><h2>Level up!</h2><p>'+spotUpText(t,R.up)+'</p></div></div><div class="actions">'+btn('Next board','spot-next')+'<button class="spot-stay" data-a="spot-stay">Stay on level '+(R.up-1)+'</button></div></section>':'';
  resp='<section class="panel lesson practice-response">'+feedbackHtml(task).replace(/<\/div>$/,note+'</div>')+(up?'':'<div class="actions">'+btn('Next board','spot-next')+'</div>')+'</section>'+up;
 }
 return '<div class="studio practice spot-practice" data-key="spot-'+(R.mixed?'keep-':'')+t+'-'+S.n+'">'+brief+'<div class="board-wrap practice-board">'+boardHtml(v)+'</div><div class="spot-answer">'+resp+'</div></div>';
}
// Spot practice buttons. Returns true when it handled the action.
function spotAction(id){
 const R=spotRun;
 if(!R||!(page==='keep'&&R.mixed||page==='lesson'&&!R.mixed&&progress.lessons[lesson].stage==='spot'))return false;
 const task=R.task,S=spotOf(R.t),A=R.mixed?keepOf().ans:S.ans;
 if(id==='spot-next'){spotNext();return true}
 if(id==='spot-stay'&&R.up&&!R.mixed){S.level=R.up-1;R.up=0;if(A)A.up=0;save();return true}
 if(task.state!=='open')return false;
 if(id==='hint'){S.spent=S.n;save();return false}
 if(id==='spot-skip'){if(S.streak)S.streak=0;if(R.mixed)keepOf().streak=0;S.spent=S.n;spotNext();return true}
 if(id==='spot-no'){task.yes=0;task.sel.clear();task.fb=null;spotCheck(task);return true}
 if(id==='reveal'){revealTask(task);spotScore(task,false);return true}
 return false;
}
function reviewHtml(){
 if(session&&page==='review')return '<div class="lesson-top"><div class="lesson-head"><button class="back-btn" data-a="home">'+chev(-1)+'Skill map</button></div><h1 class="page-title skill-title compact" style="--lv:'+(session.mode==='review'?'var(--c4)':lvColor(session.t))+'"><span>'+(session.mode==='review'?'Mixed review':T[session.t].name)+'</span></h1></div>'+(shownTask(session)?taskScreen(shownTask(session)):summaryHtml());
 const due=dueCount();
 return '<h1 class="page-title skill-title" style="--lv:var(--c4)"><span>Review</span></h1><div class="dash-top"><section class="panel dash-card"><div class="eyebrow">Mixed review</div><h2>'+(due?due+' '+plural(due,'drill')+' due':'Nothing due today')+'</h2><p>'+(due?'A mix of the skills that need another look.':'Mix questions from every skill to keep them fresh.')+'</p>'+btn(due?'Start review':'Start a mixed set',due?'review-due':'review-mix')+'</section></div><section class="section"><div class="section-head"><h2>Practice one skill</h2></div><div class="tech-grid review-grid">'+T.map((x,k)=>{const a=accuracy(k,10);return '<button class="tech-tile" data-a="weak:'+k+'"><strong>'+x.name+'</strong><span>'+status(k)+(a===null?'':' · '+a+'% recent')+'</span></button>'}).join('')+'</div></section>';
}
