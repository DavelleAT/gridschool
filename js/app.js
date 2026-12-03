// DOM updates (morph), welcome, backup / restore, install, render, actions and start-up. Loaded last.
'use strict';
/* ============================================================
   DOM updates: morph the new markup into the page so unchanged nodes stay put
   (animations play once, focus is kept).
   ============================================================ */
function syncAttrs(a,b){
 for(const at of [...a.attributes])if(!b.hasAttribute(at.name))a.removeAttribute(at.name);
 for(const at of [...b.attributes])if(a.getAttribute(at.name)!==at.value)a.setAttribute(at.name,at.value);
}
function syncChildren(a,b){
 const an=[...a.childNodes],bn=[...b.childNodes];
 bn.forEach((y,k)=>{
  const x=an[k];
  if(!x){a.appendChild(document.importNode(y,true));return}
  if(x.nodeType!==y.nodeType||x.nodeName!==y.nodeName||x.nodeType===1&&x.getAttribute('data-key')!==y.getAttribute('data-key')){a.replaceChild(document.importNode(y,true),x);return}
  if(x.nodeType!==1){if(x.nodeValue!==y.nodeValue)x.nodeValue=y.nodeValue;return}
  syncAttrs(x,y);syncChildren(x,y);
 });
 for(let k=an.length-1;k>=bn.length;k--)a.removeChild(an[k]);
}
function morph(el,html){if(el._html===html)return;el._html=html;const tpl=document.createElement('template');tpl.innerHTML=html;syncChildren(el,tpl.content)}
const appEl=document.querySelector('#app'),headerEl=document.querySelector('#header');
let lastRoute='';
/* ============================================================
   Welcome (first visit), backup / restore, install
   ============================================================ */
