// Play: graded puzzles from the Play library, with or without a coach.
'use strict';
/* ============================================================
   Play. Four difficulties, 40 puzzles each (js/data.js playLibrary, made by tools/build-play.mjs),
   graded by the hardest technique the solve needs. A new puzzle is the next one not played yet at that
   difficulty (easier first, then round again), shuffled by sudoku symmetries so a repeat looks new.
   Each difficulty keeps its own puzzle open: progress.play.cur, saved in progress.sessions['play:L:s'].
   The Play tab opens that puzzle paused, or (none open) the setup view, so the clock only runs once you press
   Start or Resume. game is null while the setup view shows.
   ============================================================ */
const PLAY_LEVEL_NAMES=['Easy','Medium','Hard','Expert'];
const PLAY_KEYS=['easy','medium','hard','expert'];
// Sticker colors by difficulty.
const PLAY_LEVELS=[{c:'var(--c3)'},{c:'var(--c4)'},{c:'var(--c1)'},{c:'var(--c0)'}];
// The coach's ladder, one set of words on phones and laptops: which technique, where, show the logic, make the move
const PLAY_HINTS=['Hint','Where?','Show me','Do it'];
// toast: a short note that fades (auto-notes refusing an erase); it takes no room, so nothing moves
// wave: the key of the game just solved, so the finish wave plays once, at the solve (never on See results or a reload)
// line: the phone coach line is up (its × puts the level row back until the next hint)
const playUi={sheet:null,pick:0,mode:'coach',doneHidden:false,shake:-1,focus:null,wave:null,line:false};
// Phones and tablets: the coach talks on a line in place of the level row (HANDOFF 3.13 #1); tapping its words opens
// the full words in a sheet (More). Laptops: on the coach card beside the board.
const playPhone=()=>matchMedia('(max-width:899px)').matches;
// The finish screen covers the whole window on every width (HANDOFF 3.9, 3.11); its × shows the solved board.
const playFinishOpen=()=>page==='play'&&game?.data.finished&&!playUi.doneHidden;
const playToastState={value:null,n:0,timer:0};
function playToast(text){
 showToast(playToastState,text,()=>page==='play');
}
const PLAY_ICONS={
 chev:'<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6"/></svg>',
 clock:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/></svg>',
 pencil:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/></svg>',
 erase:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 20h12M5.5 14.5l8-8 5 5-6.5 6.5H9z"/><path d="M10 10l5 5"/></svg>',
 undo:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4L4 9l5 5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
 redo:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l5 5-5 5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>',
 pause:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>',
 play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
 bulb:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21.5h4"/><path d="M8.5 14.5A6.5 6.5 0 1 1 15.5 14.5c-.8.7-1 1.4-1 2.5h-5c0-1.1-.2-1.8-1-2.5z"/></svg>'
};
// Note style (Settings): full notes, or corner and center marks. Both kinds of marks are saved with the game
// (data.corner, data.center: a mask per square, like notes) and kept when the style changes; the board shows the
// style's own. In marks style game.markMode is null (digits), 'corner' or 'center'; game.lastMark is the kind a
// press and hold adds.
const SAVED_UNDO_LIMIT=40,UNDO_LIMIT=81;
const MARKS_KEYS={corner:'C',center:'N'};
const playMarks=()=>progress.prefs.marks;
// a save from before marks: empty marks (and the same for each undo step)
const withMarks=d=>{if(d&&!Array.isArray(d.corner))d.corner=emptyNotes();if(d&&!Array.isArray(d.center))d.center=emptyNotes();return d};
// the difficulty sticker: four bars, as many filled as the level
const playTag=L=>'<span class="play-tag" style="--lvc:'+PLAY_LEVELS[L].c+';--lvc-on:'+PLAY_LEVELS[L].c.replace('--c','--on-c')+'"><svg viewBox="0 0 20 20" aria-hidden="true">'+[0,1,2,3].map(k=>'<rect x="'+(1.5+k*4.6)+'" y="'+(14-k*3.6)+'" width="3" height="'+(4.5+k*3.6)+'" rx="1" fill="'+(k<=L?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.4"/>').join('')+'</svg></span>';
const playTime=ms=>{const s=Math.max(0,Math.floor(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s/60)%60,x=String(s%60).padStart(2,'0');return (h?h+':'+String(m).padStart(2,'0'):String(m).padStart(2,'0'))+':'+x};

// The s-th puzzle started at difficulty L: the library in order, then round again, each time with its own shuffle.
function playPuzzle(L,s){
 const list=playLibrary[PLAY_KEYS[L]],[p,hardest,uses]=list[s%list.length];
 const S=symmetry(spotSeed(L+1,s+1,4099));
 return {given:symBoard(S,readBoard(p),[]).b,hardest,uses};
}
// A saved game's board data (the game, or an undo or redo step), checked before play: missing or broken note arrays
// and lists get their empty defaults, so a half-written or hand-edited save can't break digit entry. null: the board
// itself doesn't fit the puzzle, and that game starts fresh (the rest of the save is untouched).
const playMasks=a=>Array.isArray(a)&&a.length===81&&a.every(v=>Number.isInteger(v)&&v>=0&&v<1024)?a:emptyNotes();
function playRepair(d,given){
 if(!d||typeof d!=='object'||!Array.isArray(d.b)||d.b.length!==81||!d.b.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=9&&(!given[i]||n===given[i])))return null;
 for(const k of ['notes','corner','center','removed','proven'])d[k]=playMasks(d[k]);
 d.mistakes=Number.isInteger(d.mistakes)&&d.mistakes>=0?d.mistakes:0;
 d.log=Array.isArray(d.log)?d.log.filter(e=>Number.isInteger(e)||Array.isArray(e)&&Number.isInteger(e[0])):[];
 d.hints=Array.isArray(d.hints)?d.hints.filter(h=>h&&typeof h==='object'&&Number.isInteger(h.tier)):[];
 if(d.seen!==undefined&&!Array.isArray(d.seen))delete d.seen;
 const why=r=>r&&typeof r==='object'&&Number.isInteger(r.cell)&&typeof r.text==='string';
 d.reasons=d.reasons&&typeof d.reasons==='object'&&!Array.isArray(d.reasons)?Object.fromEntries(Object.entries(d.reasons).filter(([,r])=>why(r))):{};
 if(!why(d.last))d.last=null;
 if(d.finished&&typeof d.finished!=='number')d.finished=Date.now();
 return d;
}
const playSaved=L=>{const s=progress.play.cur[L];return s>=0?progress.sessions['play:'+L+':'+s]:null};
const playOpen=L=>{const q=playSaved(L);return !!q&&!q.data?.finished};
// Open the current puzzle of the chosen difficulty, or (fresh) the next one, which takes the old one's place.
// Each game keeps its own mode (coach or on my own) and whether it's paused; a new game takes the mode last chosen.
function startGame(fresh=false){
 const P=progress.play,L=P.level;
 if(fresh||P.cur[L]<0){if(P.cur[L]>=0)delete progress.sessions['play:'+L+':'+P.cur[L]];P.cur[L]=P.n[L]++;save()}
 const s=P.cur[L],key='play:'+L+':'+s,{given,hardest}=playPuzzle(L,s);
 const q=progress.sessions[key];
 const ok=!!q&&typeof q==='object'&&!!playRepair(q.data,given);
 // undo and redo steps are checked the same way; one that can't be repaired is dropped
 const steps=a=>Array.isArray(a)?a.map(d=>playRepair(d,given)).filter(Boolean):[];
 game={key,L,s,hardest,given,solution:solutions(given,1)[0],selected:-1,hint:0,shown:null,message:'',marks:{},placed:-1,
  data:{b:[...given],notes:emptyNotes(),corner:emptyNotes(),center:emptyNotes(),removed:emptyNotes(),proven:emptyNotes(),mistakes:0,log:[],hints:[],last:null,reasons:{}},undo:[],redo:[],noteMode:false,markMode:null,lastMark:'center',elapsed:0,uses:null,mode:P.mode,paused:false};
 // a game saved before modes were kept per game: coached if it used a hint, otherwise the mode it was being played in
 if(ok)Object.assign(game,{data:q.data,undo:steps(q.undo),redo:steps(q.redo),noteMode:!!q.noteMode,elapsed:Number(q.elapsed)||0,uses:Array.isArray(q.uses)?q.uses:null,
  mode:['coach','free'].includes(q.mode)?q.mode:q.data.hints?.length?'coach':P.mode,paused:q.paused===true&&!q.data.finished,
  markMode:['corner','center'].includes(q.markMode)?q.markMode:null,lastMark:q.lastMark==='corner'?'corner':'center',
  // the coach's ladder on the move it was explaining: a reload carries on with the same hint, not a new one
  hint:!q.data.finished&&Number.isInteger(q.hint)&&q.hint>0&&q.hint<4?q.hint:0});
 // auto-notes and show mistakes are settings now, for every game
 // (auto-notes works with full notes only)
 Object.defineProperties(game,{auto:{get:()=>progress.prefs.auto&&!progress.prefs.marks},check:{get:()=>progress.prefs.mistakes}});
 if(game.hint){
  game.shown=available(game)[0];
  if(game.shown)showPlayHint(game);
  else game.hint=0;
 }
 if(!ok)persistGame();
 playUi.doneHidden=false;
}
function persistGame(){if(!tabActive())return;const {key,data,undo,redo,noteMode,markMode,lastMark,elapsed,uses,mode,paused,hint}=game;progress.sessions[key]={data,undo:undo.slice(-SAVED_UNDO_LIMIT),redo:redo.slice(-SAVED_UNDO_LIMIT),noteMode,markMode,lastMark,elapsed,uses,mode,paused,hint};save()}
// The coach can explain a digit you placed, as long as it's the right one
const playWhy=g=>g.mode==='coach'&&!g.data.finished&&!g.paused&&g.data.b[g.selected]===g.solution[g.selected]&&!g.given[g.selected]?g.data.reasons?.[g.selected]:null;
const clone=x=>JSON.parse(JSON.stringify(x));
// The techniques a solve of this board takes, hardest first: [name, technique, steps]. Groups are named by size.
function playUses(given){
 const tr=trace(given);if(!tr.done)return null;
 const out=new Map();
 for(const mv of tr.steps){const k=skillName(mv.t,'play',mv.key.length),e=out.get(k)||[k,mv.t,0];e[2]++;out.set(k,e)}
 return [...out.values()].sort((a,b)=>techRank[b[1]]-techRank[a[1]]||b[2]-a[2]);
}
function editGame(change){
 const g=game;g.undo.push(clone(g.data));if(g.undo.length>UNDO_LIMIT)g.undo.shift();g.redo=[];g.placed=-1;
 change(g.data);g.hint=0;g.shown=null;g.message='';g.marks={};
 if(g.data.b.every((n,i)=>n===g.solution[i])&&!g.data.finished){
  tickPlayClock();
  g.data.finished=Date.now();g.selected=-1;g.uses=playUses(g.given);progress.play.tip=true;playUi.doneHidden=false;playUi.wave=g.key;markPractice();
 }
 persistGame();
}
const validBoard=b=>!b.some((n,i)=>n&&peers[i].some(j=>b[j]===n));
const logicalNotes=(g,b=g.data.b)=>candidates(b).map((m,i)=>m&~g.data.removed[i]);
function available(g){const b=g.data.b,m=logicalNotes(g);if(!validBoard(b)||b.some((n,i)=>!n&&!m[i]))return [];for(const t of logicOrder){const mv=movesFor(b,m,t)[0];if(mv)return [mv]}return []}
function wrongEntries(g){return cells.filter(i=>g.data.b[i]&&!g.given[i]&&g.data.b[i]!==g.solution[i])}
function rationale(g,i,n){
 const b=[...g.data.b],m=logicalNotes(g);if(!validBoard(b))return null;
 const steps=[],cuts=[],why=x=>coachWhy(g,x,facts(x,b,m),b);
 for(let k=0;k<40;k++){
  const place=[...movesFor(b,m,S.NAKED_SINGLE),...movesFor(b,m,S.HIDDEN_SINGLE)].find(x=>x.put[0]===i&&x.put[1]===n);
  if(place)return {t:place.t,text:[...steps,why(place)].join(' '),cuts};
  const cut=logicOrder.slice(2).map(t=>movesFor(b,m,t)[0]).find(Boolean);
  if(!cut)break;
  steps.push('First, '+aN(techLabel(cut))+': '+why(cut));cuts.push(cut);apply(b,m,cut);
 }
 return null;
}
// A short buzz, where the device can (Android browsers; iPhone browsers can't), and only after a tap.
// Haptics are off until Gridschool ships as an app (the Settings row is gone; the saved choice stays). Turn back on with HAPTICS=true.
const HAPTICS=false;
const playBuzz=ms=>{if(HAPTICS&&progress.prefs.haptics&&navigator.vibrate&&navigator.userActivation?.isActive!==false)try{navigator.vibrate(ms)}catch{/* Vibration is optional and some browsers reject it. */}};
function enter(n){
 const g=game,i=g.selected;
 if(i<0||g.given[i]||g.data.finished||g.paused)return;
 const b=g.data.b,marks=playMarks();
 // a corner or center mark: on or off, in an empty square
 if(n&&marks&&g.markMode){
  if(b[i])return;
  const k=g.markMode;
  editGame(s=>{s[k][i]^=bit(n)});g.hi={cell:i,d:n};
  return;
 }
 if(n&&g.noteMode&&!marks){
  if(b[i])return;
  const present=Boolean((g.auto?logicalNotes(g):g.data.notes)[i]&bit(n));
  if(g.auto){
   // a note goes when a pattern on the board rules it out. The rest of that pattern's erases stay allowed (proven) after
   // the first one breaks the pattern, until a digit is erased or replaced (as removed is); undo keeps them in step.
   let proof=null;
   const logical=present&&(!!(g.data.proven[i]&bit(n))||available(g).length&&canProveErase(b,logicalNotes(g),i,n,mv=>{proof=mv}));
   g.hi={cell:i,d:n};
   if(!logical){playToast('No pattern rules that note out yet.');return}
   editGame(s=>{s.removed[i]|=bit(n);for(const [j,e] of proof?.cut||[])s.proven[j]|=bit(e);s.proven[i]&=~bit(n)});g.hi={cell:i,d:n};return;
  }
  editGame(s=>{if(present)s.notes[i]&=~bit(n);else s.notes[i]|=bit(n)});
  // writing a note lights up every placed copy of that digit (see playHtml)
  g.hi={cell:i,d:n};
  return;
 }
 // tapping the digit a square already holds takes it out again (Undo puts it back)
 if(n&&b[i]===n)n=0;
 // Erase on an empty square clears what the board shows there: notes, or (in marks style) its corner and center marks
 // (with auto-notes on, the notes shown aren't the ones written, so Erase leaves an empty square alone)
 if(n&&b[i]===n||!n&&!b[i]&&(g.auto||!(marks?g.data.corner[i]||g.data.center[i]:g.data.notes[i])))return;
 const prior=b[i];let why=null;
 if(n){b[i]=0;why=rationale(g,i,n);b[i]=prior}
 editGame(s=>{
  if(prior){s.removed.fill(0);s.proven.fill(0)}
  s.b[i]=n;s.notes[i]=0;
  if(n||marks){s.corner[i]=0;s.center[i]=0}
  if(n){for(const j of peers[i]){s.notes[j]&=~bit(n);s.corner[j]&=~bit(n);s.center[j]&=~bit(n)}if(why){why.cuts.forEach(c=>logMove(s,c));logMove(s,{t:why.t})}if(n!==g.solution[i])s.mistakes++}
  s.last=n?{cell:i,text:why?.text||'This one wasn’t forced by any technique from the position before it. It may still be right, but you couldn’t have proved it yet.'}:null;
  if(n)s.reasons[i]=s.last;else delete s.reasons[i];
 });
 g.placed=n?i:-1;g.hi=null;
 // a wrong digit, with Show mistakes on: red, a little shake, and a buzz
 if(n&&n!==g.solution[i]&&g.check){playUi.shake=i;playBuzz(70)}
}
function giveHint(){
 const g=game;if(g.data.finished||g.paused)return;
 g.msgKind='hint';
 const wrong=wrongEntries(g);
 if(wrong.length){g.message=(wrong.length===1?'One of your digits isn’t right':numWord(wrong.length)+' of your digits aren’t right')+' (red). Fix '+(wrong.length===1?'it':'them')+' and the coach can help again.';g.message=cap(g.message);g.marks={bad:wrong};return}
 g.shown??=available(g)[0];
 if(!g.shown){g.message=playMarks()?'The coach can’t find a step it can explain from here.':'Your notes have hidden a possibility. Turn on auto-notes in Settings to let the coach see the full picture.';return}
 const mv=g.shown;
 if(g.hint===3){
  const why=coachWhy(g,mv,facts(mv,g.data.b,logicalNotes(g)));
  editGame(s=>{
   if(mv.put){const [i,n]=mv.put;s.b[i]=n;s.notes[i]=s.corner[i]=s.center[i]=0;for(const j of peers[i]){s.notes[j]&=~bit(n);s.corner[j]&=~bit(n);s.center[j]&=~bit(n)}g.selected=i;s.reasons[i]={cell:i,text:why}}
   for(const [i,n] of mv.cut){s.removed[i]|=bit(n);s.notes[i]&=~bit(n)}
   logMove(s,mv);s.hints.push({t:mv.t,tier:4});
  });
  // the move is made: nothing more to say (a placed digit offers Why is this digit here?)
  if(mv.put)g.placed=mv.put[0];
  return;
 }
 g.hint++;g.data.hints.push({t:mv.t,tier:g.hint});
 showPlayHint(g);
 persistGame();
}
function showPlayHint(g){
 const mv=g.shown,f=facts(mv,g.data.b,logicalNotes(g));
 g.msgKind='hint';
 g.message=g.hint===1?'Look for '+aN(techLabel(mv))+'.':g.hint===2?(mv.t===S.COLORING?'Try the '+f.digit+'s. Follow their strong links through the outlined areas.':'Look in '+areaList(f.focus)+' (outlined).'):coachWhy(g,mv,f);
 g.marks=g.hint===2?{outline:f.focus}:g.hint===3?{key:mv.key,red:mv.cut.map(c=>c.join(':')),answer:mv.put&&!mv.key.includes(mv.put[0])?[mv.put[0]]:[],outline:f.focus}:{};
}
// The coach's reasons in marks style: no "notes" the player never wrote.
function marksWhy(mv,f){
 const n=f.digit;
 if(mv.t===S.NAKED_SINGLE)return f.whyDigits??'This square’s row, column and box already use every digit except '+n+'. Only one digit fits: '+n+'.';
 if(mv.t===S.HIDDEN_SINGLE)return cap(unitName(f.focus[0]))+' needs '+aN(n)+', and this is the only square in it that can still take one. So the '+n+' goes here.';
 return f.why.replace(/any other notes in them can be erased/,'no other digit can go in them').replace(/\bnotes\b/g,'possible digits').replace(/\bnote\b/g,'possible digit');
}
// The coach talks about notes only where the player can see them: auto-notes on, or their own notes in the move's
// squares and areas holding every digit still possible there. Otherwise (notes off or partial, or marks style) it
// words the reason by digits.
function coachWhy(g,mv,f,b=g.data.b){
 if(!playMarks()&&g.auto)return f.why;
 const m=logicalNotes(g,b),own=g.data.notes,area=new Set([...mv.key,...mv.cut.map(c=>c[0]),...(mv.put?[mv.put[0]]:[])]);
 f.focus.forEach(u=>units[u]?.forEach(i=>area.add(i)));
 const full=!playMarks()&&[...area].every(i=>b[i]||(own[i]&m[i])===m[i]);
 return full?f.why:marksWhy(mv,f);
}
/* The solve log (data.log): one entry per technique use, for the finish screen's What you used. A digit placed
   logs the single that placed it; the eliminations its reason needed first, and every move a hint made, log their
   technique once per move (data.seen keeps their signatures, so a pointing pair that several placements lean on
   counts once). An entry is the technique id, or [id, squares] for pairs, triples, quads and pointing (named by
   size). Saves from before keep their plain ids. */
const LOG_SIZED=new Set([S.NAKED_SUBSET,S.HIDDEN_SUBSET,S.POINTING]);
function logMove(s,mv){
 if(mv.key&&!mv.put){
  const sig=mv.t+':'+mv.key.join(',')+':'+mv.cut.map(c=>c.join('.')).join(',');
  if(!Array.isArray(s.seen))s.seen=[];
  if(s.seen.includes(sig))return;
  s.seen.push(sig);
 }
 s.log.push(LOG_SIZED.has(mv.t)&&mv.key?[mv.t,mv.key.length]:mv.t);
}
// What you used: the log's techniques with how often, most used first (ties: the harder one first)
function playUsed(g){
 const out=new Map();
 for(const e of g.data.log||[]){
  const [t,size]=[].concat(e);if(!SKILL_NAMES[t]&&!T[t])continue;
  // pointing is named by its size (Pointing pair, Pointing triple), as the subsets are
  const name=t===S.POINTING&&size?cap(skillName(t,'move',size)):skillName(t,'play',size),x=out.get(name)||[name,t,0];x[2]++;out.set(name,x);
 }
 return [...out.values()].sort((a,b)=>b[2]-a[2]||techRank[b[1]]-techRank[a[1]]);
}
// Hints asked for: each run of hints on one move starts at the first tier.
const playHintCount=g=>g.data.hints.filter(h=>h.tier===1).length;

/* ---------- Screens: the bar, the board with its pad, the coach, the sheets and the finish card ---------- */
// The choices a new puzzle takes: how (with a coach or on my own) and the difficulty. Shared by the setup view
// and the New puzzle sheet.
const playModeHtml=()=>'<div class="play-group play-how"><h3>How</h3><div class="play-seg" role="radiogroup" aria-label="Mode">'+[['coach','With a coach','Hints when you’re stuck'],['free','On my own','No hints']].map(([k,a,b])=>'<button role="radio" aria-checked="'+(playUi.mode===k)+'" data-a="play-mode:'+k+'">'+a+'<small>'+b+'</small></button>').join('')+'</div></div>';
// a level's needs line, with names like W-Wing and Empty Rectangle never split across lines
const playNeeds=k=>PLAY_LEVEL_NEEDS[k].replace(/([A-Z]+-Wing|Empty Rectangle)/g,'<span class="play-nw">$1</span>');
const playLevelsHtml=()=>'<div class="play-group play-difficulty"><h3>Difficulty</h3><div class="play-levels" role="radiogroup" aria-label="Difficulty">'+PLAY_LEVEL_NAMES.map((n,k)=>'<button class="play-lv" role="radio" aria-checked="'+(k===playUi.pick)+'" data-a="play-pick:'+k+'" style="--lvc:'+PLAY_LEVELS[k].c+'">'+playTag(k)+'<span class="play-lv-text"><b>'+n+'</b><small>'+playNeeds(k)+'</small></span><span class="play-lv-check" aria-hidden="true"></span></button>').join('')+'</div></div>';
// The big button says what starting does: only one puzzle per difficulty is kept, so a new one replaces the open one.
function playGoHtml(){
 const pick=playUi.pick,name=PLAY_LEVEL_NAMES[pick],open=playOpen(pick);
 return '<div class="play-sheet-foot">'+(open&&game?.L!==pick?btn('Continue '+name+' puzzle','play-go','play-primary')+'<button class="link-inline play-fresh" data-a="play-start">Replace my '+name+' puzzle</button>'
  :btn((open?'Replace my ':'Start ')+name+' puzzle','play-start','play-primary'))+'</div>';
}
const playLevelSheet=()=>'<div class="play-scrim" data-a="play-close"></div><section class="play-sheet" role="dialog" aria-modal="true" aria-labelledby="play-sheet-title"><div class="play-grab" aria-hidden="true"></div>'+
 '<div class="play-sheet-head"><h2 id="play-sheet-title">New puzzle</h2><button class="play-close" data-a="play-close" aria-label="Close">×</button></div>'+playModeHtml()+playLevelsHtml()+playGoHtml()+'</section>';
// No puzzle open: choose how to play and the difficulty. In Play settings are below Start.
// Phones: the page title "Play" (as Learn's "Your path"), with the gear at its right end and the tab bar below; on
// tablets and laptops (the rail) it's for screen readers only, so the page looks as before.
const playSetupHtml=()=>'<div class="play-page-top"><h1 class="play-page-title">Play</h1></div><section class="play-setup" aria-labelledby="play-setup-title"><h2 class="play-setup-title" id="play-setup-title">New puzzle</h2>'+playModeHtml()+playLevelsHtml()+playGoHtml()+
 '<div class="play-group play-prefs"><h3>In Play</h3><div class="settings-rows">'+prefRow('timer','Show timer')+prefRow('mistakes','Show mistakes')+autoRow(false)+'</div></div></section>';
// The Play tab: the open puzzle of the last difficulty, paused, or the setup view when there isn't one.
// The game still in memory is that puzzle as last played (its clock included), so it's kept, not read back.
function playEnter(){
 const P=progress.play;playUi.sheet=null;
 if(playOpen(P.level)){if(game?.key!=='play:'+P.level+':'+P.cur[P.level]||game.data.finished)startGame();if(!game.paused){game.paused=true;persistGame()}}
 else{game=null;playUi.pick=P.level;playUi.mode=P.mode}
}
// Browser Forward back into Play, or a reload on it: a just-finished puzzle shows again, solved, with its card
// closed (See results opens it). Otherwise it's the Play tab as usual.
function playReturn(){
 const P=progress.play,key='play:'+P.level+':'+P.cur[P.level];
 if(game?.data.finished&&game.key===key){playUi.sheet=null;playUi.doneHidden=true;return}
 if(!game&&playSaved(P.level)?.data?.finished){playUi.sheet=null;startGame();if(game.data.finished){if(!game.uses)game.uses=playUses(game.given);playUi.doneHidden=true;return}}
 playEnter();
}
// The tool row's Notes toggle and Hint tool, shared by Play and Use it (a lesson's puzzle), so the two look and work
// alike. Notes: the pencil and its word (on a laptop the N key in place of the pencil). Hint: the ladder's next word.
const notesToolHtml=(on,off,label='Notes')=>'<button class="toggle play-tool play-notes'+(on?' on':'')+'" data-a="note-mode" aria-label="'+label+'" aria-keyshortcuts="N" aria-pressed="'+on+'"'+(off?' disabled':'')+'>'+PLAY_ICONS.pencil+'<span class="play-notes-word">Notes</span><kbd class="play-kbd" aria-hidden="true">N</kbd></button>';
const hintToolHtml=(word,act,off,cls='')=>'<button class="button secondary play-tool'+cls+' play-hint-btn" data-a="'+act+'" aria-label="'+word+'" aria-keyshortcuts="H"'+(off?' disabled':'')+'>'+PLAY_ICONS.bulb+'<span>'+word+'</span><kbd class="v2-kbd" data-k="H" aria-hidden="true"></kbd></button>';
// the ladder's next step: on a laptop with its key (S for Show me, H otherwise)
const playHintBtn=(g,disabled,cls='')=>'<button class="button secondary play-hint-btn'+(cls?' '+cls:'')+'" data-a="hint" aria-keyshortcuts="'+(g.hint===2?'S H':'H')+'"'+(disabled?' disabled':'')+'>'+PLAY_ICONS.bulb+'<span>'+PLAY_HINTS[g.hint]+'</span><kbd class="v2-kbd" data-k="'+(g.hint===2?'S':'H')+'" aria-hidden="true"></kbd></button>';
// The phone Coach shows the message, its board key and the hint ladder's next step (full width). The × and a tap
// outside close it, as on every sheet. Dismissing it keeps the board’s marks.
const playCoachSheet=(g,msg,legend,board)=>'<div class="play-scrim play-scrim-clear" data-a="play-close"></div><div class="play-coach-dialog" role="dialog" aria-modal="true" aria-labelledby="play-sheet-title"><div class="play-coach-review" role="region" aria-label="Sudoku board, scroll to see all squares" tabindex="0" hidden>'+board+'</div><section class="play-sheet play-coach-sheet"><div class="play-grab" aria-hidden="true"></div>'+
 '<div class="play-sheet-head"><h2 id="play-sheet-title">Coach</h2>'+pipHtml('think',46,'pip-coach')+'<button class="play-close" data-a="play-close" aria-label="Close">×</button></div><div class="play-coach-explanation"><p class="play-coach-text" role="status">'+escapeHtml(msg)+'</p>'+legend+'</div>'+
 (g.msgKind==='hint'&&g.shown&&g.hint>0?'<div class="play-coach-acts">'+playHintBtn(g,false,'play-coach-next')+'</div>':'')+'</section></div>';
// The finish (HANDOFF 3.9 Finish, 3.4 finish wave): the whole window. The solved board (a picture of it: no taps, out
// of the reading order) with the color wave and then a soft sticker tint per box, Pip cheering, Nice solve!, the time,
// hints and wrong digits, What you used (from the solve log, with a coach) and New puzzle. The × shows the board itself.
const PFIN_WAVE=['sun','pink','mint','blue','tang','grape'];
const PFIN_TINT=['sun','mint','pink','blue','tang','pink','mint','blue','sun'];
// chips: the level's sticker (Basics mint, Intermediate blue, the wings tomato, the rest tangerine)
const pfinChip=t=>t<=S.ELIM?'mint':t<=S.BOXLINE?'blue':t===S.XYWING||t===S.XYZWING||t===S.WWING?'tomato':'tang';
const pfinCount=n=>n===0?'no':n<10?numWord(n):String(n);
// a name with a count: "Naked singles", "Hidden pair" (pairs, singles and the like take an s; names don't)
const pfinName=(name,n)=>n>1&&/(single|pair|triple|quad)$/i.test(name)?name+'s':name;
function playFinishBoard(g){
 const v=blankView(g.data.b,Array(81).fill(0));v.given=g.given;
 const wave=playUi.wave===g.key&&!reducedMotion();
 // each square's place in the wave: its distance from the middle square (55 ms a step), its flash color, its box tint
 const html=boardHtml({...v,clickable:new Set()},{legend:false,cls:'pfin-grid'+(wave?' pfin-wave':'')})
  .replace(/<button class="([^"]*)" data-cell="(\d+)"/g,(m,c,i)=>{i=+i;const r=row(i),k=col(i),d=(Math.abs(r-4)+Math.abs(k-4))*55;
   return '<button class="'+c+'" data-cell="'+i+'" style="--pfin-d:'+d+'ms;--pfin-wc:var(--'+PFIN_WAVE[(r+k)%6]+');--pfin-tint:var(--'+PFIN_TINT[box(i)]+')"'});
 return '<div class="pfin-board" inert aria-hidden="true">'+html+(wave?'<span class="pfin-burst">'+confettiHtml(hash(g.key))+'</span>':'')+'</div>';
}
function playFinishHtml(g){
 const coached=g.mode==='coach',hints=playHintCount(g),{mistakes}=g.data;
 // with a coach: what you used, from the solve log (on my own: just the time and the wrong digits)
 const used=coached?playUsed(g):[];
 const line=playTime(g.elapsed)+(coached?', '+pfinCount(hints)+' '+plural(hints,'hint'):'')+', '+pfinCount(mistakes)+' wrong '+plural(mistakes,'digit')+'.';
 return '<div class="play-finish-layer'+(playUi.doneHidden?' play-finish-closed':'')+'">'+
  '<section class="play-finish" '+(playFinishOpen()?'role="dialog" aria-modal="true" ':'')+'aria-labelledby="play-finish-title"><div class="pfin-col">'+
  '<div class="pfin-top"><button class="play-close play-finish-x" data-a="play-hide-done" aria-label="Close and see the board">×</button><span class="pfin-solved" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Solved</span></div>'+
  playFinishBoard(g)+
  '<div class="pfin-head"><div class="pfin-words"><h2 class="play-finish-title" id="play-finish-title">Nice solve!</h2><p class="play-finish-sub">'+line+'</p><p class="pfin-mode">'+PLAY_LEVEL_NAMES[g.L]+' puzzle, '+(coached?'with a coach':'on your own')+'</p></div>'+pipHtml('cheer',76,'pip-finish')+'</div>'+
  (used.length?'<div class="pfin-used"><h3 class="pfin-eyebrow">What you used</h3><ul class="play-techs">'+used.map(([name,t,n])=>'<li class="pfin-chip pfin-'+pfinChip(t)+'">'+pfinName(name,n)+' <b>'+n+'</b></li>').join('')+'</ul></div>':'')+
  '<div class="actions pfin-actions">'+btn('New '+PLAY_LEVEL_NAMES[g.L]+' puzzle','play-new','play-primary pfin-new')+'</div>'+feedbackLinkHtml()+'</div></section></div>';
}
function playHtml(){
 if(!game)return {content:playSetupHtml(),dialog:''};
 const g=game,{b,notes,finished}=g.data,P=progress.prefs,coached=g.mode==='coach',L=g.L,paused=g.paused&&!finished;
 // Show me (hint 3) fills in the notes of the move's own squares only, so the player's notes (or marks) everywhere
 // else stay as they were.
 const marks=playMarks(),mv3=g.hint>=3&&g.shown,moveCells=mv3?new Set([...mv3.key,...mv3.cut.map(c=>c[0]),...(mv3.put?[mv3.put[0]]:[])]):null;
 const shownNotes=g.auto?logicalNotes(g):mv3?logicalNotes(g).map((x,i)=>moveCells.has(i)?x:marks?0:notes[i]):marks?emptyNotes():notes;
 // paused: the digits and notes are hidden, so the clock can't be beaten
 const v=paused?blankView(Array(81).fill(0),Array(81).fill(0)):blankView(b,shownNotes.map((x,i)=>b[i]?0:x));
 if(marks&&!paused){v.corner=g.data.corner.map((x,i)=>b[i]?0:x);v.center=g.data.center.map((x,i)=>b[i]?0:x)}
 const markOn=marks&&g.markMode,padOn=!paused&&g.selected>=0&&!b[g.selected]?markOn?new Set(values(g.data[g.markMode][g.selected])):!marks&&g.noteMode?new Set(values(shownNotes[g.selected])):null:null;
 if(!paused){
  v.given=g.given;v.active=finished?-1:g.selected;v.placed=g.placed;v.ungraded=!g.check;
  // while the coach's marks show, the selection's tints step aside so the pattern stands out. Solved: no tints at all.
  const M=finished?{}:g.marks;
  if(M.key?.length||M.answer?.length||M.outline?.length)v.quietSel=true;
  else if(g.selected>=0&&!finished){
   if(P.peers)v.peers=new Set(peers[g.selected]);
   // matching digits: the selected square's digit, or (in an empty square) the digit just written as a note
   const d=b[g.selected]||(g.hi?.cell===g.selected?g.hi.d:0);
   if(d&&P.match)v.same=new Set(cells.filter(i=>b[i]===d));
  }
  const bad=b.flatMap((n,i)=>n&&!g.given[i]&&(g.check?n!==g.solution[i]:peers[i].some(j=>b[j]===n))?[i]:[]);
  bad.forEach(i=>v.bad.add(i));
  markView(v,M);
 }
 v.keyLabel='The pattern';
 const full=new Set(digits.filter(d=>b.filter(n=>n===d).length===9));
 const why=playWhy(g);
 const msg=finished||paused?'':g.message;
 const cover=paused?'<div class="play-paused" data-a="play-resume"><b>Paused</b>'+btn('Resume','play-resume','play-resume')+'</div>':'';
 const {board,legend}=boardHtml(v,{cover,legend:coached&&g.hint>0&&!paused,legendApart:true});
 // One quiet line of fixed height under the board (beside the pad on a laptop), so the pad never moves. It holds at
 // most one small thing: Solved with See results, a way back to the coach's hint, Why is this digit here?, or (until
 // the player has used it) the notes tip. Mostly it's empty. A toast (auto-notes refusing an erase) floats over it.
 const sheetOpen=playUi.sheet==='coach'&&!!msg&&playPhone();
 const lineOn=coached&&!!msg&&playUi.line;
 const tip=marks?'<span class="play-tip-hold">Tip: press and hold a digit to add a '+g.lastMark+' mark.</span><span class="play-tip-keys">Tip: press C for corner marks, N for center marks.</span>'
  :'<span class="play-tip-hold">Tip: press and hold a digit to add a note.</span><span class="play-tip-keys">Tip: press N to switch to notes.</span>';
 const lineIn=finished?'<p class="play-line-done"><b>Solved!</b> '+playTime(g.elapsed)+' <button class="link-inline" data-a="play-show-done">See results</button></p>'
  :paused?''
  :coached&&msg&&g.msgKind==='hint'?(sheetOpen||lineOn?'':'<p class="play-line-coach"><button class="link-inline" data-a="play-coach">Read the hint</button></p>')
  :why?'<p class="play-line-why"><button class="link-inline" data-a="why">Why is this digit here?</button></p>'
  :!progress.play.tip?'<p class="play-line-tip">'+tip+'</p>':'';
 const toastData=playToastState.value,toast=toastData&&!paused&&!finished?'<p class="play-toast" role="status" data-key="toast-'+toastData.n+'">'+escapeHtml(toastData.text)+'</p>':'';
 const line='<div class="play-line">'+lineIn+toast+'</div>';
 const off=finished||paused;
 // Erase looks off when the square has nothing it can take out
 const sel=g.selected,canErase=sel>=0&&!g.given[sel]&&(b[sel]||!g.auto&&(marks?g.data.corner[sel]||g.data.center[sel]:notes[sel]));
 const mac=/mac|iphone|ipad/i.test(navigator.userAgentData?.platform||navigator.platform||''),undoKey=mac?'⌘Z':'Ctrl+Z',redoKey=mac?'⇧⌘Z':'Ctrl+Y';
 const tools='<div class="actions tools play-tools'+(coached?' coached':'')+(marks?' play-tools-marks':'')+'">'+
  // Notes (or the Corner and Center pair), Erase, Undo, Redo, then Hint with a coach: each an icon over its word
  (marks?marksSplitHtml(g,off):notesToolHtml(g.noteMode,off))+
  '<button class="button secondary play-tool" data-a="erase" aria-label="Erase" aria-keyshortcuts="Backspace"'+(off||!canErase?' disabled':'')+'>'+PLAY_ICONS.erase+'<span>Erase</span><kbd class="play-kbd" aria-hidden="true">⌫</kbd></button>'+
  '<button class="button secondary play-tool" data-a="undo" aria-label="Undo" aria-keyshortcuts="Control+Z Meta+Z" title="Undo ('+undoKey+')"'+(g.undo.length&&!off?'':' disabled')+'>'+PLAY_ICONS.undo+'<span>Undo</span><kbd class="v2-kbd" data-k="'+(mac?'⌘Z':'Ctrl Z')+'" aria-hidden="true"></kbd></button>'+
  '<button class="button secondary play-tool play-redo" data-a="redo" aria-label="Redo" aria-keyshortcuts="Control+Y Control+Shift+Z Meta+Shift+Z" title="Redo ('+redoKey+')"'+(g.redo.length&&!off?'':' disabled')+'>'+PLAY_ICONS.redo+'<span class="play-redo-label">Redo</span></button>'+
  (coached?hintToolHtml(PLAY_HINTS[g.hint],'hint',off,' play-hint-tool'):'')+
 '</div>';
 // laptops: the coach talks straight on its card, under the hint button (so the button never moves). On my own
 // there's no card (the board and pad sit in the middle).
 // The coach card (HANDOFF 3.7): blue, Pip thinking, the coach's words, and a sun button for the ladder's next step
 // (Hint, Where?, Show me, Do it). Before a hint it offers one. Solved: no card (the finish screen covers the window).
 const side=finished||!coached?'':'<section class="panel lesson play-coach" aria-label="Coach">'+pipHtml('think',60,'pip-coach')+
  '<div class="pcoach-body"><p class="play-coach-msg" role="status">'+(msg?escapeHtml(msg):'Stuck? I can point you to the next step.')+'</p>'+
  '<div class="actions">'+playHintBtn(g,paused,'pcoach-go')+(why?btn('Why is this digit here?','why','secondary pcoach-why'):'')+'</div></div></section>';
 const solo=!coached&&!finished?' play-solo':'';
 // the clock: tap it to pause. With the timer hidden, a small pause button takes its place.
 const t='<span class="play-timer-t">'+playTime(g.elapsed)+'</span>';
 const clock=finished?(P.timer?'<span class="play-timer" role="timer" aria-label="Time">'+PLAY_ICONS.clock+t+'</span>':'')
  :'<button class="'+(P.timer?'play-timer ':'play-pause-solo ')+'play-pause'+(paused?' on':'')+'" data-a="play-pause" aria-label="'+playTimerLabel(g)+'" title="'+(paused?'Resume':'Pause')+'">'+(paused?PLAY_ICONS.play:PLAY_ICONS.pause)+(P.timer?t:'')+'</button>';
 // Phones and tablets: the coach line (HANDOFF 3.13 #1) fills the level row's own box, so the board never moves. Pip
 // thinking, the words (two lines at most: longer ones show a shorter line and More, which opens the full words in
 // the sheet), a sun button for the ladder's next step (bulb only on narrow phones) and ×. Screen readers hear the
 // full words once (role=status).
 const nextWord=PLAY_HINTS[g.hint],go=g.msgKind==='hint'&&g.shown&&g.hint>0;
 const first=msg.match(/^.+?[.!?](?=\s|$)/)?.[0]||msg;
 const cline=lineOn?pipHtml('think',40,'pcl-pip')+
  '<button class="pcl-msg" data-a="play-coach-more" aria-haspopup="dialog" aria-label="Read all the coach says"><span class="pcl-text" aria-hidden="true" data-key="pcl-'+g.hint+'-'+msg.length+'" data-s1="'+escapeHtml(first)+'" data-s2="'+(g.msgKind==='why'?'Here’s why this digit is here.':'Here’s what to look at.')+'">'+escapeHtml(msg)+'</span><span class="pcl-more" aria-hidden="true">More</span></button>'+
  (go?'<button class="button pcl-go" data-a="hint" aria-label="'+nextWord+'" aria-keyshortcuts="'+(g.hint===2?'S H':'H')+'">'+PLAY_ICONS.bulb+'<span>'+nextWord+'</span></button>':'')+
  '<button class="pcl-x" data-a="play-coach-hide" aria-label="Close the coach">×</button>':'';
 const clineHtml='<div class="play-cline" role="status" aria-live="polite">'+(lineOn?'<span class="play-sr">'+escapeHtml(msg)+'</span>'+cline:'')+'</div>';
 const content='<h1 class="play-sr">Play</h1><div class="play-bar'+solo+(lineOn?' pcl-on':'')+'">'+
  // phones (css/v2-play.css): this row is Play's own compact header, as in the still: back (to the setup view, the
  // puzzle kept and paused), the difficulty (tap to
  // change) with the time and squares filled under it, Settings, pause. The app's top bar steps aside.
  '<button class="ph-back" data-a="play-setup" aria-label="Back to Play">'+chev(-1)+'</button>'+
  '<button class="play-level" data-a="play-sheet" aria-haspopup="dialog" aria-label="Difficulty: '+PLAY_LEVEL_NAMES[L]+'. Change">'+playTag(L)+PLAY_LEVEL_NAMES[L]+PLAY_ICONS.chev+'</button>'+
  '<p class="ph-sub">'+(P.timer?'<span class="play-timer-t">'+playTime(g.elapsed)+'</span> · ':'')+b.filter(Boolean).length+' of 81</p>'+
  '<p class="play-needs">'+playNeeds(L)+'</p>'+
  '<div class="play-right">'+settingsBtnHtml().replace('class="theme settings-btn"','class="theme settings-btn ph-gear"')+clock+'</div>'+clineHtml+'</div>'+
  '<div class="studio numpad-side play-studio'+solo+(paused?' play-is-paused':'')+'" data-key="game-'+g.key+'"><div class="board-wrap play-board">'+board+legend+line+
  tools+keysLegendHtml(true)+padHtml({on:padOn,cls:(marks?markOn:g.noteMode)?'pad-notes-on':'',full,allowed:paused?new Set():null,clear:'erase',clearOff:off||!canErase})+'</div>'+side+'</div>';
 const dialog=playUi.sheet==='level'?playLevelSheet():sheetOpen?playCoachSheet(g,msg,legend,boardHtml({...v,clickable:new Set()},{legend:false})):playFinishOpen()?playFinishHtml(g):'';
 return {content,dialog};
}
// In marks style the Notes slot holds two halves, Corner and Center (labels only; the keys show as caps on a laptop).
// On phones and tablets the pair sits side by side across two slots of the row; on a laptop Corner sits over Center
// in one. Tapping the one that's on turns it off (back to digits).
const marksSplitHtml=(g,off)=>'<div class="marks-split" role="group" aria-label="Marks">'+[['corner','Corner'],['center','Center']].map(([k,name])=>
 '<button class="marks-half'+(g.markMode===k?' on':'')+'" data-a="mark-mode:'+k+'" aria-label="'+name+' marks" aria-keyshortcuts="'+MARKS_KEYS[k]+'" aria-pressed="'+(g.markMode===k)+'"'+(off?' disabled':'')+'><span>'+name+'</span><kbd class="play-kbd" aria-hidden="true">'+MARKS_KEYS[k]+'</kbd></button>').join('')+'</div>';
