// The fixed list of screens look-diff records, in order. Each step runs in the page through the app's own globals
// and action() codes (never class names, so a class rename can't break the driving), then look-diff advances the
// fake clock a little and records the screen under the step's name. A step named null sets something up without
// recording. A step is [name, fn, arg, {advance: ms of fake time after it (default 250), until: a page check to
// wait for (async work such as the backup code)}]. Steps build on each other, so keep the order stable: adding a
// step only adds a screen. The globals used here (action, render, openLesson, enterStage, buildDrillTask, tut,
// session, solve, game, progress, ...) are the app's own; if a refactor renames one, the step fails and compare
// reports it as a step error.

// In-page helpers, installed after the page loads: answer the current question right or wrong (the test knows
// the answer, the screen doesn't show it).
export function helpers(){
  window.R=()=>render();
  window.answerRight=task=>{const x=task.x,k=task.kind,mv=x.move;
    if(k==='find'||k==='spot'&&spotTaps(x.t)){if(mv)task.sel=new Set(findTarget(x.t,mv))}
    else if(k==='spot')task.yes=(x.kind!=='none'&&mv)?1:0;
    if(k==='place'){task.cell=mv.put[0];task.digit=mv.put[1]}
    if(k==='notes')task.notes=new Set(x.notes);
    if(k==='notesMulti')for(const i of task.cells)task.notesBy[i]=new Set(values(candidates(x.b)[i]));
    if(k==='cut')task.cuts=new Set(mv.cut.map(c=>c.join(':')));
    if(k==='explain')task.choice=task.opts.all.findIndex(o=>o.right);
    if(k==='order')task.pick=x.answer??logicOrder.find(q=>movesFor(x.b,x.m,q).length)};
  window.answerWrong=task=>{const x=task.x,k=task.kind,mv=x.move;
    if(k==='find'||k==='spot'&&spotTaps(x.t)){const key=mv?findTarget(x.t,mv):[];const c=cells.find(i=>!x.b[i]&&!key.includes(i));task.sel=new Set([c])}
    else if(k==='spot')task.yes=(x.kind!=='none'&&mv)?0:1;
    if(k==='place'){if(x.t===18||x.t===19){task.cell=x.t===19?x.cell:cells.find(i=>!x.b[i]&&i!==mv.put[0]);task.digit=x.t===19?digits.find(d=>d!==mv.put[1]):mv.put[1]}else{task.cell=mv.put[0];task.digit=digits.find(d=>d!==mv.put[1])}}
    if(k==='notes')task.notes=new Set([...x.notes.slice(1),digits.find(d=>!x.notes.includes(d))]);
    if(k==='notesMulti')for(const i of task.cells)task.notesBy[i]=new Set([1]);
    if(k==='cut'){const keep=cells.flatMap(i=>values(x.m[i]||0).map(d=>i+':'+d)).find(id=>!mv.cut.some(c=>c.join(':')===id));task.cuts=new Set([keep])}
    if(k==='explain')task.choice=task.opts.all.findIndex(o=>!o.right);
    if(k==='order')task.pick=logicOrder.find(q=>!movesFor(x.b,x.m,q).length)};
  // a Practice question of one kind on the lesson's first board of that kind, inside a live round
  window.drillQ=(t,kind)=>{const L=progress.lessons[t];L.warm=true;if(page!=='lesson'||lesson!==t||L.stage!=='drill'||!session){openLesson(t,'drill')}
    if(!session||session.t!==t)throw new Error('no Practice round');
    if(!session.task){session=null;delete progress.sessions[drillKey(t,'drill')];enterStage('drill')}
    session.task=buildDrillTask(t,kind,kind==='spot-'?'none':'drill',0,'drill');session.task.qi=session.i;R()};
  window.mark=(fn)=>{const T0=currentTask();if(!T0)throw new Error('no question');fn(T0)};
  window.firstEmpty=b=>b.findIndex(n=>!n);
}