const isIOS=/iP(hone|ad|od)/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
let installEvt=null;
const WELCOME_SCENES=[[3,'Hidden single'],[7,'Pointing pair'],[9,'X-Wing'],[14,'Skyscraper']];
function welcomeHtml(){
 const st=(h,r,w)=>'<b style="--h:var(--c'+h+');--r:'+r+'deg">'+w+'</b>';
 return '<section class="welcome-card">'+
  '<div class="welcome-text">'+
   '<h1 class="welcome-title">Learn the '+st(0,-3,'tricks')+' that '+st(3,2,'solve')+' any '+st(4,-2,'sudoku.')+'</h1>'+
   '<p class="welcome-lede">Short lessons that show you each pattern, then let you try it. From your first pencil mark to X-Wings.</p>'+
   '<div class="actions welcome-actions">'+btn('Start the first lesson','welcome-start')+btn('Look around first','welcome-skip','secondary')+'</div>'+
   '<p class="welcome-small">No account needed. Your progress stays on this device. Moving from another device? <button class="link-inline" data-a="backup">Restore your progress</button></p>'+
  '</div>'+
  '<div class="welcome-stage" aria-hidden="true">'+
   '<div class="welcome-chip"></div><div class="welcome-board">'+'<div></div>'.repeat(81)+'</div>'+
   [1,5,9,3,7].map((n,k)=>'<div class="welcome-sticker s'+(k+1)+'">'+n+'</div>').join('')+
   '<div class="welcome-picks">'+WELCOME_SCENES.map(([,name],k)=>'<button data-k="'+k+'" tabindex="-1">'+name+'</button>').join('')+'</div>'+
  '</div>'+
 '</section>';
}
// The welcome board plays real drill boards on a loop: the area is outlined, the key squares light up, then the move happens.
let welcomeRun=0;
function welcomeDemo(){
 const board=appEl.querySelector('.welcome-board');if(!board)return;
 const run=++welcomeRun,live=()=>run===welcomeRun&&board.isConnected;
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const scenes=WELCOME_SCENES.map(([t,name])=>{const P=pool(t,'drill'),x=position(t,P[P.length-1],'drill');return {name,b:x.b,m:x.m||candidates(x.b),move:x.move,focus:x.facts.focus||[]}});
 const chip=appEl.querySelector('.welcome-chip'),picks=appEl.querySelector('.welcome-picks');
 const note=(i,d)=>board.querySelector('[data-n="'+i+':'+d+'"]');
 let loopId=0;
 async function play(s,me){
  const ok=()=>live()&&me===loopId,wait=ms=>new Promise(r=>setTimeout(r,ok()?ms:0));
  const cs=board.children;board.querySelectorAll('.welcome-area').forEach(a=>a.remove());
  for(let i=0;i<81;i++){cs[i].className='';cs[i].innerHTML=s.b[i]||'<div class="welcome-notes">'+[1,2,3,4,5,6,7,8,9].map(d=>'<span data-n="'+i+':'+d+'">'+(s.m[i]&bit(d)?d:'')+'</span>').join('')+'</div>'}
  chip.textContent=s.name;chip.classList.remove('in');void chip.offsetWidth;chip.classList.add('in');
  await wait(still?0:700);if(!ok())return;
  for(const u of s.focus){const r=units[u].map(row),c=units[u].map(col),x=Math.min(...c),y=Math.min(...r),a=document.createElement('span');a.className='welcome-area';Object.assign(a.style,{left:x/9*100+'%',top:y/9*100+'%',width:(Math.max(...c)-x+1)/9*100+'%',height:(Math.max(...r)-y+1)/9*100+'%'});board.appendChild(a)}
  await wait(still?0:900);
  for(const i of s.move.key){if(!ok())return;cs[i].classList.add('key');await wait(still?0:180)}
  if(still)return;await wait(800);if(!ok())return;
  if(s.move.put){const [i,n]=s.move.put;cs[i].className='win';cs[i].innerHTML='<span>'+n+'</span>'}
  else{s.move.cut.forEach(([i,d])=>note(i,d)?.classList.add('hit'));await wait(1300);if(!ok())return;s.move.cut.forEach(([i,d])=>{const n=note(i,d);if(n){n.classList.remove('hit');n.classList.add('gone')}})}
  await wait(1800);
 }
 async function loop(k){
  const me=++loopId;
  for(;live()&&me===loopId;k=(k+1)%scenes.length){[...picks.children].forEach((b,j)=>b.classList.toggle('on',j===k));await play(scenes[k],me);if(still)return}
 }
 picks.onclick=e=>{const b=e.target.closest('button');if(b)loop(+b.dataset.k)};
 loop(0);
}
// Backup code: the progress (minus unfinished drill sessions) as compressed JSON, base64url, with a version prefix.
const b64=u8=>{let t='';for(let k=0;k<u8.length;k+=8192)t+=String.fromCharCode(...u8.subarray(k,k+8192));return btoa(t).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const unb64=t=>Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function pipe(u8,Stream){return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new Stream('deflate-raw'))).arrayBuffer())}
async function makeBackupCode(){
 const {v,theme,lessons,days,last,welcomed,keep}=toStored(progress);
 const u8=new TextEncoder().encode(JSON.stringify({v,theme,lessons,days,last,welcomed,keep}));
 try{if(window.CompressionStream)return 'GS1.'+b64(await pipe(u8,CompressionStream))}catch{}
 return 'GS0.'+b64(u8);
}
async function readBackupCode(code){
 const m=String(code).replace(/\s+/g,'').match(/^GS([01])\.([A-Za-z0-9_-]+)$/);
 if(!m)throw new Error('format');
 let u8=unb64(m[2]);
 if(m[1]==='1')u8=await pipe(u8,DecompressionStream);
 const raw=JSON.parse(new TextDecoder().decode(u8));
 if(!raw||!raw.lessons||typeof raw.lessons!=='object')throw new Error('shape');
 return sanitize(raw);
}
const backup={code:'',msg:'',bad:false,pending:null};
const masteredIn=p=>p.lessons.filter(L=>L.mastered).length;
function backupHtml(){
 const B=backup,pend=B.pending;
 return '<h1 class="page-title backup-title">Back up or move your progress</h1>'+
 '<div class="backup-grid">'+
 '<section class="panel backup-card"><div class="eyebrow">Back up</div><h2>Your backup code</h2>'+
  '<p>Your progress is only saved in this browser. Copy this code into a note or an email to keep it safe, or paste it into Gridschool on another device.</p>'+
  '<textarea class="backup-code" readonly rows="4" aria-label="Your backup code">'+(B.code||'Making your code…')+'</textarea>'+
  '<div class="actions">'+btn(B.copied?'Copied ✓':'Copy code','backup-copy','',!B.code)+(navigator.share?btn('Share…','backup-share','secondary',!B.code):'')+'</div>'+
  '<p class="backup-note">'+masteredIn(progress)+' / '+N+' mastered · '+streak()+' day streak</p>'+
 '</section>'+
 '<section class="panel backup-card"><div class="eyebrow">Restore</div><h2>Paste a code</h2>'+
  '<p>This replaces the progress on this device with the progress in the code.</p>'+
  '<textarea id="restore-input" class="backup-code" rows="4" placeholder="GS1.…" aria-label="Backup code to restore" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>'+
  (pend?'<div class="notice backup-confirm" role="alert"><p><strong>Replace this device’s progress?</strong> This device: '+masteredIn(progress)+' / '+N+' mastered. Backup: '+masteredIn(pend)+' / '+N+' mastered.</p><div class="actions">'+btn('Yes, replace','restore-yes')+btn('Cancel','restore-no','secondary')+'</div></div>'
   :'<div class="actions">'+btn('Restore','restore')+'</div>')+
  (B.msg?'<p class="backup-msg'+(B.bad?' bad':'')+'" role="status">'+B.msg+'</p>':'')+
 '</section></div>'+
 '<div class="actions backup-back">'+btn('Back to skill map','home','secondary')+'</div>';
}
function openBackup(){
 page='backup';Object.assign(backup,{code:'',msg:'',bad:false,pending:null,copied:false});
 makeBackupCode().then(c=>{backup.code=c;if(page==='backup')render()});
}
function footHtml(){
 const tip=isIOS&&!standalone()?'<span>Install it: tap Share, then <strong>Add to Home Screen</strong>.</span>':'';
 const inst=installEvt?'<button class="link-inline" data-a="install">Install the app</button>':'';
 return '<footer class="home-foot"><span>Progress is saved on this device only.</span><button class="link-inline" data-a="backup">Back up or move progress</button>'+inst+tip+'</footer>';
}

