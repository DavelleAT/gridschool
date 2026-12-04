// Tasks (one question on one board), checking answers, hints, sessions (warm-up, Practice rounds) and the Apply coach.
'use strict';
/* ============================================================
   Tasks: one interactive question on one board.
   kinds: find, cut, place, notes, notesMulti, explain, spot, order
   ============================================================ */
const lessonKinds=t=>t===S.CORNER?['find','place']:t===S.CENTER?['notes','place']:t===S.SCAN||t===S.STRONG?['find']:t===S.NOTES?['notes']:t===S.NAKED_SINGLE||t===S.HIDDEN_SINGLE?['find','place']:t===S.ELIM?['cut']:t===S.TOGETHER?['order','act']:['find','cut'];
// Step 0 is the walkthrough; the rest is the Practice warm-up: two guided examples, three for naked and hidden
// groups (a pair, a triple and a quad).
function lessonSteps(t){
 const s=[{type:'intro'}];
 for(let e=0;e<(t===S.NAKED_SUBSET||t===S.HIDDEN_SUBSET?3:2);e++)for(const k of lessonKinds(t))s.push({type:'task',example:e,kind:k});
 return s;
}
function newTask(kind,x,mode,extra={}){
 const task={kind,x,mode,sel:new Set(),cell:-1,digit:0,notes:new Set(),cuts:new Set(),choice:null,yes:null,pick:null,state:'open',fb:null,hint:0,tries:0,example:0,...extra};
 if(kind==='act')task.kind=x.move.put?'place':'cut';
 // a guided place step has its square picked; Corner marks asks for the square, Center marks always has it
 if(task.kind==='place'&&(mode==='learn'&&x.t!==S.TOGETHER&&x.t!==S.CORNER||x.t===S.CENTER))task.cell=x.move.put[0];
 if(task.kind==='notes')task.cell=x.cell;
 if(kind==='explain')task.opts=explainSet(x);
 if(task.kind==='spot'&&x.t===S.NOTES){
  if(x.kind==='none')x.shownNotes=x.notes;
  else{const extra=digits.filter(d=>!x.notes.includes(d));const r=hash(x.id)%2;
   x.shownNotes=r&&x.notes.length>2?x.notes.filter((d,k)=>k!==hash(x.id+'d')%x.notes.length):[...x.notes,extra[hash(x.id+'e')%extra.length]].sort();
   x.wrongNote=x.shownNotes.find(d=>!x.notes.includes(d))??x.notes.find(d=>!x.shownNotes.includes(d));}
 }
 if(kind==='notesMulti'){task.cells=x.cells;task.notesBy=Object.fromEntries(x.cells.map(i=>[i,new Set()]));task.cell=x.cells[0]}
 return task;
}
// Pools of positions, by technique and purpose. Every board appears in exactly one pool.
const pool=(t,k)=>catalog[t][k];
// avoid: boards already in this round, never shown twice. used also holds the boards of recent rounds: once those
// run out, the one seen longest ago comes back first.
function pickPosition(t,k,used,seed,avoid=new Set()){
 const P=pool(t,k);
 // the last drill board is the worked example on the lesson's intro, so drills skip it
 const order=seededShuffle(P.map((_,i)=>i).filter(i=>k!=='drill'||i<P.length-1),seed);
 const free=order.filter(i=>!avoid.has(boardKey(t,k,i)));
 const age=[...used];
 const idx=free.find(i=>!used.has(boardKey(t,k,i)))??free.sort((a,b)=>age.indexOf(boardKey(t,k,a))-age.indexOf(boardKey(t,k,b)))[0]??order[0];
 used.delete(boardKey(t,k,idx));used.add(boardKey(t,k,idx));
 return {p:P[idx],idx};
}
// The boards a round has shown so far (answered ones, similar questions included).
const roundBoards=s=>new Set((s.hist||[]).map(task=>boardKey(task.src.t,task.src.pk,task.src.idx)));

/* ---------------- prompts ---------------- */
const spotName={[S.SKYSCRAPER]:'a Skyscraper',[S.KITE]:'a Two-String Kite',[S.COLORING]:'a Simple Coloring move',[S.NAKED_SINGLE]:'a naked single',[S.HIDDEN_SINGLE]:'a hidden single',[S.NAKED_SUBSET]:'a naked pair, triple or quad',[S.HIDDEN_SUBSET]:'a hidden pair, triple or quad',[S.POINTING]:'a pointing pair or triple',[S.BOXLINE]:'a box/line reduction',[S.XWING]:'an X-Wing',[S.SWORDFISH]:'a Swordfish',[S.XYWING]:'an XY-Wing',[S.XYZWING]:'an XYZ-Wing',[S.WWING]:'a W-Wing',[S.ER]:'an Empty Rectangle'};
// Find questions ("Find the X-Wing"): the board always has the pattern, and you tap its squares and Check, as in
// Spot practice. The rest (do the notes need fixing, does the new digit leave notes to erase, do you need more
// than singles) are a plain Yes or No.
const spotTaps=t=>![S.NOTES,S.ELIM,S.TOGETHER].includes(t);
// Every instance of the pattern a Find question takes. Scanning and strong links ask about one area: just its move.
const findInstances=x=>x._inst??=[S.SCAN,S.STRONG,S.CORNER,S.CENTER].includes(x.t)?[x.move]:movesFor(x.b,x.m,x.t);
const findTarget=(t,mv)=>mv.put&&[S.SCAN,S.NAKED_SINGLE,S.HIDDEN_SINGLE].includes(t)?[mv.put[0]]:mv.key;
// A Find question whose answer is one square: a new tap replaces the pick, so a wrong one never sticks.
const findOne=task=>!!task.x.move&&(task.kind==='find'||task.kind==='spot'&&spotTaps(task.x.t))&&findInstances(task.x).every(m=>findTarget(task.x.t,m).length===1);
// What a Find question calls the pattern: groups by their size (a hidden triple), the rest by name. With several
// on the board, groups go by the family name, as any of them will do.
function findName(x){
 const t=x.t,k=x.move.key.length,one=findInstances(x).length<2;
 if(t===S.NAKED_SUBSET||t===S.HIDDEN_SUBSET)return (t===S.NAKED_SUBSET?'naked ':'hidden ')+(one?groupWord(k):'pair, triple or quad');
 if(t===S.POINTING)return 'pointing '+(one?k===2?'pair':'triple':'pair or triple');
 return t===S.COLORING?'Simple Coloring chain':spotName[t].replace(/^an? /,'');
}
// The question: "Find the X-Wing" when the board has just one (every Spot practice and Practice board does),
// "Find an X-Wing" when it has several.
function findLine(x){
 const t=x.t;
 if(t===S.SCAN)return 'Find where '+x.digit+' goes in '+unitName(x.unit);
 if(t===S.STRONG)return 'Find the strong link for '+x.digit+' in '+unitName(x.unit);
 if(t===S.CORNER)return 'Find every spot for the '+x.digit+' in '+unitName(x.unit);
 if(t===S.CENTER)return 'Find the square that can only be '+list(x.notes,'or');
 return 'Find '+(findInstances(x).length>1?aN(findName(x)):'the '+findName(x));
}
// An answer that taps another instance than the board's own: that one becomes the move, so the feedback and the
// squares shown are about the one you found.
function findAdopt(x,sel){
 const mv=findInstances(x).find(m=>sameSet(sel,findTarget(x.t,m)));
 if(mv&&!sameSet(sel,findTarget(x.t,x.move))){x.move=mv;x.facts=facts(mv,x.b,x.m,x)}
}
function promptFor(task){
 const {kind,x,mode,example:e}=task,t=x.t,f=x.facts,learn=mode==='learn';
 const n=f?.digit,k=x.move?.key.length;
 if(kind==='explain')return {title:task.opts.q,text:''};
 if((t===S.CORNER||t===S.CENTER)&&kind!=='spot')return marksPrompt(task);
 if(kind==='spot'){
  if(t===S.NOTES)return {title:'Spot it',text:'Do the gold square’s notes need fixing?'};
  if(t===S.ELIM)return {title:'Spot it',text:'Does the new '+x.digit+' (gold) leave any notes to erase?'};
  if(t===S.TOGETHER)return {title:'Spot it',text:'Do you need anything beyond singles to make progress here?'};
  return {title:'Find it',text:findLine(x),how:cap(spotTap(t))+', then Check.'};
 }
 if(kind==='order')return {title:'What’s next?',text:learn?'There are no singles on this board. Which technique gives you the next move?':'Which technique gives you the next move here?'};
 if(kind==='notes')return {title:'Write the notes',text:learn&&e===0?'Tap every digit the gold square could still be. Its row, column and box are shaded to help.':'Tap every digit the gold square could still be.'};
 if(kind==='notesMulti')return {title:'Write the notes',text:'Write the notes for each gold square. Tap a square, then tap its digits. Check when all of them are done.'};
 if(kind==='place'){
  if(t===S.TOGETHER)return {title:'Make the move',text:'Tap the square and choose its digit.'};
  if(learn)return {title:'Place it',text:'Which digit goes in the outlined square? Tap it on the pad.'};
  return {title:'Place it',text:t===S.NAKED_SINGLE?'Find the naked single: tap its square, then choose the digit.':'Find the hidden single: tap its square, then choose the digit.'};
 }
 if(kind==='cut'){
  if(t===S.ELIM)return {title:'Tidy the notes',text:learn?cap(aN(x.digit))+' was just placed (gold). Tap each square with an out-of-date '+x.digit+' note, then erase it.':'Erase every note the new '+x.digit+' (gold) rules out. Tap a square, then the note.'};
  if(t===S.TOGETHER)return {title:'Make the move',text:'The pattern is gold. Tap a square, then tap the notes it rules out.'};
  if(t===S.COLORING&&learn)return {title:'Erase the notes',text:'Now erase what this chain rules out. Tap a square, then tap the notes to erase.'};
 if(t===S.COLORING&&!learn)return {title:'Erase the notes',text:'The chain on '+x.facts.digit+' is colored blue and orange. Erase every note it rules out: tap a square, then its notes.'};
 if(t===S.KITE&&!learn)return {title:'Erase the notes',text:'The kite is marked: the knot in gold, the free ends in purple. Erase every note it rules out: tap a square, then its notes.'};
  if(t===S.XYWING&&!learn)return {title:'Erase the notes',text:'The XY-Wing is marked: the pivot in gold, the wings in blue. Erase every note it rules out: tap a square, then its notes.'};
  if(t===S.XYZWING&&!learn)return {title:'Erase the notes',text:'The XYZ-Wing is marked: the pivot in gold, the wings in blue. Erase every note it rules out: tap a square, then its notes.'};
  if(t===S.SKYSCRAPER&&!learn)return {title:'Erase the notes',text:'The Skyscraper is marked: floor in orange, roof in purple. Erase every note it rules out: tap a square, then its notes.'};
  if(t===S.WWING&&!learn)return {title:'Erase the notes',text:'The W-Wing is marked: the wings in blue, the strong link in gold. Erase every note it rules out: tap a square, then its notes.'};
  if(t===S.ER&&!learn)return {title:'Erase the notes',text:'The Empty Rectangle is marked: box squares blue, strong link gold. Erase the note it rules out.'};
  return {title:'Erase the notes',text:learn?'Now erase what this '+techLabel(x.move)+' rules out. Tap a square, then tap the notes to erase.':'The '+techLabel(x.move)+' is gold. Erase every note it rules out: tap a square, then its notes.'};
 }
 // find
 const ex=learn?e:3;
 if(t===S.SCAN)return {title:'Find it',text:ex===0?'Where can '+n+' go in '+unitName(x.unit)+'? The '+n+'s doing the blocking are gold, and the squares they rule out are shaded. Tap the one square left.':'Where can '+n+' go in '+unitName(x.unit)+'? Tap the only square that works.'};
 if(t===S.NAKED_SINGLE)return {title:'Find it',text:'Tap the square that has only one note.'};
 if(t===S.STRONG)return {title:'Find it',text:ex===0?'The '+n+' notes in '+unitName(x.unit)+' are circled. Tap the two squares that could be '+n+'.':'Tap the two squares that form a strong link for '+n+' in '+unitName(x.unit)+'.'};
 if(t===S.HIDDEN_SINGLE)return {title:'Find it',text:ex===0?'In '+unitName(f.unit)+', where can '+n+' go? Tap the only square with '+aN(n)+' note.':ex===1?'Somewhere on this board, '+n+' has only one home in a row, column or box. Tap that square.':'Find the hidden single: a digit with just one home in a row, column or box. Tap its square.'};
 if(t===S.NAKED_SUBSET)return {title:'Find it',text:ex===0?'Look in '+unitName(f.unit)+'. Tap the '+numWord(k)+' squares that only hold '+list(f.group)+' between them.':ex===1?'Find '+numWord(k)+' squares in one row, column or box that share just '+numWord(k)+' digits and let you erase a note. Tap them.':learn&&k===4?'This one is a quad: four squares in one row, column or box that share just four digits. Find the one that lets you erase a note and tap its squares.':'Find the naked pair, triple or quad that lets you erase a note, and tap its squares.'};
 if(t===S.HIDDEN_SUBSET)return {title:'Find it',text:ex===0?'In '+unitName(f.unit)+', '+list(f.group)+' can only go in '+numWord(k)+' squares. Tap them.':ex===1?'In '+unitName(f.unit)+', find '+numWord(k)+' digits that only fit in '+numWord(k)+' squares, where those squares have other notes to erase. Tap them.':learn&&k===4?'This one is a quad: four digits that only fit in four squares of one row, column or box. Find the one that lets you erase a note and tap its squares.':'Find the hidden pair, triple or quad that lets you erase a note, and tap its squares.'};
 if(t===S.POINTING)return {title:'Find it',text:ex===0?'Look at the '+n+'s in '+unitName(f.box)+'. Tap every square in that box that could be '+n+'.':ex===1?'Find a box whose '+n+' notes all sit on one line, with a '+n+' to erase further along it. Tap them.':'Find the pointing pair or triple that lets you erase a note, and tap its squares.'};
 if(t===S.BOXLINE)return {title:'Find it',text:ex===0?'Look along '+unitName(f.line)+'. Tap every square on it that could be '+n+'.':ex===1?'Find a line whose '+n+' notes all sit in one box, with a '+n+' to erase elsewhere in that box. Tap them.':'Find the box/line reduction that lets you erase a note, and tap its squares.'};
 if(t===S.XWING)return {title:'Find it',text:ex===0?'Look at the '+n+'s in '+lineList(f.shape.baseKind,f.shape.bases)+'. Tap the four squares where they can go.':ex===1?'Find the X-Wing on the '+n+'s that lets you erase a note. Tap its four corners.':'Find the X-Wing that lets you erase a note and tap its four corners.'};
 if(t===S.SWORDFISH)return {title:'Find it',text:ex===0?'Look at the '+n+'s in '+lineList(f.shape.baseKind,f.shape.bases)+'. Tap every square where they can go.':ex===1?'Find the Swordfish on the '+n+'s that lets you erase a note. Tap all of its squares.':'Find the Swordfish that lets you erase a note and tap all of its squares.'};
 if(t===S.COLORING)return {title:'Find it',text:ex===0?'The '+n+'s in the chain are circled. Tap every square in the chain.':ex===1?'Follow the strong links on the '+n+'s from square to square. Find the chain that lets you erase a note and tap every square in it.':'Find the chain on the '+n+'s that lets you erase a note, and tap all of its squares.'};
 if(t===S.KITE)return {title:'Find it',text:ex===0?'Look at the '+n+'s in '+unitName(f.kite.rowU)+' and '+unitName(f.kite.colU)+'. Tap the four squares where they can go.':ex===1?'Find a kite on the '+n+'s that erases a note: a row and a column with two each, tied in one box. Tap its four squares.':'Find the Two-String Kite that lets you erase a note and tap its four squares.'};
 if(t===S.SKYSCRAPER)return {title:'Find it',text:ex===0?'Look at the '+n+'s in '+lineList(f.sky.baseKind,f.sky.bases)+'. Tap the four squares where they can go.':ex===1?'Find the Skyscraper on the '+n+'s that lets you erase a note: two '+f.sky.baseKind+'s with two notes each and a shared floor. Tap its four squares.':'Find the Skyscraper that lets you erase a note and tap its four squares.'};
 if(t===S.XYZWING)return {title:'Find it',text:ex===0?'The pivot is outlined. Tap it and the two wings that let you erase a note.':ex===1?'Find a three-note pivot and two two-note wings sharing one digit that let you erase a note. Tap all three.':'Find the XYZ-Wing that lets you erase a note and tap its three squares.'};
 if(t===S.WWING)return {title:'Find it',text:ex===0?'The two wings are outlined. Tap them and the two ends of the strong link that ties them.':ex===1?'Find two squares with the same two notes, tied by a strong link, that let you erase a note. Tap them and the link’s two ends.':'Find the W-Wing that lets you erase a note and tap its four squares.'};
 if(t===S.ER)return {title:'Find it',text:ex===0?'Look at the '+n+'s in '+unitName(f.er.boxU)+' (outlined). Tap them, and the two ends of the strong link in line with them.':ex===1?'Find a box whose '+n+' notes sit in one row and one column, and a strong link on '+n+' in line with one of them. Tap the box’s '+n+'s and the link’s two ends.':'Find the Empty Rectangle that lets you erase a note. Tap the box’s squares and the link’s two ends.'};
 if(t===S.XYWING)return {title:'Find it',text:ex===0?'The pivot is outlined. Tap it and the two wings that let you erase a note.':ex===1?'Find a two-note pivot and two wings that share a digit and let you erase a note. Tap all three.':'Find the XY-Wing that lets you erase a note and tap its three squares.'};
 return {title:'Find it',text:'Tap every square in the pattern.'};
}

