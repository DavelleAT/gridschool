// Play: graded puzzles from the Play library, with or without a coach.
'use strict';
/* ============================================================
   Play. Four difficulties, 40 puzzles each (js/data.js playLibrary, made by tools/build-play.mjs),
   graded by the hardest technique the solve needs. A new puzzle is the next one not played yet at that
   difficulty (easier first, then round again), shuffled by sudoku symmetries so a repeat looks new.
   Each difficulty keeps its own puzzle open: progress.play.cur, saved in progress.sessions['play:L:s'].
   ============================================================ */
const lexicon=['Easy','Medium','Hard','Expert'];
const PLAY_KEYS=['easy','medium','hard','expert'];
// What each difficulty needs, and its sticker colour
const PLAY_LEVELS=[{c:'var(--c3)',needs:'Singles only'},{c:'var(--c4)',needs:'Needs pointing or pairs'},{c:'var(--c1)',needs:'Needs X-Wing, Swordfish, Skyscraper, Kite or Colouring'},{c:'var(--c0)',needs:'Needs XY-Wing or XYZ-Wing'}];
const PLAY_HINTS=['Hint: which technique?','Where should I look?','Show the logic','Make the move'];
const PLAY_HINTS_SHORT=['Hint','Where?','Show me','Do it'];
const playUi={sheet:null,pick:0,doneHidden:false,shake:-1,focus:null};
const PI={
 chev:'<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6"/></svg>',
 clock:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/></svg>',
 pencil:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/></svg>',
 erase:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 20h12M5.5 14.5l8-8 5 5-6.5 6.5H9z"/><path d="M10 10l5 5"/></svg>',
 undo:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4L4 9l5 5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
 redo:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l5 5-5 5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>',
 bulb:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21.5h4"/><path d="M8.5 14.5A6.5 6.5 0 1 1 15.5 14.5c-.8.7-1 1.4-1 2.5h-5c0-1.1-.2-1.8-1-2.5z"/></svg>'
};
// the difficulty sticker: four bars, as many filled as the level
const playTag=L=>'<span class="play-tag" style="--lvc:'+PLAY_LEVELS[L].c+'"><svg viewBox="0 0 20 20" aria-hidden="true">'+[0,1,2,3].map(k=>'<rect x="'+(1.5+k*4.6)+'" y="'+(14-k*3.6)+'" width="3" height="'+(4.5+k*3.6)+'" rx="1" fill="'+(k<=L?'#2a2140':'none')+'" stroke="#2a2140" stroke-width="1.4"/>').join('')+'</svg></span>';
const playTime=ms=>{const s=Math.max(0,Math.floor(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s/60)%60,x=String(s%60).padStart(2,'0');return (h?h+':'+String(m).padStart(2,'0'):String(m).padStart(2,'0'))+':'+x};

// The s-th puzzle started at difficulty L: the library in order, then round again, each time with its own shuffle.
function playPuzzle(L,s){
 const list=playLibrary[PLAY_KEYS[L]],[p,hardest,uses]=list[s%list.length];
 const S=symmetry(spotSeed(L+1,s+1,4099));
 return {given:symBoard(S,readBoard(p),[]).b,hardest,uses};
}
const playSaved=L=>{const s=progress.play.cur[L];return s>=0?progress.sessions['play:'+L+':'+s]:null};
const playOpen=L=>{const q=playSaved(L);return !!q&&!q.data?.finished};
// Open the current puzzle of the chosen difficulty, or (fresh) the next one, which takes the old one's place.
function startGame(fresh=false){
 const P=progress.play,L=P.level;
 if(fresh||P.cur[L]<0){if(P.cur[L]>=0)delete progress.sessions['play:'+L+':'+P.cur[L]];P.cur[L]=P.n[L]++;save()}
 const s=P.cur[L],key='play:'+L+':'+s,{given,hardest}=playPuzzle(L,s);
 const q=progress.sessions[key];
 const ok=q&&Array.isArray(q.data?.b)&&q.data.b.length===81&&given.every((n,i)=>!n||q.data.b[i]===n)&&Array.isArray(q.data.notes);
 game={key,L,s,hardest,given,solution:solutions(given,1)[0],selected:-1,hint:0,shown:null,message:'',marks:{},placed:-1,
  data:{b:[...given],notes:emptyNotes(),removed:emptyNotes(),mistakes:0,log:[],hints:[],last:null,reasons:{}},undo:[],redo:[],noteMode:false,elapsed:0,uses:null};
 if(ok)Object.assign(game,{data:q.data,undo:Array.isArray(q.undo)?q.undo:[],redo:Array.isArray(q.redo)?q.redo:[],noteMode:!!q.noteMode,elapsed:Number(q.elapsed)||0,uses:Array.isArray(q.uses)?q.uses:null});
 // auto-notes and show mistakes are settings now, for every game
 Object.defineProperties(game,{auto:{get:()=>progress.prefs.auto},check:{get:()=>progress.prefs.mistakes}});
 if(!ok)persistGame();
 playUi.doneHidden=false;
}
function persistGame(){const {key,data,undo,redo,noteMode,elapsed,uses}=game;progress.sessions[key]={data,undo:undo.slice(-40),redo:redo.slice(-40),noteMode,elapsed,uses};save()}
const clone=x=>JSON.parse(JSON.stringify(x));
// The techniques a solve of this board takes, hardest first: [name, technique, steps]. Groups are named by size.
function playUses(given){
 const tr=trace(given);if(!tr.done)return null;
 const name=mv=>mv.t===5||mv.t===6?(mv.t===5?'Naked ':'Hidden ')+(['pair','triple','quad'][mv.key.length-2]||'group')
  :{2:'Naked single',3:'Hidden single',7:'Pointing',8:'Box/line',9:'X-Wing',10:'Swordfish',11:'XY-Wing',14:'Skyscraper',15:'Kite',16:'Colouring',17:'XYZ-Wing'}[mv.t]||T[mv.t].name;
 const out=new Map();
 for(const mv of tr.steps){const k=name(mv),e=out.get(k)||[k,mv.t,0];e[2]++;out.set(k,e)}
 return [...out.values()].sort((a,b)=>techRank[b[1]]-techRank[a[1]]||b[2]-a[2]);
}
function editGame(change){
 const g=game;g.undo.push(clone(g.data));if(g.undo.length>81)g.undo.shift();g.redo=[];g.placed=-1;
 change(g.data);g.hint=0;g.shown=null;g.message='';g.marks={};
 if(g.data.b.every((n,i)=>n===g.solution[i])&&!g.data.finished){g.data.finished=Date.now();g.uses=playUses(g.given);progress.play.tip=true;playUi.doneHidden=false;markPractice()}
 persistGame();
}
const validBoard=b=>!b.some((n,i)=>n&&peers[i].some(j=>b[j]===n));
const logicalNotes=g=>candidates(g.data.b).map((m,i)=>m&~g.data.removed[i]);
function available(g){const b=g.data.b,m=logicalNotes(g);if(!validBoard(b)||b.some((n,i)=>!n&&!m[i]))return [];for(const t of logicOrder){const mv=movesFor(b,m,t)[0];if(mv)return [mv]}return []}
function wrongEntries(g){return cells.filter(i=>g.data.b[i]&&!g.given[i]&&g.data.b[i]!==g.solution[i])}
function rationale(g,i,n){
 const b=[...g.data.b],m=logicalNotes(g);if(!validBoard(b))return null;
 const steps=[];
 for(let k=0;k<40;k++){
  const place=[...movesFor(b,m,2),...movesFor(b,m,3)].find(x=>x.put[0]===i&&x.put[1]===n);
  if(place)return {t:place.t,text:[...steps,facts(place,b,m).why].join(' ')};
  const cut=logicOrder.slice(2).map(t=>movesFor(b,m,t)[0]).find(Boolean);
  if(!cut)break;
  steps.push('First, '+aN(techLabel(cut))+': '+facts(cut,b,m).why);apply(b,m,cut);
 }
 return null;
}
// A short buzz, where the device can (Android browsers; iPhone browsers can't), and only after a tap.
const playBuzz=ms=>{if(progress.prefs.haptics&&navigator.vibrate&&navigator.userActivation?.isActive!==false)try{navigator.vibrate(ms)}catch{}};
function enter(n){
 const g=game,i=g.selected;
 if(i<0||g.given[i]||g.data.finished)return;
 const b=g.data.b;
 if(n&&g.noteMode){
  if(b[i])return;
  const present=Boolean((g.auto?logicalNotes(g):g.data.notes)[i]&bit(n));
  if(g.auto){
   const logical=present&&available(g).length&&(()=>{const m=logicalNotes(g);return logicOrder.some(t=>movesFor(b,m,t).some(x=>x.cut.some(([j,d])=>j===i&&d===n)))})();
   if(!logical){g.message='Auto-notes only lets you erase a note you can prove. Turn auto-notes off in Settings to edit freely.';return}
   editGame(s=>{s.removed[i]|=bit(n)});return;
  }
  editGame(s=>{if(present)s.notes[i]&=~bit(n);else s.notes[i]|=bit(n)});
  return;
 }
 if(b[i]===n||!n&&!b[i]&&!g.data.notes[i])return;
 const prior=b[i];let why=null;
 if(n){b[i]=0;why=rationale(g,i,n);b[i]=prior}
 editGame(s=>{
  if(prior){s.removed.fill(0)}
  s.b[i]=n;s.notes[i]=0;
  if(n){for(const j of peers[i])s.notes[j]&=~bit(n);if(why)s.log.push(why.t);if(n!==g.solution[i])s.mistakes++}
  s.last=n?{cell:i,text:why?.text||'This one wasn’t forced by any technique from the position before it. It may still be right, but you couldn’t have proved it yet.'}:null;
  if(n)s.reasons[i]=s.last;else delete s.reasons[i];
 });
 g.placed=n?i:-1;
 // a wrong digit, with Show mistakes on: red, a little shake, and a buzz
 if(n&&n!==g.solution[i]&&g.check){playUi.shake=i;playBuzz(70)}
}
function giveHint(){
 const g=game;if(g.data.finished)return;
 const wrong=wrongEntries(g);
 if(wrong.length){g.message=(wrong.length===1?'One of your digits isn’t right':numWord(wrong.length)+' of your digits aren’t right')+' (red). Fix '+(wrong.length===1?'it':'them')+' and the coach can help again.';g.message=cap(g.message);g.marks={bad:wrong};return}
 g.shown??=available(g)[0];
 if(!g.shown){g.message='Your notes have hidden a possibility. Turn on auto-notes in Settings to let the coach see the full picture.';return}
 const mv=g.shown,f=facts(mv,g.data.b,logicalNotes(g));
 if(g.hint===3){
  editGame(s=>{
   if(mv.put){const [i,n]=mv.put;s.b[i]=n;s.notes[i]=0;for(const j of peers[i])s.notes[j]&=~bit(n);g.selected=i;s.reasons[i]={cell:i,text:f.why}}
   for(const [i,n] of mv.cut){s.removed[i]|=bit(n);s.notes[i]&=~bit(n)}
   s.log.push(mv.t);s.hints.push({t:mv.t,tier:4});
  });
  if(mv.put)g.placed=mv.put[0];
  g.message=f.why;return;
 }
 g.hint++;g.data.hints.push({t:mv.t,tier:g.hint});
 g.message=g.hint===1?'Look for '+aN(techLabel(mv))+'.':g.hint===2?(mv.t===16?'Try the '+f.digit+'s. Follow their strong links through the outlined areas.':'Look in '+list(f.focus.map(unitName))+' (outlined).'):f.why;
 g.marks=g.hint===2?{outline:f.focus}:g.hint===3?{key:mv.key,red:mv.cut.map(c=>c.join(':')),answer:mv.put?[mv.put[0]]:[],outline:f.focus}:{};
 persistGame();
}
// Hints asked for: each run of hints on one move starts at the first tier.
const playHintCount=g=>g.data.hints.filter(h=>h.tier===1).length;

/* ---------- Screens: the bar, the board with its pad, the coach, the sheet and the finish card ---------- */
function playLevelSheet(){
 const P=progress.play,g=game,pick=playUi.pick,name=lexicon[pick];
 const resume=pick!==g.L&&playOpen(pick),open=!g.data.finished;
 const note=!open?'':pick===g.L?'This replaces your current puzzle.':'Your current puzzle is saved.';
 return '<div class="play-scrim" data-a="play-close"></div><section class="play-sheet" role="dialog" aria-modal="true" aria-labelledby="play-sheet-title"><div class="play-grab" aria-hidden="true"></div>'+
  '<div class="play-sheet-head"><h2 id="play-sheet-title">New puzzle</h2><button class="play-close" data-a="play-close" aria-label="Close">×</button></div>'+
  '<div class="play-group"><h3>How</h3><div class="play-seg" role="radiogroup" aria-label="Mode">'+[['coach','With a coach','Hints when you’re stuck'],['free','On my own','No hints']].map(([k,a,b])=>'<button role="radio" aria-checked="'+(P.mode===k)+'" data-a="play-mode:'+k+'">'+a+'<small>'+b+'</small></button>').join('')+'</div></div>'+
  '<div class="play-group"><h3>Difficulty</h3><div class="play-levels" role="radiogroup" aria-label="Difficulty">'+lexicon.map((n,k)=>'<button class="play-lv" role="radio" aria-checked="'+(k===pick)+'" data-a="play-pick:'+k+'" style="--lvc:'+PLAY_LEVELS[k].c+'">'+playTag(k)+'<span class="play-lv-text"><b>'+n+'</b><small>'+PLAY_LEVELS[k].needs+'</small></span><span class="play-lv-check" aria-hidden="true"></span></button>').join('')+'</div></div>'+
  '<div class="play-sheet-foot">'+(resume?btn('Continue '+name+' puzzle','play-go','play-primary')+'<button class="link-inline play-fresh" data-a="play-start">Start a new '+name+' puzzle</button>':btn('Start '+name+' puzzle','play-start','play-primary'))+(note?'<p class="play-note">'+note+'</p>':'')+'</div></section>';
}
function playFinishHtml(g){
 const coached=progress.play.mode==='coach',hints=playHintCount(g),{mistakes}=g.data;
 const uses=(g.uses??=playUses(g.given))||[],tc=t=>t<=4?'var(--c3)':t<=8?'var(--c4)':t===11||t===17?'var(--c0)':'var(--c1)';
 const stat=(v,label)=>'<div class="play-stat"><b>'+v+'</b><span>'+label+'</span></div>';
 return '<div class="play-finish-layer'+(playUi.doneHidden?' play-finish-closed':'')+'"><div class="play-scrim play-finish-scrim" data-a="play-hide-done"></div>'+
  '<section class="play-finish" aria-labelledby="play-finish-title"><button class="play-close play-finish-x" data-a="play-hide-done" aria-label="Close and see the board">×</button>'+
  '<span class="play-sticker s1"></span><span class="play-sticker s2"></span><span class="play-sticker s3"></span><span class="play-sticker s4"></span>'+
  '<h2 class="play-finish-title" id="play-finish-title">Solved!</h2><p class="play-finish-sub">'+lexicon[g.L]+' puzzle, '+(coached?'with a coach':'on your own')+'</p>'+
  '<div class="play-stats'+(coached?'':' two')+'">'+stat(playTime(g.elapsed),'time')+stat(mistakes,'wrong '+plural(mistakes,'digit'))+(coached?stat(hints,plural(hints,'hint')):'')+'</div>'+
  (uses.length?'<h3>Techniques used</h3><ul class="play-techs">'+uses.map(([name,t,n])=>'<li style="--tc:'+tc(t)+'">'+name+' <span>×'+n+'</span></li>').join('')+'</ul>':'')+
  '<div class="actions">'+btn('New '+lexicon[g.L]+' puzzle','play-new','play-primary')+btn('Change difficulty','play-sheet','secondary')+'</div></section></div>';
}
function playHtml(){
 const g=game,{b,notes,finished}=g.data,P=progress.prefs,coached=progress.play.mode==='coach',L=g.L;
 const shownNotes=g.auto||g.hint>=3?logicalNotes(g):notes;
 const v=blankView(b,shownNotes.map((x,i)=>b[i]?0:x));
 v.given=g.given;v.active=finished?-1:g.selected;v.placed=g.placed;
 if(g.selected>=0&&!finished){if(P.peers)v.peers=new Set(peers[g.selected]);if(b[g.selected]&&P.match)v.same=new Set(cells.filter(i=>b[i]===b[g.selected]))}
 const bad=b.flatMap((n,i)=>n&&!g.given[i]&&(g.check?n!==g.solution[i]:peers[i].some(j=>b[j]===n))?[i]:[]);
 bad.forEach(i=>v.bad.add(i));
 const M=g.marks||{};(M.bad||[]).forEach(i=>v.bad.add(i));(M.key||[]).forEach(i=>v.key.add(i));(M.red||[]).forEach(id=>v.red.add(id));(M.answer||[]).forEach(i=>v.answer.add(i));v.outline=M.outline||[];
 v.keyLabel='The pattern';
 const full=new Set(digits.filter(d=>b.filter(n=>n===d).length===9));
 const why=coached&&!finished&&g.data.reasons?.[g.selected];
 const msg=finished?'':g.message;
 // phones: the coach talks in a strip above the pad
 const strip=finished?(playUi.doneHidden?'<div class="play-strip play-strip-done"><p><b>Solved!</b> '+playTime(g.elapsed)+'</p><button class="link-inline" data-a="play-show-done">See results</button></div>':'')
  :msg?'<div class="play-strip" role="status"><p>'+escapeHtml(msg)+'</p></div>'
  :why?'<div class="play-strip"><button class="link-inline" data-a="why">Why is this digit here?</button></div>':'';
 const tools='<div class="actions tools play-tools'+(coached?' coached':'')+'">'+
  '<button class="toggle play-tool'+(g.noteMode?' on':'')+'" data-a="note-mode" aria-pressed="'+g.noteMode+'">'+PI.pencil+'<span>Notes</span></button>'+
  '<button class="button secondary play-tool" data-a="erase"'+(finished?' disabled':'')+'>'+PI.erase+'<span>Erase</span></button>'+
  '<button class="button secondary play-tool" data-a="undo"'+(g.undo.length?'':' disabled')+'>'+PI.undo+'<span>Undo</span></button>'+
  '<button class="button secondary play-tool play-redo" data-a="redo" aria-label="Redo" title="Redo"'+(g.redo.length?'':' disabled')+'>'+PI.redo+'</button>'+
  (coached?'<button class="button play-tool play-hint-tool" data-a="hint" aria-label="'+PLAY_HINTS[g.hint]+'"'+(finished?' disabled':'')+'>'+PI.bulb+'<span>'+PLAY_HINTS_SHORT[g.hint]+'</span></button>':'')+
 '</div>';
 const tips=(progress.play.tip||finished?'':'<p class="play-tip play-tip-phone">Tip: press and hold a digit to add it as a note.</p>')+'<p class="play-tip play-tip-desk">Keys: <kbd>N</kbd> notes · <kbd>⌫</kbd> erase</p>';
 const side=finished?playFinishHtml(g)
  :coached?'<section class="panel lesson play-coach"><div class="eyebrow">Coach</div><p>Tap a square, then a digit. Stuck? Ask for a hint.</p><div class="actions">'+btn(PLAY_HINTS[g.hint],'hint')+(why?btn('Why is this digit here?','why','secondary'):'')+'</div>'+
   (msg?'<div class="notice" role="status"><p>'+escapeHtml(msg)+'</p></div>':'')+'</section>'
  :msg?'<section class="panel lesson play-said"><div class="notice" role="status"><p>'+escapeHtml(msg)+'</p></div></section>':'';
 return '<h1 class="play-sr">Play</h1><div class="play-bar">'+
  '<button class="play-level" data-a="play-sheet" aria-haspopup="dialog" aria-label="Difficulty: '+lexicon[L]+'. Change">'+playTag(L)+lexicon[L]+PI.chev+'</button>'+
  '<p class="play-needs">'+PLAY_LEVELS[L].needs+'</p>'+
  '<div class="play-right">'+(P.timer?'<span class="play-timer" role="timer" aria-label="Time">'+PI.clock+'<span class="play-timer-t">'+playTime(g.elapsed)+'</span></span>':'')+
  '<button class="button secondary play-new" data-a="play-sheet" aria-haspopup="dialog">New puzzle</button></div></div>'+
  '<div class="studio numpad-side play-studio" data-key="game-'+g.key+'"><div class="board-wrap play-board">'+boardHtml(v,{legend:coached&&g.hint>0})+strip+
  padHtml({on:g.noteMode&&g.selected>=0&&!b[g.selected]?new Set(values(shownNotes[g.selected])):null,cls:g.noteMode?'note-mode':'',full})+tools+tips+'</div>'+side+'</div>'+
  (playUi.sheet==='level'?playLevelSheet():'');
}
// After a render: the shake on a wrong digit, and focus into the sheet when it opens (back to the chip when it closes).
function playAfterRender(){
 if(page!=='play')return;
 if(playUi.shake>=0){
  const c=document.querySelector('#app .play-board [data-cell="'+playUi.shake+'"]');playUi.shake=-1;
  if(c){c.classList.remove('play-shake');void c.offsetWidth;c.classList.add('play-shake');c.addEventListener('animationend',()=>c.classList.remove('play-shake'),{once:true})}
 }
 if(playUi.focus){document.querySelector(playUi.focus)?.focus({preventScroll:true});playUi.focus=null}
}
function playCloseSheet(){if(!playUi.sheet)return false;playUi.sheet=null;playUi.focus='#app .play-level';return true}
function playAction(id,param,num){
 const g=game,P=progress.play;
 if(id==='play-sheet'){playUi.sheet='level';playUi.pick=g.L;playUi.focus='#app .play-sheet .play-close';return render()}
 if(id==='play-close'){playCloseSheet();return render()}
 if(id==='play-pick'&&lexicon[num]){playUi.pick=num;return render()}
 if(id==='play-mode'&&['coach','free'].includes(param)){P.mode=param;g.marks={};g.message='';g.hint=0;g.shown=null;save();return render()}
 if(id==='play-start'||id==='play-go'||id==='play-new'){
  if(id!=='play-new')P.level=playUi.pick;
  playUi.sheet=null;startGame(id!=='play-go');window.scrollTo(0,0);return render();
 }
 if(id==='play-hide-done'){playUi.doneHidden=true;return render()}
 if(id==='play-show-done'){playUi.doneHidden=false;return render()}
 if(id==='pad')enter(num);
 if(id==='erase')enter(0);
 if(id==='hint'){if(P.mode!=='coach')return;giveHint();persistGame();render();showFeedback();return}
 if(id==='why')g.message=g.data.reasons?.[g.selected]?.text||'Select a digit you placed to see the logic behind it.';
 if(id==='note-mode')g.noteMode=!g.noteMode;
 if(id==='undo'||id==='redo'){const from=g[id],to=id==='undo'?g.redo:g.undo;if(from.length){to.push(clone(g.data));g.data=from.pop();g.hint=0;g.shown=null;g.message='';g.marks={};g.placed=-1}}
 persistGame();render();
}

/* ---------- Press and hold a digit: a note in Digits mode (a digit in Notes mode), without switching ---------- */
let playHold=null;
function playHoldDigit(n){
 const g=game;if(!g||g.selected<0||g.data.finished)return;
 g.noteMode=!g.noteMode;enter(n);g.noteMode=!g.noteMode;
 if(!progress.play.tip){progress.play.tip=true;save()}
 playBuzz(15);persistGame();render();
 const k=document.querySelector('#app .play-board [data-a="pad:'+n+'"]');
 if(k){k.classList.add('play-held');setTimeout(()=>k.classList.remove('play-held'),260)}
}
document.addEventListener('pointerdown',e=>{
 const k=e.target.closest('#app .play-board .pad button');
 if(!k||k.disabled||e.button>0||page!=='play'||!game)return;
 const n=+k.dataset.a.split(':')[1];
 playHold={x:e.clientX,y:e.clientY,fired:false,t:setTimeout(()=>{if(playHold){playHold.fired=true;playHoldDigit(n)}},400)};
});
document.addEventListener('pointermove',e=>{if(playHold&&!playHold.fired&&Math.hypot(e.clientX-playHold.x,e.clientY-playHold.y)>12){clearTimeout(playHold.t);playHold=null}});
for(const t of ['pointerup','pointercancel'])document.addEventListener(t,()=>{if(playHold&&!playHold.fired){clearTimeout(playHold.t);playHold=null}});
// the click that ends a press and hold does nothing more
document.addEventListener('click',e=>{if(playHold?.fired&&e.target.closest('.pad')){e.stopImmediatePropagation();e.preventDefault()}playHold=null},true);
document.addEventListener('contextmenu',e=>{if(e.target.closest('#app .play-board .pad'))e.preventDefault()});

/* ---------- The timer counts while Play is on screen and the puzzle is open ---------- */
let playTick=Date.now(),playTicks=0;
setInterval(()=>{
 const now=Date.now(),dt=Math.min(now-playTick,5000);playTick=now;
 if(page!=='play'||!game||game.data.finished||document.hidden)return;
 game.elapsed+=dt;
 const el=document.querySelector('#app .play-timer-t');if(el)el.textContent=playTime(game.elapsed);
 if(++playTicks%15===0)persistGame();
},1000);
document.addEventListener('visibilitychange',()=>{playTick=Date.now();if(document.hidden&&page==='play'&&game)persistGame()});
