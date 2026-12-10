// Screens: task screen, header, home (skill map, Keep sharp), lesson page (path, walkthrough, round end, Use it).
'use strict';
/* ============================================================
   Task screen (warm-up, Practice rounds)
   ============================================================ */
function choicesHtml(task){
 const locked=task.state!=='open',missed=task.fb?.ok===false;
 const mark=(right,wrong)=>'<span class="radio-mark" aria-hidden="true">'+(right?'✓':wrong?'✕':'')+'</span>';
 const verdict=(right,wrong)=>right?'<span class="sr"> (correct)</span>':wrong?'<span class="sr"> (incorrect)</span>':'';
 const radio=(items,action,active,label)=>'<div class="choices radio-choices" role="radiogroup" aria-label="'+label+'">'+items.map(([val,txt,right])=>{
  const on=active===val;
  const correct=locked&&right,wrong=on&&!correct&&(locked||missed);
  const st=correct?' correct-choice':wrong?' wrong-choice':'';
  return '<button class="choice'+(on?' on':'')+st+'" role="radio" aria-checked="'+on+'" data-a="'+action+':'+val+'"'+(locked?' disabled':'')+'>'+mark(correct,wrong)+'<span>'+txt+verdict(correct,wrong)+'</span></button>';
 }).join('')+'</div>';
 if(task.kind==='explain')return radio(task.opts.all.map((o,k)=>[k,escapeHtml(o.text),o.right]),'choice',task.choice,'Choose a reason');
 if(task.kind==='order'){
  const live=logicOrder.filter(k=>movesFor(task.x.b,task.x.m,k).length);
  // in three sections (Singles, Intermediate, Advanced), each under a short heading, in the order you'd check them
  return '<div class="choices tech-grid" role="radiogroup" aria-label="Choose a technique">'+ORDER_SECTIONS.map(([name,ks])=>'<p class="tech-group-head">'+name+'</p>'+ks.map(k=>{
   const on=task.pick===k,right=locked&&live.includes(k),wrong=on&&!right&&(locked||missed);
   return '<button class="choice tech-choice'+(on?' on':'')+(right?' correct-choice':wrong?' wrong-choice':'')+'" role="radio" aria-checked="'+on+'" data-a="pick:'+k+'"'+(locked?' disabled':'')+'>'+mark(right,wrong)+'<span>'+skillName(k,'family')+verdict(right,wrong)+'</span></button>';
  }).join('')).join('')+'</div>';
 }
 return '';
}
// The keys for a question (digits, notes, erase), in one wrapper: on a phone it docks above the pinned bar (q-keys).
function inputHtml(task){const h=inputHtml0(task);return h?'<div class="q-keys">'+h+'</div>':''}
function inputHtml0(task){
 const {kind,x,state}=task;
 if(state!=='open')return '';
 if(kind==='place'){
  const ready=task.cell>=0;
  return '<div class="pad-label">'+(ready?'Choose the digit for the selected square':'Tap a square first')+'</div>'+padHtml({on:new Set(task.digit?[task.digit]:[]),allowed:ready?null:new Set(),clear:'pad:0',clearOff:!ready||!task.digit});
 }
 if(kind==='notes')return x.t===S.CENTER?'<div class="pad-label">Center marks for the purple square</div>'+padHtml({on:task.notes,label:'Center marks'}):'<div class="pad-label">Notes for the purple square</div>'+padHtml({on:task.notes,label:'Notes'});
 if(kind==='notesMulti')return '<div class="pad-label">Notes for the selected square</div>'+padHtml({on:task.notesBy[task.cell],label:'Notes'});
 if(kind==='cut'){
  const i=task.cell,ns=i>=0?values(x.m[i]):[];
  if(i<0||!ns.length)return '<div class="erase-sheet erase-empty">Tap a square that has notes.</div>';
  const on=new Set(ns.filter(d=>task.cuts.has(i+':'+d)));
  return '<div class="erase-sheet" role="group" aria-label="Erase notes"><div class="erase-head"><strong>Erase from this square</strong><span>'+task.cuts.size+' marked in total</span></div>'+padHtml({digits:ns,on,cls:'erase-pad',label:'Notes in this square'})+'</div>';
 }
 return '';
}
function stepLabel(task){
 if(task.mode==='learn'){const L=progress.lessons[warmup.t];return 'Warm-up · <span class="step-count">'+L.step+' of '+(warmup.steps.length-1)+'</span>'}
 const s=session;
 return 'Practice · <span class="step-count">'+((task.qi??s.i)+1)+' of '+s.plan.length+'</span>'+(task.retry?' · Another question':'')+(viewing(task)?' · Looking back':'');
}
// The action bar on every question screen (warm-up, Practice, Spot practice, Keep sharp, the Use it notes puzzle):
// three slots in a fixed order, the same everywhere. Back (a chevron, always there, off when there's nothing behind),
// Hint (the purple bulb) or Try another, then the main action (Check, Next...) filling the rest. Pinned to the bottom
// on phones, under the card on wider screens.
// Laptops with a pointer: one quiet line of keys under the column (css hides it everywhere else)
const keysLegendHtml=(play=false,hint=true)=>'<p class="v2-keys-legend" aria-hidden="true">'+kbdHint('1–9')+'digit '+kbdHint('←↑→↓')+'move '+(play?kbdHint('Space')+'pause '+kbdHint('Esc')+'close':(hint?kbdHint('H')+'hint ':'')+kbdHint('Esc')+'back')+'</p>';
function qbarHtml({back='',backLabel='Previous question',backOff=false,mid='',main=''}){
 // Spot practice gives no help (Skip in place of Hint), so its line leaves out H
 return keysLegendHtml(false,!/qbar-skip/.test(mid))+'<div class="qbar" role="group" aria-label="Question controls"><button class="button secondary qbar-back"'+(back?' data-a="'+back+'"':'')+' aria-label="'+backLabel+'"'+(backOff||!back?' disabled':'')+'>'+chev(-1)+'</button>'+
  '<div class="qbar-mid">'+mid+'</div><div class="qbar-main">'+((main.match(/<button/g)||[]).length>1?main:main.replace(/^<button class="button"([^>]*)>([^<]*)<\/button>/,'<button class="button"$1 aria-keyshortcuts="Enter">$2'+kbdHint('⏎')+'</button>'))+'</div></div>';
}
// The purple bulb names the next rung of the question's hint ladder: Hint (what to look for), Where? (the area
// outlined), Show me (one square marked), then Answer.
const QHINT_WORDS={look:'Hint',area:'Where?',one:'Show me'};
// a key hint after a label: a small keycap, shown on laptops with a pointer only (css: .v2-kbd)
const kbdHint=k=>'<kbd class="v2-kbd" data-k="'+k+'" aria-hidden="true"></kbd>';
const qHintBtn=(word,act)=>'<button class="button secondary play-hint-btn qbar-hint" data-a="'+act+'" aria-keyshortcuts="H">'+PLAY_ICONS.bulb+'<span>'+word+'</span>'+kbdHint('H')+'</button>';
function taskHintBtn(task){
 const r=hintRungs(task);
 return task.hint<r.length?qHintBtn(QHINT_WORDS[r[task.hint]]||'Hint','hint'):qHintBtn('Answer','reveal');
}
function taskActions(task){
 const learnMode=task.mode==='learn',open=task.state==='open',s=session;
 const lastWarm=learnMode&&progress.lessons[warmup.t].step>=warmup.steps.length-1;
 const bar={back:learnMode?'learn-back':'drill-back',backLabel:learnMode?'Previous step':'Previous question'};
 if(learnMode)bar.backOff=progress.lessons[warmup.t].step<=1;
 else if(viewing(task))bar.backOff=s.view===0;
 else bar.backOff=!s?.hist.length;
 if(open&&!viewing(task)){
  bar.mid=taskHintBtn(task);
  // a plain yes-or-no question splits the main slot into No and Yes; everything else (Find questions too) gets Check
  bar.main=task.kind==='spot'&&!spotTaps(task.x.t)?btn('No','spot-no')+btn('Yes','spot-yes'):btn('Check','check');
 }else if(learnMode){
  bar.main=lastWarm?btn('Start the round','warm-done'):btn('Next','learn-next');
 }else if(viewing(task)){
  const last=s.view>=s.hist.length-1;
  bar.main=btn(!last||s.task?'Next':'Results','drill-fwd');
 }else{
  const missed=task.state!=='right'||task.tries>0;
  if(missed&&!task.retry)bar.mid=btn('Try another','retry','secondary');
  bar.main=btn(s.i+1>=s.plan.length?'See results':'Next','next');
 }
 return qbarHtml(bar);
}
// Skip warm-up: a quiet link above the card's top-right corner (not once the last step is answered)
function warmSkipHtml(task){
 if(task.mode!=='learn')return '';
 const L=progress.lessons[warmup.t];
 if(L.step>=warmup.steps.length-1&&task.state!=='open')return '';
 return '<button class="warm-skip" data-a="warm-done">Skip warm-up</button>';
}
// The answer panel's fixed titles: "Right! …" (the praise after it), "Not quite", "Hint" (with a dot per step) and
// "Here it is". A close miss keeps its words in the text.
function panelTitle(fb,task){
 if(fb.ok){const t=(fb.title||'').replace(/^Right[.!]?\s*/,'');return 'Right!'+(t?' '+t:'')}
 if(task.state==='shown')return 'Here it is';
 return 'Not quite';
}
// Mint panels throw a little confetti (about 20 pieces, from the top edge; none with reduced motion)
const CONFETTI_COLORS=['var(--grape)','var(--sun)','var(--pink)','var(--blue)','var(--tang)','var(--tomato)','var(--mint-d)'];
function confettiHtml(seed=0){
 let h='';
 for(let k=0;k<20;k++){
  const a=(k*137.5+seed*31)%360,r=60+(k*53+seed*17)%90,x=Math.round(Math.cos(a*Math.PI/180)*r*1.4),y=Math.round(-50-Math.abs(Math.sin(a*Math.PI/180))*r);
  h+='<i class="pf-bit'+(k%3===1?' pf-dot':k%3===2?' pf-tri':'')+'" style="--x:'+x+'px;--y:'+y+'px;--r:'+((k*97)%540-270)+'deg;--d:'+(k%6)*30+'ms;--c:'+CONFETTI_COLORS[k%CONFETTI_COLORS.length]+'"></i>';
 }
 return '<span class="pf-confetti" aria-hidden="true">'+h+'</span>';
}
function hintDots(task){
 const M=maxHint(task);if(M<2)return '';
 return '<span class="pf-steps" aria-hidden="true">'+Array.from({length:M},(_,k)=>'<i'+(k<task.hint?' class="on"':'')+'></i>').join('')+'</span>';
}
function feedbackHtml(task,{after=''}={}){
 const fb=task.fb;
 let h='';
 // a hint: "Hint", with a dot per step of the question's ladder
 if(task.hint>0&&task.state==='open'&&!task.hintHidden)h+='<div class="notice hint-note" role="status"><div class="pf-head"><strong>Hint'+(maxHint(task)>1?'<span class="pf-sr"> '+Math.min(task.hint,maxHint(task))+' of '+maxHint(task)+'</span>':'')+'</strong>'+hintDots(task)+'</div><p>'+escapeHtml(hintText(task))+'</p>'+(!fb&&!task.issue?after:'')+'</div>';
 if(task.issue)h+='<div class="notice try" role="status"><p>'+task.issue+'</p>'+(!fb?after:'')+'</div>';
 if(fb){
  const kind=fb.ok?'good':task.state==='shown'?'shown':'try';
  const close=!fb.ok&&task.state!=='shown'&&/^Close/.test(fb.title||'')?fb.title+' ':'';
  h+='<div class="notice '+kind+'" role="status">'+(kind==='good'?confettiHtml(hash(task.x.id)):'')+'<div class="pf-head"><strong>'+panelTitle(fb,task)+'</strong></div>'+(fb.text||close?'<p>'+escapeHtml(close+(fb.text||''))+'</p>':'')+after+'</div>';
 }
 if(!h)return '';
 // Pip, once per panel, peeking over its top-right corner: cheer when right, wave on the answer shown, oops when not
 // quite, think on a hint. The notes go in q-fb-in, which scrolls on a phone, so the peek is never clipped.
 const mood=fb?(fb.ok?'cheer':task.state==='shown'?'wave':'oops'):task.issue?'oops':'think';
 // one wrapper: on a phone it's the answer panel, joined to the pinned bar (q-fb)
 return '<div class="q-fb"><span class="q-fb-pip" aria-hidden="true">'+pipHtml(mood,52,'pip-panel')+'</span><div class="q-fb-in">'+h+'</div></div>';
}
// The digit a question asks about, when its words name it ("Find the X-Wing on 2"): a sun badge on its notes and in
// the question, the other notes quieter (Practice and the warm-up; Spot practice and Use it keep full notes).
function askDigit(task,text){
 if(!['drill','learn'].includes(task.mode)||task.kind==='spot')return 0;
 const d=task.x.facts?.digit??task.x.digit;
 return d>=1&&d<=9&&new RegExp('(^|[^\\w])'+d+'(?![\\w])').test(text)?d:0;
}
function askText(text,d){return d?escapeHtml(text).replace(new RegExp('(^|[^\\w;&#])('+d+')(?![\\w])','g'),'$1<em class="q-ask">$2</em>'):escapeHtml(text)}
// Find questions with a set number of squares: one dash per square, filled as you tap (the question line's counter)
function tapCount(task){
 if(task.kind!=='find'||!task.x.move||findOne(task))return '';
 const ns=new Set(findInstances(task.x).map(m=>findTarget(task.x.t,m).length)),n=ns.size===1?[...ns][0]:0;
 if(!(n>=2&&n<=6))return '';
 // answered: the counter keeps its place, unseen, so the board under it doesn't move up (FINAL-DESIGN M3)
 if(task.state!=='open')return '<div class="q-count q-count-off" aria-hidden="true">'+'<i></i>'.repeat(n)+'</div>';
 return '<div class="q-count" aria-hidden="true">'+Array.from({length:n},(_,k)=>'<i'+(k<task.sel.size?' class="on"':'')+'></i>').join('')+'</div>';
}
function taskScreen(task){
 const v=boardView(task),p=promptFor(task);
 const t=task.x.t;
 v.ask=askDigit(task,p.text);
 v.keyLabel??=t===S.SCAN?'Blocking digits':t===S.NOTES||t===S.ELIM?'Purple square':['cut','explain'].includes(task.kind)?'The pattern':'Key squares';
 if(task.kind==='place'&&task.mode==='learn')v.missLabel='This square';
 if((t===S.XYWING||t===S.XYZWING)&&task.kind==='find'&&task.mode==='learn'&&task.example===0)v.missLabel='Pivot';
 if(t===S.WWING&&task.kind==='find'&&task.mode==='learn'&&task.example===0)v.missLabel='Wings';
 const choiceKind=['explain','order'].includes(task.kind);
 const key='task-'+hash(task.x.id+task.kind+(task.retry?'r':''));
 const boardCol='<div class="board-wrap practice-board">'+boardHtml(v,{task})+inputHtml(task)+'</div>';
 const head='<div class="eyebrow">'+stepLabel(task)+'</div>';
 // Find questions (and the plain yes-or-no ones) look like a Spot practice board: the question, how to answer (the
 // first few times), no choices
 const brief=task.kind==='spot'?'<section class="panel lesson practice-brief task-card spot-card" id="task-card">'+head+'<h2 class="task-title">'+escapeHtml(p.text)+'</h2>'+(task.how&&p.how?'<p class="prompt">'+p.how+'</p>':'')+'</section>'
  :choiceKind?'<section class="panel lesson practice-brief task-card" id="task-card">'+head+'<h2 class="task-title'+(task.kind==='explain'?' explain-question':'')+'">'+(task.kind==='explain'?p.title:escapeHtml(p.text))+'</h2></section>'
  :'<section class="panel lesson practice-brief task-card" id="task-card">'+head+'<p class="prompt">'+askText(p.text,v.ask)+'</p>'+tapCount(task)+'</section>';
 // the answer side: the choices, then the hint and feedback cards. With nothing in it the card stays, hidden, so the
 // bar after it is never rebuilt (it keeps its focus).
 const respIn=(choiceKind?choicesHtml(task):'')+feedbackHtml(task);
 const resp='<section class="panel lesson practice-response'+(respIn?'':' practice-response-empty')+'">'+respIn+'</section>';
 // one layout for every kind of question (the pad sits under the board), so nothing jumps sideways on a laptop
 return '<div class="studio practice q-screen" data-key="'+key+'">'+brief+boardCol+resp+taskActions(task)+'</div>';
}