// Corner and center marks: two or three right ways to ask each question, picked per board.
function marksPrompt(task){
 const {kind,x,mode,example:e}=task,t=x.t,f=x.facts,n=f.digit,learn=mode==='learn',r=hash(x.id+kind)%3;
 if(t===S.CORNER){
  const U=unitName(x.unit),N=cap(aN(n));
  if(kind==='find')return {title:'Mark it',text:learn&&e===0?'Where can the '+n+' go in '+U+'? The '+n+'s doing the blocking are gold. Tap every square left, then Check.'
   :['Mark where the '+n+' can go in '+U+'. Tap each spot, then Check.','Where can the '+n+' still go in '+U+'? Tap every spot, then Check.','Tap the squares in '+U+' that can still take '+aN(n)+', then Check.'][r]};
  return {title:'Place it',text:['The '+n+'s in '+U+' have corner marks. '+N+' just landed in '+unitName(f.line)+' (gold). Place the box’s '+n+'.',
   'The gold '+n+' just landed and rules out a corner mark. Where does the '+n+' in '+U+' go now? Tap its square, then '+n+'.',
   N+' just landed (gold), and one corner mark is left standing. Place the '+n+' there: tap its square, then '+n+'.'][learn?0:r]};
 }
 if(kind==='notes')return {title:'Center marks',text:learn&&e===0?'Which digits can go in the gold square? Tap them all, then Check. Its row, column and box are shaded to help.'
  :['Which digits can go in the gold square? Tap them all, then Check.','Write the center marks for the gold square: tap every digit it can still be.','What can the gold square still be? Tap every digit that fits, then Check.'][r]};
 const L=x.land,i=x.cell,came=L.length===1?cap(aN(L[0][1]))+' just landed in its '+sharedKind(L[0][0],i)+' (gold).':cap(aN(L[0][1]))+' and '+aN(L[1][1])+' just landed (gold).';
 return {title:'Place it',text:came+' '+['Which digit goes in the square with center marks now?','What’s left for the square with center marks? Tap it on the pad.','Place the last digit in the square with center marks.'][learn?0:r]};
}
/* ---------------- what the board shows for a task ---------------- */
// Corner and center marks lessons: the board shows marks (v.corner, v.center), never notes.
function marksView(task,o={}){
 const {kind,x,mode,state}=task,t=x.t,f=x.facts,mv=x.move,learn=mode==='learn',done=state!=='open',ex=learn?task.example:3,place=kind==='place';
 const v=blankView([...x.b],emptyNotes());v.given=x.b;
 Object.assign(v,{corner:emptyNotes(),center:emptyNotes(),markNew:new Set(),markCut:new Set(),markBad:new Set()});
 if(t===S.CORNER){
  const n=x.digit;
  v.outline.push(x.unit);v.outlineLabel='The box';v.keyLabel='Blocking digits';
  if(kind==='find'&&(ex===0||done)||kind==='explain'){const ev=x.evidence;ev.blockers.forEach(i=>v.key.add(i));ev.blocked.forEach(i=>v.ruled.add(i));v.links=[...ev.links]}
  if(kind==='explain'||place)mv.key.forEach(i=>{v.corner[i]|=bit(n);if(kind==='explain')v.markNew.add(i+':'+n)});
  if(kind==='find'||kind==='spot'){task.sel.forEach(i=>v.picked.add(i));if(done&&mv){mv.key.forEach(i=>{v.answer.add(i);v.corner[i]|=bit(n);v.markNew.add(i+':'+n)});v.picked.clear()}}
  if(place){
   const [[i]]=x.land;v.b[i]=n;v.given=[...x.b];v.given[i]=n;v.key.add(i);v.keyLabel='Just landed';v.active=done?-1:task.cell;
   if(task.cell>=0&&task.digit&&!done){v.b[task.cell]=task.digit;v.corner[task.cell]=0}
   if(done&&mv){const r=mv.put[0];x.cutAt.forEach(c=>v.markCut.add(c+':'+n));v.b[r]=n;v.corner[r]=0;v.answer.add(r);v.placed=state==='right'?r:-1}
  }
 }
 if(t===S.CENTER){
  const i=x.cell;
  v.key.add(i);v.keyLabel='This square';v.center[i]=maskOf(x.notes);
  if(kind==='explain')x.notes.forEach(d=>v.markNew.add(i+':'+d));
  if(kind==='notes'){
   if(learn&&ex===0)unitsOfCell(i).forEach(u=>units[u].forEach(j=>j!==i&&v.shade.add(j)));
   v.center[i]=maskOf(done?x.notes:[...task.notes]);
   if(done)x.notes.forEach(d=>v.markNew.add(i+':'+d));
   v.active=done?-1:i;
  }
  if(place){
   v.key.delete(i);v.given=[...x.b];x.land.forEach(([j,d])=>{v.b[j]=v.given[j]=d;v.key.add(j)});v.keyLabel='Just landed';
   if(learn&&!done)v.miss.add(i);
   v.active=done?-1:i;
   if(task.digit&&!done){v.b[i]=task.digit;v.center[i]=0}
   if(done&&mv){v.b[i]=mv.put[1];v.center[i]=0;v.answer.add(i);v.placed=state==='right'?i:-1}
  }
 }
 // hints, then the feedback's marks
 if(!o.noHints&&hintHas(task,'area')&&f)v.outline.push(...f.focus,...(place&&f.line!=null?[f.line]:[]));
 if(!o.noHints)hintMark(v,task);
 const M=task.fb?.marks;
 if(M){
  (M.bad||[]).forEach(i=>v.bad.add(i));(M.miss||[]).forEach(i=>v.miss.add(i));(M.key||[]).forEach(i=>v.key.add(i));
  (M.outline||[]).forEach(u=>v.outline.push(u));(M.ruled||[]).forEach(i=>v.ruled.add(i));(M.markBad||[]).forEach(id=>v.markBad.add(id));
  if(M.links)v.links=[...v.links,...M.links];
  // a wrong square shows red, not as the selection
  if(M.bad?.includes(v.active))v.active=-1;
 }
 // what can be tapped: any empty square for Find and the corner Place, the marked square for the center Place
 v.clickable=done?new Set():kind==='find'||kind==='spot'?new Set(cells.filter(i=>!x.b[i])):place?new Set(t===S.CENTER?[x.cell]:cells.filter(i=>!v.b[i]||i===task.cell)):new Set();
 return v;
}
function boardView(task,o={}){
 if(task.x.t===S.CORNER||task.x.t===S.CENTER)return marksView(task,o);
 const {kind,x,mode,state}=task,t=x.t,f=x.facts,mv=x.move,learn=mode==='learn';
 const done=state!=='open';
 const v=blankView([...x.b],x.m?[...x.m]:emptyNotes());v.given=x.b;
 const ex=learn?task.example:3;
 // scaffolding
 if(t===S.SCAN&&(kind==='find'||kind==='spot'||kind==='explain'))v.outline.push(x.unit);
 if(t===S.SCAN&&(kind==='find'&&ex===0||done&&mv||kind==='explain')){
  const ev=x.evidence;ev.blockers.forEach(i=>v.key.add(i));ev.blocked.forEach(i=>v.ruled.add(i));v.links=ev.links;
 }
 if(t===S.SCAN&&kind==='spot'&&done){const ev=x.evidence;ev.blockers.forEach(i=>v.key.add(i));ev.blocked.forEach(i=>v.ruled.add(i));v.links=ev.links}
 if(t===S.NOTES||kind==='notesMulti'){
  if(kind==='notesMulti'){for(const i of task.cells){v.key.add(i);v.m[i]=maskOf([...task.notesBy[i]])}}
  else{v.key.add(x.cell);
   if(kind==='notes')v.m[x.cell]=maskOf(done?x.notes:[...task.notes]);
   else if(kind==='spot'){v.m[x.cell]=maskOf(x.shownNotes)}
   else v.m[x.cell]=maskOf(x.notes);
   if(learn&&ex===0)unitsOfCell(x.cell).forEach(u=>units[u].forEach(i=>i!==x.cell&&v.shade.add(i)));
  }
 }
 if(t===S.HIDDEN_SINGLE&&kind==='find'&&ex===0)v.outline.push(f.unit);
 if(t===S.STRONG){
  v.outline.push(x.unit);v.outlineLabel='The area';v.keyLabel='The two ends';
  if(kind==='find'&&ex===0||kind==='explain'||done)v.hiNotes=new Set(units[x.unit].filter(i=>!x.b[i]&&x.m[i]&bit(x.digit)).map(i=>i+':'+x.digit));
  if(done&&mv)v.chains=[[...mv.key,x.digit]];
 }
 if(t===S.NAKED_SINGLE&&kind==='find'&&ex===0)v.outline.push(f.focus[0]);
 if(t===S.ELIM&&x.placed>=0)v.key.add(x.placed);
 if(t===S.ELIM)v.placed=-1;
 if([S.NAKED_SUBSET,S.HIDDEN_SUBSET].includes(t)&&kind==='find'&&ex<=1)v.outline.push(f.unit);
 if(t===S.POINTING&&kind==='find'&&ex===0)v.outline.push(f.box);
 if(t===S.BOXLINE&&kind==='find'&&ex===0)v.outline.push(f.line);
 if([S.XWING,S.SWORDFISH].includes(t)&&kind==='find'&&ex===0)v.outline.push(...f.shape.baseU);
 if([S.XWING,S.SWORDFISH].includes(t)&&f){v.keyLabel=t===S.XWING?'Corners':'Pattern squares';v.outlineLabel='Base '+f.shape.baseKind+'s'}
 // named roles in the legend
 if(f&&[S.NAKED_SUBSET,S.HIDDEN_SUBSET,S.POINTING,S.BOXLINE,S.XWING,S.SWORDFISH,S.XYWING,S.SKYSCRAPER,S.KITE,S.COLORING,S.XYZWING,S.WWING,S.ER].includes(t)){v.redLabel='Erase zone';v.keyLabel??=({[S.NAKED_SUBSET]:'The group',[S.HIDDEN_SUBSET]:'The group',[S.POINTING]:'Pointing squares',[S.BOXLINE]:'Key squares',[S.XYWING]:'Pivot and wings',[S.XYZWING]:'Pivot and wings',[S.WWING]:'Wings and link',[S.ER]:'Box and link'})[t]}
 if((t===S.XYWING||t===S.XYZWING)&&kind==='find'&&ex===0)v.miss.add(f.pivot);
 if(t===S.WWING&&kind==='find'&&ex===0)f.ww.wings.forEach(i=>v.miss.add(i));
 if(t===S.ER&&kind==='find'&&ex===0){v.outline.push(f.er.boxU);v.outlineLabel='The box';v.hiNotes=new Set(f.er.box.map(i=>i+':'+f.digit))}
 if(t===S.COLORING&&kind==='find'&&ex===0)v.hiNotes=new Set(f.colour.cells.map(i=>i+':'+f.digit));
 if(t===S.KITE&&kind==='find'&&ex===0){const k=f.kite;v.outline.push(k.rowU,k.colU);v.hiNotes=new Set([k.rowU,k.colU].flatMap(u=>units[u]).filter(i=>!x.b[i]&&x.m[i]&bit(f.digit)).map(i=>i+':'+f.digit))}
 if(t===S.SKYSCRAPER&&kind==='find'&&ex===0){v.outline.push(...f.sky.baseU);v.hiNotes=new Set(f.sky.baseU.flatMap(u=>units[u]).filter(i=>!x.b[i]&&x.m[i]&bit(f.digit)).map(i=>i+':'+f.digit))}
 // the pattern is given for cut / explain / act steps
 if(['cut','explain'].includes(kind)&&mv&&t!==S.ELIM&&t!==S.SCAN&&t!==S.NOTES){mv.key.forEach(i=>v.key.add(i));if(t===S.STRONG)v.chains=[[...mv.key,x.digit]]}
 if(kind==='cut'&&learn&&task.example===0&&f?.focus)v.outline.push(...f.focus.filter(u=>mv.cut.some(([i])=>units[u].includes(i))));
 if(kind==='explain'){
  if(mv?.put&&(t===S.NAKED_SINGLE||t===S.HIDDEN_SINGLE)&&!done){v.key.add(mv.put[0]);v.hiNotes=new Set([mv.put.join(':')]);v.keyLabel='This square'}
  else if(mv?.put){v.ghost=mv.put;}
  else if(t===S.NOTES){v.ghostMissing=[x.cell,task.opts&&x.askDigit]}
  else if(mv)mv.cut.forEach(c=>v.red.add(c.join(':')));
 }
 // user input
 if(['find','spot'].includes(kind))task.sel.forEach(i=>v.picked.add(i));
 if(kind==='cut'){task.cuts.forEach(id=>v.marked.add(id));v.active=task.cell}
 if(kind==='place'){
  v.active=task.cell;
  if(task.cell>=0&&task.digit&&!done){v.b[task.cell]=task.digit;v.m[task.cell]=0}
  if(learn&&t!==S.TOGETHER&&!done)v.miss.add(mv.put[0]);
 }
 if(kind==='notes')v.active=x.cell;
 if(kind==='notesMulti')v.active=task.cell;
 // hints
 if(!o.noHints&&hintHas(task,'area')&&f)v.outline.push(...f.focus);
 if(!o.noHints)hintMark(v,task);
 // results
 if(done&&mv){
  if(kind==='find'||kind==='spot'&&x.kind!=='none'){if(mv.put&&[S.SCAN,S.NAKED_SINGLE,S.HIDDEN_SINGLE].includes(t)){v.answer.add(mv.put[0])}else mv.key.forEach(i=>v.answer.add(i));v.picked.clear();if(t===S.SCAN&&mv.put)v.ghost=mv.put}
  if(kind==='cut'){mv.cut.forEach(c=>v.red.add(c.join(':')));v.marked.clear()}
  if(kind==='place'){v.b[mv.put[0]]=mv.put[1];v.m[mv.put[0]]=0;v.answer.add(mv.put[0]);v.placed=state==='right'?mv.put[0]:-1}
  if(kind==='explain'&&mv.put){v.ghost=null;v.b[mv.put[0]]=mv.put[1];v.answer.add(mv.put[0])}
  if(kind==='order'){mv.key.forEach(i=>v.key.add(i));mv.cut.forEach(c=>v.red.add(c.join(':')));if(mv.put)v.answer.add(mv.put[0])}
 }
 if(done&&kind==='spot'&&x.kind==='none'&&t===S.TOGETHER&&x.single){v.answer.add(x.single.put[0])}
 // Skyscraper: once the pattern is on the board, color its floor, walls and roof
 if(t===S.COLORING&&f&&(kind==='cut'||kind==='explain'||done&&mv)){colourRoles(v,f.colour,f.digit);mv.key.forEach(i=>{v.key.delete(i);v.answer.delete(i)});if(f.colour.rule==='wrap')v.outline.push(f.colour.clash.u)}
 if((t===S.XYWING||t===S.XYZWING)&&f&&(kind==='cut'||kind==='explain'||done&&mv)){xyzRoles(v,f);mv.key.forEach(i=>{v.key.delete(i);v.answer.delete(i)})}
 if(t===S.WWING&&f&&(kind==='cut'||kind==='explain'||done&&mv)){wwRoles(v,f.ww);mv.key.forEach(i=>{v.key.delete(i);v.answer.delete(i)})}
 if(t===S.ER&&f&&(kind==='cut'||kind==='explain'||done&&mv)){erRoles(v,f.er,f.digit);mv.key.forEach(i=>{v.key.delete(i);v.answer.delete(i)})}
 if(t===S.KITE&&f&&(kind==='cut'||kind==='explain'||done&&mv)){kiteRoles(v,f.kite,f.digit);mv.key.forEach(i=>{v.key.delete(i);v.answer.delete(i)})}
 if(t===S.SKYSCRAPER&&f&&(kind==='cut'||kind==='explain'||done&&mv)){skyRoles(v,f.sky,f.digit);f.sky.floor.concat(f.sky.roof).forEach(i=>{v.key.delete(i);v.answer.delete(i)})}
 // feedback marks
 const fb=task.fb;
 if(fb?.marks){
  const M=fb.marks;
  (M.bad||[]).forEach(i=>v.bad.add(i));(M.miss||[]).forEach(i=>v.miss.add(i));(M.key||[]).forEach(i=>v.key.add(i));
  (M.badNotes||[]).forEach(id=>v.badNotes.add(id));(M.missNotes||[]).forEach(id=>v.red.add(id));
  (M.outline||[]).forEach(u=>v.outline.push(u));(M.ruled||[]).forEach(i=>v.ruled.add(i));
  v.missingNotes=new Set(M.missingNotes||[]);
  if(M.links)v.links=[...v.links,...M.links];
 }
 // clickable cells
 if(state!=='open')v.clickable=new Set();
 else if(kind==='find'||kind==='spot'&&spotTaps(t))v.clickable=new Set(cells.filter(i=>!x.b[i]||t===S.ELIM));
 else if(kind==='cut')v.clickable=new Set(cells.filter(i=>!v.b[i]&&v.m[i]));
 else if(kind==='place'&&!(learn&&t!==S.TOGETHER))v.clickable=new Set(cells.filter(i=>!x.b[i]));
 else if(kind==='notesMulti')v.clickable=new Set(task.cells);
 else v.clickable=new Set();
 if(t===S.SCAN&&kind!=='explain')v.m=emptyNotes();
 return v;
}