// After a render: the shake on a wrong digit, and focus into a sheet when it opens (back to what opened it when it
// closes).
function playAfterRender(){
 if(page!=='play')return;
 if(playUi.shake>=0){
  const c=document.querySelector('#app .play-board [data-cell="'+playUi.shake+'"]');playUi.shake=-1;
  if(c){c.classList.remove('play-shake');void c.offsetWidth;c.classList.add('play-shake');c.addEventListener('animationend',()=>c.classList.remove('play-shake'),{once:true})}
 }
 if(playUi.focus){for(const f of [playUi.focus].flat()){const el=f&&document.querySelector(f);if(el){el.focus({preventScroll:true});break}}playUi.focus=null}
 if(playFinishOpen()&&!settingsUi.open&&!playUi.sheet){
  const finish=playLayer.querySelector('.play-finish');
  if(!finish.contains(document.activeElement))finish.querySelector('.play-finish-x').focus({preventScroll:true});
 }
 playFitCoachLine();
 playRevealMove();
 // the finish wave plays once: later renders (and See results) show the tints in place
 if(playUi.wave&&playLayer.querySelector('.pfin-wave'))playUi.wave=null;
}
// The coach line's words never get cut: when they need more than two lines, the line says their first sentence, or
// a short pointer, and shows More (its tap opens the full words).
function playFitCoachLine(){
 const t=document.querySelector('#app .play-cline .pcl-text');if(!t)return;
 const over=()=>t.scrollHeight>t.clientHeight+1,b=t.closest('.pcl-msg');
 // a re-render can keep the words' node as it was (same data-key), so start again from the full words
 t.textContent=t.closest('.play-cline').querySelector('.play-sr').textContent;b.classList.remove('pcl-long');
 if(!over())return;
 b.classList.add('pcl-long');
 for(const s of [t.dataset.s1,t.dataset.s2]){t.textContent=s;if(!over())return}
}
// Phones: the coach sheet covers the bottom of the screen. Room is made under the page for it, and when it opens the
// page scrolls just enough that the squares the coach is talking about sit above it.
function playRevealMove(){
 const sh=playLayer.querySelector('.play-coach-sheet'),preview=playLayer.querySelector('.play-coach-review');
 document.body.classList.toggle('play-coach-open',!!sh);
 document.documentElement.style.setProperty('--play-sheet-h',(sh?.offsetHeight??0)+'px');
 if(!sh)return;
 const reveal=playUi.reveal;playUi.reveal=false;
 const g=game,M=g.marks||{},at=new Set([...(M.key||[]),...(M.answer||[]),...(M.red||[]).map(id=>Number(id.split(':')[0]))]);
 (M.outline||[]).forEach(u=>units[u]?.forEach(i=>at.add(i)));
 if(!at.size&&g.selected>=0)at.add(g.selected);
 const marked=board=>[...at].map(i=>board.querySelector('[data-cell="'+i+'"]')?.getBoundingClientRect()).filter(Boolean);
 const R=marked(appEl);if(!R.length)return;
 preview.hidden=true;
 const top=Math.min(...R.map(r=>r.top)),bottom=Math.max(...R.map(r=>r.bottom)),limit=innerHeight-sh.offsetHeight-10;
 preview.hidden=bottom-top<=limit-8;
 if(!preview.hidden){
  document.documentElement.style.setProperty('--play-sheet-h',sh.offsetHeight+'px');
  if(reveal){const first=Math.min(...marked(preview).map(r=>r.top));preview.scrollTop+=first-preview.getBoundingClientRect().top-8}
  return;
 }
 if(reveal&&(bottom>limit||top<8))window.scrollBy(0,bottom>limit?Math.min(bottom-limit,top-8):top-8);
}
addEventListener('resize',()=>{if(playUi.sheet==='coach'){playUi.reveal=true;playRevealMove()}});
// widening to a laptop: the coach talks on its card, so the phone sheet goes
matchMedia('(max-width:899px)').addEventListener('change',e=>{
 if(!e.matches&&playUi.sheet==='coach'){playUi.sheet=null;if(page==='play')render()}
 else if(page==='play'&&game?.data.finished)render();
});
function playCloseSheet(){if(!playUi.sheet)return false;playUi.focus=playUi.sheet==='coach'?[playUi.opener,'#app .play-hint-tool:enabled','#app .play-line button']:'#app .play-level';playUi.sheet=null;return true}
// what opened the coach sheet (the Hint tool, or a link on the line under the board), to hand focus back to
function playOpener(){
 if(playUi.sheet==='coach')return;
 const a=document.activeElement?.closest?.('#app [data-a]');
 playUi.opener=a?.closest('.play-tools')?'#app .play-hint-tool:enabled':a?.closest('.play-line')?'#app .play-line [data-a="'+a.dataset.a+'"]':null;
}
// Phones: a hint or a why puts up the coach line (the sheet opens only on More, and a new hint from the open sheet
// keeps it open); a hint that made the move takes both away.
function playCoachOpen(){
 const g=game,fromLine=!!document.activeElement?.closest?.('#app .play-cline');
 if(g.message){
  playUi.line=true;if(!playPhone())return;
  if(playUi.sheet==='coach'){playUi.reveal=true;playUi.focus=g.shown&&g.hint>0?'#play-layer .play-sheet .play-coach-next':'#play-layer .play-sheet .play-close'}
  else playUi.focus=fromLine?['#app .pcl-go','#app .pcl-msg']:[playUi.opener,'#app .play-hint-tool:enabled','#app .pcl-msg'];
 }
 else{playUi.line=false;if(!playPhone())return;if(playUi.sheet==='coach')playUi.sheet=null;playUi.focus=[playUi.opener,'#app .play-hint-tool:enabled']}
}
function playAction(id,param,num){
 const g=game,P=progress.play;
 // the setup view and the New puzzle sheet
 if(id==='play-pick'&&PLAY_LEVEL_NAMES[num]){playUi.pick=num;return render()}
 // the mode is for the next new puzzle; an open one keeps its own
 if(id==='play-mode'&&['coach','free'].includes(param)){playUi.mode=param;return render()}
 if(id==='play-start'||id==='play-go'||id==='play-new'){
  if(id!=='play-new')P.level=playUi.pick;
  if(id==='play-start')P.mode=playUi.mode;
  if(id==='play-new'&&playFinishOpen())playUi.focus='#app .play-level';
  playUi.sheet=null;startGame(id!=='play-go');window.scrollTo(0,0);return render();
 }
 if(!g)return;
 // back from a puzzle (phones): the setup view with the tab bar. The puzzle is kept, paused, and the setup view offers
 // it again (Continue); a solved one just stays solved.
 if(id==='play-setup'){
  if(!g.data.finished)g.paused=true;
  persistGame();game=null;playUi.sheet=null;playUi.line=false;playUi.pick=P.level;playUi.mode=P.mode;playUi.focus='#app .play-setup .play-primary';
  window.scrollTo(0,0);return render();
 }
 if(id==='play-sheet'){playUi.sheet='level';playUi.pick=g.L;playUi.mode=P.mode;playUi.focus='#play-layer .play-sheet .play-close';return render()}
 if(id==='play-coach'){if(g.message){playOpener();playUi.line=true;playUi.focus='#app .pcl-msg'}return render()}
 if(id==='play-coach-more'){if(g.message){playOpener();playUi.opener='#app .pcl-msg';playUi.sheet='coach';playUi.reveal=true;playUi.focus='#play-layer .play-sheet .play-close'}return render()}
 if(id==='play-coach-hide'){playUi.line=false;playUi.focus='#app .play-level';return render()}
 if(id==='play-close'){playCloseSheet();return render()}
 if(id==='play-hide-done'){playUi.doneHidden=true;playUi.focus='#app [data-a="play-show-done"]';return render()}
 if(id==='play-show-done'){playUi.doneHidden=false;return render()}
 if(id==='play-pause'||id==='play-resume'){
  if(g.data.finished)return;
  g.paused=id==='play-pause'?!g.paused:false;
  if(id==='play-resume')playUi.focus='#app .play-pause';
  persistGame();return render();
 }
 // paused or solved: the board can't be changed (and Undo can't un-solve it)
 if((g.paused||g.data.finished)&&['pad','erase','hint','why','note-mode','mark-mode','undo','redo'].includes(id))return;
 if(id==='pad')enter(num);
 if(id==='erase')enter(0);
 if(id==='hint'){if(g.mode!=='coach')return;playOpener();giveHint();playCoachOpen();persistGame();render();return}
 if(id==='why'){playOpener();g.message=playWhy(g)?.text||'Select a digit you placed to see the logic behind it.';g.msgKind='why';playCoachOpen()}
 if(id==='note-mode')g.noteMode=!g.noteMode;
 if(id==='mark-mode'&&['corner','center'].includes(param)){g.markMode=g.markMode===param?null:param;if(g.markMode)g.lastMark=param}
 if(id==='undo'||id==='redo'){const from=g[id],to=id==='undo'?g.redo:g.undo;if(from.length){to.push(clone(g.data));const {mistakes,hints}=g.data;g.data=withMarks(from.pop());Object.assign(g.data,{mistakes,hints});g.hint=0;g.shown=null;g.message='';g.marks={};g.placed=-1;g.hi=null}}
 persistGame();render();
}