/* ============================================================
   Pages
   ============================================================ */
// Send feedback: a link to the Google Form, opened in a new tab. It fills in only where you are (Play: Medium,
// X-Wing: Use it, Skill map). Nothing else goes with it: no progress, scores, times or backup codes.
const FEEDBACK_FORM='https://docs.google.com/forms/d/e/1FAIpQLScVneF-C8BpZHcnEYGkV7kSb5VNGIO1JN8nLvPHqJM3uJ0p-g/viewform';
const feedbackUrl=place=>FEEDBACK_FORM+'?usp=pp_url&entry.682176688='+encodeURIComponent(place);
function feedbackPlace(){
 if(page==='play')return 'Play: '+(game?PLAY_LEVEL_NAMES[game.L]+(game.data.finished?' (solved)':''):'New puzzle');
 if(page==='lesson'){const st=progress.lessons[lesson].stage;return T[lesson].name+': '+({learn:'Watch',drill:'Practice',apply:'Use it',spot:'Spot practice',done:'Mastered'}[st]||st)+(st==='apply'&&solve?.done?' (solved)':'')}
 if(page==='keep')return 'Keep sharp';
 if(page==='welcome')return 'Welcome';
 if(page==='learn')return 'Learn';
 return 'Today';
}
// for an href: the form's address for where you are now, with its & written for HTML
const feedbackHref=()=>feedbackUrl(feedbackPlace()).replace(/&/g,'&amp;');
const feedbackNewTab='target="_blank" rel="noopener"';
// the quiet line under a finish card's buttons
const feedbackLinkHtml=()=>'<p class="feedback-line"><a class="feedback-link" href="'+feedbackHref()+'" '+feedbackNewTab+'>Send feedback<span class="sr"> (opens in a new tab)</span></a></p>';
// The header, one for every screen. Tablets and laptops (700 and up): the left rail (css/v2-board.css): the brand,
// Today, Learn and Play, the gear at its foot. Phones: on Today, Learn and Play's setup view (no puzzle open) the tab
// bar floats at the bottom with the gear at the top right (css: .gs-tabs); a puzzle, a lesson and Keep sharp have their
// own header with a back button (the bar steps aside), and Welcome has none.
const homeSv=(p,w=2.4)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
const HOME_ICONS={
 home:homeSv('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
 learn:homeSv('<path d="M5 19c3 0 3-5 7-5s4-5 7-5"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="9" r="2"/><path d="M19 3v3"/>'),
 play:homeSv('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>',2),
 flame:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.6 2.2c.4 3-1.6 4.4-3 6.1C8 10.2 6.5 12 6.5 14.7A5.5 5.5 0 0012 20.5a5.5 5.5 0 005.5-5.8c0-1.9-.8-3.4-1.8-4.6-.3 1.3-1 2.3-2.1 2.6.9-3.6.1-7.8-1-10.5z"/></svg>',
 check:homeSv('<path d="M5 12.5l4.5 4.5L19 7.5"/>',3.4),
 chev:homeSv('<path d="M9 5l7 7-7 7"/>',3),
 down:homeSv('<path d="M6 9l6 6 6-6"/>',3),
 star:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.8l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.6l-5.6 3.2 1.3-6.2L3 9.3l6.3-.7z"/></svg>',
};
const homeTabs=()=>page==='home'||page==='learn'||page==='play'&&!game;
function headerHtml(){
 const brand='<button class="brand" data-a="home"><span class="logo logo-mark" aria-hidden="true"><img src="icons/mark.svg" alt="" width="48" height="48" draggable="false"></span><span class="brand-word">Gridschool</span></button>';
 const tabs=homeTabs(),cur=page==='lesson'?'learn':page==='keep'?'home':page;
 return brand+'<nav class="nav'+(tabs?' gs-tabbar':'')+'" aria-label="Main">'+[['home','Today'],['learn','Learn'],['play','Play']].map(([id,name])=>
  '<button data-a="'+id+'" class="'+[tabs&&'gs-tab',id==='home'&&'nav-today',cur===id&&'current'].filter(Boolean).join(' ')+'"'+(cur===id?' aria-current="page"':'')+'>'+HOME_ICONS[id].replace('<svg ','<svg class="nav-ico" ')+'<span>'+name+'</span></button>').join('')+'</nav>'+settingsBtnHtml();
}
// Up next: the last skill opened that isn't learned yet (progress.last.up; Spot practice on a learned skill doesn't
// move it), or the first skill not learned yet in curriculum order. Once all are learned, the last one opened.
function resumeInfo(){
 const free=t=>t!=null&&!!progress.lessons[t]&&!progress.lessons[t].mastered,up=progress.last?.up??progress.last?.t;
 return {t:free(up)?up:ORDER.find(k=>!progress.lessons[k].mastered)??progress.last?.t??S.SCAN};
}
// The step a skill opens on, for Up next's card and its button alike: a saved Use it or Spot practice step the skill
// doesn't have (or Spot practice that has ended) opens Practice; the Mastered screen only for a mastered skill.
function stageFor(t){
 const L=progress.lessons[t];let s=L.stage;
 if(s==='done'&&!L.mastered)s='drill';
 if(s==='apply'&&!hasApply(t))s='drill';
 if(s==='spot'&&(!hasSpot(t)||spotDone(t)))s='drill';
 return s;
}
// Keep sharp: one card for mixed Spot practice from every finished skill. Its icon is a dart in a target
// (no skill uses it). Shown once two or more skills with Spot practice are finished.
const keepIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="13.5" r="7.5"/><circle cx="10.5" cy="13.5" r="3"/><path d="M10.5 13.5L20 4"/><path d="M16.5 3.5v4h4"/></svg>';
const tickSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
// Art for the moments that earn it (finishing, mastering, an empty page), drawn from the app's own pieces: flat
// sticker colors, an ink outline, a hard shadow. Never on a question screen: there the board is the picture.
// A cluster of die-cut stickers (a star, a dot, a square, a squiggle) for a finish card; side 'l' or 'r'.
const burstSvg=side=>'<svg class="art-burst art-burst-'+side+'" viewBox="0 0 64 56" aria-hidden="true">'+(side==='l'
 ?'<path class="art-c2" d="M22 6l4.2 8.6 9.4 1.4-6.8 6.6 1.6 9.4L22 27.6l-8.4 4.4 1.6-9.4-6.8-6.6 9.4-1.4z"/><circle class="art-c0" cx="50" cy="38" r="6"/><rect class="art-c4" x="10" y="40" width="11" height="11" rx="2.5" transform="rotate(-18 15.5 45.5)"/>'
 :'<rect class="art-c3" x="36" y="6" width="13" height="13" rx="3" transform="rotate(16 42.5 12.5)"/><path class="art-line" d="M8 30q5-7 10 0t10 0 10 0"/><circle class="art-c5" cx="48" cy="42" r="5"/><path class="art-c1" d="M18 44l3.5 3.5 6-7"/>')+'</svg>';
// An empty page: Pip napping
const emptyArtHtml=()=>pipHtml('nap',140,'pip-empty');
// A mastered skill: its icon as a die-cut sticker (paper rim, a tilt, a hard shadow) with a tick badge
const masteredStickerHtml=t=>'<span class="mastered-tick mastered-sticker" aria-hidden="true"><span class="mastered-sticker-face">'+iconSvg(t)+'</span><span class="mastered-badge">'+tickSvg+'</span></span>';
/* ============================================================
   Today and Learn (vision 2 Home). Everything on them comes from saved progress: what's next (resumeInfo), what's
   due (dueTechs), Keep sharp and Spot practice (keepOpen, keepSkills), Play (progress.play) and the kind streak.
   ============================================================ */
// Pip's module lands with the Pip merge: it can draw Pip here by defining gsPip(mood,size). Until then, nothing.
const homePip=(mood,size)=>typeof window.gsPip==='function'?'<span class="home-pip" aria-hidden="true">'+window.gsPip(mood,size)+'</span>':'';
const WEEKDAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const greeting=(h=new Date().getHours())=>h>=4&&h<12?'Morning!':h>=12&&h<18?'Afternoon!':'Evening!';
const allMastered=()=>ORDER.every(k=>progress.lessons[k].mastered);
const levelOf=t=>GROUPS.findIndex(g=>g[2].includes(t));
const levelDone=g=>GROUPS[g][2].every(k=>progress.lessons[k].mastered);
const masteredCount=()=>ORDER.filter(k=>progress.lessons[k].mastered).length;
// the level the path is on: Up next's, unless it's finished (then the first one that isn't); -1 once all are
function pathLevel(){
 if(allMastered())return -1;
 const g=levelOf(resumeInfo().t);
 return g>=0&&!levelDone(g)?g:GROUPS.findIndex((_,k)=>!levelDone(k));
}
// the skill the path points at: Up next when it's on this level, or the level's first skill not learned yet
function pathNow(g){const t=resumeInfo().t,ks=GROUPS[g][2];return ks.includes(t)&&!progress.lessons[t].mastered?t:ks.find(k=>!progress.lessons[k].mastered)}
const lvStyle=t=>'--lv:'+lvColor(t)+';--lv-on:'+lvOn(t)+';--lv-d:'+lvShade(t);
const STAGE_NAMES={learn:'Watch',drill:'Practice',apply:'Use it',spot:'Spot practice',done:'Mastered'};
const lessonStarted=t=>{const L=progress.lessons[t];return !!(L.seen||L.step>0||L.attempts.length||L.stage!=='learn')};
// Up next on Today: the skill's level color, its glyph on a sun sticker, the step it's on and how many of its steps
// are done (Watch, Practice and Use it, as on the lesson's path), and one button.
function upNextHero(){
 if(allMastered()){
  // every skill learned: Keep sharp is up next (Play, if there's no mix to keep sharp on)
  if(keepOpen()){
   const due=dueTechs(),started=keepOf().n>0||!!keepOf().id;
   return {k:'keep',html:'<section class="today-hero today-hero-all today-hero-ink" style="--lv:var(--c1);--lv-on:var(--on-c1);--lv-d:var(--c1-d)" aria-labelledby="today-hero-title">'+heroDeco()+
    '<div class="today-hero-top"><span class="today-hero-tile" aria-hidden="true">'+keepIcon+'</span><div class="today-hero-head"><span class="today-hero-chip">All '+N+' learned</span><h2 class="today-hero-title" id="today-hero-title">Keep sharp</h2>'+
    '<p class="today-hero-line">'+(due.length?escapeHtml(dueWords(due)):'Mixed boards from finished skills.')+'</p></div></div>'+
    '<div class="today-hero-acts"><button class="button today-hero-go" data-a="keep">'+(started?'Keep going':'Start')+'</button></div></section>'};
  }
  return {k:'play',html:'<section class="today-hero today-hero-all" style="--lv:var(--c4);--lv-on:var(--on-c4);--lv-d:var(--c4-d)" aria-labelledby="today-hero-title">'+heroDeco()+
   '<div class="today-hero-top"><span class="today-hero-tile" aria-hidden="true">'+glyphSvg(S.NOTES)+'</span><div class="today-hero-head"><span class="today-hero-chip">All '+N+' learned</span><h2 class="today-hero-title" id="today-hero-title">Play a puzzle</h2></div></div>'+
   '<div class="today-hero-acts"><button class="button today-hero-go" data-a="play">Play</button></div></section>'};
 }
 const t=resumeInfo().t,L=progress.lessons[t],g=levelOf(t),st=stageFor(t);
 const steps=['learn','drill',...(hasApply(t)?['apply']:[])],done=steps.filter(st=>pathDone(t,st)).length;
 const stage=L.mastered?'Mastered':STAGE_NAMES[st]||'Watch';
 // a learned skill (only once every skill is learned and it's the last one opened) offers Spot practice outright
 const spotGo=L.mastered&&hasSpot(t)&&!spotDone(t),go=spotGo?'spot:'+t:'lesson:'+t;
 const label=L.mastered?(spotGo?'Spot practice':'Open'):lessonStarted(t)?'Keep going':'Start';
 const again=learnDone(t)&&st!=='learn'?'<button class="button today-hero-again" data-a="watch:'+t+'">Watch it again</button>':'';
 return {k:'lesson',t,stage:spotGo?'spot':st,html:'<section class="today-hero'+(lvIndex(t)<4?' today-hero-ink':'')+'" style="'+lvStyle(t)+'" aria-labelledby="today-hero-title">'+heroDeco()+
  '<div class="today-hero-top"><span class="today-hero-tile" aria-hidden="true">'+glyphSvg(t)+'</span><div class="today-hero-head"><span class="today-hero-chip">Up next · '+GROUPS[g][0]+'</span><h2 class="today-hero-title" id="today-hero-title">'+T[t].name+'</h2></div></div>'+
  '<div class="today-hero-step"><span>'+stage+'</span><span class="today-hero-count">'+done+' of '+steps.length+' steps</span></div>'+
  '<div class="today-hero-bar" role="progressbar" aria-label="'+T[t].name+' steps done" aria-valuemin="0" aria-valuemax="'+steps.length+'" aria-valuenow="'+done+'"><i style="--f:'+(done/steps.length).toFixed(3)+'"></i></div>'+
  '<div class="today-hero-acts"><button class="button today-hero-go" data-a="'+go+'">'+label+'</button>'+again+'</div></section>'};
}
const heroDeco=()=>'<span class="today-hero-deco today-hero-deco-a" aria-hidden="true"></span><span class="today-hero-deco today-hero-deco-b" aria-hidden="true"></span>';
const dueWords=ts=>'Due: '+(ts.length>2?ts.length+' skills':ts.map(t=>T[t].name).join(', '));
const PLAY_ARTICLE=['An easy','A medium','A hard','An expert'];
// Today's three: Keep sharp (once it's open), Spot practice on a finished skill, and a puzzle. Each gets a tick
// once you've done one of its boards today (markPractice keeps that list). Up next's own kind isn't repeated.
// Before Keep sharp or Spot practice opens, its row is there, pale, saying what opens it (nothing is locked: it
// takes you to Learn), so a new player sees all three.
function todayRows(hero,now=new Date()){
 const rows=[];
 if(keepOpen()&&hero.k!=='keep'){
  const due=dueTechs();
  rows.push({k:'keep',a:'keep',name:'Keep sharp',sub:due.length?dueWords(due):'Mixed boards from finished skills',tile:keepIcon,c:2});
 }else if(hero.k!=='keep')rows.push({k:'keep',a:'learn',name:'Keep sharp',sub:'Opens after two finished skills',tile:keepIcon,c:2,soon:true});
 // a Spot practice row, unless Up next itself opens that skill's Spot practice
 const spots=keepSkills().filter(t=>!(hero.k==='lesson'&&hero.stage==='spot'&&t===hero.t)),sp=spots.includes(progress.last?.t)?progress.last.t:spots.at(-1);
 if(sp!=null)rows.push({k:'spot',a:'spot:'+sp,name:'Spot practice',sub:T[sp].name+' · level '+(progress.lessons[sp].spot?.level||1),tile:glyphSvg(sp),c:1});
 else if(!keepSkills().length)rows.push({k:'spot',a:'learn',name:'Spot practice',sub:'Finish a skill first',tile:glyphSvg(S.SCAN),c:1,soon:true});
 if(hero.k!=='play'){
  const lv=progress.play.level,open=playOpen(lv);
  rows.push({k:'play',a:'play',name:PLAY_ARTICLE[lv]+' puzzle',sub:open?'Pick up where you left off':progress.play.mode==='coach'?'The coach is in':'A full board, on your own',tile:glyphSvg(S.NOTES),c:4});
 }
 return rows.map(r=>({...r,done:!r.soon&&didToday(r.k,now)}));
}
function weekHtml(now=new Date()){
 const days=weekOf(progress,now),LETTER=['M','T','W','T','F','S','S'],NAME=[1,2,3,4,5,6,0].map(d=>WEEKDAYS[d]);
 const say={on:'practiced',rest:'rest day',off:'no practice',later:'still to come'};
 return '<div class="today-week"><ol class="today-week-days" aria-label="This week">'+days.map((d,k)=>{
  const st=d.st==='today'?'today'+(d.done?' today-week-done':''):d.st;
  const sr=d.st==='today'?(d.done?'today, practiced':'today'):say[d.st];
  return '<li class="today-week-day today-week-'+st+'"><span aria-hidden="true">'+(d.st==='rest'?'':LETTER[k])+'</span><span class="sr">'+NAME[k]+': '+sr+'</span></li>'}).join('')+
  '</ol><p class="today-week-note">Rest days don’t break it.</p></div>';
}
function streakChipHtml(now=new Date()){
 const n=kindStreak(now);
 return n?'<span class="today-streak" role="img" aria-label="'+n+'-day streak">'+HOME_ICONS.flame+'<span aria-hidden="true">'+n+' '+plural(n,'day')+'</span></span>':'';
}
function todayRowHtml(r){
 return '<button class="today-task'+(r.done?' today-task-done':'')+(r.soon?' today-task-soon':'')+'" data-a="'+r.a+'" style="--lv:var(--c'+r.c+');--lv-on:var(--on-c'+r.c+');--lv-d:var(--c'+r.c+'-d)">'+
  '<span class="today-task-tile" aria-hidden="true">'+r.tile+'</span><span class="today-task-text"><strong>'+r.name+'</strong><small>'+escapeHtml(r.sub)+'</small></span>'+
  // a row that isn't open yet has no chevron, so it doesn't read as a way in (vision check polish b; no padlock)
  (r.soon?'':'<span class="today-task-go" aria-hidden="true">'+(r.done?HOME_ICONS.check:HOME_ICONS.chev)+'</span>')+(r.done?'<span class="sr"> (done today)</span>':'')+'</button>';
}
// A skill as a tile: its glyph on its level color once started, on paper before; a tick once learned.
function skillTileHtml(t,cls=''){
 const L=progress.lessons[t],st=L.mastered?'done':lessonStarted(t)?'started':'new';
 return '<span class="skill-tile skill-tile-'+st+(cls?' '+cls:'')+'" style="'+lvStyle(t)+'" aria-hidden="true">'+glyphSvg(t)+(st==='done'?'<span class="skill-tile-tick">'+HOME_ICONS.check+'</span>':'')+'</span>';
}
const skillSr=t=>{const L=progress.lessons[t];return L.mastered?' (learned)':lessonStarted(t)?' (started)':''};
// Today on a laptop or tablet: your path in a card (finished levels as pills, the current level's skills as tiles)
function todayPathCard(){
 const g=pathLevel(),now=g>=0?pathNow(g):-1;
 const pills=GROUPS.map((x,k)=>levelDone(k)?'<button class="today-path-pill" data-a="learn" style="'+lvStyle(x[2][0])+'"><span>'+x[0]+'</span>'+HOME_ICONS.check+'<span class="sr"> (all learned)</span></button>':'').join('');
 let grid='';
 if(g>=0){
  const ks=GROUPS[g][2],i=ks.indexOf(now),from=Math.max(0,Math.min(i-1,ks.length-5));
  grid='<p class="today-path-level">'+GROUPS[g][0]+' · '+ks.filter(k=>progress.lessons[k].mastered).length+' of '+ks.length+'</p><div class="today-path-grid">'+
   ks.map((k,j)=>'<button class="today-path-skill'+(k===now?' today-path-now':'')+(j<from||j>=from+5?' today-path-far':'')+'" data-a="lesson:'+k+'">'+skillTileHtml(k)+'<span>'+T[k].name+'</span><span class="sr">'+skillSr(k)+'</span></button>').join('')+'</div>';
 }
 return '<section class="today-path" aria-labelledby="today-path-title"><div class="today-path-head"><h2 id="today-path-title">Your path</h2><span class="home-learned">'+masteredCount()+' of '+N+' learned</span></div>'+
  (pills?'<div class="today-path-pills">'+pills+'</div>':'')+grid+'</section>';
}
function homeHtml(){
 // one clock reading for the whole page, so the day, the week, the streak and the ticks agree
 const now=new Date(),hero=upNextHero(),rows=todayRows(hero,now),done=rows.filter(r=>r.done).length,open=rows.filter(r=>!r.soon).length;
 const next=hero.k==='lesson'?hero.t:-1;
 const bubble=next>=0?(lessonStarted(next)?'<b>'+T[next].name+'</b> is where you left off.':'Ready for <b>'+T[next].name+'</b>?'):hero.k==='keep'?'Every skill learned. Keep them sharp!':'Every skill learned!';
 return '<div class="today-page">'+
  '<section class="today-main"><div class="today-top"><div class="today-hello"><p class="today-day">'+WEEKDAYS[now.getDay()]+'</p><h1 class="today-title">'+greeting(now.getHours())+'</h1></div>'+streakChipHtml(now)+'</div>'+
  weekHtml(now)+hero.html+
  '<div class="today-three-head"><h2>'+(rows.length===3?'Today’s three':'Also today')+'</h2><span>'+done+' of '+open+' done</span></div>'+
  '<div class="today-tasks">'+rows.map(todayRowHtml).join('')+'</div></section>'+
  '<aside class="today-side" aria-label="Your path"><div class="today-pip">'+homePip('wave',96)+'<p class="today-bubble">'+bubble+'</p></div>'+todayPathCard()+'</aside>'+
 '</div>';
}
/* Learn: your path (vision 2, path-v2). Top to bottom: finished levels folded into one solid card each (tap to see
   their skills); the current level's header and one winding path through all its skills, from a stub to an end
   marker, with the Up next card beside the current tile; later levels folded under it in the pale "not started yet"
   look. Nothing is locked: every card unfolds and every skill opens. */
// level -> whether it was finished when it was unfolded: a level that gets finished meanwhile starts folded again
const learnOpen=new Map();
const levelOpen=g=>learnOpen.has(g)&&learnOpen.get(g)===levelDone(g);
// path geometry (path-v2): two lanes at 23% and 77% of a phone's width (never more than 218px apart), 136px apart
// down the page, 74px more around the current skill
const PATH_HALF=.271,PATH_STEP=136,PATH_ROOM=74,PATH_TOP=70;
const lvInk=k=>[3,0].includes(k);
const levelVars=g=>lvStyle(GROUPS[g][2][0]);
function foldGridHtml(g){
 return '<div class="lp-open" id="lp-open-'+g+'">'+GROUPS[g][2].map(k=>{const L=progress.lessons[k],st=L.mastered?'done':lessonStarted(k)?'started':'new';
  return '<button class="lp-mini" data-a="lesson:'+k+'"><span class="lp-tile lp-tile-'+st+'" aria-hidden="true">'+glyphSvg(k)+(st==='done'?'<span class="lp-tick">'+HOME_ICONS.check+'</span>':'')+'</span><span>'+T[k].name+'</span><span class="sr">'+skillSr(k)+'</span></button>'}).join('')+'</div>';
}
function levelCardHtml(g){
 const [name,,ks]=GROUPS[g],done=levelDone(g),n=ks.filter(k=>progress.lessons[k].mastered).length,open=levelOpen(g),cur=pathLevel();
 if(done)return '<div class="lp-level lp-level-done'+(lvInk(g)?' lp-level-ink':'')+'" style="'+levelVars(g)+'"><button class="lp-fold" data-a="level:'+g+'" aria-expanded="'+open+'" aria-controls="lp-open-'+g+'">'+
  '<span class="lp-fold-icon" aria-hidden="true">'+HOME_ICONS.check+'</span><span class="lp-fold-text"><strong>'+name+'</strong><small>All '+ks.length+' learned</small><span class="lp-fold-strip" aria-hidden="true">'+ks.map(k=>'<i>'+glyphSvg(k)+'</i>').join('')+'</span></span>'+
  '<span class="lp-fold-chev" aria-hidden="true">'+HOME_ICONS.down+'</span></button>'+(open?foldGridHtml(g):'')+'</div>';
 // a later level (or an earlier one not finished): pale, with the level's dot
 const after=g>0?GROUPS[cur>=0&&g>cur?g-1:g-1][0]:'';
 const sub=n?n+' of '+ks.length+' learned':(ks.length===1?'One last skill':ks.length+' skills')+(cur>=0&&g>cur&&after?' · after '+after:'');
 return '<div class="lp-level lp-level-later" style="'+levelVars(g)+'"><button class="lp-fold" data-a="level:'+g+'" aria-expanded="'+open+'" aria-controls="lp-open-'+g+'">'+
  '<span class="lp-fold-icon" aria-hidden="true">'+glyphSvg(ks[0])+'</span><span class="lp-fold-text"><strong>'+name+'</strong><small>'+sub+'</small></span><span class="lp-fold-dot" aria-hidden="true"></span></button>'+(open?foldGridHtml(g):'')+'</div>';
}
// The current level: its header, then the path. x comes as a lane (0 or 1); drawLearnPath places it in pixels.
function learnPathHtml(g){
 // the solid trail runs through learned skills only: up to the current tile, or the first skill not learned before it
 const ks=GROUPS[g][2],now=pathNow(g),ni=ks.indexOf(now),lead=(i=>i<0?ks.length:i)(ks.findIndex(k=>!progress.lessons[k].mastered)),n=ks.filter(k=>progress.lessons[k].mastered).length,fresh=masteredCount()===0&&!ORDER.some(lessonStarted);
 const gap=i=>i===ni||i-1===ni?PATH_STEP+PATH_ROOM:PATH_STEP;
 const ys=[];ks.forEach((_,i)=>ys.push(i?ys[i-1]+gap(i):PATH_TOP+(ni===0?30:0)));
 const endY=(ys.at(-1)??PATH_TOP)+gap(ks.length)+10,H=endY+120;
 const nodes=ks.map((k,i)=>{
  const L=progress.lessons[k],st=k===now?'now':L.mastered?'done':lessonStarted(k)?'started':'new',side=i%2?'lp-in-l':'lp-in-r';
  const tile='<span class="lp-tile lp-tile-'+st+'" aria-hidden="true">'+(st==='now'?'<span class="lp-ring"></span>':'')+glyphSvg(k)+(st==='done'?'<span class="lp-tick">'+HOME_ICONS.check+'</span>':'')+'</span>';
  if(st==='now'){
   const steps=['learn','drill',...(hasApply(k)?['apply']:[])],sd=steps.filter(x=>pathDone(k,x)).length,started=lessonStarted(k);
   const line=started?(STAGE_NAMES[L.stage]||'Watch')+', '+sd+' of '+steps.length+' steps':steps.length+' short steps';
   return '<li class="lp-node lp-now" style="--lane:'+(i%2)+';--y:'+ys[i]+'px;--d:'+(120+i*45)+'ms"><button class="lp-node-btn" data-a="lesson:'+k+'" aria-current="step" aria-describedby="lp-next">'+tile+'<span class="sr">'+T[k].name+skillSr(k)+'</span></button>'+
    '<div class="lp-next '+side+'" id="lp-next">'+homePip('wave',48)+'<p class="lp-next-eyebrow">'+(fresh?'Start here':'Up next')+'</p><h3>'+T[k].name+'</h3><p class="lp-next-line">'+line+'</p>'+
    '<button class="lp-next-go" data-a="lesson:'+k+'" tabindex="-1" aria-hidden="true">'+(fresh?'Let’s go':started?'Keep going':'Start')+'</button></div></li>';
  }
  return '<li class="lp-node lp-node-'+st+'" style="--lane:'+(i%2)+';--y:'+ys[i]+'px;--d:'+(120+i*45)+'ms"><button class="lp-node-btn" data-a="lesson:'+k+'">'+tile+'<span class="lp-name '+side+'">'+T[k].name+(st==='done'?'<small>Done</small>':st==='started'?'<small>Started</small>':'')+'</span><span class="sr">'+skillSr(k)+'</span></button></li>';
 }).join('');
 // then: the next level not finished yet (after this one if there is one), or nothing
 const nk=[...GROUPS.keys()].filter(k=>k!==g&&!levelDone(k)),next=GROUPS[nk.find(k=>k>g)??nk[0]];
 const end='<li class="lp-node lp-end" style="--y:'+endY+'px;--d:'+(120+ks.length*45)+'ms" aria-hidden="true"><span class="lp-tile lp-tile-new lp-tile-end">'+HOME_ICONS.star+'</span><span class="lp-name lp-end-name">'+GROUPS[g][0]+' done'+(next?'<small>Then '+next[0]+'</small>':'')+'</span></li>';
 return '<section class="lp-current" aria-labelledby="lp-current-title" style="'+levelVars(g)+'"><p class="lp-eyebrow">Level '+(g+1)+'</p><div class="lp-current-head"><h2 id="lp-current-title">'+GROUPS[g][0]+'</h2><span>'+n+' of '+ks.length+'</span></div>'+
  '<div class="lp-bar" role="progressbar" aria-label="'+GROUPS[g][0]+' learned" aria-valuemin="0" aria-valuemax="'+ks.length+'" aria-valuenow="'+n+'"><i style="--f:'+Math.max(.03,n/ks.length).toFixed(3)+'"></i></div>'+
  '<div class="lp-path" style="--h:'+H+'px" data-now="'+ni+'" data-solid="'+Math.min(ni,lead)+'"><svg class="lp-trail" aria-hidden="true"><path class="lp-trail-all"/><path class="lp-trail-done"/></svg><ol class="lp-nodes">'+nodes+end+'</ol></div></section>';
}
function learnHtml(){
 const g=pathLevel();
 const top=GROUPS.map((_,k)=>k).filter(k=>g<0||k<g),below=g<0?[]:GROUPS.map((_,k)=>k).filter(k=>k>g);
 return '<div class="learn-page"><div class="learn-top"><h1 class="learn-title">Your path</h1><span class="home-learned">'+masteredCount()+' of '+N+' learned</span></div>'+
  (top.length?'<div class="lp-levels">'+top.map(levelCardHtml).join('')+'</div>':'')+
  (g>=0?learnPathHtml(g):'')+
  (below.length?'<div class="lp-levels lp-levels-later">'+below.map(levelCardHtml).join('')+'</div>':'')+
 '</div>';
}
// After a render: place the path's tiles on their lanes and draw the trail through them (each curve leaves and
// enters a tile straight down, control points 55% of the gap), solid in the level color up to the current skill.
function drawLearnTrail(){
 const path=appEl.querySelector('.lp-path');if(!path)return;
 const W=path.clientWidth,lane=k=>W/2+(2*k-1)*Math.min(W*PATH_HALF,109);
 const nodes=[...path.querySelectorAll('.lp-node')],pts=nodes.map(n=>{const end=n.classList.contains('lp-end'),x=end?W/2:lane(+getComputedStyle(n).getPropertyValue('--lane')||0),y=parseFloat(getComputedStyle(n).getPropertyValue('--y'));return [x,y]});
 const all=[[pts[0][0],0],...pts],seg=(a,b)=>{const h=(b[1]-a[1])*.55;return 'C '+a[0].toFixed(1)+' '+(a[1]+h).toFixed(1)+', '+b[0].toFixed(1)+' '+(b[1]-h).toFixed(1)+', '+b[0].toFixed(1)+' '+b[1]};
 const d=ps=>ps.map((p,i)=>i?seg(ps[i-1],p):'M '+p[0].toFixed(1)+' '+p[1]).join(' ');
 const svg=path.querySelector('.lp-trail'),done=svg.querySelector('.lp-trail-done'),ni=+path.dataset.solid;
 svg.setAttribute('viewBox','0 0 '+W+' '+path.clientHeight);
 svg.querySelector('.lp-trail-all').setAttribute('d',d(all));
 if(ni>0){done.setAttribute('d',d(all.slice(0,ni+2)));done.style.setProperty('--len',Math.ceil(done.getTotalLength()))}else done.removeAttribute('d');
}
// Learn opens scrolled so the current tile sits a little above the middle of the page
function learnScroll(){
 const now=appEl.querySelector('.lp-now .lp-tile');if(!now)return;
 const r=now.getBoundingClientRect(),bar=document.querySelector('.gs-tabs .gs-tabbar'),foot=bar&&getComputedStyle(bar).position==='fixed'?innerHeight-bar.getBoundingClientRect().top:0;
 scrollTo(0,Math.max(0,r.top+scrollY-(innerHeight-foot)*.42));
}
// Under the title, one quiet line: the skills it builds on that aren't mastered yet.
function quietHtml(t){
 const pre=T[t].builds.filter(k=>!progress.lessons[k].mastered);
 if(!pre.length)return '';
 return '<p class="lesson-quiet"><span>Builds on '+list(pre.map(k=>'<button class="text-button" data-a="lesson:'+k+'">'+T[k].name+'</button>'))+'</span></p>';
}
// The stage pills under the lesson header (vision 2, 3.7): Watch, Practice, Spot, Use it, in that order, each one
// opens its step. The current one is filled in the level color; a step that has done what it needs carries a tick
// (pathDone: so Watch, Practice and Use it all ticked is the same as mastered; Spot practice isn't needed to master a
// skill, and ticks once you've moved up a level there). Use it counts its puzzles ("1 of 3") until it's done.
// Classes keep the old path's names (path-strip, path-step, path-on, path-done) for the tests and the press.
const spotPillDone=t=>hasSpot(t)&&(spotDone(t)||(progress.lessons[t].spot?.best||1)>1);
function pathHtml(t){
 const cur=progress.lessons[t].stage,solved=applySolved(t);
 const steps=[['learn','Watch'],['drill','Practice'],...(hasSpot(t)&&!spotDone(t)?[['spot','Spot']]:[]),...(hasApply(t)?[['apply','Use it']]:[])];
 return '<ol class="path-strip ls-pills" aria-label="Lesson steps">'+steps.map(([st,name])=>{const on=st===cur,done=st==='spot'?spotPillDone(t):pathDone(t,st);
  const count=st==='apply'&&!done&&solved?' <span class="path-count">'+solved+' of '+applyNeed(t)+'</span>':'';
  return '<li><button class="path-step ls-pill'+(on?' path-on':'')+(done?' path-done':'')+'" data-a="stage:'+st+'"'+(on?' aria-current="step"':'')+'>'+(done&&!on?'<span class="ls-pill-tick">'+tickSvg+'</span>':'')+'<span class="path-step-label">'+name+count+'</span>'+(done?'<span class="sr"> (done)</span>':'')+'</button></li>'}).join('')+'</ol>';
}
// The header's ten segments: the whole lesson. Watch 2, Practice 5 and Use it 3 (no Use it: Watch 3, Practice 7);
// each fills as far as that step has gone (the walkthrough's step, the round's question, the puzzles solved). The
// first empty segment is where you are, and pulses.
function lessonSegs(t){
 const L=progress.lessons[t];if(L.mastered)return {done:10,now:-1};
 const ap=hasApply(t),[w,d]=ap?[2,5]:[3,7],a=10-w-d;
 const wf=learnDone(t)?1:L.stage==='learn'&&tut?.t===t?tut.k/Math.max(1,tut.frames.length):0;
 const df=pathDone(t,'drill')?1:L.stage==='drill'&&session?.t===t&&session.plan?.length?Math.min(1,(session.i||0)/session.plan.length):0;
 const af=ap?Math.min(1,applySolved(t)/Math.max(1,applyNeed(t))):0;
 const done=Math.min(10,Math.floor(w*wf)+Math.floor(d*df)+Math.floor(a*af));
 return {done,now:done<10?done:-1};
}
// The lesson header (3.9): back, the skill's name over its ten segments in the level color, the skill's tile.
function lessonHeadHtml(t,{back='learn',name=T[t].name,segs=lessonSegs(t),tile=true}={}){
 const sg=Array.from({length:10},(_,k)=>'<i class="'+(k<segs.done?'ls-seg-on':k===segs.now?'ls-seg-now':'')+'"></i>').join('');
 const backName=back==='learn'?'Learn':'Today';
 return '<div class="ls-bar"><button class="back-btn ls-back" data-a="'+back+'" aria-label="'+backName+'">'+chev(-1)+'</button>'+
  '<div class="ls-ttl"><h1 class="ls-name">'+name+'</h1><div class="ls-segs" role="img" aria-label="'+segs.done+' of 10 done">'+sg+'</div></div>'+
  (tile?'<span class="ls-tile" aria-hidden="true">'+glyphSvg(t)+'</span>':'')+'</div>';
}
function lessonHtml(){
 const t=lesson,L=progress.lessons[t];
 // Mastered fills the screen, and Spot practice has its own header (close, title and level, the streak flame)
 if(L.stage==='done')return masteredHtml(t);
 if(L.stage==='spot')return spotHtml();
 const warm=L.stage==='drill'&&!warmDone(t)&&warmup?.task?warmSkipHtml(warmup.task):'';
 const head='<div class="lesson-top ls-head'+(SUBSET_SKILLS.has(t)?' subset-lesson-top':'')+'" style="'+lvStyle(t)+'">'+lessonHeadHtml(t)+pathHtml(t)+(L.stage==='learn'?quietHtml(t):'')+warm+'</div>';
 let body='';
 if(L.stage==='learn')body=introHtml(t);
 if(L.stage==='drill')body=!warmDone(t)&&warmup?.task?taskScreen(warmup.task):shownTask(session)?taskScreen(shownTask(session)):summaryHtml();
 if(L.stage==='apply')body=applyHtml();
 return head+body;
}
// A mastered lesson (vision 2, 3.7 and 3.9): the whole screen in grape. A pink 24-point seal with the skill's glyph
// on a sun face stamps in, white rays turn slowly behind it, confetti bursts and Pip cheers beside it. Then "Skill N
// of 22", You've mastered <skill>, what it was in one line (its In short step, or its Tip when it has none), up to
// three facts in translucent tiles, sun Next skill, ghost Watch it again, and the other ways back in, quieter.
const sealPath=(()=>{let p='';for(let k=0;k<24;k++){const a=k/24*Math.PI*2,r=k%2?44:50;p+=(k?'L':'M')+(Math.cos(a)*r).toFixed(1)+' '+(Math.sin(a)*r).toFixed(1)}return p+'z'})();
const raysSvg='<svg class="ls-rays" viewBox="-100 -100 200 200" aria-hidden="true">'+Array.from({length:16},(_,k)=>{const a=k*Math.PI/8,p=x=>(Math.cos(a+x)*140).toFixed(1)+' '+(Math.sin(a+x)*140).toFixed(1);return '<path d="M0 0L'+p(-.1)+'L'+p(.1)+'z"/>'}).join('')+'</svg>';
// confetti: n pieces flying out from one point (rects, dots and triangles in the sticker colors), 1100 ms
function sealConfettiHtml(n=34,spread=1.5){
 const cs=['sun','pink','mint','blue','tang','tomato','grape'];let h='';
 for(let k=0;k<n;k++){const a=k/n*Math.PI*2+(k%3)*.3,r=(90+(k*37)%120)*spread;
  h+='<i class="ls-confetti'+['',' ls-cf-dot',' ls-cf-tri'][k%3]+'" style="--c:var(--'+cs[k%cs.length]+');--x:'+(Math.cos(a)*r).toFixed(0)+'px;--y:'+(Math.sin(a)*r-40).toFixed(0)+'px;--r:'+(k*67)%360+'deg;--d:'+(k%6)*25+'ms"></i>'}
 return '<div class="ls-burst" aria-hidden="true">'+h+'</div>';
}
function masteredHtml(t){
 const x=watchPosition(t),F=tutFrames(t,x);
 let k=F.findIndex(f=>f.short);if(k<0)k=F.length-1;
 const cap=F[k].cap.replace(/^In short: /,''),recap=cap.charAt(0).toUpperCase()+cap.slice(1);
 const L=progress.lessons[t],n=pool(t,'apply').length,S=L.spot,got=applySolved(t);
 // the facts: how practice went lately (the last ten boards), Spot practice (best time, or level), Use it puzzles
 const last=(L.attempts||[]).slice(-10),right=last.filter(a=>a.ok).length;
 const facts=[last.length?[right+'/'+last.length,'found in practice']:null,
  hasSpot(t)&&S?.fast?[S.fast+'s','your best spot']:hasSpot(t)&&S?.best?['Level '+S.best,'in Spot practice']:null,
  n&&got?[got,plural(got,'puzzle')+' solved']:null].filter(Boolean);
 const next=nextLesson(t),nextBtn=next===t?btn('Back to Learn','learn','ls-m-next'):'<button class="button ls-m-next" data-a="lesson:'+next+'">Next skill: '+T[next].name+'</button>';
 const more=[['Practice a round','stage:drill'],...(hasApply(t)?[['Use it puzzles','stage:apply']]:[]),...(hasSpot(t)?[['Spot practice','stage:spot']]:[])];
 return '<section class="mastered-card ls-mastered" style="'+lvStyle(t)+'">'+raysSvg+
  '<button class="ls-m-close" data-a="learn" aria-label="Close">'+closeSvg+'</button>'+
  '<div class="ls-m-stage">'+sealConfettiHtml()+'<div class="ls-seal" aria-hidden="true"><svg class="ls-scallop" viewBox="-50 -50 100 100"><path d="'+sealPath+'"/></svg><span class="ls-seal-face">'+glyphSvg(t)+'</span></div>'+
  '<div class="ls-m-pip">'+pipHtml('cheer',80,'pip-mastered')+'</div></div>'+
  '<div class="ls-m-words"><div class="eyebrow ls-m-eyebrow">Skill '+(ORDER.indexOf(t)+1)+' of '+ORDER.length+'</div><h2 class="ls-m-title">You’ve mastered <span class="ls-m-skill">'+T[t].name+'</span></h2>'+
  '<p class="ls-m-short">'+capHtml(recap)+'</p></div>'+
  (facts.length?'<ul class="mastered-facts ls-m-facts">'+facts.map(([v,l])=>'<li><b>'+v+'</b><span>'+l+'</span></li>').join('')+'</ul>':'')+
  '<div class="ls-m-buttons"><div class="actions mastered-actions">'+nextBtn+'</div>'+
  '<div class="mastered-more" role="group" aria-label="Go back to this lesson"><button class="button ls-m-ghost" data-a="stage:learn">Watch it again</button>'+
  '<div class="ls-m-links">'+more.map(([l,a])=>'<button class="ls-m-link" data-a="'+a+'">'+l+'</button>').join('')+'</div></div></div>'+
 '</section>';
}
// Keep sharp: mixed Spot practice, from Today.
// The quietest screen (3.9): one header (close, Keep sharp over the skill and its level), the board, then the
// question beside the skill's tile in sun; no help on the board.
// Nothing to practice yet (no finished skill) uses the same header and resting page as All caught up.
const KEEP_NOTE='Mixed boards from finished skills';
function keepHtml(){
 const R=spotRun,t=R&&!R.enough?R.t:-1;
 if(!R)return spotHeadHtml(-1,{mixed:true,note:KEEP_NOTE})+keepRestHtml({title:'Nothing to practice yet',text:'Finish a lesson first.',
  actions:'<button class="button wl-btn wl-btn-blue" data-a="learn">Back to Learn</button>'});
 return spotHeadHtml(t,{mixed:true,lv:R?.lv||1})+spotHtml();
}
// Back to your path (a lesson) or Today (Keep sharp): a pill with its name, a round button on a phone (the name
// stays for screen readers)
const backBtnHtml=(to='learn')=>{const name=to==='learn'?'Learn':'Today';return '<div class="lesson-head"><button class="back-btn" data-a="'+to+'" aria-label="'+name+'">'+chev(-1)+'<span class="back-label">'+name+'</span></button></div>'};
// Watch captions: the rows and columns they name get a blue tag, like the band on the board
const LINE_WORD='(?:top|bottom|left|right|middle|1st|2nd|3rd|[4-9]th)';
const lineTags=h=>h.replace(new RegExp('\\b(the '+LINE_WORD+'(?: and '+LINE_WORD+')? (?:rows?|columns?))\\b','g'),'<span class="ls-tag">$1</span>');
// short phones (HANDOFF 3.13 #2): Watch's section tabs fold into a chip and its sheet, built only there
const TUT_SHORT=matchMedia('(max-width: 699px) and (max-height: 700px)');
TUT_SHORT.addEventListener('change',()=>{if(page==='lesson'&&tut)render()});
function introHtml(t){
 const T0=tut&&tut.t===t?tut:{x:watchPosition(t),k:0,frames:[{cap:'',fx:()=>{}}],playing:false};
 const x=T0.x;
 const v=blankView([...x.b],x.m?[...x.m]:emptyNotes());v.gone=new Set();v.clickable=new Set();if(t===S.SCAN)v.m=emptyNotes();
 if(t===S.CORNER||t===S.CENTER)Object.assign(v,{corner:emptyNotes(),center:emptyNotes(),markNew:new Set(),markCut:new Set(),markMissing:new Set()});
 for(let k=0;k<=T0.k;k++)T0.frames[k]?.fx(v);
 const fr=T0.frames[T0.k];
 if(fr?.rot)turnView(v);
 v.dim=fr?.dim??true;
 v.keyLabel=t===S.SCAN?'Blocking digits':t===S.STRONG?'The two ends':t===S.CORNER?'Blocking digits':t===S.CENTER?'This square':'The pattern';
 const done=T0.k===T0.frames.length-1;
 // the steps, grouped in labeled sections: tap one to go to its first step
 const secs=T0.frames[0].sec?tutSections(T0.frames):[];
 const bar='<div class="tsec-bar" role="group" aria-label="Sections">'+secs.map(g=>{const on=g.ks.includes(T0.k),done=g.ks[g.ks.length-1]<T0.k,[long,short]=TUT_SECS[g.sec];
  return '<button class="tsec tsec-'+g.sec+(on?' tsec-on':done?' tsec-done':'')+'" data-a="tut-go:'+g.ks[0]+'"'+(on?' aria-current="step"':'')+' aria-label="'+long+', '+g.ks.length+' '+plural(g.ks.length,'step')+'"><span class="tsec-name" aria-hidden="true"><span class="tsec-label-long">'+long+'</span><span class="tsec-label-short">'+short+'</span></span></button>'}).join('')+'</div>';
 const sec=secs.find(g=>g.ks.includes(T0.k)),ks=sec?sec.ks:T0.frames.map((_,k)=>k);
 const playLabel=T0.playing?'Pause':done?'Play again from the start':'Play on its own';
 const playIcon=T0.playing?'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
  :done?'<svg class="tut-replay-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M5 3.5v4.2h4.2"/></svg>'
  :PLAY_ICONS.play;
 const play='<button class="button secondary tut-play" data-a="'+(T0.playing?'tut-pause':done?'tut-replay':'tut-play')+'" aria-label="'+playLabel+'" title="'+playLabel+'">'+playIcon+'</button>';
 // the caption card, docked at the bottom on phones (3.9): the step chip on its top edge, the words (rows and columns
 // in blue tags), then the dots (the steps of this section) with back, play and Next on the right
 const back='<button class="button secondary tut-nav tut-back" data-a="tut-step:-1" aria-label="Back"'+(T0.k===0?' disabled':'')+'>'+chev(-1)+'</button>';
 const next=done?'<button class="button tut-nav tut-next" data-a="stage:drill"><span>Next: Practice</span></button>':'<button class="button tut-nav tut-next" data-a="tut-step:1"><span>Next</span></button>';
 const dots=ks.length>1&&ks.length<=12?'<span class="ls-dots" aria-hidden="true">'+ks.map(k=>'<i class="'+(k===T0.k?'ls-dot-on':k<T0.k?'ls-dot-done':'')+'"></i>').join('')+'</span>':'<span class="ls-dots"></span>';
 const chip=fr?.tip?'<span class="tut-step tut-tipmark">Tip</span>':'<span class="tut-step"><span><span class="tut-step-w">Step </span>'+(T0.k+1)+' of '+T0.frames.length+'</span></span>';
 // short phones (HANDOFF 3.13): the step chip sits in the card's own head row, and the section tabs fold into a chip,
 // "What ▾", that opens them in a small sheet (a popover: the keyboard and Esc open and close it)
 const secBtn=sec&&TUT_SHORT.matches?'<button class="tut-secbtn" popovertarget="tut-secs" aria-label="Sections: '+TUT_SECS[sec.sec][0]+'">'+TUT_SECS[sec.sec][1]+'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>'+
  '<div class="tut-secsheet" id="tut-secs" popover><p class="tut-secsheet-title">Sections</p>'+bar+'</div>':'';
 const head='<div class="tut-cap-head">'+chip+secBtn+'</div>';
 // the words swap whole each step (data-key), the buttons stay put so focus stays on Next
 const caption='<div class="tut-caption ls-cap'+(fr?.short?' tut-short':'')+(fr?.tip?' tut-tip':'')+'" style="--dur:'+tutDuration(t,fr)+'ms"><div class="ls-cap-body" data-key="cap-'+T0.k+(T0.playing?'p':'')+'">'+(T0.playing&&!done?'<i class="tut-timer"></i>':'')+head+'<span class="tut-text">'+lineTags(capHtml(fr.cap))+'</span></div><div class="ls-cap-row">'+dots+'<div class="tut-controls">'+back+play+next+'</div></div></div>';
 const player='<div class="tut-player"><div class="tut-screen">'+boardHtml(v,{legend:false})+'</div><div class="ls-dock">'+caption+bar+'</div></div>';
 return '<div class="studio practice intro" data-key="intro-'+t+'"><div class="board-wrap practice-board">'+player+'</div></div>';
}
// The end of a round. A clean round (5 of 6 right first time, no hints) counts toward mastery.
function summaryHtml(){
 const s=session;
 if(!s)return '';
 const total=s.plan.length,L=progress.lessons[s.t];
 const nextSkill=(kind='')=>btn('Next skill','lesson:'+nextLesson(s.t),kind);
 let title,msg='',next;
 if(s.clean){title='Clean round!';msg=L.mastered?(s.wasMastered?'':'Skill mastered.'):'It counts toward mastering '+skillRef(s.t)+'.'}
 else{title='Round done';if(!L.passed&&!L.mastered)msg=hintOnly(s)?'You used a hint, so this one doesn’t count. Try a round without.':'Get '+MASTERY_PASS+' of '+total+' right first time, no hints, to count it toward mastery.'}
 next=hasApply(s.t)&&!applyMet(s.t)?btn('Next: Use it','stage:apply')+btn('Another round','drill-again','secondary')
  // just mastered: Mastered comes next (its own Next skill button); a repeat round goes straight on
  :L.mastered?(L.cheer?btn('Next','stage:done'):nextSkill())+btn('Another round','drill-again','secondary')
  :btn('Another round','drill-again');
 // full-width buttons, then a small link to look back
 const back=s.hist?.length?'<p class="summary-look"><button class="link-inline" data-a="drill-view">See your answers</button></p>':'';
 return '<section class="panel lesson summary-card'+(s.clean?' celebrate':'')+'">'+'<div class="summary-head"><div class="eyebrow">'+firstTime(s)+' of '+total+' right first time</div>'+(s.clean?'<span class="summary-art">'+burstSvg('l')+burstSvg('r')+'</span>':'')+'</div><h2>'+title+'</h2>'+(msg?'<p>'+msg+'</p>':'')+'<div class="actions summary-actions">'+next+'</div>'+back+feedbackLinkHtml()+'</section>';
}
// A skill's name inside a sentence: "naked singles", but "X-Wing" and "Simple Coloring" keep their capitals.
const skillRef=t=>/[A-Z]/.test(T[t].name.slice(1))||!T[t].name.includes(' ')?T[t].name:T[t].name.toLowerCase();
// Buttons once a Use it puzzle is solved: whatever is left to master the skill comes first, then Spot practice.
// Next puzzle is there while another puzzle is still unsolved (the arrows above the board replay a solved one).
function applyNext(t){
 const L=progress.lessons[t],k=applyIndex(t),more=pool(t,'apply').some((p,j)=>j!==k&&!applyIsSolved(t,p));
 const another=kind=>more?btn('Next puzzle','apply-next',kind):'';
 const extra=hasSpot(t)&&!spotDone(t)?'<button class="link-inline spot-link" data-a="stage:spot">Spot practice</button>':'';
 // just mastered with this puzzle: Mastered comes next (its own Next skill button)
 if(L.mastered)return (L.cheer?btn('Next','stage:done'):btn('Next skill','lesson:'+nextLesson(t)))+another('secondary')+extra;
 if(!applyMet(t))return another('')+extra;
 return btn('Practice a round','stage:drill')+another('secondary')+extra;
}
// Previous and next with "Puzzle 1 of 5" between them, then a dot per puzzle that turns green once it's solved (the
// open one is ringed).
function applyNavHtml(t){
 const ps=pool(t,'apply'),n=ps.length,k=applyIndex(t);
 if(n<2)return '';
 const dots=ps.map((p,j)=>'<i class="apply-dot'+(applyIsSolved(t,p)?' solved':'')+(j===k?' current':'')+'"></i>').join('');
 const solved=ps.filter(p=>applyIsSolved(t,p)).length;
 return '<div class="apply-nav"><button class="apply-step" data-a="apply-go:-1" aria-label="Previous puzzle">'+chev(-1)+'</button><span class="apply-count">Puzzle '+(k+1)+' of '+n+'</span><button class="apply-step" data-a="apply-go:1" aria-label="Next puzzle">'+chev(1)+'</button><span class="apply-dots" role="img" aria-label="'+solved+' of '+n+' solved">'+dots+'</span></div>';
}
// One short line, so the board starts high on a phone.
function applyIntro(t){
 if(t===S.SCAN)return 'Fill every empty square by scanning.';
 if(t===S.NAKED_SINGLE)return 'Solve it with naked singles.';
 if(t===S.HIDDEN_SINGLE)return 'Solve it with hidden singles.';
 if(t===S.ELIM)return 'Solve it by scanning. Erase the notes each digit rules out.';
 if(t===S.TOGETHER)return 'Solve it: singles first, then a pattern.';
 return 'Solve it. You’ll need '+skillName(t,'article')+'.';
}
// The tidy tip ("notes don't tidy themselves") shows until a Use it puzzle where notes stay put has been solved.
const tidyKnown=()=>ORDER.some(k=>selfTidy(k)&&hasApply(k)&&applySolved(k)>0);
// Once a puzzle is solved its card sits right under the board (the pad and the mode switch go): a sticker title,
// what's left to master the skill, three stats, then what's next.
function useSolvedHtml(t,s){
 // until the skill is mastered the count is out of what mastery needs, as on the path ("1 of 3") and in "two more"
 const L=progress.lessons[t],need=applyNeed(t),done=applySolved(t),left=need-done;
 const count=L.mastered?done+' of '+pool(t,'apply').length:Math.min(done,need)+' of '+need;
 // a solve with too many wrong digits doesn't count (APPLY_MAX_MISTAKES): it says so, with Start over to try again
 const sub=s.counted===false?'Try it again with fewer than '+(APPLY_MAX_MISTAKES+1)+' wrong digits to count it.':L.mastered?'Skill mastered.':left>0?'Solve '+numWord(left)+' more to master '+skillRef(t)+'.':L.passed?'':'Last step: a clean Practice round.';
 const stat=(v,label)=>'<div class="use-stat"><b>'+v+'</b><span>'+label+'</span></div>';
 return '<section class="panel lesson use-solved" role="status">'+burstSvg('l')+burstSvg('r')+
  '<h2 class="use-solved-title">Solved!</h2>'+(sub?'<p class="use-solved-sub">'+sub+'</p>':'')+
  '<div class="use-stats">'+stat(s.mistakes,'wrong '+plural(s.mistakes,'digit'))+stat(s.hints,plural(s.hints,'hint'))+stat(count,'solved')+'</div>'+
  '<div class="actions">'+(s.counted===false?btn('Start over','apply-reset','secondary'):'')+applyNext(t)+'</div>'+feedbackLinkHtml()+'</section>';
}
// phones held upright: Use it docks its pad and tools (re-rendered when the window crosses that width)
// (not held sideways under 500px tall: there the pad sits beside the board, as css/v2-board.css lays it out)
const USE_DOCK=matchMedia('(max-width: 620px) and (min-height: 501px), (max-width: 620px) and (orientation: portrait)');
USE_DOCK.addEventListener('change',()=>{if(page==='lesson'&&solve&&!solve.multi)render()});
function applyHtml(){
 const s=solve,t=lesson;
 if(s.empty)return '<section class="panel lesson summary-card summary-empty">'+emptyArtHtml()+'<h2>No puzzle here yet</h2><div class="actions">'+btn('Practice a round','stage:drill')+'</div></section>';
 if(s.multi){
  const task=s.multi,open=task.state==='open';
  const v=boardView(task);v.keyLabel='Squares to fill in';
  // open: the question bar (Check); solved: what's next on the card
  const fb=feedbackHtml(task),bar=open?qbarHtml({backOff:true,mid:taskHintBtn(task),main:btn('Check','check')}):'';
  return '<div class="studio practice'+(open?' numpad-side q-screen':'')+'" data-key="apply-'+t+'-'+s.idx+'"><section class="panel lesson practice-brief task-card apply-brief"><div class="eyebrow">Use it</div><p class="prompt">Write the notes for every purple square, then Check.</p></section><div class="board-wrap practice-board">'+boardHtml(v,{task})+(open?inputHtml(task):'')+applyNavHtml(t)+'</div><section class="panel lesson practice-response'+(open&&!fb?' practice-response-empty':'')+'">'+fb+(open?'':'<div class="actions">'+applyNext(t)+'</div>')+'</section>'+bar+'</div>';
 }
 const v=blankView(s.b,t===S.SCAN?emptyNotes():s.m.map((x,i)=>s.b[i]?0:x));
 v.given=s.given;v.active=s.sel;v.placed=s.placed;v.clickable=s.done?new Set():null;
 const M=s.msg?.marks||{};
 // while the coach points at a purple (or green) square, the selection's tints step aside so that color stands out
 if(M.key?.length||M.answer?.length)v.quietSel=true;
 else if(s.sel>=0){v.peers=new Set(peers[s.sel]);if(s.b[s.sel])v.same=new Set(cells.filter(i=>s.b[i]===s.b[s.sel]))}
 markView(v,M);
 v.stale=new Set(M.stale||[]);
 v.keyLabel=M.keyLabel||'The pattern';v.missLabel='Needs tidying';
 // the card holds just the one-line prompt; the puzzle arrows sit under the board
 const brief='<section class="panel lesson practice-brief task-card apply-brief"><div class="eyebrow">Use it</div><p class="prompt">'+applyIntro(t)+'</p></section>';
 if(s.done)return '<div class="studio practice apply-solved" data-key="apply-'+t+'-'+s.idx+'">'+brief+'<div class="board-wrap practice-board use-board">'+boardHtml(v)+applyNavHtml(t)+'</div>'+useSolvedHtml(t,s)+'</div>';
 // Play's tool row and pad: Notes on, a tap on one of the square's notes (lit) erases it (notes here are only ever
 // erased, never added). Press and hold a digit for the other mode. Hint steps the ladder.
 const erase=s.mode==='erase'&&t!==S.SCAN,sel=s.sel>=0&&!s.b[s.sel];
 // the pad stays live, as in Play: with Notes on the square's notes are lit (a tap erases one) and a digit that isn't a
 // note says it's already ruled out; with no empty square selected there's nothing to erase, so the keys rest
 const notes=erase&&sel?new Set(values(s.m[s.sel])):null,allowed=erase&&!sel?new Set():null;
 // a tap with nothing to do ("already ruled out") shows as a short note over the tool row that fades (the card says it too)
 const toastData=useToastState.value,toast=toastData?'<p class="play-toast use-toast" aria-hidden="true" data-key="toast-'+toastData.n+'">'+escapeHtml(toastData.text)+'</p>':'';
 const tools='<div class="actions tools play-tools use-tools">'+(t===S.SCAN?'':notesToolHtml(erase,false))+hintToolHtml(PLAY_HINTS[s.hint],'solve-hint',false)+toast+'</div>';
 // the tidy tip: a one-time note under the board, until the first digit goes in (and only until a puzzle like this is solved)
 const tidy=!s.msg&&!s.order.length&&selfTidy(t)&&t!==S.ELIM&&!tidyKnown()?'<div class="notice apply-tidy" role="status"><p>Notes don’t tidy themselves here: when you place a digit, erase the notes it rules out.</p></div>':'';
 // the board key goes on the message card with the words it explains, so nothing under the board moves
 const {board,legend}=boardHtml(v,{legendApart:true});
 const msg=s.msg?'<div class="notice '+(s.msg.tone==='try'?'try':'')+'" role="status"><p>'+escapeHtml(s.msg.text)+'</p></div>'+legend:tidy;
 // Start over: a quiet link on the message card, on every card color
 const actions='<button class="apply-restart" data-a="apply-reset">Start over</button>';
 // phones (FINAL-DESIGN S7): the pad and the tools dock at the bottom of the window, as in Play, with the coach's
 // message (two lines, a tap shows the whole card) right above them, so what it says is always on screen
 const pad=padHtml({allowed,on:notes,label:erase?'Erase a note':'Place a digit',cls:erase?'pad-notes-on':''});
 const dockMsg=s.msg?'<button class="use-dock-msg'+(s.msg.tone==='try'?' use-dock-try':'')+'" data-a="use-read" aria-hidden="true" tabindex="-1"><span>'+escapeHtml(s.msg.text)+'</span></button>':'';
 const below=USE_DOCK.matches?'<div class="use-dock">'+dockMsg+pad+tools+'</div>'+applyNavHtml(t):pad+tools+applyNavHtml(t);
 return '<div class="studio practice numpad-side'+(USE_DOCK.matches?' use-docked':'')+'" data-key="apply-'+t+'-'+s.idx+'">'+brief+'<div class="board-wrap practice-board use-board'+(t===S.SCAN?'':' use-holds')+'">'+board+below+'</div><section class="panel lesson practice-response'+(s.msg?' use-hint-message':'')+'">'+msg+'<div class="actions">'+actions+'</div></section></div>';
}
// A pad tap with nothing to do: the words fade in over the tool row for a moment, so the tap never looks lost.
const useToastState={value:null,n:0,timer:0};
function useToastShow(text){
 showToast(useToastState,text,()=>document.querySelector('#app .use-toast'));
 // on a short phone the tool row can sit just under the screen's edge: bring it up so the note is seen (the pad
 // above it stays on screen)
 requestAnimationFrame(()=>{
  const row=document.querySelector('#app .use-tools');if(!row)return;
  const over=row.getBoundingClientRect().bottom+8-innerHeight;
  if(over>0)scrollBy({top:over,behavior:reducedMotion()?'auto':'smooth'});
 });
}
// Phones held upright (one column): the board gives way a little (at most 15%, never below 280px) so the pad and the
// tool row are on the first screen with it; when that isn't enough the page scrolls. It's measured against the small
// viewport (100svh), which stays put while the address bar comes and goes, and the solved board keeps the same size.
let useFitMemo={key:'',w:0},useSvhEl=null,useFitW=innerWidth;
function useSvh(){
 if(!useSvhEl){useSvhEl=document.createElement('div');useSvhEl.setAttribute('aria-hidden','true');useSvhEl.style.cssText='position:fixed;left:0;top:0;width:0;height:100svh;visibility:hidden;pointer-events:none';document.body.appendChild(useSvhEl)}
 return useSvhEl.offsetHeight||innerHeight;
}
// Question screens on a phone held upright: the action bar is pinned to the bottom, so the board gives way (to at most
// 10% smaller: it keeps 90% of the width, because it's what you're reading) so the question, the whole board and the
// bar are on the first screen; when that isn't enough the page scrolls a little instead. Measured
// with the page at the top, against the small viewport, so it doesn't change while you scroll.
// The docked keys count too: their height is kept for the question (by its key), so the board doesn't change size
// when the keys give way to the answer panel.
let qFitMemo={key:'',keys:0};
function qFit(){
 const st=document.querySelector('#app .studio.q-screen'),f=st?.querySelector('.practice-board>.board-frame'),bar=st?.querySelector(':scope>.qbar');
 if(!f||!bar)return;
 f.style.width='';f.classList.remove('q-fit');
 const H=useSvh();
 if(getComputedStyle(bar).position!=='fixed'||H<innerWidth)return;
 const k=st.querySelector('.q-keys'),key=st.dataset.key||'';
 const keys=k&&getComputedStyle(k).position==='fixed'?k.offsetHeight:0;
 if(qFitMemo.key!==key)qFitMemo={key,keys:0};
 qFitMemo.keys=Math.max(qFitMemo.keys,keys);
 // the board's color key under it counts as part of the board
 const lg=st.querySelector('.practice-board>.legend'),end=lg?lg.getBoundingClientRect().bottom+8:f.getBoundingClientRect().bottom+12;
 const full=f.offsetWidth,over=end+scrollY-(H-bar.offsetHeight-qFitMemo.keys);
 // a smaller board scales its digits and notes with it (q-fit), so the notes still fit their squares
 if(over>0){f.style.width=Math.round(Math.max(full*.9,full-over))+'px';f.classList.add('q-fit')}
}
function useFit(){
 qFit();
 const w=document.querySelector('#app .use-board'),f=w?.querySelector(':scope>.board-frame');
 if(!f)return;
 f.style.width='';
 const H=useSvh(),key=w.closest('.studio')?.dataset.key||'',dock=w.querySelector(':scope>.use-dock');
 const tl=w.querySelector(':scope>.use-tools')||dock;
 // docked (phones): the page keeps room under its end for the dock, and the board gives way so it ends above it
 document.documentElement.style.setProperty('--use-dock-h',(dock?dock.offsetHeight:0)+'px');
 // when the strip shows the coach's whole message, the card under the board doesn't say it again: its words stay for
 // screen readers only (the strip is aria-hidden), and the card keeps the board key and Start over
 const said=dock?.querySelector('.use-dock-msg span');
 w.closest('.studio')?.classList.toggle('use-said',!!said&&said.scrollHeight<=said.clientHeight+1);
 if(innerWidth>620||H<innerWidth)return;
 if(!tl){if(useFitMemo.key===key&&useFitMemo.w)f.style.width=useFitMemo.w+'px';return}
 // (with room kept for the message strip, so the board's size doesn't change when the coach speaks)
 const strip=dock?.querySelector('.use-dock-msg'),dockH=dock?dock.offsetHeight-(strip?strip.offsetHeight+8:0)+42:0;
 const full=f.offsetWidth,over=dock?f.getBoundingClientRect().bottom+scrollY+8-(H-dockH):tl.getBoundingClientRect().bottom+scrollY+8-H;
 const fit=over>0&&full>280?Math.round(Math.max(280,full*.85,full-over)):0;
 if(fit)f.style.width=fit+'px';
 useFitMemo={key,w:fit};
}
// only a change of width re-fits (a phone's address bar changes the height while you scroll)
addEventListener('resize',()=>{if(innerWidth===useFitW)return;useFitW=innerWidth;if(document.querySelector('#app :is(.use-board,.q-screen)'))useFit()});