/* ============================================================
   Checking answers. Every wrong answer gets a specific, highlighted reason.
   ============================================================ */
const sameSet=(set,arr)=>set.size===arr.length&&arr.every(v=>set.has(v));
// Pattern names without an article, for "no X here" and "those squares make a X".
const idleName={[S.NAKED_SUBSET]:'naked pair, triple or quad',[S.HIDDEN_SUBSET]:'hidden pair, triple or quad',[S.POINTING]:'pointing pair or triple',[S.BOXLINE]:'box/line reduction',[S.XWING]:'X-Wing',[S.SWORDFISH]:'Swordfish',[S.XYWING]:'XY-Wing',[S.SKYSCRAPER]:'Skyscraper',[S.KITE]:'Two-String Kite',[S.COLORING]:'Simple Coloring chain',[S.XYZWING]:'XYZ-Wing',[S.WWING]:'W-Wing',[S.ER]:'Empty Rectangle'};
const shapeName=(t,k)=>t===S.NAKED_SUBSET?'naked '+groupWord(k):t===S.HIDDEN_SUBSET?'hidden '+groupWord(k):t===S.POINTING?'pointing '+(k===2?'pair':'triple'):t===S.BOXLINE?'box/line reduction':idleName[t];
// Real pattern shapes on this board that erase nothing: the learner can tap one of these and be right about the shape.
function idleShapes(x){
 if(!idleName[x.t]||!x.m)return [];
 if(x._idle)return x._idle;
 const real=new Set(find(x.b,x.m,x.t).map(mv=>mv.key.join(',')));
 const out=new Map();
 for(const mv of find(x.b,x.m,x.t,true))if(!mv.put&&!mv.cut.length&&!real.has(mv.key.join(',')))out.set(mv.key.join(','),mv.key);
 return x._idle=[...out.values()];
}
// Look-alikes by size: the most compact shape first, so it's easy to see on the board.
const spanOf=k=>(Math.max(...k.map(row))-Math.min(...k.map(row))+1)*(Math.max(...k.map(col))-Math.min(...k.map(col))+1);
const compactFirst=(a,b)=>a.length-b.length||spanOf(a)-spanOf(b);
// The look-alike a walkthrough shows after its erase: one that shares no square with the real pattern or the
// notes it erases, so the two never get mixed up (none if every look-alike overlaps).
function alikeShape(x){
 const mv=x.move,skip=new Set([...mv.key,...mv.cut.map(([i])=>i)]);
 const ok=idleShapes(x).filter(k=>k.every(i=>!skip.has(i))&&alikeParts(x,k));
 // ones with squares to look at in the would-be erase area come first
 return ok.sort((a,b)=>!!alikeParts(x,a).empty-!!alikeParts(x,b).empty||compactFirst(a,b))[0]??null;
}
// What a look-alike is made of and where it would erase: its caption, the areas to outline, the squares to
// shade (for shapes that erase from squares seeing several others), the notes to circle, the one digit to show.
function alikeParts(x,k){
 const t=x.t,m=x.m,d=idleDigit(x,k),has=(i,n)=>!!(m[i]&bit(n)),name='Careful: these squares make '+aN(shapeName(t,k.length));
 const circle=D=>k.flatMap(i=>D.filter(n=>has(i,n)).map(n=>i+':'+n));
 const seeAll=cs=>cells.filter(i=>!x.b[i]&&!k.includes(i)&&cs.every(c=>peers[c].includes(i)));
 // shapes that erase from squares seeing two or three of their squares: shade those squares
 const seeing=(cap,what,sh,n,units,end=', so it erases nothing')=>({cap:cap+', but '+(sh.length?'squares that see '+what+' (shaded) have no '+n+'s.':'no empty square sees '+what+end+'.'),empty:!sh.length,units,shade:sh,circle:circle([n]),only:d});
 if(t===S.NAKED_SUBSET){const D=values(k.reduce((a,i)=>a|m[i],0)),us=commonUnits(k);
  return {cap:name+' on '+list(D)+' in '+list(us.map(unitName))+' too, but no other square there has '+list(D,'or')+' notes to erase.',units:us,shade:[],circle:circle(D),only:0}}
 if(t===S.HIDDEN_SUBSET){for(const u of commonUnits(k)){const D=digits.filter(n=>k.some(i=>has(i,n))&&units[u].every(i=>k.includes(i)||!has(i,n)));
  if(D.length===k.length)return {cap:name+' on '+list(D)+' in '+unitName(u)+' too, but they have no other notes to erase.',units:[u],shade:[],circle:circle(D),only:0}}
  return null}
 if(t===S.XYWING||t===S.XYZWING)for(const P of k){
  const W=k.filter(i=>i!==P),z=digits.find(n=>W.every(i=>has(i,n))&&has(P,n)===(t===S.XYZWING));
  if(!z||size(m[P])!==(t===S.XYZWING?3:2))continue;
  const pd=values(m[P]).filter(n=>n!==z);
  return {...seeing(name+' too (pivot '+list((t===S.XYZWING?[...pd,z]:pd).sort((a,b)=>a-b))+', wings share '+z+')',t===S.XYZWING?'all three':'both wings',seeAll(t===S.XYZWING?k:W),z,[],''),only:0,circle:circle(values(k.reduce((a,i)=>a|m[i],0)))};
 }
 if(t===S.WWING){const w=wwShape({key:k},m);if(!w)return null;
  return {...seeing(name+' too','both wings',seeAll(w.wings),w.x,[w.linkU]),only:0,circle:[...circle(w.pair).filter(id=>w.wings.includes(+id.split(':')[0])),...w.ends.map(i=>i+':'+w.y)]}}
 if(!d)return null;
 const on=name+' on '+d;
 if(t===S.POINTING||t===S.BOXLINE){const line=k.every(i=>row(i)===row(k[0]))?rowOf(k[0]):colOf(k[0]),bx=boxOf(k[0]);
  return {cap:on+' too, but the rest of '+unitName(t===S.POINTING?line:bx)+' has no '+d+'s to erase.',units:[bx,line],shade:[],circle:circle([d]),only:d}}
 if(t===S.XWING||t===S.SWORDFISH){
  const fish=[[row,col,'column',c=>9+c],[col,row,'row',r=>r]].find(([B])=>{const bs=new Set(k.map(B));return cells.every(i=>!bs.has(B(i))||!has(i,d)||k.includes(i))});
  if(!fish)return null;
  const [,C,ck,U]=fish,cs=[...new Set(k.map(C))].sort((a,b)=>a-b);
  return {cap:on+' too, but '+lineList(ck,cs)+' have no other '+d+'s to erase.',units:cs.map(U),shade:[],circle:circle([d]),only:d}}
 if(t===S.SKYSCRAPER){const sk=skyShape({key:k},m);return seeing(on+' too','both its roof squares',seeAll(sk.roof),d,[...sk.baseU])}
 if(t===S.KITE){const kt=kiteShape({key:k},m,d);return seeing(on+' too','both its free ends',seeAll(kt.ends),d,[kt.rowU,kt.colU])}
 if(t===S.ER){const e=erShape({key:k},m,d);if(!e||!erWide({key:k}))return null;const T=e.target;
  return {cap:on+' too, but the square it would erase from (shaded) '+(x.b[T]?'is already filled.':'has no '+d+'.'),empty:!!x.b[T],units:[e.boxU,e.linkU],shade:[T],circle:circle([d]),only:d}}
 if(t===S.COLORING){const ch=colourChains(x.b,m,d).find(c=>c.cells.length===k.length&&c.cells.every(i=>k.includes(i)));if(!ch)return null;
  const sh=cells.filter(i=>!x.b[i]&&!k.includes(i)&&ch.sides.every(s=>s.some(c=>peers[c].includes(i))));
  return seeing(on+' too','both of its colors',sh,d,[])}
 return null;
}
// The digit a single-digit look-alike is made of (0 for shapes made of several digits).
function idleDigit(x,key){
 if(![S.POINTING,S.BOXLINE,S.XWING,S.SWORDFISH,S.SKYSCRAPER,S.KITE,S.COLORING,S.ER].includes(x.t))return 0;
 const k=key.join(',');
 return digits.find(d=>key.every(i=>x.m[i]&bit(d))&&find(x.b,x.m.map(v=>v&bit(d)),x.t,true).some(mv=>mv.key.join(',')===k))??0;
}
const idleText=(t,key,whole)=>(whole?'Those squares do make ':'That square is part of ')+aN(shapeName(t,key.length))+', but it doesn’t erase anything here.'+(whole?' Find one that does.':'');
// A wrong or unfinished pick on a naked or hidden group Find question is judged on the squares picked, never
// against the answer (another group may be the one found, and the answer isn't shown yet): it doesn't say which
// picks are right or how big the group is.
function groupPickText(x,sel){
 const picked=[...sel],{b,m}=x,k=picked.length,yours='your '+numWord(k)+' squares',Yours=cap(yours),us=commonUnits(picked);
 if(k<2)return 'A group needs at least two squares.';
 if(k>4)return 'A group has at most four squares.';
 if(picked.some(i=>b[i]))return 'One of your squares is already filled.';
 if(!us.length)return Yours+' aren’t in one row, column or box. A group’s squares all share one.';
 if(x.t===S.NAKED_SUBSET){
  const D=values(picked.reduce((a,i)=>a|m[i],0));
  if(D.length>k)return Yours+' hold '+numWord(D.length)+' digits: '+list(D)+'. A naked group has as many digits as squares.';
  return 'Those squares don’t make a naked group here.';
 }
 // hidden: the digits with no other place than the picked squares, in the area that has the most
 const {u,H}=us.map(u=>({u,H:digits.filter(d=>picked.some(i=>m[i]&bit(d))&&units[u].every(i=>picked.includes(i)||!(m[i]&bit(d))))})).sort((a,c)=>c.H.length-a.H.length)[0];
 if(H.length>=k)return 'Those squares don’t make a hidden group here.';
 return 'In '+unitName(u)+', '+(H.length?'only the '+list(H)+' '+(H.length===1?'has':'have')+' no other place than '+yours+'. A hidden group needs '+numWord(k)+' digits like that.':'every digit in '+yours+' has another place too. A hidden group needs '+numWord(k)+' digits that fit only in its squares.');
}
function whyNotCell(x,i,sel=null){
 const {t,b,m,move,facts:f}=x,n=f?.digit;
 if(sel){const idle=idleShapes(x).find(k=>k.includes(i)&&k.every(j=>sel.has(j)));if(idle)return {text:idleText(t,idle,false),marks:{bad:[i]}}}
 if(t===S.SCAN){
  if(!units[x.unit].includes(i))return {text:'That square isn’t in '+unitName(x.unit)+'. Stay inside the outlined area.',marks:{bad:[i]}};
  const bl=peers[i].filter(j=>b[j]===n);
  if(bl.length){const k=bl[0];const kind=sharedKind(k,i);return {text:'That square can’t be '+n+': there’s already '+aN(n)+' in its '+kind+' (gold).',marks:{bad:[i],key:[k],links:[[k,i]]}}}
 }
 if(t===S.CORNER){
  if(!units[x.unit].includes(i))return {text:'That square isn’t in '+unitName(x.unit)+'. Stay inside the outlined box.',marks:{bad:[i]}};
  const k=peers[i].find(j=>b[j]===n);
  if(k>=0)return {text:'That square can’t be '+n+': '+unitName(sharedKind(k,i)==='row'?rowOf(i):sharedKind(k,i)==='column'?colOf(i):boxOf(i))+' already has '+aN(n)+' (gold).',marks:{bad:[i],key:[k],links:[[k,i]]}};
 }
 if(t===S.STRONG){
  if(!units[x.unit].includes(i))return {text:'That square isn’t in '+unitName(x.unit)+'. Stay inside the outlined area.',marks:{bad:[i]}};
  if(!(m[i]&bit(n)))return {text:'That square has no '+n+' note, so the '+n+' can’t go there.',marks:{bad:[i]}};
 }
 if(t===S.NAKED_SINGLE)return {text:'That square has '+numWord(size(m[i]))+' notes ('+list(values(m[i]))+'). Look for one with a single note.',marks:{bad:[i]}};
 if(t===S.HIDDEN_SINGLE){
  return {text:'That square isn’t a hidden single: each digit it could be still has another home in its row, column or box. Look for a digit with only one possible square in an area.',marks:{bad:[i]}};
 }
 if(t===S.HIDDEN_SUBSET)return {text:'That square isn’t part of a hidden group. Look for two, three or four digits that can only go in the same few squares of one row, column or box.',marks:{bad:[i]}};
 if(t===S.POINTING||t===S.BOXLINE){
  return {text:t===S.POINTING?'That square isn’t part of a pointing group. Look for a box where every note for one digit sits in a single row or column.':'That square isn’t part of a box/line group. Look for a row or column where every note for one digit sits inside one box.',marks:{bad:[i]}};
 }
 if(t===S.XWING||t===S.SWORDFISH){
  return {text:'That square isn’t one of the '+(t===S.XWING?'corners':'pattern squares')+'. Look for a digit with only '+(t===S.XWING?'two':'two or three')+' notes in each of '+(t===S.XWING?'two':'three')+' rows (or columns), all lining up.',marks:{bad:[i]}};
 }
 if(t===S.COLORING)return {text:'That square isn’t in the chain. Start from a square whose '+x.facts.digit+' has a strong link, and keep following links until they run out.',marks:{bad:[i]}};
 if(t===S.KITE)return {text:'That square isn’t part of the kite. Look for a digit with exactly two notes in a row and two in a column, where one end of each sits in the same box.',marks:{bad:[i]}};
 if(t===S.SKYSCRAPER){
  return {text:'That square isn’t part of the Skyscraper. Look for a digit with exactly two notes in each of two rows (or columns), where one end of each lines up and the other doesn’t.',marks:{bad:[i]}};
 }
 if(t===S.WWING)return {text:'That square isn’t part of the W-Wing. Look for two squares with the same two notes that don’t see each other, and a strong link on one of those digits with one end seeing each.',marks:{bad:[i]}};
 if(t===S.ER)return {text:'That square isn’t part of the Empty Rectangle. Look for a box whose notes for one digit sit in one row and one column, and a strong link on that digit in line with one of them.',marks:{bad:[i]}};
 if(t===S.XYZWING)return {text:'That square isn’t part of this wing. Look for a pivot with three notes, and two squares it sees with two notes each, both made from the pivot’s digits.',marks:{bad:[i]}};
 if(t===S.XYWING)return {text:'That square isn’t part of this wing. The pivot has two notes, and each wing shares one of them plus the same third digit.',marks:{bad:[i]}};
 return {text:'That square isn’t part of this move.',marks:{bad:[i]}};
}
function whyKeepNote(x,i,d){
 const {t,move,facts:f}=x,first=move.key[0];
 const id=i+':'+d,need=move.cut.some(c=>c[1]===d);
 let why='this pattern doesn’t rule it out';
 if(t===S.ELIM)why=!peers[first].includes(i)?'that square doesn’t share a row, column or box with the new '+x.digit:'only '+x.digit+' notes go; other digits stay';
 if(t===S.NAKED_SUBSET)why=move.key.includes(i)?'that square is part of the group, so it keeps its own digits':!f.group.includes(d)?'the group only uses '+list(f.group)+'':'that square isn’t in the same row, column or box as the group';
 if(t===S.HIDDEN_SUBSET)why=move.key.includes(i)?d+' is one of the digits the group needs':'the erasing happens inside the gold squares only';
 if(t===S.POINTING)why=box(i)===box(first)?'that square is inside the box, where the '+d+' might still go':!need?'the pattern is about '+f.digit+'s':'that square is off the line';
 if(t===S.BOXLINE)why=box(i)!==box(first)?'that square is outside the box':!need?'the pattern is about '+f.digit+'s':'that square is on the line, where the '+d+' might still go';
 if(t===S.XWING||t===S.SWORDFISH)why=move.key.includes(i)?'that square is one of the '+(t===S.XWING?'corners':'pattern squares')+', where the '+d+' might still go':!need?'the pattern is about '+f.digit+'s':'that square isn’t on one of the '+f.shape.crossKind+'s the pattern covers';
 if(t===S.COLORING){const c=f.colour;why=!need?'the pattern is about '+f.digit+'s':move.key.includes(i)?(c.rule==='wrap'?'that square is '+colourName(c.side.get(i))+', and '+colourName(c.side.get(i))+' is the color that’s '+f.digit:'that square is part of the chain itself'):'that square doesn’t see both colors'}
 if(t===S.KITE)why=move.key.includes(i)?'that square is part of the kite itself':!need?'the pattern is about '+f.digit+'s':'that square doesn’t see both free ends';
 if(t===S.SKYSCRAPER)why=move.key.includes(i)?'that square is part of the Skyscraper itself':!need?'the pattern is about '+f.digit+'s':'that square doesn’t see both roof squares';
 if(t===S.XYZWING){const P=f.pivot;why=!need?'the pattern only rules out '+f.digit+'s':move.key.includes(i)?'that square is part of the wing itself':!peers[i].includes(P)?'that square doesn’t see the pivot, and the '+d+' might be there':'that square doesn’t see both wings'}
 if(t===S.WWING)why=!need?'the pattern only rules out '+f.digit+'s':move.key.includes(i)?'that square is part of the W-Wing itself':'that square doesn’t see both wings';
 if(t===S.ER){const e=f.er;why=!need?'the pattern is about '+f.digit+'s':move.key.includes(i)?'that square is part of the pattern itself':!peers[i].includes(e.ends[1])?'that square doesn’t see the far end of the link':'that square isn’t in '+unitName(e.farU)+', the box’s other line'}
 if(t===S.XYWING)why=!need?'the wings force '+aN(f.digit)+', not '+aN(d):move.key.includes(i)?'that square is part of the wing itself':'that square doesn’t see both wings';
 return {text:'Keep the '+d+' in the red-outlined square: '+why+'.',marks:{badNotes:[id]}};
}
function revealTask(task){
 const x=task.x,mv=x.move;
 task.state='shown';
 const marks={};
 // the answer itself is drawn by the board (green squares, red notes), so the marks only add the notes to erase
 if(mv?.cut?.length&&['cut','explain','spot'].includes(task.kind))marks.missNotes=mv.cut.map(c=>c.join(':'));
 if(task.kind==='notes')marks.missingNotes=x.notes.filter(d=>!task.notes.has(d)).map(d=>x.cell+':'+d);
 const right=task.opts?.all.find(o=>o.right)?.text;
 const text=task.kind==='spot'&&(x.kind==='none'||!mv)?noMoveText(x):task.kind==='explain'&&right?'It’s the one in green.':task.kind==='place'&&x.facts?.whyPlace?x.facts.whyPlace:task.kind==='notes'&&x.t!==S.CENTER?'The notes are '+list(x.notes)+'. '+(x.facts?.why??''):x.facts?.why??'';
 task.fb={ok:false,title:'Here’s the answer',text,marks};
}
function checkTask(task){
 const {kind,x}=task,t=x.t,finding=kind==='find'||kind==='spot'&&spotTaps(t);
 // a Find question takes any instance of the pattern on the board
 if(kind==='spot'&&finding)findAdopt(x,task.sel);
 const mv=x.move,f=x.facts;
 let ok=false,fb={marks:{}};
 if(finding){
  const extra=[...task.sel].filter(i=>!mv.key.includes(i)),missed=mv.key.filter(i=>!task.sel.has(i));
  ok=!extra.length&&!missed.length;
  const idle=ok||!extra.length?null:idleShapes(x).find(k=>sameSet(task.sel,k));
  if(idle){
   if(t===S.NAKED_SUBSET||t===S.HIDDEN_SUBSET)fb.text='Those squares don’t rule out any notes. Look for a group that does.';
   else{fb.text=idleText(t,idle,true);fb.marks={bad:[...task.sel]}}
  }
  else if(!ok){
   if(t===S.NAKED_SUBSET||t===S.HIDDEN_SUBSET){fb.text=groupPickText(x,task.sel);fb.marks={}}
   else if(extra.length){const first=[...extra].sort((a,b)=>a-b)[0],w=whyNotCell(x,first,task.sel);fb.text=extra.length>1?cap(numWord(extra.length))+' of your squares (red) aren’t part of it. '+w.text.replace(/^That square/,'The top one').replace(/^That (\d)/,'The $1 in the top one'):w.text.replace(/^That square/,'The red square').replace(/^That (\d)/,'The $1 in the red square');fb.marks=w.marks;extra.forEach(i=>fb.marks.bad.includes(i)||fb.marks.bad.push(i))}
   // an unfinished pick: neutral, it doesn't confirm the picks or say how many squares the answer has
   else if(t===S.CORNER){fb.text='Check '+unitName(x.unit)+' again: which squares can still take '+aN(f.digit)+'?';fb.marks={}}
   else{fb.text=mv.key.length===1?'Not quite. Keep looking.':'Check each square you picked against the pattern, and look for any you left out.';fb.marks={}}
  }
 }
 // the plain yes-or-no questions
 if(kind==='spot'&&!finding){
  const has=x.kind!=='none'&&!!mv;
  ok=(task.yes===1)===has;
  fb.text=ok?(has?f?.why??'':noMoveText(x)):has?(t===S.NOTES?'They do need fixing: '+(x.shownNotes.includes(x.wrongNote)?x.wrongNote+' shouldn’t be there.':x.wrongNote+' is missing.'):t===S.TOGETHER?'There are no singles left, so yes: it’s time for a pattern. Here’s the one that works.':'There is one. It’s shown in green. '+f.why):noMoveText(x);
 }
 if(kind==='place'&&(t===S.CORNER||t===S.CENTER)){const r=marksCheck(task);ok=r.ok;fb=r.fb}
 else if(kind==='place'){
  const [i,n]=mv.put;
  if(task.cell!==i){ok=false;const w=whyNotCell(x,task.cell);fb.text=w.text;fb.marks=w.marks}
  else if(task.digit!==n){
   ok=false;const bl=blockersOf(x.b,i,task.digit);
   fb.text=bl.length?task.digit+' can’t go there: there’s already '+aN(task.digit)+' in its '+unitKind(bl[0])+' (gold).':task.digit+' is possible there, but it isn’t forced. Which digit has no other choice?';
   if(bl.length)fb.marks={key:[units[bl[0]].find(j=>x.b[j]===task.digit)]};
  }else ok=true;
 }
 if(kind==='notes'&&t===S.CENTER){
  // a wrong mark says what rules it out; a missing one is only counted, never named
  const extra=[...task.notes].filter(d=>!x.notes.includes(d)),missed=x.notes.filter(d=>!task.notes.has(d));
  ok=!extra.length&&!missed.length;
  if(!ok){
   const parts=[],key=[];
   for(const d of extra){const u=blockersOf(x.b,x.cell,d)[0];key.push(units[u].find(j=>x.b[j]===d));parts.push(d+' is out: '+unitName(u)+' already has '+aN(d)+' (gold).')}
   if(missed.length)parts.push((missed.length===1?'One more digit fits':cap(numWord(missed.length))+' more digits fit')+'. Check its row, column and box again.');
   fb.text=parts.join(' ');fb.marks={key,markBad:extra.map(d=>x.cell+':'+d)};
  }
 }
 else if(kind==='notes'){
  const extra=[...task.notes].filter(d=>!x.notes.includes(d)),missed=x.notes.filter(d=>!task.notes.has(d));
  ok=!extra.length&&!missed.length;
  if(!ok){
   const parts=[],key=[];
   for(const d of extra){const u=blockersOf(x.b,x.cell,d)[0];key.push(units[u].find(j=>x.b[j]===d));parts.push(d+' is out: there’s already '+aN(d)+' in its '+unitKind(u)+' (gold).')}
   // a missing note is only counted, never named: naming it would give the answer away
   if(missed.length)parts.push((missed.length===1?'One more digit fits':cap(numWord(missed.length))+' more digits fit')+'. Check its row, column and box again.');
   fb.text=parts.join(' ');fb.marks={key};
  }
 }
 if(kind==='notesMulti'){
  const bad=[];
  for(const i of task.cells){const want=values(candidates(x.b)[i]);if(!sameSet(task.notesBy[i],want))bad.push(i)}
  ok=!bad.length;
  if(!ok){fb.text=bad.length===1?'One square’s notes aren’t right yet (red). Check its row, column and box again.':numWord(bad.length)+' squares’ notes aren’t right yet (red). Check each one’s row, column and box.';fb.text=cap(fb.text);fb.marks={bad}}
 }
 if(kind==='cut'){
  const want=mv.cut.map(c=>c.join(':'));
  const extra=[...task.cuts].filter(id=>!want.includes(id)),missed=want.filter(id=>!task.cuts.has(id));
  ok=!extra.length&&!missed.length;
  if(!ok){
   if(extra.length){const [i,d]=extra[0].split(':').map(Number);const w=whyKeepNote(x,i,d);fb.text=w.text;fb.marks={badNotes:extra}}
   else fb.text=(missed.length===1?'One more note needs to go. ':'There are '+numWord(missed.length)+' more notes to erase. ')+(t===S.ELIM?'Check every square in the row, column and box of the new '+x.digit+'.':'Check every square the pattern reaches, not just the nearest ones.');
  }
 }
 if(kind==='explain'){
  const o=task.opts.all[task.choice];
  ok=!!o?.right;
  if(!ok){fb.text=o.why;fb.marks=o.marks||{}}
 }
 if(kind==='order'){
  const live=logicOrder.filter(k=>movesFor(x.b,x.m,k).length);
  ok=live.includes(task.pick);
  if(!ok)fb.text='“'+familyName[task.pick]+'” doesn’t give a move here. Try another.';
 }
 if(ok)fb={text:finding||kind==='explain'||kind==='order'||kind==='place'||kind==='cut'?(f?.why??fb.text):fb.text,marks:{}};
 if(ok&&kind==='notes')fb.text=f.why;
 if(ok&&kind==='place'&&f?.whyPlace)fb.text=f.whyPlace;
 if(ok&&kind==='notesMulti')fb.text='All the notes are right. That’s the groundwork for every other technique.';
 if(ok&&kind==='order')fb.text='Yes: '+(x.answer===task.pick?aN(techLabel(x.move))+' is the only thing that works here.':'that gives a move.')+' '+f.why;
 task.fb={ok,title:ok?pickPraise(task):pickNudge(task),...fb};
 return ok;
}
// Placing the digit a landing leaves (Corner and Center marks). The digit is named in the corner question, so a wrong
// one is only a nudge; a wrong square says what rules it out. In the center question the square is given.
function marksCheck(task){
 const {x}=task,t=x.t,[r,n]=x.move.put;
 if(t===S.CORNER){
  if(task.digit!==n)return {ok:false,fb:{text:'This question is about the '+n+'. Tap its square, then '+n+'.',marks:{}}};
  if(task.cell===r)return {ok:true,fb:{marks:{}}};
  const i=task.cell,[[j]]=x.land;
  if(x.cutAt.includes(i))return {ok:false,fb:{text:'The red square can’t be '+n+' now: the new '+n+' (gold) shares its '+sharedKind(j,i)+'.',marks:{bad:[i],key:[j],links:[[j,i]]}}};
  const w=whyNotCell(x,i);
  return {ok:false,fb:{text:w.text.replace(/^That square/,'The red square'),marks:w.marks}};
 }
 const d=task.digit,i=x.cell;
 if(d===n)return {ok:true,fb:{marks:{}}};
 const L=x.land.find(l=>l[1]===d);
 if(L){const u=sharedKind(L[0],i)==='row'?rowOf(i):sharedKind(L[0],i)==='column'?colOf(i):boxOf(i);return {ok:false,fb:{text:d+' is out now: '+unitName(u)+' has '+aN(d)+' (gold).',marks:{key:[L[0]],outline:[u]}}}}
 const u=blockersOf(x.b,i,d)[0];
 return {ok:false,fb:{text:d+' can’t go there: '+unitName(u)+' already has '+aN(d)+' (gold).',marks:{key:[units[u].find(j=>x.b[j]===d)]}}};
}
const praise=['Yes, exactly.','That’s it.','Nice work.','Spot on.','Right.'];
const nudges=['Not quite.','Close, but not yet.','Let’s look again.'];
const pickPraise=task=>praise[hash(task.x.id+task.kind)%praise.length];
const pickNudge=task=>nudges[(hash(task.x.id)+task.tries)%nudges.length];
// The answer on a plain yes-or-no question's "no" board.
function noMoveText(x){
 const t=x.t;
 if(t===S.NOTES)return 'These notes are right: they list exactly the digits not already in the square’s row, column or box.';
 if(t===S.ELIM)return 'The notes are already tidy: no square that sees the new '+x.digit+' still has '+aN(x.digit)+' note.';
 return 'There’s still a single here (green). Always take singles first; save patterns for when they run out.';
}

