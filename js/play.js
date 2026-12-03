// Free play, with an optional coach.
'use strict';
/* ============================================================
   Free play (with an optional coach)
   ============================================================ */
const lexicon=['Easy','Medium','Hard','Expert'];
const puzzleIds=[0,3,7,6,9,10,11];
let level=0,edition=0,playMode='coach';
function transform(position,seed){
 if(!seed)return position;
 const perm=digits.map((_,i)=>1+(i+seed)%9);
 const index=i=>{let r=row(i),c=col(i);if(seed%2)[r,c]=[c,r];if(seed%4>=2)r=8-r;if(seed%8>=4)c=8-c;return r*9+c};
 const b=Array(81);for(const i of cells)b[index(i)]=position.b[i]?perm[position.b[i]-1]:0;
 return {b};
}
function startGame(){
 const id=puzzleIds[[0,1,3,5][level]+(edition%2)];
 const given=transform({b:readBoard(library.puzzles[id])},edition+(playMode==='free'?46:0)).b;
 const key=playMode+':'+level+':'+edition;
 const cached=progress.sessions[key];
 const fresh={b:[...given],notes:emptyNotes(),removed:emptyNotes(),mistakes:0,log:[],hints:[],last:null,reasons:{}};
 const ok=cached&&Array.isArray(cached.data?.b)&&cached.data.b.length===81;
 game={key,given,solution:solutions(given,1)[0],selected:-1,hint:0,shown:null,message:'',marks:{},placed:-1,...(ok?cached:{data:fresh,undo:[],redo:[],noteMode:false,auto:false,check:false,started:Date.now()})};
}
function persistGame(){const {key,data,undo,redo,noteMode,auto,check,started}=game;progress.sessions[key]={data,undo:undo.slice(-40),redo:redo.slice(-40),noteMode,auto,check,started};save()}
const clone=x=>JSON.parse(JSON.stringify(x));
function editGame(change){
 const g=game;g.undo.push(clone(g.data));if(g.undo.length>81)g.undo.shift();g.redo=[];g.placed=-1;
 change(g.data);g.hint=0;g.shown=null;g.message='';g.marks={};
 if(g.data.b.every((n,i)=>n===g.solution[i])){g.data.finished??=Date.now();markPractice()}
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
function enter(n){
 const g=game,i=g.selected;
 if(i<0||g.given[i]||g.data.finished)return;
 const b=g.data.b;
 if(n&&g.noteMode){
  if(b[i])return;
  const present=Boolean((g.auto?logicalNotes(g):g.data.notes)[i]&bit(n));
  if(g.auto){
   const logical=present&&available(g).length&&(()=>{const m=logicalNotes(g);return logicOrder.some(t=>movesFor(b,m,t).some(x=>x.cut.some(([j,d])=>j===i&&d===n)))})();
   if(!logical){g.message='Auto-notes only lets you erase a note you can prove. Turn auto-notes off to edit freely.';return}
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
}
function giveHint(){
 const g=game;if(g.data.finished)return;
 const wrong=wrongEntries(g);
 if(wrong.length){g.message=(wrong.length===1?'One of your digits isn’t right':numWord(wrong.length)+' of your digits aren’t right')+' (red). Fix '+(wrong.length===1?'it':'them')+' and the coach can help again.';g.message=cap(g.message);g.marks={bad:wrong};return}
 g.shown??=available(g)[0];
 if(!g.shown){g.message='Your notes have hidden a possibility. Turn on auto-notes to let the coach see the full picture.';return}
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
function playHtml(){
 const g=game,{b,notes,log,hints,finished}=g.data,coached=playMode==='coach';
 const shownNotes=g.auto||g.hint>=3?logicalNotes(g):notes;
 const v=blankView(b,shownNotes.map((x,i)=>b[i]?0:x));
 v.given=g.given;v.active=g.selected;v.placed=g.placed;
 if(g.selected>=0){v.peers=new Set(peers[g.selected]);if(b[g.selected])v.same=new Set(cells.filter(i=>b[i]===b[g.selected]))}
 const bad=b.flatMap((n,i)=>n&&!g.given[i]&&(g.check?n!==g.solution[i]:peers[i].some(j=>b[j]===n))?[i]:[]);
 bad.forEach(i=>v.bad.add(i));
 const M=g.marks||{};(M.bad||[]).forEach(i=>v.bad.add(i));(M.key||[]).forEach(i=>v.key.add(i));(M.red||[]).forEach(id=>v.red.add(id));(M.answer||[]).forEach(i=>v.answer.add(i));v.outline=M.outline||[];
 v.keyLabel='The pattern';
 const counts=log.reduce((c,t)=>(c[t]=(c[t]||0)+1,c),{});
 const hintCounts=hints.reduce((c,{t,tier})=>(c[t]=Math.max(c[t]||0,tier),c),{});
 const recap=finished?'<div class="notice good celebrate" role="status"><strong>Puzzle complete!</strong><p>'+Math.max(1,Math.round((finished-g.started)/60000))+' min · '+g.data.mistakes+' wrong '+plural(g.data.mistakes,'digit')+'</p>'+(coached?'<p><strong>Techniques you used:</strong> '+(Object.keys(counts).map(t=>T[t].name+' × '+counts[t]).join(', ')||'—')+'</p><p><strong>Coach help:</strong> '+(Object.keys(hintCounts).map(t=>T[t].name).join(', ')||'none, solved on your own')+'</p>':'')+'</div>':'';
 const hintsText=['Hint: which technique?','Where should I look?','Show the logic','Make the move'];
 const seg=(label,items)=>'<div class="seg" role="radiogroup" aria-label="'+label+'">'+items.map(([a,name,on])=>'<button role="radio" aria-checked="'+on+'" class="'+(on?'on':'')+'" data-a="'+a+'">'+name+'</button>').join('')+'</div>';
 const why=coached&&!finished&&g.data.reasons?.[g.selected];
 return '<div class="play-head"><h1 class="page-title skill-title compact" style="--lv:var(--c0)"><span>Play</span></h1><div class="actions">'+'<button class="toggle play-opts-btn'+(playOpts?' on':'')+'" data-a="play-opts" aria-pressed="'+playOpts+'" aria-expanded="'+playOpts+'">Options</button>'+btn('New puzzle','new-game',finished?'':'secondary')+'</div></div>'+
 '<div class="play-settings'+(playOpts?'':' opts-closed')+'">'+seg('Mode',[['mode:coach','With a coach',playMode==='coach'],['mode:free','On my own',playMode==='free']])+seg('Difficulty',lexicon.map((n,i)=>['level:'+i,n,i===level]))+'</div>'+
 (playOpts?'<div class="play-options" role="group" aria-label="Options"><button class="toggle'+(g.auto?' on':'')+'" data-a="auto" aria-pressed="'+g.auto+'">Auto-notes</button><button class="toggle'+(g.check?' on':'')+'" data-a="mistakes" aria-pressed="'+g.check+'">Show mistakes</button>'+btn('Redo','redo','secondary',!g.redo.length)+'</div>':'')+
 (finished?'<section class="panel play-done">'+recap+'</section>':'')+
 '<div class="studio numpad-side" data-key="game-'+g.key+'"><div class="board-wrap">'+boardHtml(v,{legend:coached})+padHtml({on:g.noteMode&&g.selected>=0&&!b[g.selected]?new Set(values(shownNotes[g.selected])):null,cls:g.noteMode?'note-mode':''})+
 '<div class="actions tools"><button class="toggle'+(g.noteMode?' on':'')+'" data-a="note-mode" aria-pressed="'+g.noteMode+'">Notes</button>'+btn('Erase','erase','secondary',!!finished)+btn('Undo','undo','secondary',!g.undo.length)+'</div>'+
 '</div>'+
 (coached&&!finished?'<section class="panel lesson play-coach"><div class="eyebrow">Coach</div><p>Tap a square, then a digit. Stuck? Ask for a hint.</p><div class="actions">'+btn(hintsText[g.hint],'hint')+(why?btn('Why is this digit here?','why','secondary'):'')+'</div>'+
  (g.message?'<div class="notice" role="status"><p>'+escapeHtml(g.message)+'</p></div>':'')+'</section>':
  !finished&&g.message?'<section class="panel lesson"><div class="notice" role="status"><p>'+escapeHtml(g.message)+'</p></div></section>':'')+
 '</div>';
}