function render(){
 if(page==='review'&&!session)page='home';
 document.documentElement.dataset.theme=progress.theme;
 morph(headerEl,headerHtml());
 const route=page+(page==='lesson'?':'+lesson+':'+progress.lessons[lesson].stage:'');
 let html='';
 if(page==='home')html=homeHtml();
 if(page==='lesson')html=lessonHtml();
 if(page==='review')html=reviewHtml();
 if(page==='play')html=playHtml();
 if(page==='welcome')html=welcomeHtml();
 if(page==='backup')html=backupHtml();
 if(page==='keep')html=keepHtml();
 morph(appEl,html);
 const lv=page==='lesson'?lvColor(lesson):page==='keep'?'var(--c1)':page==='review'&&session?(session.mode==='review'?'var(--c4)':lvColor(session.t)):'';
 appEl.classList.toggle('lv-pop',!!lv);if(lv)appEl.style.setProperty('--lv',lv);else appEl.style.removeProperty('--lv');
 if(page==='welcome')welcomeDemo();
 if(route!==lastRoute){lastRoute=route;window.scrollTo(0,0)}
}
function showFeedback(){
 requestAnimationFrame(()=>{
  // a Spot practice level up: bring its card (with Next board) into view, the answer sits just above it
  const el=document.querySelector('#app .spot-up')??[...document.querySelectorAll('#app .notice')].pop();if(!el)return;
  const r=el.getBoundingClientRect();
  if(r.bottom>innerHeight||r.top<0)el.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 });
}
function bringTaskIntoView(){
 const el=document.querySelector('.studio');
 if(!el)return;
 const top=el.getBoundingClientRect().top;
 if(top<0||top>window.innerHeight*.5)window.scrollTo({top:window.scrollY+top-12});
}