/* ============================================================
   Tiered hints for questions (warm-up, Practice, Spot practice)
   ============================================================ */
// A question's hint ladder, in order: 'look' (what to look for), 'area' (where: the area outlined), 'one' (one square
// of the pattern marked). A rung that would only repeat the question, or what the board already shows, is left out,
// and the last rung never gives the whole answer: "Show me the answer" does that, and Check stays until then.
// Yes-or-no questions, and tasks with no move to point at (writing notes in Use it), only get 'look'.
function hintRungs(task){
 const {kind,x,mode}=task,t=x.t,f=x.facts,learn=mode==='learn';
 if(!f||kind==='spot'&&!spotTaps(t))return ['look'];
 if(kind==='place'&&(t===S.CORNER||t===S.CENTER))return ['look','area'];
 const finding=kind==='find'||kind==='spot',ex0=learn&&task.example===0;
 const out=[];
 // what to look for: not when the pattern or the square is given, nor on the warm-up's first example, whose question
 // already says it (unless there's a way to count it, for one digit)
 const given=kind==='cut'||kind==='explain'||kind==='place'&&learn&&t!==S.TOGETHER;
 if(!given&&!(ex0&&finding&&!LOOK_ONE[t])&&!(ex0&&kind==='notes'))out.push('look');
 // where to look: not when the board already outlines it (or shades it, on the first notes example)
 const shown=boardView(task,{noHints:true}).outline;
 if(f.focus?.length&&!f.focus.every(u=>shown.includes(u))&&!(ex0&&kind==='notes'))out.push('area');
 if(hintCell(task)>=0)out.push('one');
 return out;
}
const maxHint=task=>hintRungs(task).length;
// Has the player been given this rung yet (and the question is still open)?
const hintHas=(task,r)=>task.state==='open'&&hintRungs(task).slice(0,task.hint).includes(r);
// The one square the last hint marks: a square of the pattern for Find questions (never when the answer is one
// square, as that would be the answer), a square with a note to erase when the erases span more than one square, a
// square of the pattern on Order questions. Never on Place questions. Picked per board, so it stays put.
function hintCell(task){
 const {kind,x,mode}=task,t=x.t,mv=x.move;
 if(!mv)return -1;
 const pick=a=>a.length?a[hash(x.id+'one')%a.length]:-1;
 if(kind==='find'||kind==='spot'&&spotTaps(t)){const k=findTarget(t,mv);return k.length>1?pick(k.filter(i=>!(mode==='learn'&&task.example===0&&((t===S.XYWING||t===S.XYZWING)&&i===x.facts.pivot||t===S.WWING&&x.facts.ww?.wings.includes(i))))):-1}
 // a Place question's square is its answer (a naked single) or the whole find (a hidden single): never marked
 if(kind==='place')return -1;
 // a square with a note to erase, unless they're all gold already (hidden groups erase inside the group), and never
 // when the erase is in one square: that square would be the answer
 if(kind==='cut'){const sq=[...new Set(mv.cut.map(c=>c[0]))];return sq.length>1?pick(sq.filter(i=>!mv.key.includes(i))):-1}
 if(kind==='order')return pick(mv.key);
 return -1;
}
// The marked square: gold, or a purple ring where gold already means something else on the board.
function hintMark(v,task){
 if(!hintHas(task,'one'))return;
 const i=hintCell(task);
 if(task.kind==='cut'||v.key.size&&!v.key.has(i)||v.roles?.size){v.miss.add(i);v.missLabel='Look here'}
 else{v.key.add(i);v.keyLabel=task.kind==='place'?'This square':'One of its squares'}
}
// "Where to look" for naked and hidden groups goes by the group's size (pair, triple, quad), as the question does.
// A Find question with several groups on the board asks for any of them, so its hint covers them all (LOOK).
const GROUP_LOOK={
 [S.NAKED_SUBSET]:k=>k===2?'Look for two squares in the same row, column or box with exactly the same two notes, like 4 7 and 4 7.'
  :'Look for '+numWord(k)+' squares in the same row, column or box that hold only '+numWord(k)+' digits between them, like '+(k===3?'4 7, 7 9 and 4 7 9':'1 4, 4 7, 7 9 and 1 9')+'. Not every square needs all '+numWord(k)+'.',
 [S.HIDDEN_SUBSET]:k=>'Pick a row, column or box and count where each digit can go. Look for '+numWord(k)+' digits that only fit in the same '+numWord(k)+' squares'+(k===2?'.':'. Each digit doesn’t have to be in all '+numWord(k)+'.')};
