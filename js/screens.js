// Screens: task screen, header, home (skill map), lesson page, intro, summary and Apply pages.
'use strict';
/* ============================================================
   Task screen (Learn / Drill / Mastery / Review)
   ============================================================ */
function choicesHtml(task){
 const locked=task.state!=='open';
 const radio=(items,action,active,label)=>'<div class="choices radio-choices" role="radiogroup" aria-label="'+label+'">'+items.map(([val,txt,right])=>{
  const on=active===val;
  const st=locked&&right?' correct-choice':locked&&on?' wrong-choice':'';
  return '<button class="choice'+(on?' on':'')+st+'" role="radio" aria-checked="'+on+'" data-a="'+action+':'+val+'"'+(locked?' disabled':'')+'><span class="radio-mark" aria-hidden="true"></span><span>'+txt+'</span></button>';
 }).join('')+'</div>';
 if(task.kind==='explain')return radio(task.opts.all.map((o,k)=>[k,escapeHtml(o.text),o.right]),'choice',task.choice,'Choose a reason');
 if(task.kind==='spot'){const has=task.x.kind!=='none'&&!!task.x.move;return radio([[1,'Yes',has],[0,'No',!has]],'yes',task.yes,'Is there a move?')}
 if(task.kind==='order'){
  const live=logicOrder.filter(k=>movesFor(task.x.b,task.x.m,k).length);
  return '<div class="choices tech-grid" role="radiogroup" aria-label="Choose a technique">'+logicOrder.map(k=>{
   const on=task.pick===k,right=locked&&live.includes(k);
   return '<button class="choice tech-choice'+(on?' on':'')+(right?' correct-choice':locked&&on?' wrong-choice':'')+'" role="radio" aria-checked="'+on+'" data-a="pick:'+k+'"'+(locked?' disabled':'')+'><span class="radio-mark" aria-hidden="true"></span><span>'+familyName[k]+'</span></button>';
  }).join('')+'</div>';
 }
 return '';
}
function inputHtml(task){
 const {kind,x,state}=task;
 if(state!=='open')return '';
 if(kind==='place'){
  const ready=task.cell>=0;
  return '<div class="pad-label">'+(ready?'Choose the digit for the selected square':'Tap a square first')+'</div>'+padHtml({on:new Set(task.digit?[task.digit]:[]),allowed:ready?null:new Set()});
 }
 if(kind==='notes')return '<div class="pad-label">Notes for the gold square</div>'+padHtml({on:task.notes,label:'Notes'});
 if(kind==='notesMulti')return '<div class="pad-label">Notes for the selected square</div>'+padHtml({on:task.notesBy[task.cell],label:'Notes'});
 if(kind==='cut'){
  const i=task.cell,ns=i>=0?values(x.m[i]):[];
  if(i<0||!ns.length)return '<div class="erase-sheet erase-empty">Tap a square that has notes.</div>';
  const on=new Set(ns.filter(d=>task.cuts.has(i+':'+d)));
  return '<div class="erase-sheet" role="group" aria-label="Erase notes"><div class="erase-head"><strong>Erase from the selected square</strong><span>'+task.cuts.size+' marked in total</span></div>'+padHtml({digits:ns,on,cls:'erase-pad',label:'Notes in this square'})+'</div>';
 }
 return '';
}
function stepLabel(task){
 if(task.mode==='learn'){
  const L=progress.lessons[learn.t],steps=learn.steps,st=steps[L.step];
  const per=lessonKinds(learn.t).length;
  return 'Example '+(st.example+1)+' of 3'+(per>1?' · Step '+(lessonKinds(learn.t).indexOf(st.kind)+1)+' of '+per:'');
 }
 const s=session;
 const name=s.mode==='mastery'?'Mastery check':s.mode==='review'?'Review · '+T[task.t].name:'Drill';
 return name+' · '+((task.qi??s.i)+1)+' of '+s.plan.length+(task.retry?' · Similar question':'')+(viewing(task)?' · Looking back':'');
}
function taskActions(task){
 const learnMode=task.mode==='learn',open=task.state==='open';
 const out=[];
 if(open&&!viewing(task)){
  out.push(btn(task.tries?'Check again':'Check','check'));
  const hints=learnMode||session?.mode!=='mastery';
  if(hints)out.push(task.hint<maxHint(task)?btn(task.hint===0?'Hint':'Another hint','hint','secondary'):btn('Show me the answer','reveal','secondary'));
  else if(task.tries)out.push(btn('Show me the answer','reveal','secondary'));
 }else if(learnMode){
  const L=progress.lessons[learn.t],last=L.step>=learn.steps.length-1;
  out.push(last?btn('Start drills','stage:drill'):btn('Next','learn-next'));
 }else if(viewing(task)){
  const s=session,last=s.view>=s.hist.length-1;
  out.push(btn(!last?'Next':s.task?'Back to current question':'Back to results','drill-fwd'));
  out.push(btn('Previous','drill-back','secondary',s.view===0));
 }else{
  const missed=task.state!=='right'||task.tries>0;
  if(missed&&!task.retry&&session.mode!=='mastery')out.push(btn('Try a similar one','retry'));
  out.push(btn(session.i+1>=session.plan.length?'See results':'Next question','next',missed&&!task.retry&&session.mode!=='mastery'?'secondary':''));
 }
 if(learnMode&&progress.lessons[learn.t].step>0)out.push(btn('Back','learn-back','ghost'));
 if(!learnMode&&!viewing(task)&&session?.hist.length)out.push(btn('Previous question','drill-back','ghost'));
 return '<div class="actions">'+out.join('')+'</div>';
}
function feedbackHtml(task){
 const fb=task.fb;
 let h='';
 if(task.hint>0&&task.state==='open')h+='<div class="notice hint-note" role="status"><strong>'+(task.hint===1?'Where to look':'Hint '+task.hint+' of 3')+'</strong><p>'+escapeHtml(hintText(task))+'</p></div>';
 if(task.issue)h+='<div class="notice try" role="status"><p>'+task.issue+'</p></div>';
 if(fb)h+='<div class="notice '+(fb.ok?'good':task.state==='shown'?'shown':'try')+'" role="status">'+(fb.title?'<strong>'+fb.title+'</strong>':'')+(fb.text?'<p>'+escapeHtml(fb.text)+'</p>':'')+''+'</div>';
 return h;
}
function taskScreen(task){
 const v=boardView(task),p=promptFor(task);
 const t=task.x.t;
 v.keyLabel??=t===0?'Blocking digits':t===1||t===4?'Gold square':['cut','explain'].includes(task.kind)?'The pattern':'Key squares';
 if(task.kind==='place'&&task.mode==='learn')v.missLabel='This square';
 if(task.state==='shown')v.missLabel='The answer';
 if((t===11||t===17)&&task.kind==='find'&&task.mode==='learn'&&task.example===0)v.missLabel='Pivot';
 const choiceKind=['explain','spot','order'].includes(task.kind);
 const key='task-'+hash(task.x.id+task.kind+(task.retry?'r':''));
 const boardCol='<div class="board-wrap practice-board">'+boardHtml(v)+inputHtml(task)+'</div>';
 const head='<div class="eyebrow">'+stepLabel(task)+'</div>';
 if(choiceKind){
  return '<div class="studio practice" data-key="'+key+'"><section class="panel lesson practice-brief task-card" id="task-card">'+head+'<h2 class="task-title'+(task.kind==='explain'?' explain-question':'')+'">'+(task.kind==='explain'?p.title:escapeHtml(p.text))+'</h2></section>'+boardCol+'<section class="panel lesson practice-response">'+choicesHtml(task)+feedbackHtml(task)+taskActions(task)+'</section></div>';
 }
 // digit-pad tasks keep the side pad column for the whole task, so the panel doesn't jump once the pad goes after Check
 const padKind=['place','notes','notesMulti','cut'].includes(task.kind);
 return '<div class="studio practice'+(padKind?' numpad-side':'')+'" data-key="'+key+'"><section class="panel lesson practice-brief task-card" id="task-card">'+head+'<p class="prompt">'+escapeHtml(p.text)+'</p></section>'+boardCol+'<section class="panel lesson practice-response">'+feedbackHtml(task)+taskActions(task)+'</section></div>';
}