/* ---------- Press and hold a digit: a note in Digits mode (a digit in Notes mode), without switching ---------- */
const HOLD_MS=400,HOLD_MOVE_PX=12;
let playHold=null;
function playHoldDigit(n){
 const g=game;if(!g||g.selected<0||g.data.finished||g.paused)return;
 // marks style: a mark of the kind used last (from digits), or a digit (from a mark mode)
 if(playMarks()){const m=g.markMode;g.markMode=m?null:g.lastMark;enter(n);g.markMode=m}
 else{g.noteMode=!g.noteMode;enter(n);g.noteMode=!g.noteMode}
 if(!progress.play.tip){progress.play.tip=true;save()}
 playBuzz(15);persistGame();render();
 flashHeldDigit('.play-board',n);
}
// (Use it's pad works the same way: see solveHoldDigit)
document.addEventListener('pointerdown',e=>{
 const k=e.target.closest('#app :is(.play-board,.use-board.use-holds) .pad button');
 if(!k||k.disabled||e.button>0||(page!=='play'||!game)&&!k.closest('.use-board'))return;
 const n=+k.dataset.a.split(':')[1],hold=page==='play'?playHoldDigit:solveHoldDigit;
 playHold={x:e.clientX,y:e.clientY,fired:false,t:setTimeout(()=>{if(playHold){playHold.fired=true;hold(n)}},HOLD_MS)};
});
document.addEventListener('pointermove',e=>{if(playHold&&!playHold.fired&&Math.hypot(e.clientX-playHold.x,e.clientY-playHold.y)>HOLD_MOVE_PX){clearTimeout(playHold.t);playHold=null}});
for(const t of ['pointerup','pointercancel'])document.addEventListener(t,()=>{if(playHold&&!playHold.fired){clearTimeout(playHold.t);playHold=null}});
// the click that ends a press and hold does nothing more
document.addEventListener('click',e=>{if(playHold?.fired&&e.target.closest('.pad')){e.stopImmediatePropagation();e.preventDefault()}playHold=null},true);
document.addEventListener('contextmenu',e=>{if(e.target.closest('#app :is(.play-board,.use-board) .pad'))e.preventDefault()});