function lookText(task){
 const x=task.x,t=x.t,finding=task.kind==='find'||task.kind==='spot';
 if((t===S.XWING||t===S.SWORDFISH)&&x.move)return fishLook(t,x.facts.shape.baseKind);
 return GROUP_LOOK[t]&&x.move&&!(finding&&findInstances(x).length>1)?GROUP_LOOK[t](x.move.key.length):LOOK[t];
}
function hintText(task){
 const x=task.x,f=x.facts,r=hintRungs(task)[Math.min(task.hint,maxHint(task))-1];
 const marks=task.kind==='place'&&(x.t===S.CORNER||x.t===S.CENTER);
 if(r==='look'){
  // naming the technique is fine once the question is how to use it, never when it asks which one. With one digit
  // in view (a level-1 Spot board, the warm-up's first example) the hint counts that digit.
  const one=task.only||task.mode==='learn'&&task.example===0&&task.kind==='find'&&f?.digit;
  if(one&&LOOK_ONE[x.t])return LOOK_ONE[x.t](one,x);
  if(marks)return x.t===S.CORNER?'Look at the new '+x.digit+' (gold). Which corner mark can it see?':'Look at the new '+(x.land.length===1?'digit':'digits')+' (gold). Which center '+(x.land.length===1?'mark does it':'marks do they')+' rule out?';
  return (x.move&&x.t===S.TOGETHER&&(task.kind==='place'||task.kind==='cut')?'Look for '+aN(techLabel(x.move))+'. ':'')+lookText(task);
 }
 if(r==='area'){
  if(marks)return 'Look in '+list([...f.focus,...(f.line!=null?[f.line]:[])].map(unitName))+' (outlined).';
  return x.t===S.COLORING?'Try the '+f.digit+'s. Follow their strong links through the outlined areas.':'Look in '+list(f.focus.map(unitName))+' (outlined).';
 }
 if(r==='one'){
  if(task.kind==='cut')return 'One square with a note to erase is marked. Find the rest.';
  if(task.kind==='order')return 'One square of the pattern is marked.';
  return 'One of its squares is marked. Find the '+(findTarget(x.t,x.move).length===2?'other one':'rest')+'.';
 }
 return '';
}

