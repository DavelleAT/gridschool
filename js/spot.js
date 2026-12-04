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
// How many squares to tap.
const spotTap=t=>t===S.SCAN||t===S.NAKED_SINGLE||t===S.HIDDEN_SINGLE?'tap its square':t===S.STRONG?'tap its two squares':[S.XWING,S.SKYSCRAPER,S.KITE,S.WWING].includes(t)?'tap its four squares':t===S.XYWING||t===S.XYZWING?'tap its three squares':t===S.ER?'tap the box’s squares and the link’s two ends':'tap its squares';
// "Where to look" on a level-1 board that shows one digit's notes: name the digit instead of "pick a digit".
const LOOK_ONE={[S.HIDDEN_SINGLE]:d=>'Pick a box (or row, or column) and count its '+d+' notes. If there is just one, that is your hidden single.',
 [S.POINTING]:d=>'Go box by box. Check whether all the '+d+' notes inside the box sit on one row or one column.',
 [S.BOXLINE]:d=>'Go row by row (then column by column). Check whether all the '+d+' notes on that line sit inside one box.',
 [S.XWING]:(d,x)=>fishLook(S.XWING,x?.move&&x.facts?.shape?.baseKind,d),
 [S.SWORDFISH]:(d,x)=>fishLook(S.SWORDFISH,x?.move&&x.facts?.shape?.baseKind,d),
 [S.SKYSCRAPER]:d=>'Find two rows (or columns) where '+d+' has exactly two notes. Check whether one end of each lines up and the other doesn’t.',
 [S.KITE]:d=>'Find a row and a column with exactly two '+d+' notes each. Check whether one end of each sits in the same box.',
 [S.COLORING]:d=>'Follow the strong links of '+d+', color them in two colors, then look for a square that sees both.',
 [S.ER]:d=>'Go box by box. Look for a box whose '+d+' notes all sit in one row and one column. Then find a strong link on '+d+' in line with one of them.'};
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
 // level 1 on one-digit skills: the board only has that digit's notes, so feedback matches what's shown
 // (hidden singles keep every note: a lone note would read as a naked single to the engine; the view hides the rest)
 const m=B.only&&t!==S.HIDDEN_SINGLE?B.m.map(v=>v&bit(B.only)):B.m;
 const x=position(t,{b:B.b.join(''),d:encodeNotes(B.b,m)},'drill');
 const task=newTask('spot',x,'spot');task.t=t;task.only=B.only;
 // the first few boards in each place say how to answer
 spotRun={t,board:B,task,lv,up:0,broke:false,mixed,how:progress.how[mixed?'keep':'spot']<HOW_BOARDS};
 const by=mixed?'keep':'spot';
 if(spot.seen?.n===spot.n&&spot.seen.by===by&&spot.seen.lv===lv)task.hint=spot.seen.hint??0;
 else spot.seen={n:spot.n,by,lv};
 if(A){
  task.sel=new Set(A.sel);
  if(A.st==='shown')revealTask(task);else spotJudge(task);
  Object.assign(task,{hint:A.hint,tries:A.tries,counted:A.counted});
  Object.assign(spotRun,{up:A.up,broke:A.broke});
 }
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
  const A=progress.lessons[R.t].attempts;A.push({ok:!!ok&&task.state==='right'&&!task.hint&&!task.tries&&S.spent!==S.n,time:Date.now()});
  if(A.length>60)A.shift();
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
 if(task.state!=='open'){const a={n:S.n,lv:R.lv,find:true,sel:[...task.sel],st:task.state,hint:task.hint,tries:task.tries,counted:!!task.counted,broke:R.broke,up:R.up};if(K)K.ans={id:IDS[R.t],...a};else S.ans=a}
 markPractice();save();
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
 if(!task.sel.size){task.issue=cap(spotTap(task.x.t))+' first.';return}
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
 return '<div class="spot-streak">'+(S.level>=3&&!R.up?'':spotDots(on,fresh))+'<p>'+text+'</p></div>';
}
function spotHtml(){
 const R=spotRun;
 if(!R)return '<section class="panel lesson summary-card"><h2>Nothing to practice yet</h2><p>Finish a lesson first.</p><div class="actions">'+btn('Back to skill map','home')+'</div></section>';
 if(R.enough)return spotEnoughHtml(R.t);
 const t=R.t,S=spotOf(t),task=R.task,x=task.x,B=R.board,mv=x.move,done=task.state!=='open',lv=R.lv;
 const v=boardView(task);
 if(B.only)v.only=B.only;
 v.keyLabel??='Key squares';
 if(done&&mv){mv.cut.forEach(c=>v.red.add(c.join(':')));if(mv.put)v.ghost=mv.put}
 const q=findLine(x);
 const only=B.only?'Only the '+B.only+' notes are showing.':'',how=R.how?cap(spotTap(t))+', then Check.':'';
 // the prompt stays after you answer, so the card (and the board under it on a phone) doesn't move
 const line=only||how?'<p class="prompt">'+[only,how].filter(Boolean).join(' ')+'</p>':'';
 const brief='<section class="panel lesson practice-brief task-card spot-card" id="task-card"><div class="eyebrow">'+(R.mixed?T[t].name+' · Level '+lv:'Spot practice'+(SPOT_ENOUGH[t]?'':' · Level '+lv))+'</div><h2 class="task-title">'+q+'</h2>'+line+spotStreakHtml()+'</section>';
 let resp;
 if(!done){
  const out=[btn(task.tries?'Check again':'Check','check'),
   task.hint<maxHint(task)?btn(task.hint?'Another hint':'Hint','hint','secondary'):btn('Show me the answer','reveal','secondary')];
  resp='<section class="panel lesson practice-response">'+feedbackHtml(task)+'<div class="actions spot-actions">'+out.join('')+'</div></section>';
 }else{
  const note=R.up&&R.mixed?'<p class="spot-note">'+T[t].name+': up to level '+R.up+'</p>'
   :R.broke?'<p class="spot-note">Your streak starts again.'+(R.mixed?'':' You stay on level '+S.level+'.')+'</p>'
   :task.state==='right'&&!task.counted?'<p class="spot-note">'+(task.hint?'Boards with a hint don’t count toward your streak.':'Only right first time counts toward your streak.')+'</p>':'';
  // a level up adds its own card under the answer, with Next board and Stay
  const up=R.up&&!R.mixed?'<section class="panel lesson spot-up" role="status"><div class="spot-up-head"><div class="spot-badge"><span><small>Level</small>'+R.up+'</span></div><div><h2>Level up!</h2><p>'+spotUpText(t,R.up)+'</p></div></div><div class="actions">'+btn('Next board','spot-next')+'<button class="spot-stay" data-a="spot-stay">Stay on level '+(R.up-1)+'</button></div></section>':'';
  // naked singles, two right: the card that ends their Spot practice takes the place of Next board
  const enough=!R.mixed&&spotDone(t)?spotEnoughHtml(t):'';
  resp='<section class="panel lesson practice-response">'+feedbackHtml(task).replace(/<\/div>$/,note+'</div>')+(up||enough?'':'<div class="actions">'+btn('Next board','spot-next')+'</div>')+'</section>'+up+enough;
 }
 return '<div class="studio practice spot-practice" data-key="spot-'+(R.mixed?'keep-':'')+t+'-'+S.n+'">'+brief+'<div class="board-wrap practice-board">'+boardHtml(v)+'</div><div class="spot-answer">'+resp+'</div></div>';
}
// The card that ends a skill's Spot practice (naked singles, after two right), with the way back to the skill map.
const spotEnoughHtml=t=>'<section class="panel lesson spot-up spot-enough" role="status"><div class="spot-up-head"><div class="spot-badge spot-badge-tick" aria-hidden="true">'+tickSvg+'</div><div><h2>You’ve got this one</h2><p>You’ll meet '+skillRef(t)+' in every puzzle, so their Spot practice ends here. They leave Keep sharp too.</p></div></div><div class="actions">'+btn('Back to skill map','home')+'</div></section>';
// Spot practice buttons. Returns true when it handled the action.
function spotAction(id){
 const R=spotRun;
 if(!R||!(page==='keep'&&R.mixed||page==='lesson'&&!R.mixed&&progress.lessons[lesson].stage==='spot'))return false;
 if(R.enough)return false;
 const task=R.task,S=spotOf(R.t),A=R.mixed?keepOf().ans:S.ans;
 if(id==='spot-next'){spotNext();return true}
 if(id==='spot-stay'&&R.up&&!R.mixed){S.level=R.up-1;R.up=0;if(A)A.up=0;save();return true}
 if(task.state!=='open')return false;
 if(id==='hint'&&task.hint<maxHint(task)){
  S.spent=S.n;
  task.hint++;task.fb=null;
  S.seen.hint=task.hint;
  save();return true;
 }
 if(id==='reveal'){revealTask(task);spotScore(task,false);return true}
 return false;
}