/* ============================================================
   Actions
   ============================================================ */
function currentTask(){
 if(page==='lesson'){const st=progress.lessons[lesson].stage;if(st==='drill')return !warmDone(lesson)&&learn?.task?learn.task:shownTask(session);if(st==='apply')return solve?.multi??null;if(st==='spot')return spotRun?.task??null}
 if(page==='keep')return spotRun?.task??null;
 if(page==='review')return shownTask(session);
 return null;
}
function enterStage(s){
 const L=progress.lessons[lesson];L.stage=s;
 if(s==='learn'){learn=null;tutSeen()}
 // Practise opens with the warm-up (the guided examples, steps 1 and on) until it's been done once
 if(s==='drill'){
  if(!warmDone(lesson)){L.step=Math.max(1,L.step);startLearn(lesson)}
  else{learn=null;session=resumeDrill(lesson,s);if(!session)startSession(lesson,s)}
 }
 if(s==='spot'){if(hasSpot(lesson))startSpot(lesson);else{L.stage='learn';startLearn(lesson)}}
 if(s==='apply'){
  // coming back to Apply after solving the open puzzle: go on to the next one you haven't solved
  const ps=pool(lesson,'apply');
  if(ps.length>1&&applyIsSolved(lesson,ps[applyIndex(lesson)])&&ps.some(p=>!applyIsSolved(lesson,p)))applyGo(lesson,'unsolved');else startApply(lesson);
 }
 save();
}
function openLesson(k){lesson=k;page='lesson';progress.last={t:k};progress.lessons[k].seen=true;session=null;enterStage(progress.lessons[k].stage)}
function openKeep(){page='keep';session=null;startKeep();save()}
function readyToCheck(task){
 const k=task.kind;
 if(k==='find')return task.sel.size>0;
 if(k==='cut')return task.cuts.size>0;
 if(k==='place')return task.cell>=0&&task.digit>0;
 if(k==='notes')return task.notes.size>0;
 if(k==='notesMulti')return task.cells.some(i=>task.notesBy[i].size);
 if(k==='explain')return task.choice!==null;
 if(k==='spot')return task.yes!==null;
 if(k==='order')return task.pick!==null;
 return true;
}
function check(task){
 if(task.state!=='open'||viewing(task))return;
 if(task.mode==='spot'){spotCheck(task);return}
 if(!readyToCheck(task)){task.issue=task.kind==='cut'?'Mark at least one note to erase first.':task.kind==='place'?'Choose a square and a digit first.':['explain','spot','order'].includes(task.kind)?'Pick an answer first.':'Tap at least one square first.';return}
 task.issue='';
 const ok=checkTask(task);
 if(task.mode==='learn'||task.mode==='apply'){
  if(ok){task.state='right';if(task.mode==='apply')markApplied(task.x.t,task.x.p);else markPractice()}else task.tries++;
  return;
 }
 const yesNo=task.kind==='spot';
 if(!task.counted){
  task.counted=true;
  progress.lessons[task.t].attempts.push({ok,time:Date.now()});
  if(progress.lessons[task.t].attempts.length>60)progress.lessons[task.t].attempts.shift();
  // a hinted answer isn't right first time
  if(ok&&!task.retry&&!task.hint)session.correct++;
 }
 // yes/no questions only have one other answer, so a wrong one is explained right away
 if(ok)task.state='right';else if(yesNo)task.state='wrong';else task.tries++;
 markPractice();persistDrill();save();
}
function action(code){
 const [id,param]=code.split(':'),num=Number(param);
 if(id==='tut-play'||id==='tut-replay'){if(id==='tut-replay')tut.k=0;tut.playing=true;tutTick();return render()}
 if(id==='tut-pause'){tut.playing=false;clearTimeout(tutTimer);return render()}
 if(id==='tut-go'){tut.k=num;tut.playing=false;clearTimeout(tutTimer);tutSeen();return render()}
 if(id==='tut-step'&&tut){tut.k=Math.max(0,Math.min(tut.frames.length-1,tut.k+num));tut.playing=false;clearTimeout(tutTimer);tutSeen();return render()}
 if(id==='welcome-start'){progress.welcomed=true;save();openLesson(0);return render()}
 if(id==='welcome-skip'){progress.welcomed=true;save();page='home';return render()}
 if(id==='install'&&installEvt){installEvt.prompt();installEvt.userChoice.finally(()=>{installEvt=null;render()});return}
 if(id==='backup'){progress.welcomed=true;save();openBackup();return render()}
 if(id==='backup-copy'){navigator.clipboard?.writeText(backup.code).then(()=>{backup.copied=true;render()},()=>{appEl.querySelector('.backup-code')?.select()});return}
 if(id==='backup-share'){navigator.share({title:'Gridschool backup',text:backup.code}).catch(()=>{});return}
 if(id==='restore'){
  const v=document.querySelector('#restore-input')?.value||'';
  if(!v.trim()){backup.msg='Paste a backup code first.';backup.bad=true;return render()}
  readBackupCode(v).then(p=>{backup.pending=p;backup.msg='';backup.bad=false;render()},()=>{backup.pending=null;backup.msg='That code didn’t work. Copy the whole thing, starting with GS.';backup.bad=true;render()});
  return;
 }
 if(id==='restore-no'){backup.pending=null;return render()}
 if(id==='restore-yes'&&backup.pending){
  progress=backup.pending;progress.welcomed=true;save();
  const box=document.querySelector('#restore-input');if(box)box.value='';
  backup.pending=null;backup.bad=false;backup.msg='Restored ✓ '+masteredIn(progress)+' / '+N+' mastered.';
  makeBackupCode().then(c=>{backup.code=c;render()});return render();
 }
 if(id==='drill-back'&&session?.hist?.length){session.view=session.view==null?session.hist.length-1:Math.max(0,session.view-1);render();bringTaskIntoView();return}
 if(id==='drill-fwd'&&session?.view!=null){session.view++;if(session.view>=session.hist.length)session.view=null;render();bringTaskIntoView();return}
 if(id==='drill-view'&&session?.hist?.length){session.view=0;render();bringTaskIntoView();return}
 if(id==='fold'&&GROUPS[num]){const g=GROUPS[num][0];progress.folded=progress.folded.includes(g)?progress.folded.filter(x=>x!==g):[...progress.folded,g];save();return render()}
 if(id==='theme'){progress.theme=progress.theme==='dark'?'light':'dark';save();return render()}
 if(id==='home'){if(!progress.welcomed){progress.welcomed=true;save()}page='home';session=null;return render()}
 if(id==='review'){page='home';session=null;return render()}
 if(id==='play'){page='play';session=null;startGame();return render()}
 if(id==='lesson'){openLesson(num);return render()}
 if(id==='keep'){openKeep();return render()}
 if(id==='stage'){if(page!=='lesson')openLesson(session?.t??lesson);session=null;enterStage(param);return render()}
 if(id==='review-due'||id==='review-mix'){
  page='review';const due=dueTechs(),seen=T.map((_,k)=>k).filter(k=>progress.lessons[k].attempts.length);
  startSession(0,'review',id==='review-due'&&due.length?due:seen.length?seen:null);window.scrollTo(0,0);return render();
 }
 if(id==='weak'){page='review';startSession(num,'drill');window.scrollTo(0,0);return render()}
 if((id==='learn-next'||id==='learn-back')&&learn){
  const L=progress.lessons[lesson];L.step=Math.max(1,Math.min(learn.steps.length-1,L.step+(id==='learn-next'?1:-1)));
  buildLearnTask();save();render();bringTaskIntoView();return;
 }
 if(id==='warm-done'&&page==='lesson'){progress.lessons[lesson].warm=true;session=null;enterStage('drill');render();bringTaskIntoView();return}
 if(page==='lesson'&&progress.lessons[lesson].stage==='apply'&&(id==='apply-go'||id==='apply-next')){applyGo(lesson,id==='apply-next'?'unsolved':num);render();bringTaskIntoView();return}
 if(page==='lesson'&&progress.lessons[lesson].stage==='apply'&&solve&&!solve.multi&&!solve.empty){
  const s=solve;
  if(id==='pad'){if(s.sel<0)return;if(s.mode==='erase'&&s.t!==0)solveErase(s.sel,num);else solvePlace(s.sel,num);return render()}
  if(id==='solve-mode'){s.mode=param;return render()}
  if(id==='solve-hint'){solveHint();render();showFeedback();return}
  if(id==='apply-reset'){startApply(lesson,true);return render()}
 }
 if(spotAction(id)){render();if(id==='spot-next'||id==='spot-skip')bringTaskIntoView();else showFeedback();return}
 const task=currentTask();
 if(task){
  if(viewing(task))return;
  if(id==='reveal'){revealTask(task);if(task.mode!=='learn'&&task.mode!=='apply')persistDrill();render();showFeedback();return}
  if(id==='check'){check(task);render();showFeedback();return}
  if(id==='hint'){
   task.hint++;task.fb=null;
   if(task.hint>maxHint(task))revealTask(task);
   if(task.mode==='drill')persistDrill();
   render();showFeedback();return;
  }
  if(id==='retry'){sessionNext(true);render();bringTaskIntoView();return}
  if(id==='next'){sessionNext();render();bringTaskIntoView();return}
  if(task.state!=='open')return;
  task.issue='';if(task.fb&&!task.fb.ok)task.fb=null;
  if(id==='choice')task.choice=num;
  if(id==='yes'){task.yes=num;if(num===0)task.sel.clear()}
  if(id==='pick')task.pick=num;
  if(id==='pad'){
   if(task.kind==='place'&&task.cell>=0)task.digit=num;
   if(task.kind==='notes')task.notes.has(num)?task.notes.delete(num):task.notes.add(num);
   if(task.kind==='notesMulti'&&task.cell>=0){const s=task.notesBy[task.cell];s.has(num)?s.delete(num):s.add(num)}
   if(task.kind==='cut'&&task.cell>=0&&task.x.m[task.cell]&bit(num)){const k=task.cell+':'+num;task.cuts.has(k)?task.cuts.delete(k):task.cuts.add(k)}
  }
  return render();
 }
 if(page!=='play'||!game)return;
 const g=game;
 if(id==='mode'){playMode=param;edition=0;startGame()}
 if(id==='level'){level=num;edition=0;startGame()}
 if(id==='new-game'){edition++;startGame()}
 if(id==='pad')enter(num);
 if(id==='erase')enter(0);
 if(id==='hint'){giveHint();persistGame();render();showFeedback();return}
 if(id==='play-opts'){playOpts=!playOpts;return render()}
 if(id==='why')g.message=g.data.reasons?.[g.selected]?.text||'Select a digit you placed to see the logic behind it.';
 if(id==='note-mode')g.noteMode=!g.noteMode;
 if(id==='mistakes')g.check=!g.check;
 if(id==='auto')g.auto=!g.auto;
 if(id==='undo'||id==='redo'){const from=g[id],to=id==='undo'?g.redo:g.undo;if(from.length){to.push(clone(g.data));g.data=from.pop();g.hint=0;g.shown=null;g.message='';g.marks={};g.placed=-1}}
 persistGame();render();
}
function clickCell(i){
 if(page==='lesson'&&progress.lessons[lesson].stage==='apply'&&solve&&!solve.multi){solve.sel=i;solve.placed=-1;return render()}
 const task=currentTask();
 if(task){
  if(task.state!=='open'||viewing(task))return;
  const v=boardView(task);if(v.clickable&&!v.clickable.has(i))return;
  task.issue='';if(task.fb&&!task.fb.ok)task.fb=null;
  const k=task.kind;
  if(k==='find'||k==='spot'){task.sel.has(i)?task.sel.delete(i):task.sel.add(i);if(k==='spot'&&task.sel.size)task.yes=1}
  if(k==='cut'||k==='notesMulti')task.cell=i;
  if(k==='place')task.cell=i;
  return render();
 }
 if(page==='play'&&game){game.selected=i;game.placed=-1;render()}
}
document.addEventListener('click',e=>{
 const a=e.target.closest('[data-a]');if(a&&!a.disabled){action(a.dataset.a);return}
 const c=e.target.closest('[data-cell]');if(c&&c.getAttribute('aria-disabled')!=='true')clickCell(Number(c.dataset.cell));
});
let swipe=null;
document.addEventListener('touchstart',e=>{swipe=e.target.closest('.tut-screen')&&e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null},{passive:true});
document.addEventListener('touchend',e=>{
 if(!swipe||!tut)return;const t=e.changedTouches[0],dx=t.clientX-swipe.x,dy=t.clientY-swipe.y;swipe=null;
 if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.5)action('tut-step:'+(dx<0?1:-1));
},{passive:true});
document.addEventListener('keydown',e=>{
 if(e.target.matches('input,textarea,select')||e.ctrlKey||e.metaKey||e.altKey)return;
 const k=e.key;
 if(e.target.matches('[role="radio"]')&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k)){
  const g=[...e.target.parentElement.querySelectorAll('[role="radio"]:not([disabled])')];
  const nx=g[(g.indexOf(e.target)+(['ArrowDown','ArrowRight'].includes(k)?1:-1)+g.length)%g.length];
  if(nx){e.preventDefault();action(nx.dataset.a);document.querySelector('[data-a="'+nx.dataset.a+'"]')?.focus()}
  return;
 }
 if(/^[1-9]$/.test(k)&&(currentTask()||page==='play'||page==='lesson'&&solve&&progress.lessons[lesson].stage==='apply')){e.preventDefault();action('pad:'+k)}
 // Apply: arrows move the selection, N switches between placing and erasing, Backspace/Delete switch to erasing
 const s=solve;
 if(page==='lesson'&&s&&!s.multi&&!s.empty&&!s.done&&progress.lessons[lesson].stage==='apply'&&!currentTask()){
  if(s.t!==0&&k.toLowerCase()==='n'){action('solve-mode:'+(s.mode==='erase'?'place':'erase'));return}
  if(s.t!==0&&(k==='Backspace'||k==='Delete')){e.preventDefault();if(s.mode!=='erase')action('solve-mode:erase');return}
  const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-9,ArrowDown:9}[k];
  if(d&&!e.target.matches('[role="radio"],[role="tab"]')){e.preventDefault();s.sel=((s.sel<0?0:s.sel)+d+81)%81;s.placed=-1;render();appEl.querySelector('[data-cell="'+s.sel+'"]')?.focus({preventScroll:true})}
  return;
 }
 if(page==='play'&&game){
  if(k==='Backspace'||k==='Delete'){e.preventDefault();action('erase')}
  if(k.toLowerCase()==='n')action('note-mode');
  const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-9,ArrowDown:9}[k];
  if(d){e.preventDefault();game.selected=((game.selected<0?0:game.selected)+d+81)%81;render();appEl.querySelector('[data-cell="'+game.selected+'"]')?.focus({preventScroll:true})}
 }
});
// Test hook: read-only view of the current state for the automated checks.
window.__sg={backup,readBackupCode,get page(){return page},get lesson(){return lesson},task:()=>currentTask(),get session(){return session},get solve(){return solve},get learn(){return learn},progress:()=>progress};
if(!progress.welcomed)page='welcome';
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;render()});
addEventListener('appinstalled',()=>{installEvt=null;render()});
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
render();