/* ============================================================
   Sessions: warm-up, Practice (drill) rounds, Apply (Use it)
   ============================================================ */
let page='home',lesson=S.SCAN,learn=null,session=null,solve=null,game=null;
// A round's six questions. 'spot+' is a Find question (always on a board with the pattern); the slot a "none"
// question took ("Is there one?" with nothing there) is a why question now. The plain yes-or-no questions ('spot')
// are a yes ('spot+') or a no ('spot-') at random, so neither the order nor the answers can be learned by heart.
// A Find question asks what a 'find' one does, so a round has at most two of them (MAX_FINDS): the rest are why
// questions, and erasing notes where the skill has it.
const MAX_FINDS=2;
const findLike=(t,k)=>k==='find'||spotTaps(t)&&k.startsWith('spot');
const findSwap=t=>lessonKinds(t).includes('cut')?'cut':'explain';
const drillPlanBase=t=>t===S.CORNER?['find','place','explain','find','place','explain']:t===S.CENTER?['notes','place','explain','notes','place','explain']:t===S.SCAN||t===S.STRONG?['find','explain','spot+','explain','explain','explain']:t===S.NOTES?['notes','explain','spot','notes','spot','explain']:t===S.NAKED_SINGLE||t===S.HIDDEN_SINGLE?['place','explain','spot+','place','explain','explain']:t===S.ELIM?['cut','explain','spot','cut','spot','explain']:t===S.TOGETHER?['order','explain','spot','order','spot','explain']:['find','cut','explain','spot+','cut','explain'];
// A saved round from before MAX_FINDS: Find questions past the cap that are still to come take findSwap instead.
function capFinds(plan,from){
 let n=0;
 return plan.map(([t,k],j)=>findLike(t,k)&&++n>MAX_FINDS&&j>from?[t,findSwap(t)]:[t,k]);
}
const drillPlan=(t,seed)=>{const yes=hash('yes'+seed+':'+t)%3;let s=0;return seededShuffle(drillPlanBase(t).map(k=>k==='spot'?(s++<yes?'spot+':'spot-'):k),hash(seed+':plan'+t))};
function makeDrillTask(t,kind,s){
 const neg=kind==='spot-',pk=neg?'none':'drill';
 const k=kind.startsWith('spot')?'spot':kind;
 const avoid=roundBoards(s);
 let {p,idx}=pickPosition(t,pk,s.used,s.seed+s.i*31+s.retries*7,avoid);
 // explain for pencil marks needs a digit ruled out by exactly one area
 let x=position(t,p,pk);
 if(t===S.NOTES&&k==='explain'&&!x.missing.length){for(let a=0;a<pool(t,'drill').length&&!x.missing.length;a++){({p,idx}=pickPosition(t,'drill',s.used,s.seed+a,avoid));x=position(t,p,'drill')}}
 const task=buildDrillTask(t,kind,pk,idx,s.mode);
 task.qi=s.i;
 // the first few Find questions say how to answer
 if(task.kind==='spot'&&spotTaps(t))task.how=progress.how.drill<HOW_BOARDS;
 const L=progress.lessons[t],seen=boardKey(t,pk,idx);L.recent=[...(L.recent||[]).filter(k=>k!==seen),seen].slice(-10);
 return task;
}
function buildDrillTask(t,kind,pk,idx,mode){
 const task=newTask(kind.startsWith('spot')?'spot':kind,position(t,pool(t,pk)[idx],pk),mode);
 task.t=t;task.src={t,kind,pk,idx};
 return task;
}
/* Practice rounds are kept per lesson and saved, so leaving and coming back resumes
   the same question. Answered questions go into s.hist; s.view (null = the live question) steps
   back through them. Finished sessions are not resumed: going back to the stage starts a new round. */