// One lesson: Watch (first, middle and last frame), the warm-up, Practice questions of the given kinds (open, then
// right; with feedback, the first kind also hinted twice, wrong and shown), a whole round and its summary, Use it,
// Spot practice
const lessonSteps=(t,{kinds,feedback,use,spot,summary})=>{
  const L='L'+t+'-';
  const s=[
    [L+'watch-first',t=>{openLesson(t,'learn');tutStart(t);tut.k=0;tut.playing=false;R()},t],
    [L+'watch-later',()=>{tut.k=Math.floor(tut.frames.length/2);tut.playing=false;R()}],
    [L+'watch-last',()=>{tut.k=tut.frames.length-1;tutRemember();R()}],
    // the warm-up: step 1, its hints, a wrong try, the answer, then right
    [L+'warm-1',t=>{const P=progress.lessons[t];Object.assign(P,{warm:false,drilled:false,passed:false,mastered:false,attempts:[],step:1});delete progress.sessions[drillKey(t,'drill')];session=null;enterStage('drill');R()},t],
    [L+'warm-1-empty-check',()=>{action('check')}],
    [L+'warm-1-hint',()=>{action('hint')}],
    [L+'warm-1-wrong',()=>{mark(answerWrong);action('check')}],
    [L+'warm-1-shown',()=>{action('reveal')}],
    [L+'warm-2-right',()=>{action('learn-next');mark(answerRight);action('check')}],
  ];
  // Practice: each question kind open and answered right; the first kind also wrong, hinted and shown
  kinds.forEach((k,j)=>{
    s.push([L+'q-'+k,([t,k])=>drillQ(t,k),[t,k]]);
    if(j===0&&feedback){
      s.push([L+'q-'+k+'-hint',()=>{action('hint')}]);
      s.push([L+'q-'+k+'-hint2',()=>{action('hint')}]);
      s.push([L+'q-'+k+'-wrong',()=>{mark(answerWrong);action('check')}]);
      s.push([L+'q-'+k+'-shown',()=>{action('reveal')}]);
      s.push([null,([t,k])=>drillQ(t,k),[t,k]]);
    }
    s.push([L+'q-'+k+'-right',()=>{mark(answerRight);action('check')}]);
  });
  if(summary){
    // a full round: the first question wrong then right, the rest right first time, the summary, then look back
    s.push([null,t=>{const P=progress.lessons[t];P.warm=true;delete progress.sessions[drillKey(t,'drill')];session=null;enterStage('drill');R()},t]);
    s.push([L+'round-q1-wrong',()=>{mark(answerWrong);action('check')}]);
    s.push([null,()=>{for(let g=0;g<20&&session.task;g++){const T0=currentTask();if(T0.state==='open'){answerRight(T0);check(T0)}sessionNext()}R()}]);
    s.push([L+'round-summary',()=>{R()}]);
    s.push([L+'round-look-back',()=>{action('drill-view')}]);
    s.push([L+'round-look-back-2',()=>{action('drill-fwd')}]);
  }
  if(use){
    s.push([L+'use',t=>{openLesson(t,'apply');R()},t]);
    s.push([L+'use-selected',()=>{const s=solve;if(s.multi){s.multi.cell=s.multi.cells[1];R();return}s.sel=firstEmpty(s.b);R()}]);
    s.push([L+'use-placed',()=>{const s=solve;if(s.multi){answerWrong(s.multi);action('check');return}action('pad:'+s.sol[s.sel])}]);
    s.push([L+'use-notes-on',()=>{const s=solve;if(s.multi||s.t===0)return;action('note-mode');s.sel=firstEmpty(s.b);R()}]);
    s.push([L+'use-ruled-out',()=>{const s=solve;if(s.multi||s.t===0)return;action('pad:'+digits.find(d=>!(s.m[s.sel]&bit(d))))}]);
    s.push([L+'use-notes-off',()=>{const s=solve;if(s.multi||s.t===0)return;action('note-mode')}]);
    s.push([L+'use-hint-1',()=>{if(!solve.multi)action('solve-hint')}]);
    s.push([L+'use-hint-2',()=>{if(!solve.multi)action('solve-hint')}]);
    s.push([L+'use-hint-3',()=>{if(!solve.multi)action('solve-hint')}]);
    s.push([L+'use-solved',()=>{const s=solve;if(s.multi){answerRight(s.multi);action('check');return}for(const i of cells)if(!s.b[i])solvePut(i,s.sol[i]);solveFinish();R()}]);
  }
  if(spot){
    s.push([L+'spot',t=>{const S=spotOf(t);Object.assign(S,freshSpot());openLesson(t,'spot');R()},t]);
    s.push([L+'spot-empty-check',()=>{action('check')}]);
    s.push([L+'spot-hint',()=>{action('hint')}]);
    s.push([L+'spot-wrong',()=>{mark(answerWrong);action('check')}]);
    s.push([L+'spot-shown',()=>{action('reveal')}]);
    s.push([L+'spot-next',()=>{action('spot-next')}]);
    s.push([L+'spot-right',()=>{mark(answerRight);action('check')}]);
    s.push([L+'spot-level-up',t=>{action('spot-next');const S=spotOf(t);S.streak=2;R();mark(answerRight);action('check')},t]);
    s.push([L+'spot-after-level-up',()=>{action('spot-next')}]);
  }
  return s;
};