/* ---------- The timer counts while Play is on screen, the puzzle is open and not paused ---------- */
const PLAY_PERSIST_TICKS=15;
function playTimerLabel(g){
 // Keep the visual clock ticking every second without changing its accessible name every second.
 if(g.namedElapsed===undefined||g.elapsed-g.namedElapsed>=60000)g.namedElapsed=g.elapsed;
 return (g.paused?'Resume':'Pause')+', '+playTime(g.namedElapsed);
}
let playTick=Date.now(),playTicks=0;
function tickPlayClock(hiding=false){
 const now=Date.now(),dt=Math.max(0,now-playTick);playTick=now;
 // stopped while paused, and while the New puzzle sheet or Settings is open (it keeps going while the coach talks)
 if(page!=='play'||!game||game.data.finished||game.paused||playUi.sheet==='level'||settingsUi.open||document.hidden&&!hiding||!tabActive())return false;
 game.elapsed+=dt;
 return true;
}
function flushPlayForHandoff(){
 if(!tickPlayClock())return;
 game.paused=true;
 persistGame();
}
setInterval(()=>{
 if(!tickPlayClock())return;
 for(const el of document.querySelectorAll('#app .play-timer-t'))el.textContent=playTime(game.elapsed);
 const button=appEl.querySelector('.play-pause'),label=playTimerLabel(game);
 if(button&&button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
 if(++playTicks%PLAY_PERSIST_TICKS===0)persistGame();
},1000);
// The game (and its clock) is saved when the page is hidden or closed, and when you leave Play (see render).
// A finished game was saved when it finished: there's nothing more to keep.
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&page==='play'&&game&&!game.data.finished){tickPlayClock(true);persistGame()}
 else playTick=Date.now();
});
addEventListener('pagehide',()=>{if(page==='play'&&game&&!game.data.finished){tickPlayClock();persistGame()}});