/* ============================================================
   Pages
   ============================================================ */
const moon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.4A8.6 8.6 0 0 1 9.6 3.5 8.6 8.6 0 1 0 20.5 14.4Z"/></svg>';
const sun='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M20 4l-2 2M6 18l-2 2"/></svg>';
const stageNames={learn:'Learn',drill:'Drill',apply:'Apply',spot:'Spot practice',mastery:'Mastery round'};
const stageTabs=['learn','drill','apply','spot'];
function headerHtml(){
 const cur=page==='lesson'?'home':page;
 return '<button class="brand" data-a="home"><span class="logo" aria-hidden="true">'+'<i></i>'.repeat(9)+'</span>Gridschool</button><nav class="nav" aria-label="Main">'+[['home','Learn'],['play','Play']].map(([id,name])=>'<button data-a="'+id+'" class="'+(cur===id?'current':'')+'"'+(cur===id?' aria-current="page"':'')+'>'+name+'</button>').join('')+'</nav>'+'<button class="theme" data-a="theme" aria-label="Toggle dark mode" title="Toggle dark mode">'+(progress.theme==='dark'?sun:moon)+'</button>';
}
function resumeInfo(){
 const t=progress.last?.t??ORDER.find(k=>!progress.lessons[k].mastered)??0;
 const L=progress.lessons[t];
 const st=lessonSteps(t)[Math.min(L.step,lessonSteps(t).length-1)];
 const where=L.stage==='learn'?(st.type==='intro'?'Learn: the walkthrough':'Learn: example '+(st.example+1)+' of 3'):stageNames[L.stage];
 return {t,where};
}
// Home "Continue" card: the skill's icon, where you are in Learn / Drill / Apply, and a button that says what's next.
function continueCard(t){
 const L=progress.lessons[t];
 const started=L.seen||L.step>0||L.attempts.length||L.stage!=='learn';
 const label=L.mastered?'Practise again':started?'Jump back in':'Let’s go';
 return '<section class="panel dash-card dash-continue" data-a="lesson:'+t+'" style="--hue:'+lvColor(t)+'"><div class="continue-text"><div class="eyebrow">Continue</div><h2>'+T[t].name+'</h2>'+
  '<p class="continue-tag">'+T[t].tag+'</p>'+btn(label,'lesson:'+t)+'</div><div class="continue-art" aria-hidden="true"><span class="continue-icon">'+iconSvg(t)+'</span><b class="blob b1">'+(t%9+1)+'</b><b class="blob b2">'+((t+4)%9+1)+'</b><b class="blob b3">'+((t+7)%9+1)+'</b></div></section>';
}
function homeHtml(){
 const r=resumeInfo(),due=dueCount(),mastered=progress.lessons.filter(L=>L.mastered).length;
 const all=progress.lessons.flatMap(L=>L.attempts);
 const statusCls={'Not started':'status-new','Learning':'status-learning','Mastered':'status-mastered'};
 return '<div class="dash-top">'+
  continueCard(r.t)+
  (all.length?'<section class="panel dash-card dash-review"><div class="eyebrow">Today’s review</div><h2>'+(due?cap(numWord(due))+' '+plural(due,'skill')+' to review':'All caught up')+'</h2><p>'+(due?REVIEW_LEN+' quick questions on the skills that need another look.':REVIEW_LEN+' mixed questions from skills you’ve practised keep them fresh.')+'</p>'+btn(due?'Start review':'Practise a mix',due?'review-due':'review-mix','secondary')+'</section>':'')+
 '</div>'+
 '<section class="section"><div class="section-head"><h2 class="map-title"><span>Skill map</span></h2><div class="map-stats"><span class="stat-chip">'+mastered+' / '+N+' mastered</span>'+(streak()?'<span class="stat-chip">'+streak()+' day streak</span>':'')+'</div></div><div class="skill-groups">'+
 GROUPS.map(([name,blurb,ks],g)=>{const done=ks.filter(k=>progress.lessons[k].mastered).length;const shut=progress.folded.includes(name);return '<div class="skill-group lv-'+g+(shut?' folded':'')+'"><h3 class="group-title"><button class="lv-toggle" data-a="fold:'+g+'" aria-expanded="'+!shut+'"><b class="lv-num" aria-hidden="true">'+(g+1)+'</b><span class="lv-name"><strong>'+name+'</strong><small>'+blurb+'</small></span><i class="lv-count">'+done+' / '+ks.length+'</i><svg class="lv-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></h3><div class="skills skill-grid"'+(shut?' hidden':'')+'>'+ks.map(k=>{const x=T[k],st=status(k);return '<button class="skill'+(k===r.t?' learning':'')+'" data-a="lesson:'+k+'">'+(k===r.t&&st==='Not started'?'<em class="skill-next">Up next</em>':'')+'<span class="skill-icon">'+iconSvg(k)+'</span><span class="skill-text"><strong>'+x.name+'</strong><small>'+x.tag+'</small></span><span class="skill-status '+statusCls[st]+'">'+st+'</span></button>'}).join('')+'</div></div>'}).join('')+
'</div></section>'+footHtml();
}
function prereqHtml(t){
 const pre=T[t].builds.filter(k=>!progress.lessons[k].mastered);
 if(!pre.length)return '';
 return '<p class="prereq-note">Builds on '+pre.map(k=>'<button class="text-button" data-a="lesson:'+k+'">'+T[k].name+'</button>').join(' and ')+'. Worth a look first if it’s new to you.</p>';
}
function lessonHtml(){
 const t=lesson,L=progress.lessons[t];
 const compact=L.stage!=='learn'||progress.lessons[t].step>0;
 const head='<div class="lesson-head"><button class="back-btn" data-a="home">'+chev(-1)+'Skill map</button></div><h1 class="page-title skill-title'+(compact?' compact':'')+'" style="--lv:'+lvColor(t)+'"><span>'+T[t].name+'</span></h1>'+'<div class="stage-row">'+(L.mastered?'<span class="mastered-chip">Mastered ✓</span>':toMasterHtml(t))+'<div class="stage-tabs"><div class="trail lesson-trail" role="tablist" aria-label="Lesson stages">'+stageTabs.filter(s=>(s!=='apply'||hasApply(t))&&(s!=='spot'||hasSpot(t))).map(s=>{const on=s===L.stage||s==='drill'&&L.stage==='mastery';return '<button role="tab" class="'+(on?'active':'')+'" aria-selected="'+on+'" data-a="stage:'+s+'">'+stageNames[s]+'</button>'}).join('')+'</div>'+spotChip(t)+'</div></div>'+(L.stage==='learn'?prereqHtml(t):'');
 let body='';
 if(L.stage==='learn')body=learn.task?taskScreen(learn.task):introHtml(t);
 if(L.stage==='drill'||L.stage==='mastery')body=shownTask(session)?taskScreen(shownTask(session)):summaryHtml();
 if(L.stage==='apply')body=applyHtml();
 if(L.stage==='spot')body=spotHtml();
 return head+body;
}
function introHtml(t){
 if(!tut||tut.t!==t)setTimeout(()=>{tutStart(t);render()},0);
 const T0=tut&&tut.t===t?tut:{x:position(t,pool(t,'drill')[pool(t,'drill').length-1],'drill'),k:0,frames:[{cap:'',fx:()=>{}}],playing:false};
 const x=T0.x;
 const v=blankView([...x.b],x.m?[...x.m]:emptyNotes());v.gone=new Set();v.clickable=new Set();if(t===0)v.m=emptyNotes();
 for(let k=0;k<=T0.k;k++)T0.frames[k]?.fx(v);
 const fr=T0.frames[T0.k];
 if(fr?.rot)turnView(v);
 v.dim=fr?.dim??true;
 v.keyLabel=t===0?'Blocking digits':t===13?'The two ends':'The pattern';
 const done=T0.k===T0.frames.length-1;
 const many=T0.frames.length>14;
 const dots=T0.frames.map((_,k)=>'<button class="tut-dot'+(k===T0.k?' on':k<T0.k?' past':'')+'" data-a="tut-go:'+k+'" aria-label="Step '+(k+1)+'"></button>').join('');
 const playLabel=T0.playing?'Pause':done?'Play again from the start':'Play on its own';
 const playIcon=T0.playing?'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
  :done?'<svg class="tut-replay-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M5 3.5v4.2h4.2"/></svg>'
  :'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
 const play='<button class="tut-play" data-a="'+(T0.playing?'tut-pause':done?'tut-replay':'tut-play')+'" aria-label="'+playLabel+'" title="'+playLabel+'">'+playIcon+'</button>';
 const back='<button class="tut-nav tut-back" data-a="tut-step:-1"'+(T0.k===0?' disabled':'')+'>'+chev(-1)+'<span>Back</span></button>';
 const next=done?'<button class="tut-nav tut-next" data-a="learn-next"><span>Try it yourself</span>'+chev(1)+'</button>':'<button class="tut-nav tut-next" data-a="tut-step:1"><span>Next</span>'+chev(1)+'</button>';
 const player='<div class="tut-player"><div class="tut-screen">'+boardHtml(v,{legend:false})+'</div><div class="tut-caption'+(fr?.short?' tut-short':'')+'" data-key="cap-'+T0.k+(T0.playing?'p':'')+'" style="--dur:'+tutDuration(t,fr,T0.k)+'ms">'+(T0.playing&&!done?'<i class="tut-timer"></i>':'')+'<span class="tut-step">'+(T0.k+1)+'/'+T0.frames.length+'</span><span class="tut-text">'+capHtml(fr.cap)+'</span></div><div class="tut-controls">'+back+next+play+'</div><div class="tut-dots'+(many?' tut-dots-many':'')+'" role="group" aria-label="Steps">'+dots+'</div></div>';
 return '<div class="studio practice intro" data-key="intro-'+t+'"><div class="board-wrap practice-board">'+player+'</div><section class="panel lesson task-card intro-card"><div class="eyebrow">How it works</div><h2 class="task-title">'+T[t].tag+'</h2><p>'+T[t].intro[0]+'</p><details class="intro-more"><summary>Read more</summary>'+T[t].intro.slice(1).map(p=>'<p>'+p+'</p>').join('')+'<p class="tip"><strong>Tip.</strong> '+T[t].tip+'</p></details><div class="actions">'+btn('Try it yourself','learn-next')+'</div></section></div>';
}
const applyGoLabel=t=>applyNeed(t)===1?'Try the Apply puzzle':applySolved(t)?'Back to the Apply puzzles':'Try the Apply puzzles';
function summaryHtml(){
 const s=session;
 if(!s)return '';
 const mastery=s.mode==='mastery',total=s.plan.length,L=progress.lessons[s.t],passed=s.correct>=MASTERY_PASS;
 const nextSkill=btn('Next skill','lesson:'+nextLesson(s.t));
 let title,msg,next;
 if(s.mode==='review'){title='Review complete';msg='Anything you missed will come back in a later review.';next=btn('Back to skill map','home')}
 else if(mastery&&passed){
  title=L.mastered?'Skill mastered':'Mastery round passed';
  const left=applyNeed(s.t)-applySolved(s.t);
  msg=L.mastered?'Great work. It now shows as Mastered on your skill map and will come back in review now and then.':applyNeed(s.t)===1?'One step left: solve the Apply puzzle to master '+skillRef(s.t)+'.':'One step left: solve '+numWord(left)+(applySolved(s.t)?' more':'')+' Apply '+plural(left,'puzzle')+' to master '+skillRef(s.t)+'.'+(applySolved(s.t)?' You’ve solved '+numWord(applySolved(s.t))+' of '+numWord(applyNeed(s.t))+'.':'');
  next=L.mastered?nextSkill+btn('Back to skill map','home','secondary'):btn(applyGoLabel(s.t),'stage:apply');
 }else if(mastery){
  title='Not quite yet';msg='You need '+MASTERY_PASS+' of '+total+' right first time. Practise a round with hints, then try again.';
  next=btn('Practise a round','stage:drill')+btn('Try the mastery round again','stage:mastery','secondary');
 }else{
  title='Drill complete';msg='Your answers are saved, and anything you missed will come back in review.';
  next=!applyMet(s.t)?btn(applyGoLabel(s.t),'stage:apply')+(L.passed?'':btn('Take the mastery round','stage:mastery','secondary'))
   :!L.passed?btn('Take the mastery round','stage:mastery')+btn('Practise another round','stage:drill','secondary')
   :nextSkill+btn('Practise another round','stage:drill','secondary');
 }
 const back=s.hist?.length?btn('Look back at your answers','drill-view','ghost'):'';
 return '<section class="panel lesson summary-card'+(passed&&mastery?' celebrate':'')+'"><div class="eyebrow">'+s.correct+' of '+total+' right first time</div><h2>'+title+'</h2><p>'+msg+'</p><div class="actions">'+next+back+'</div></section>';
}
// A skill's name inside a sentence: "naked singles", but "X-Wing" and "Simple Colouring" keep their capitals.
const skillRef=t=>/[A-Z]/.test(T[t].name.slice(1))||!T[t].name.includes(' ')?T[t].name:T[t].name.toLowerCase();
const applyPlural={5:'naked groups',6:'hidden groups',7:'pointing pairs',8:'box/line reductions',9:'X-Wings',10:'Swordfish',11:'XY-Wings',14:'Skyscrapers',15:'Two-String Kites',16:'Simple Colouring chains',17:'XYZ-Wings'};
// What's left to master a skill: the mastery round, and Apply puzzles solved.
function toMasterHtml(t){
 const L=progress.lessons[t];
 if(L.mastered||!hasApply(t))return '';
 const n=Math.min(applySolved(t),applyNeed(t)),met=applyMet(t);
 const chip=(on,text)=>'<span class="tm-chip'+(on?' tm-done':'')+'">'+text+(on?' ✓':'')+'</span>';
 return '<div class="to-master"><span class="tm-label">To master</span>'+chip(L.passed,'Mastery round')+chip(met,'Apply: '+n+' of '+applyNeed(t)+' solved')+'</div>';
}
// Buttons once an Apply puzzle is solved: whatever is left to master the skill comes first.
function applyNext(t){
 const L=progress.lessons[t],more=pool(t,'apply').length>1;
 const another=kind=>more?btn('Next puzzle','apply-next',kind):'';
 if(L.mastered)return btn('Next skill','lesson:'+nextLesson(t))+another('secondary');
 if(!applyMet(t))return another('')+(L.passed?'':btn('Take the mastery round','stage:mastery','secondary'));
 return btn('Take the mastery round','stage:mastery')+another('secondary');
}
// "Puzzle 2 of 5" with previous and next, and a dot per puzzle that turns green once it's solved.
function applyNavHtml(t){
 const ps=pool(t,'apply'),n=ps.length,k=applyIndex(t);
 if(n<2)return '';
 const dots=ps.map((p,j)=>'<i class="apply-dot'+(applyIsSolved(t,p)?' solved':'')+(j===k?' current':'')+'"></i>').join('');
 const solved=ps.filter(p=>applyIsSolved(t,p)).length;
 return '<div class="apply-nav"><button class="apply-step" data-a="apply-go:-1" aria-label="Previous puzzle">'+chev(-1)+'</button><span class="apply-count">Puzzle '+(k+1)+' of '+n+'</span><button class="apply-step" data-a="apply-go:1" aria-label="Next puzzle">'+chev(1)+'</button><span class="apply-dots" role="img" aria-label="'+solved+' of '+n+' solved">'+dots+'</span></div>';
}
function applyIntro(t){
 if(t===0)return 'Fill in every empty square using scanning. Tap a square, then a digit.';
 if(t===2)return 'Solve this puzzle using naked singles: find a square with one note left, place it, repeat.';
 if(t===3)return 'Solve this puzzle using hidden singles: find a digit with only one home in a row, column or box.';
 if(t===4)return 'Solve it with singles. Your notes won’t tidy themselves: after each digit you place, erase the notes it rules out.';
 if(t===12)return 'Solve this puzzle. Singles first; when they run out, find the pattern that unlocks the next one.';
 return 'Solve this puzzle. You’ll need '+spotName[t]+' more than once, along with skills you already know.';
}
function applyHtml(){
 const s=solve,t=lesson;
 if(s.empty)return '<section class="panel lesson summary-card"><h2>No Apply puzzle yet</h2><p>Go straight to the mastery round.</p><div class="actions">'+btn('Take the mastery round','stage:mastery')+'</div></section>';
 if(s.multi){
  const task=s.multi;
  const v=boardView(task);v.keyLabel='Squares to fill in';
  return '<div class="studio practice numpad-side" data-key="apply-'+t+'-'+s.idx+'"><section class="panel lesson practice-brief task-card"><div class="eyebrow">Apply · '+task.cells.length+' squares</div><p class="prompt">Write the notes for every gold square. Tap a square, then tap its digits. Check when you’re done.</p>'+applyNavHtml(t)+'</section><div class="board-wrap practice-board">'+boardHtml(v)+inputHtml(task)+'</div><section class="panel lesson practice-response">'+feedbackHtml(task)+(task.state==='open'?'<div class="actions">'+btn('Check','check')+'</div>':'<div class="actions">'+applyNext(t)+'</div>')+'</section></div>';
 }
 const v=blankView(s.b,t===0?emptyNotes():s.m.map((x,i)=>s.b[i]?0:x));
 v.given=s.given;v.active=s.sel;v.placed=s.placed;v.clickable=s.done?new Set():null;
 const M=s.msg?.marks||{};
 // while the coach points at a gold (or green) square, the selection's tints step aside so that colour stands out
 if(M.key?.length||M.answer?.length)v.quietSel=true;
 else if(s.sel>=0){v.peers=new Set(peers[s.sel]);if(s.b[s.sel])v.same=new Set(cells.filter(i=>s.b[i]===s.b[s.sel]))}
 (M.bad||[]).forEach(i=>v.bad.add(i));(M.miss||[]).forEach(i=>v.miss.add(i));(M.key||[]).forEach(i=>v.key.add(i));(M.answer||[]).forEach(i=>v.answer.add(i));(M.red||[]).forEach(id=>v.red.add(id));(M.badNotes||[]).forEach(id=>v.badNotes.add(id));v.outline=M.outline||[];
 v.stale=new Set(M.stale||[]);
 v.keyLabel=M.keyLabel||'The pattern';v.missLabel='Needs tidying';
 const empty=s.b.filter(n=>!n).length;
 const erase=s.mode==='erase'&&t!==0;
 const allowed=s.sel>=0&&!s.b[s.sel]?new Set(erase?values(s.m[s.sel]):digits):new Set();
 const toolsBar=t===0?'':'<div class="mode-switch" role="radiogroup" aria-label="Input mode"><button role="radio" aria-checked="'+!erase+'" class="toggle'+(!erase?' on':'')+'" data-a="solve-mode:place">Place a digit</button><button role="radio" aria-checked="'+erase+'" class="toggle'+(erase?' on':'')+'" data-a="solve-mode:erase">Erase a note</button></div>';
 const tidy=selfTidy(t)&&t!==4?'<p class="apply-tidy">Notes don’t tidy themselves: when you place a digit, erase the notes it rules out.</p>':'';
 const msg=s.msg?'<div class="notice '+(s.msg.tone==='try'?'try':'')+'" role="status"><p>'+escapeHtml(s.msg.text)+'</p></div>':'';
 const L=progress.lessons[t];
 const used=t===12?'You put your skills together to solve a whole puzzle.':'You used '+(applyPlural[t]??skillRef(t).replace(/^[A-Z](?=[a-z])/,c=>c.toLowerCase()))+' to solve a whole puzzle.';
 const left=L.mastered?' Skill mastered!':!applyMet(t)?' Apply: '+applySolved(t)+' of '+applyNeed(t)+' solved.':L.passed?'':' Last step: the mastery round.';
 const doneCard=s.done?'<div class="notice good celebrate" role="status"><strong>Solved!</strong><p>'+(s.mistakes?cap(numWord(s.mistakes))+' wrong '+plural(s.mistakes,'digit')+' along the way. ':'No wrong digits. ')+used+left+'</p></div>':'';
 const actions=s.done?applyNext(t):btn(s.hint===0?'Hint':s.hint===1?'Where?':s.hint===2?'Show the logic':'Make the move','solve-hint','secondary')+btn('Start over','apply-reset','ghost');
 return '<div class="studio practice numpad-side" data-key="apply-'+t+'-'+s.idx+'"><section class="panel lesson practice-brief task-card"><div class="eyebrow">Apply · '+(s.done?'Solved':empty+' empty '+plural(empty,'square'))+'</div><p class="prompt">'+applyIntro(t)+'</p>'+tidy+applyNavHtml(t)+'</section><div class="board-wrap practice-board">'+boardHtml(v)+(s.done?'':toolsBar+padHtml({allowed,label:erase?'Erase a note':'Place a digit',cls:erase?'erase-mode':''}))+'</div><section class="panel lesson practice-response">'+msg+doneCard+'<div class="actions">'+actions+'</div></section></div>';
}