const drillKey=(t,mode)=>'drill:'+IDS[t]+':'+mode;
let liveDrills={};
const keepsDrill=s=>s&&s.mode==='drill';
const shownTask=s=>s?(s.view!=null?s.hist[s.view]:s.task):null;
const viewing=task=>!!session&&session.view!=null&&session.hist[session.view]===task;
const setArr=v=>[...v];
function serTask(task){
 if(!task)return null;
 const {t,...src}=task.src;
 return {src:{...src,id:IDS[t]},qi:task.qi,retry:!!task.retry,counted:!!task.counted,hint:task.hint,state:task.state,tries:task.tries,sel:setArr(task.sel),cell:task.cell,digit:task.digit,notes:setArr(task.notes),cuts:setArr(task.cuts),choice:task.choice,yes:task.yes,pick:task.pick,
  notesBy:task.notesBy?Object.fromEntries(Object.entries(task.notesBy).map(([k,v])=>[k,setArr(v)])):null};
}
function unserTask(o,mode){
 const {id,kind,pk,idx}=o.src,t=tIndex(id);
 if(t<0||!pool(t,pk)?.[idx])throw new Error('stale');
 const task=buildDrillTask(t,kind,pk,idx,mode);
 Object.assign(task,{qi:o.qi,retry:o.retry,counted:!!o.counted,hint:o.hint||0,tries:o.tries||0,sel:new Set(o.sel),cell:o.cell,digit:o.digit,notes:new Set(o.notes),cuts:new Set(o.cuts),choice:o.choice,yes:o.yes,pick:o.pick});
 if(o.notesBy)task.notesBy=Object.fromEntries(Object.entries(o.notesBy).map(([k,v])=>[k,new Set(v)]));
 if(task.kind==='spot'&&spotTaps(t))task.how=progress.how.drill<HOW_BOARDS;
 if(o.state==='right'||o.state==='wrong'){checkTask(task);task.state=o.state}
 if(o.state==='shown')revealTask(task);
 return task;
}
function persistDrill(){
 const s=session;if(!keepsDrill(s))return;
 const key=drillKey(s.t,s.mode);
 if(!s.task){delete progress.sessions[key];delete liveDrills[key]}
 else progress.sessions[key]={plan:s.plan.map(([t,k])=>[IDS[t],k]),i:s.i,retries:s.retries,seed:s.seed,used:[...s.used],hist:s.hist.map(serTask),cur:serTask(s.task)};
 save();
}
function resumeDrill(t,mode){
 const key=drillKey(t,mode),live=liveDrills[key];
 if(live?.task){live.view=null;return live}
 const o=progress.sessions[key];
 if(!o?.cur)return null;
 try{
  // rounds saved before every Find question had its pattern: a "none" one still to come is a why question now, one
  // on screen gives way to a new question (the next board); a round that already answered one starts again
  const old=h=>!!h&&spotTaps(tIndex(h.src.id))&&h.src.kind.startsWith('spot')&&(h.src.pk==='none'||h.yes===0);
  if(o.hist.some(old))throw new Error('stale');
  const s={t,mode,plan:capFinds(o.plan.map(([id,k])=>{const tt=tIndex(id);if(tt<0)throw new Error('stale');return [tt,spotTaps(tt)&&k==='spot-'?'explain':k]}),o.i),i:o.i,retries:o.retries,seed:o.seed,used:new Set(o.used),view:null};
  s.hist=o.hist.map(h=>unserTask(h,mode));s.task=old(o.cur)?makeDrillTask(...s.plan[s.i],s):unserTask(o.cur,mode);
  return liveDrills[key]=s;
 }catch{delete progress.sessions[key];return null}
}
const MASTERY_PASS=5;
const hasApply=t=>pool(t,'apply').length>0;
/* Apply puzzles count toward mastery. Skills with a full set of real puzzles (5) need 3 solved; the basics and
   Putting it together keep their 2 short ones and need 1. Solved puzzles are remembered by their board, so a
   changed catalog never credits a puzzle you didn't solve. Saves from before this kept one 'applied' flag: the
   short puzzles didn't change, so for those skills it still counts as one solve. */
const applyKey=p=>hash(p.b).toString(36);
const applyNeed=t=>pool(t,'apply').length>=5?3:1;
function applySolved(t){
 const L=progress.lessons[t],done=new Set(L.applyDone||[]);
 const n=pool(t,'apply').filter(p=>done.has(applyKey(p))).length;
 return applyNeed(t)===1&&L.applied?Math.max(n,1):n;
}
const applyMet=t=>!hasApply(t)||applySolved(t)>=applyNeed(t);
const applyIsSolved=(t,p)=>(progress.lessons[t].applyDone||[]).includes(applyKey(p));
function checkMastered(t){const L=progress.lessons[t];if(!L.mastered&&L.passed&&applyMet(t)){L.mastered=true;return true}return false}
/* The lesson path: Watch (the walkthrough seen to the end), Practice (a round finished), Use it (a puzzle solved).
   A clean Practice round (MASTERY_PASS of 6 right first time, no hint, nothing shown) sets passed, as the old
   mastery round did; mastered still needs passed and the Use it puzzles. Saves from before the path count a
   passed or mastered skill as having done Watch and Practice. The path's ticks mean what mastery needs (pathDone). */
const learnDone=t=>{const L=progress.lessons[t];return !!(L.learned||L.passed||L.mastered)};
const drillDone=t=>{const L=progress.lessons[t];return !!(L.drilled||L.passed||L.mastered)};
const useDone=t=>!hasApply(t)||applySolved(t)>0;
// The ticks on the lesson path: Watch seen, a clean Practice round, every Use it puzzle mastery needs. So every
// step ticked is the same as mastered.
const pathDone=(t,st)=>{const L=progress.lessons[t];return st==='learn'?learnDone(t):st==='drill'?!!(L.passed||L.mastered):applyMet(t)};
const lessonFinished=t=>progress.lessons[t].mastered||learnDone(t)&&drillDone(t)&&useDone(t);
// The warm-up (the guided examples, hints on) opens Practice until it's been done once
// (a round already under way, from before the warm-up, counts as done).
const warmDone=t=>{const L=progress.lessons[t];return !!(L.warm||L.drilled||L.passed||L.mastered||L.attempts.length||progress.sessions[drillKey(t,'drill')])};
// Right first time: a question's first Check was right, with no hint (similar questions don't count). Read from the
// answers, so a round saved before hints stopped counting shows the same tally.
const firstTime=(s,hinted=false)=>s.hist.filter(task=>!task.retry&&task.state==='right'&&!task.tries&&(hinted||!task.hint)).length;
const cleanRound=s=>firstTime(s)>=MASTERY_PASS&&!s.hist.some(task=>task.hint>0||task.state==='shown');
// Clean but for a hint: enough right first time if hinted answers counted, and nothing shown.
const hintOnly=s=>!cleanRound(s)&&firstTime(s,true)>=MASTERY_PASS&&!s.hist.some(task=>task.state==='shown')&&s.hist.some(task=>task.hint>0);
function startSession(t,mode){
 const seed=(Date.now()%100000)+t*977;
 const plan=drillPlan(t,seed).map(k=>[t,k]);
 // start from the boards seen in recent rounds so a new round shows fresh ones
 const recent=progress.lessons[t].recent||[];
 session={t,mode,plan,i:0,retries:0,seed,used:new Set(recent),hist:[],view:null};
 session.task=makeDrillTask(...plan[0],session);
 if(keepsDrill(session)){liveDrills[drillKey(t,mode)]=session;persistDrill()}
}
function sessionNext(retry=false){
 const s=session;
 if(s.task.how)progress.how.drill=Math.min(HOW_BOARDS,progress.how.drill+1);
 s.hist.push(s.task);s.view=null;
 if(retry){s.retries++;const [t,k]=s.plan[s.i];s.task=makeDrillTask(t,k,s);s.task.retry=true;persistDrill();return}
 s.i++;s.retries=0;
 if(s.i<s.plan.length)s.task=makeDrillTask(...s.plan[s.i],s);
 else{
  s.task=null;
  if(s.mode==='drill'){
   const L=progress.lessons[s.t];L.drilled=true;
   s.clean=cleanRound(s);s.wasMastered=L.mastered;
   if(s.clean){L.passed=true;checkMastered(s.t)}
   save();
  }
 }
 persistDrill();
}
function startLearn(t){
 const L=progress.lessons[t],steps=lessonSteps(t);
 L.step=Math.min(Math.max(0,L.step||0),steps.length-1);
 learn={t,steps,task:null};
 buildLearnTask();
}
function buildLearnTask(){
 const L=progress.lessons[learn.t],st=learn.steps[L.step];
 // step 0 is the walkthrough; the warm-up is steps 1 and on
 if(st.type==='intro'){learn.task=null;return}
 const t=learn.t,p=pool(t,'ex')[st.example];
 // examples keep one position across their steps
 const x=learn.cache?.[st.example]??position(t,p,'ex');
 learn.cache??={};learn.cache[st.example]=x;
 learn.task=newTask(st.kind,x,'learn',{example:st.example});
}
// Which Apply puzzle is open, and moving between them. An unfinished puzzle is saved in progress.sessions under
// 'apply:<skill id>:<board key>', so switching puzzles or leaving the page keeps your place in each one.
const applyIndex=t=>{const n=pool(t,'apply').length;return n?((progress.lessons[t].applyIdx??0)%n+n)%n:0};
const applySessionKey=(t,p)=>'apply:'+IDS[t]+':'+applyKey(p);
// From Elimination on, notes never tidy themselves: a new digit leaves its row, column and box for you to erase.
const selfTidy=t=>ORDER.indexOf(t)>=ORDER.indexOf(S.ELIM);
// step: +1 / -1, or 'unsolved' for the next puzzle you haven't solved yet
function applyGo(t,step){
 const ps=pool(t,'apply'),n=ps.length;if(!n)return;
 let k=applyIndex(t);
 if(step==='unsolved')k=[...Array(n).keys()].map(j=>(k+1+j)%n).find(j=>!applyIsSolved(t,ps[j]))??(k+1)%n;
 else k=(k+step+n)%n;
 progress.lessons[t].applyIdx=k;save();startApply(t);
}
function markApplied(t,p){
 const L=progress.lessons[t];
 L.applied=true;L.applyDone=[...new Set([...(L.applyDone||[]),applyKey(p)])].slice(-30);
 checkMastered(t);markPractice();save();
}
function startApply(t,fresh=false){
 const ps=pool(t,'apply');
 if(!ps.length){solve={t,empty:true};return}
 const idx=applyIndex(t),p=ps[idx];
 const b=readBoard(p.b);
 if(t===S.NOTES){
  const cellsInBox=units[18+p.x].filter(i=>!b[i]);
  const x={t,p,kind:'apply',b,m:emptyNotes(),cells:cellsInBox,id:p.b+'|apply'};
  solve={t,idx,p,multi:newTask('notesMulti',x,'apply')};
  return;
 }
 const key=applySessionKey(t,p);
 if(fresh&&progress.sessions[key]){delete progress.sessions[key];save()}
 const m=t===S.SCAN?emptyNotes():decodeNotes(b,p.d);
 const sol=solutions(b,1)[0];
 solve={t,idx,p,key,b,m,given:[...b],sol,sel:-1,mode:'place',msg:null,hint:0,hints:0,shown:null,mistakes:0,done:false,placed:-1,order:[],nudged:new Set(),provenCuts:new Set()};
 // carry on where you left this puzzle; anything that doesn't fit the puzzle is dropped
 const o=progress.sessions[key];
 if(o)try{
  const nb=readBoard(String(o.b));
  if(nb.length!==81||nb.some((n,i)=>!(n>=0&&n<=9)||b[i]&&n!==b[i]||n&&n!==sol[i]))throw 0;
  const nm=t===S.SCAN?emptyNotes():decodeNotes(nb,(Array.isArray(o.m)?o.m:[]).filter(e=>Array.isArray(e)&&Number.isInteger(e[0])&&e[0]>=0&&e[0]<81&&Number.isInteger(e[1])&&e[1]>=0&&e[1]<512));
  if(t!==S.SCAN&&nm.some((x,i)=>!nb[i]&&!(x&bit(sol[i]))))throw 0;
  for(const i of cells)if(nb[i])nm[i]=0;
  Object.assign(solve,{b:nb,m:nm,mistakes:Math.max(0,o.mistakes|0),hints:Math.max(0,o.hints|0),order:(Array.isArray(o.order)?o.order:[]).filter(i=>Number.isInteger(i)&&nb[i]&&!b[i]),
   // erases a move already proved (never the square's answer)
   provenCuts:new Set((Array.isArray(o.cuts)?o.cuts:[]).filter(c=>{const m=/^(\d+):([1-9])$/.exec(c);return m&&+m[1]<81&&!nb[+m[1]]&&sol[+m[1]]!==+m[2]}))});
 }catch{delete progress.sessions[key];save()}
}
function persistApply(){
 const s=solve;if(!s?.key)return;
 if(s.done)delete progress.sessions[s.key];
 else progress.sessions[s.key]={b:s.b.join(''),m:s.t===S.SCAN?[]:encodeNotes(s.b,s.m),order:s.order.slice(-81),mistakes:s.mistakes,hints:s.hints,cuts:[...s.provenCuts]};
 save();
}