export function steps(){
  const day=k=>{const d=new Date();d.setDate(d.getDate()-k);return d.toLocaleDateString('en-CA')};
  return [
    ['welcome',()=>{}],
    ['welcome-later',()=>{},null,{advance:2600}],
    ['welcome-restore',()=>{action('restore-open')}],
    ['welcome-restore-bad',()=>{document.querySelector('#restore-input').value='nope';action('restore')},null,{until:()=>!!backup.msg}],
    [null,()=>{action('settings-close')}],
    ['home-fresh',()=>{action('welcome-skip')}],
    ['home-progress',days=>{progress.days=days;
      for(const t of [0,18,19,1,2,3,4,5])Object.assign(progress.lessons[t],{mastered:true,passed:true,learned:true,drilled:true,seen:true,attempts:[{ok:true,time:Date.now()-9e8}]});
      Object.assign(progress.lessons[6],{seen:true,learned:true});save();action('home')},[day(0),day(1),day(2)]],
    ['home-folded',()=>{action('fold:0')}],
    ['home-unfolded',()=>{action('fold:0')}],
    // Basics: Hidden singles (place, find-like spot, why). Elimination: erase notes, yes or no. Full notes: notes.
    ...lessonSteps(3,{kinds:['place','spot+','explain'],feedback:true,use:true,spot:true,summary:true}),
    ...lessonSteps(4,{kinds:['spot+','spot-','cut'],feedback:true,use:false,spot:false,summary:false}),
    ...lessonSteps(1,{kinds:['notes','spot+'],feedback:false,use:true,spot:false,summary:false}),
    // Intermediate: Pointing pairs (find, erase notes, why)
    ...lessonSteps(7,{kinds:['find','cut','explain'],feedback:true,use:true,spot:true,summary:true}),
    // Advanced: X-Wing
    ...lessonSteps(9,{kinds:['find','cut'],feedback:true,use:true,spot:true,summary:false}),
    // Final step: Putting it together (what's next)
    ...lessonSteps(12,{kinds:['order'],feedback:true,use:true,spot:false,summary:true}),
    // Keep sharp, then the skill map with everything open
    ['keep',()=>{for(const t of [7,9])Object.assign(progress.lessons[t],{mastered:true,learned:true,drilled:true,passed:true});action('home');action('keep')}],
    ['keep-wrong',()=>{mark(answerWrong);action('check')}],
    ['keep-right',()=>{action('spot-next');mark(answerRight);action('check')}],
    ['keep-streak',()=>{keepOf().streak=3;R()}],
    ['home-later',()=>{action('home')}],
    // Play
    ['play-setup',()=>{game=null;progress.play.cur=[-1,-1,-1,-1];action('play')}],
    ['play-setup-free',()=>{action('play-pick:3');action('play-mode:free')}],
    ['play-game',()=>{action('play-pick:1');action('play-mode:coach');action('play-start')}],
    ['play-selected',()=>{clickCell(firstEmpty(game.data.b))}],
    ['play-placed',()=>{action('pad:'+game.solution[game.selected])}],
    ['play-mistake',()=>{const i=firstEmpty(game.data.b);clickCell(i);action('pad:'+digits.find(d=>d!==game.solution[i]))}],
    ['play-notes-on',()=>{action('erase');action('note-mode');const i=firstEmpty(game.data.b);clickCell(i);action('pad:1');action('pad:2');action('pad:5')}],
    ['play-notes-off',()=>{action('note-mode')}],
    ['play-hint-1',()=>{action('hint')}],
    ['play-hint-2',()=>{action('hint')}],
    ['play-coach',()=>{action('play-coach')}],
    ['play-hint-3',()=>{action('play-close');action('hint')}],
    ['play-why',()=>{action('play-close');const i=game.data.b.findIndex((n,i)=>n&&!game.given[i]);if(i>=0){clickCell(i);action('why')}}],
    ['play-pause',()=>{action('play-close');action('play-pause')}],
    ['play-new-sheet',()=>{action('play-resume');action('play-sheet')}],
    ['play-marks',()=>{action('play-close');progress.prefs.marks=true;save();action('mark-mode:corner');const i=firstEmpty(game.data.b);clickCell(i);action('pad:3');action('pad:4');action('mark-mode:center');action('pad:6');action('pad:7')}],
    ['play-marks-full-pad',()=>{action('mark-mode:center');for(const d of [1,2,5,8,9])action('pad:'+d)}],
    ['play-finish',()=>{progress.prefs.marks=false;save();editGame(s=>{for(const i of cells)s.b[i]=game.solution[i]});R()}],
    ['play-finish-hidden',()=>{action('play-hide-done')}],
    ['play-free',()=>{action('play-sheet');action('play-pick:0');action('play-mode:free');action('play-start')}],
    // Settings, Backup, About
    ['settings',()=>{action('settings')}],
    ['settings-backup',()=>{action('backup')},null,{until:()=>!!backup.code}],
    ['settings-backup-copied',()=>{backup.copied=true;R()}],
    ['settings-restore-pending',()=>{backup.pending=progress;R()}],
    ['settings-about',()=>{backup.pending=null;action('settings-main');action('about')}],
    ['settings-closed',()=>{action('settings-close')}],
  ];
}