/* ============================================================
   Apply: a real puzzle where the technique is needed, with the skills before it
   ============================================================ */
// The coach looks for moves with the skills taught up to this one (skill map order): every move the puzzle needs.
const solveTools=t=>t===S.SCAN?[S.SCAN,S.NAKED_SINGLE]:t===S.ELIM||t===S.NAKED_SINGLE||t===S.HIDDEN_SINGLE?[S.NAKED_SINGLE,S.HIDDEN_SINGLE]:t===S.TOGETHER?logicOrder:applyTools(t);
function solveNotesClean(){return solve.t===S.SCAN?candidates(solve.b):solve.m.map((x,i)=>solve.b[i]?0:x&candidates(solve.b)[i])}
// Out-of-date notes: a note for a digit already placed in the square's row, column or box. As 'square:digit'.
function staleNotes(){
 const s=solve;
 if(!s||s.t===S.SCAN||!selfTidy(s.t))return [];
 const c=candidates(s.b);
 return cells.flatMap(j=>s.b[j]?[]:values(s.m[j]&~c[j]).map(n=>j+':'+n));
}
// The placed digits that left those notes behind, newest first.
function staleSources(ids){
 const s=solve,src=new Set();
 for(const id of ids){const [j,n]=id.split(':').map(Number);for(const i of peers[j])if(s.b[i]===n)src.add(i)}
 return [...src].sort((a,b)=>s.order.lastIndexOf(b)-s.order.lastIndexOf(a)||a-b);
}
// "Some notes are out of date": names the newest digit that left notes behind and outlines every old note.
function staleNudge(ids){
 const s=solve,p=staleSources(ids)[0],n=s.b[p];
 const kind=j=>sharedKind(j,p);
 const mine=ids.map(id=>id.split(':').map(Number)).filter(([j,d])=>d===n&&peers[p].includes(j));
 const where=['row','column','box'].filter(k=>mine.some(([j])=>kind(j)===k));
 const more=ids.length>mine.length;
 return {tone:'',text:'Some notes are out of date. The gold '+n+' is placed, so the outlined '+n+(mine.length===1?'':'s')+' in its '+list(where)+' can go.'+(more?' Other old notes are outlined too.':''),marks:{key:[p],stale:ids,keyLabel:'Placed digit'}};
}
function solveNextMove(){
 const m=solveNotesClean();
 for(const k of solveTools(solve.t)){const mv=movesFor(solve.b,m,k)[0];if(mv)return mv}
 return null;
}
function justified(i,d){
 const m=solveNotesClean();
 const ks=solve.t===S.SCAN?[S.SCAN,S.NAKED_SINGLE]:[S.NAKED_SINGLE,S.HIDDEN_SINGLE];
 return ks.some(k=>movesFor(solve.b,m,k).some(mv=>mv.put&&mv.put[0]===i&&mv.put[1]===d));
}
// Write a digit in. Before Elimination the notes it rules out go by themselves; from Elimination on they stay for you to erase.
function solvePut(i,d){
 const s=solve;
 s.b[i]=d;s.m[i]=0;s.order.push(i);
 // a new digit starts a new step: what the last pattern proved has to be found again
 s.provenCuts.clear();
 if(!selfTidy(s.t))for(const j of peers[i])s.m[j]&=~bit(d);
 s.placed=i;
}
function solveFinish(){
 const s=solve;
 // solved: the selection and the coach's tints go, so the finished board reads clean
 if(!s.b.includes(0)){s.done=true;s.sel=-1;s.msg=null;s.shown=null;s.hint=0;markApplied(s.t,s.p)}
 persistApply();
}
function solvePlace(i,d){
 const s=solve;
 if(s.done||s.given[i]||s.b[i])return;
 s.placed=-1;
 const bl=blockersOf(s.b,i,d);
 // wrong for all to see: its row, column or box already has one, or the square's notes ruled it out
 if(bl.length||s.t!==S.SCAN&&!(solveNotesClean()[i]&bit(d))){
  s.mistakes++;
  // a digit that only looked possible because its note was never erased
  if(bl.length&&selfTidy(s.t)&&s.m[i]&bit(d)){
   const gold=units[bl[0]].find(j=>j!==i&&s.b[j]===d);
   s.msg={tone:'try',text:d+' can’t go there: there’s already '+aN(d)+' in its '+unitKind(bl[0])+' (gold), so that note was out of date. Out-of-date notes are outlined. Erase them as you go.',marks:{bad:[i],key:[gold],stale:staleNotes(),keyLabel:'Already placed'}};
  }
  else s.msg={tone:'try',text:bl.length?d+' can’t go there: there’s already '+aN(d)+' in its '+unitKind(bl[0])+'.':d+' isn’t one of this square’s notes, so it can’t go there.',marks:{bad:[i]}};
  persistApply();
  return;
 }
 // anything not proven yet gets the same words, right digit or wrong, so a guess never learns the answer
 if(!justified(i,d)){s.msg={tone:'try',text:'You can’t prove that one yet.',marks:{}};return}
 solvePut(i,d);
 s.hint=0;s.shown=null;s.msg=null;
 solveFinish();
}
function solveErase(i,d){
 const s=solve;
 if(s.done||s.b[i]||!(s.m[i]&bit(d)))return;
 // a note goes only when something proves it: the same words for every other note, the answer's included
 if(!eraseProven(i,d)){s.msg={tone:'try',text:'You can’t rule that one out yet.',marks:{}};return}
 s.m[i]&=~bit(d);s.msg=null;s.hint=0;s.shown=null;
 persistApply();
}
// A note is proven out when a placed digit sees it (out of date), or a technique on the board right now erases it.
// A move's other erases stay proven after its first one, even when erasing that note breaks the pattern on the board,
// until the next digit goes in.
function eraseProven(i,d){
 const s=solve;
 if(!(candidates(s.b)[i]&bit(d))||s.provenCuts.has(i+':'+d))return true;
 const m=solveNotesClean();
 for(const k of logicOrder)for(const mv of movesFor(s.b,m,k))if(mv.cut.some(([j,e])=>j===i&&e===d)){proveCuts(mv);return true}
 return false;
}
function proveCuts(mv){for(const [j,e] of mv?.cut||[])solve.provenCuts.add(j+':'+e)}
const solveName=mv=>mv.t===S.COLORING?'Simple Coloring chain':techLabel(mv);
// The first hint names the skill needed right now. It may be an earlier one than this lesson's. Apply puzzles only need
// skills taught by then, so "later on" is only a safety net.
function solveLook(mv){
 const s=solve,name=aN(solveName(mv));
 if([S.SCAN,S.NAKED_SINGLE,S.HIDDEN_SINGLE].includes(mv.t))return 'Look for '+name+'.';
 if(mv.t===s.t||s.t===S.TOGETHER)return 'Singles have run out. Look for '+name+'.';
 return 'Singles have run out. Look for '+name+(ORDER.indexOf(mv.t)<ORDER.indexOf(s.t)?', from an earlier lesson.':'. It has its own lesson later on.');
}
// The out-of-date notes a move's hint would talk about: the coach reads the board with them gone, so until they're
// erased the hint wouldn't match what's on screen. A naked single needs its own square clean; a single by area needs
// that digit clean in the area; a pattern needs its own squares clean, and its digits clean in the areas it uses.
function staleFor(mv,f){
 const st=staleNotes();
 if(!st.length)return [];
 const own=new Set(mv.t===S.NAKED_SINGLE?[mv.put[0]]:[S.SCAN,S.HIDDEN_SINGLE].includes(mv.t)?[]:mv.key);
 const ds=new Set([mv.put?.[1],...mv.cut.map(c=>c[1]),...(f.group||[])].filter(Boolean));
 const area=new Set(mv.t===S.NAKED_SINGLE?[]:f.focus.flatMap(u=>units[u]||[]));
 return st.filter(id=>{const [j,d]=id.split(':').map(Number);return own.has(j)||area.has(j)&&ds.has(d)});
}
// "Some notes are out of date, and the next step needs them gone": outlines just those notes and the digits behind them.
function staleBlock(ids){
 const s=solve,src=staleSources(ids),ds=[...new Set(src.map(i=>s.b[i]))].sort((a,b)=>a-b),one=ds.length===1;
 staleSources(staleNotes()).forEach(i=>s.nudged.add(i));
 const many=d=>src.filter(i=>s.b[i]===d).length>1;
 const gold=one?'The gold '+ds[0]+(many(ds[0])?'s are':' is'):'The gold '+list(ds.map(d=>d+(many(d)?'s':'')))+' are';
 const what='the outlined '+list(ds)+(ids.length>1?' notes':' note');
 return {tone:'',text:'Some notes are out of date, and the next step needs them gone. '+gold+' placed, so '+what+' can go.',marks:{key:src,stale:ids,keyLabel:'Placed digit'}};
}
function solveHint(){
 const s=solve;
 if(s.done)return;
 const mv=s.shown??solveNextMove();
 if(!mv){s.msg={tone:'try',text:'Something on the board doesn’t add up. Check your last few digits.',marks:{}};return}
 const f=facts(mv,s.b,solveNotesClean(),{unit:mv.t===S.SCAN?units.findIndex((u,k)=>u.includes(mv.put[0])&&mv.key.length):-1});
 if(mv.t===S.SCAN){const u=unitsOfCell(mv.put[0]).find(u=>units[u].filter(j=>!s.b[j]&&candidates(s.b)[j]&bit(mv.put[1])).length===1);f.focus=[u];f.why=facts(mv,s.b,null,{unit:u}).why}
 // the hint never describes notes the player can't see gone: out-of-date notes it depends on are pointed out first
 const block=staleFor(mv,f);
 if(block.length){s.msg=staleBlock(block);return}
 // other out-of-date notes come first too, once for each new digit that left some behind, and never in the middle of a hint
 if(s.hint===0){
  const stale=staleNotes(),src=staleSources(stale);
  if(src.some(i=>!s.nudged.has(i))){src.forEach(i=>s.nudged.add(i));s.msg=staleNudge(stale);return}
 }
 // one hint per move, however far down the ladder it goes (out-of-date nudges are free), as in Play
 // (saved straight away, so a reload in the middle of a hint still counts it)
 if(s.hint===0){s.hints++;persistApply()}
 s.shown=mv;proveCuts(mv);
 s.hint=Math.min(4,s.hint+1);
 if(s.hint===4){
  // making the move also erases the notes a new digit makes out of date in its row, column and box
  let tidied=[];
  if(mv.put){
   const [i,n]=mv.put;
   if(selfTidy(s.t))tidied=peers[i].filter(j=>!s.b[j]&&s.m[j]&bit(n));
   solvePut(i,n);
   tidied.forEach(j=>s.m[j]&=~bit(n));
  }
  for(const [i,n] of mv.cut)s.m[i]&=~bit(n);
  const kind=j=>sharedKind(j,mv.put[0]);
  const where=['row','column','box'].filter(k=>tidied.some(j=>kind(j)===k));
  s.msg={tone:'',text:'Done: '+f.why+(tidied.length?' The '+mv.put[1]+' notes in its '+list(where)+' are erased too.':''),marks:{answer:mv.put?[mv.put[0]]:[]}};
  s.hint=0;s.shown=null;
  solveFinish();
  return;
 }
 s.msg={tone:'',text:s.hint===1?solveLook(mv):s.hint===2?'Look in '+list(f.focus.map(unitName))+' (outlined).':f.why,marks:s.hint===1?{}:s.hint===2?{outline:f.focus}:{key:mv.key,red:mv.cut.map(c=>c.join(':')),outline:f.focus}};
}
