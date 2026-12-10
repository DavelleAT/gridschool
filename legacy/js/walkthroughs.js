// Animated lesson walkthroughs: frames per technique (tutFrames), timing and captions.
'use strict';
let tut=null,tutTimer=null;
const sentences=s=>s.match(/[^.!?]+[.!?]+/g)?.map(x=>x.trim())??[s];
// A walkthrough is a list of frames {id, cap, fx(v), spot?, rot?, short?, conn?, dim?}. Each fx adds to the
// board view of the frames before it. Every frame fades the squares outside its focus (dim:false turns
// that off). {gold}-style tokens in a caption become color chips.
// Each ID is unique within its lesson and stays with its step when the caption or order changes.
// Why frames ("Either… or…", "If this square were…") and look-alikes are asides: each starts from the board
// as it was before them, and the next ordinary step puts that board back.
const snapView=v=>{const o={};for(const k in v){if(k[0]==='_')continue;const x=v[k];o[k]=x instanceof Set?new Set(x):x instanceof Map?new Map(x):Array.isArray(x)?x.map(y=>Array.isArray(y)?[...y]:y):x}return o};
const putView=(v,s)=>{for(const k in v)if(k!=='_pre'&&!(k in s))delete v[k];Object.assign(v,snapView(s))};
// Every lesson ends the same way: the extra examples ("You've seen this with…", "turned on its side"), then the Tip,
// then In short. The extras used to follow In short, so they move up; Tip and In short show the board as the lesson
// left it (_pre), not as the last extra did.
function shortLast(F){
 const at=F.findIndex(f=>f.short);if(at<0)return F;
 const short=F[at],G=[...F.slice(0,at),...F.slice(at+1)],side=f=>f.conn||f.rot||f.aside;
 // the extras at the end (asides between them included); the board is saved as the first of them starts
 let s=G.length;while(s>0&&side(G[s-1]))s--;
 const e=G.findIndex((f,k)=>k>=s&&(f.conn||f.rot));if(e<0)return [...G,short];
 const fx0=G[e].fx;G[e]={...G[e],fx:v=>{v._pre=snapView(v);fx0(v)}};
 for(let k=e;k<G.length;k++)if(G[k].conn||G[k].rot)G[k]={...G[k],extra:true};
 return [...G,{...short,fx:v=>{if(v._pre)putView(v,v._pre);short.fx(v)}}];
}
function linkAsides(F){
 return F.map(fr=>{const fx=fr.fx;return {...fr,fx:fr.aside?v=>{const s=v._save||snapView(v);putView(v,s);v._save=s;v.ghostLabel='Could be';v.pencil=true;fx(v)}:v=>{if(v._save)putView(v,v._save);fx(v)}}});
}
// Ways to give each square in K a different digit from D, using only the notes on the board.
function fillings(K,D,m){
 const out=[],go=(j,used,acc)=>{if(out.length>40)return;if(j===K.length){out.push(acc);return}for(const d of D)if(!used.has(d)&&m[K[j]]&bit(d))go(j+1,new Set([...used,d]),[...acc,[K[j],d]])};
 go(0,new Set(),[]);return out;
}
// Two fillings that differ as much as possible: the "either this… or this…" pair.
function twoWays(ws){
 if(ws.length<2)return ws;
 const diff=(a,b)=>a.filter((g,k)=>g[1]!==b[k][1]).length;
 return [ws[0],ws.slice(1).sort((a,b)=>diff(b,ws[0])-diff(a,ws[0]))[0]];
}
// One base-line square per base line, each in a different crossing line: the ways a fish can fall.
function fishWays(key,base,cross,bases){
 const out=[],go=(j,used,acc)=>{if(out.length>40)return;if(j===bases.length){out.push(acc);return}for(const i of key)if(base(i)===bases[j]&&!used.has(cross(i)))go(j+1,new Set([...used,cross(i)]),[...acc,i])};
 go(0,new Set(),[]);return out;
}
const sameLine=([p,q])=>row(p)===row(q)||col(p)===col(q)?1:0;
function tutFrames(t,x){return addSections(t,linkAsides(shortLast(tutFrames0(t,x))))}
/* Sections, for the labeled step groups under a walkthrough. The lesson's tip becomes its own step, just
   before "In short" (or last when there is none). Then each step gets a section by one rule for every lesson:
   What it is from the start; Why it works from the first either/or aside or the "notes are back" step;
   Careful for the look-alike; More for the extra examples ("You've seen this with…", "turned on its side"); Tip;
   In short, always the last step.
   A lesson without one of these just doesn't show it. */
const TUT_SECS={what:['What it is','What'],why:['Why it works','Why'],careful:['Careful','Careful'],more:['More examples','More'],tip:['Tip','Tip'],short:['In short','In short']};
function addSections(t,F){
 let at=F.findIndex(f=>f.short);if(at<0)at=F.length;
 const G=T[t].tip?[...F.slice(0,at),{id:'tip',tip:true,cap:T[t].tip,fx:v=>{if(v._save)putView(v,v._save);if(v._pre)putView(v,v._pre)}},...F.slice(at)]:F;
 let sec='what';
 return G.map((f,k)=>{
  if(f.tip)sec='tip';
  else if(f.short)sec='short';
  else if(f.alike)sec='careful';
  else if(f.extra)sec='more';
  else if(sec==='what'&&k>0&&(f.why||f.back))sec='why';
  return {...f,sec};
 });
}
function tutSections(F){
 const out=[];
 F.forEach((f,k)=>{const g=out[out.length-1];if(g&&g.sec===f.sec)g.ks.push(k);else out.push({sec:f.sec,ks:[k]})});
 return out;
}
function tutFrames0(t,x){
 const mv=x.move,f=x.facts,F=[];
 // "It's this… or this…" with the possibilities pencilled in, and "If this square were…" showing what breaks
 const whyFrame=(id,cap,fx)=>F.push({id,aside:true,why:true,cap,fx});
 const ifFrame=(cap,e,n,fx)=>F.push({id:'contradiction',aside:true,why:true,breaks:true,cap,fx:v=>{v.ghosts=[[e,n]];v.whatIf=new Set([e]);v.outlineLabel='Where it breaks';v.redLabel='Ruled out by it';v.outline=[];v.hiNotes=null;fx(v)}});
 // after the erase: a real shape elsewhere on this board that erases nothing, with the area it would erase from
 // in focus (outlined or shaded) and its digits circled, so you can see there's nothing there to erase
 // Coloring's look-alike is colored blue and orange like the real chain, and the squares that see both colors
 // get the gray hatch, so they read apart from the blue
 const lookAlike=()=>{const k=alikeShape(x);if(!k)return;const a=alikeParts(x,k);
  const ch=t===S.COLORING?colourChains(x.b,x.m,a.only).find(c=>c.cells.length===k.length&&c.cells.every(i=>k.includes(i))):null;
  F.push({id:'look-alike',aside:true,alike:true,cap:a.cap,fx:v=>{v.gone?.forEach(id=>{const [i,d]=id.split(':').map(Number);v.m[i]&=~bit(d)});v.gone=new Set();v.key=new Set();v.roles=null;v.chains=[];v.ghosts=null;v.red=new Set();v.near=new Set(k);v.outline=a.units;v.shade=new Set(a.shade);v.only=a.only;v.hiNotes=new Set(a.circle);v.outlineLabel='Where it would erase';
   if(ch){colourRoles(v,ch,a.only);v.shadeHatch=true;v.shadeLabel='Sees both colors'}}})};
 // single-digit patterns start on a board that shows just that digit's notes, then bring the rest back
 const digitOnly=n=>F.push({id:'one-digit',cap:'Pick one digit: '+n+'. For now, only its notes are showing.',fx:v=>{v.only=n}});
 const notesBack=()=>F.push({id:'notes-back',back:true,cap:'All the notes are back. The pattern hasn’t moved.',fx:v=>{v.only=0}});
 // closing frames: the rule in one sentence (with the erased notes back in red), then how it relates to an earlier skill
 const inShort=cap=>F.push({id:'in-short',short:true,cap:'In short: '+cap,fx:v=>{v.gone?.forEach(id=>v.red.add(id));v.gone?.clear();v.pop=-1}});
 const connects=(id,cap,fx=()=>{})=>F.push({id,conn:true,cap,fx});
 if(t===S.SCAN){
  const ev=x.evidence,n=x.digit,b0=ev.blockers[0];
  // the rule of sudoku first, shown on one of the digit's own squares: its row, column and box
  F.push({id:'area-rule',cap:'Every area (a row, column or box) holds 1 to 9, once each. So '+aN(n)+' rules out the rest of its row, column and box.',fx:v=>{v.key.add(b0);v.outline=unitsOfCell(b0);unitsOfCell(b0).forEach(u=>units[u].forEach(j=>j!==b0&&!x.b[j]&&v.shade.add(j)))}});
  F.push({id:'find-digit',cap:'Mission: find where the '+n+' goes in '+unitName(x.unit)+'.',fx:v=>{v.key=new Set();v.shade=new Set();v.outline=[x.unit]}});
  // each blocker rules squares out through its row, its column or its box: name the ones it uses here
  ev.blockers.forEach((bk,k)=>{const ls=ev.links.filter(l=>l[0]===bk),one=ls.length===1,via=[...new Set(ls.map(([a,c])=>sharedKind(a,c)))].sort((p,q)=>['row','column','box'].indexOf(p)-['row','column','box'].indexOf(q));F.push({id:'blocker-'+k,cap:k===0?'See this '+n+'? It blocks '+(one?'a square':'squares')+' in its '+list(via)+'.':k===ev.blockers.length-1?'One more '+n+', '+(one?'one more square':'more squares')+' crossed off…':'Here’s another '+n+'. '+(one?'Another square':'More squares')+' ruled out!',fx:v=>{v.key.add(bk);ls.forEach(([a,c])=>{v.ruled.add(c);v.links.push([a,c])})}})});
  F.push({id:'only-square',spot:true,cap:'Only one square is left standing.',fx:v=>{v.answer.add(mv.put[0])}});
  F.push({id:'place',cap:'The '+n+' goes right here!',fx:v=>{v.ghost=mv.put;v.pop=mv.put[0]}});
  if(F.length<8)F.push(rotFrame());
  inShort('when every square but one in an area is ruled out for a digit, the digit goes in that one.');
  return F;
 }
 if(t===S.NOTES){
  const i=x.cell,us=unitsOfCell(i);
  F.push({id:'all-digits',cap:'What could this square be? Start with all nine digits.',fx:v=>{v.key.add(i);v.m[i]=511}});
  ['row','column','box'].forEach((w,k)=>F.push({id:'check-'+w,cap:'Check its '+w+': every digit already there is out.',fx:v=>{units[us[k]].forEach(j=>j!==i&&v.shade.add(j));const gone=digits.filter(d=>units[us[k]].some(j=>x.b[j]===d));v.m[i]&=~maskOf(gone)}}));
  F.push({id:'remaining-notes',cap:'What’s left are the notes: '+list(x.notes)+'.',fx:v=>{v.pop=i}});
  F.push({id:'placed-digits-only',cap:'When you write notes, only placed digits rule a digit out. A note in another square doesn’t.',fx:v=>{}});
  inShort('a square’s notes are the digits its row, column and box don’t have yet.');
  return F;
 }
 if(t===S.CORNER){
  // Corner marks: scan a box for one digit, mark the two or three spots left, then a digit lands and leaves one
  const n=x.digit,u=x.unit,U=unitName(u),ev=x.evidence,S=x.open,k=S.length,[[i]]=x.land,r=mv.put[0],cut=x.cutAt,one=cut.length===1;
  F.push({id:'find-digit',cap:'Where can the '+n+' go in '+U+'?',fx:v=>{v.outline=[u]}});
  F.push({id:'blockers',cap:(ev.blockers.length===1?'The '+n+' nearby (purple) rules out':'The '+n+'s nearby (purple) rule out')+' most of the box.',fx:v=>{ev.blockers.forEach(j=>v.key.add(j));ev.blocked.forEach(j=>v.ruled.add(j));v.links=[...ev.links]}});
  F.push({id:'remaining-squares',spot:true,cap:cap(numWord(k))+' squares are left. The '+n+' could be in '+(k===2?'either one':'any of them')+'.',fx:v=>{S.forEach(j=>v.miss.add(j))}});
  F.push({id:'write-marks',cap:'You can’t place it yet. So write a small '+n+' in a corner of '+(k===2?'both':'all three')+'. These are corner marks.',fx:v=>{S.forEach(j=>{v.corner[j]|=bit(n);v.markNew.add(j+':'+n)})}});
  F.push({id:'digit-lands',why:true,cap:'Later, '+aN(n)+' lands in '+unitName(f.line)+'.',fx:v=>{v.markNew=new Set();v.key=new Set([i]);v.ruled=new Set();v.links=[];v.b[i]=n;v.pop=i;v.outline=[u,f.line]}});
  F.push({id:'erase-marks',cap:'It sees '+(one?'one of the corner marks, so that square':'two of the corner marks, so those squares')+' can’t be '+n+' now.',fx:v=>{cut.forEach(j=>{v.markCut.add(j+':'+n);v.miss.delete(j)});v.links=cut.map(j=>[i,j]);v.pop=-1}});
  F.push({id:'place',cap:'One corner mark is left. The '+n+' goes here!',fx:v=>{v.ghost=[r,n];v.pop=r;v.miss=new Set();v.outline=[u]}});
  // the look-alike: a box where the digit still has four or more spots
  const b2=x.b.slice();b2[i]=n;
  const cand=candidates(b2),wide=boxes.map((B,w)=>({w:18+w,sp:B.filter(j=>!b2[j]&&cand[j]&bit(n))})).filter(o=>o.w!==u&&!units[o.w].some(j=>b2[j]===n)&&o.sp.length>=4).sort((a,c)=>a.sp.length-c.sp.length)[0];
  if(wide)F.push({id:'look-alike',aside:true,alike:true,cap:'Careful: in '+unitName(wide.w)+' the '+n+' still has '+numWord(wide.sp.length)+' places. Too many to mark: wait until it’s down to two or three.',fx:v=>{v.ghost=null;v.key=new Set();v.markCut=new Set();v.links=[];v.pop=-1;v.outline=[wide.w];v.near=new Set(wide.sp)}});
  inShort('when a digit has just two or three places left in a box, write it small in their corners.');
  // the preview: two marks in one line of the box (Pointing builds on it)
  if(k===2&&(row(S[0])===row(S[1])||col(S[0])===col(S[1]))){
   const L=row(S[0])===row(S[1])?rowOf(S[0]):colOf(S[0]),LN=unitName(L),rest=units[L].filter(j=>box(j)!==u-18&&!x.b[j]);
   connects('corner-marks-in-line','Back to before the '+n+' landed. Both corner marks sit in '+LN+'. So the '+n+' of '+LN+' is in this box.',v=>{v.ghost=null;v.b[i]=0;v.markCut=new Set();v.links=[];v.pop=-1;v.miss=new Set();v.corner=emptyNotes();S.forEach(j=>{v.corner[j]|=bit(n);v.key.add(j)});v.key.delete(i);v.outline=[u,L]});
   connects('pointing-preview','That means the rest of '+LN+' can’t be '+n+'. Pointing builds on this.',v=>{v.shade=new Set(rest)});
  }
  return F;
 }
 if(t===S.CENTER){
  // Center marks: check a square's row, column and box, mark the two or three digits left, then digits land and leave one
  const i=x.cell,ns=x.notes,L=x.land,ans=mv.put[1],us=unitsOfCell(i),others=ns.filter(d=>d!==ans);
  F.push({id:'target-square',cap:'What can this square be?',fx:v=>{v.miss.add(i)}});
  F.push({id:'check-areas',cap:'Check its row, column and box. Every digit already there is out.',fx:v=>{us.forEach(u=>units[u].forEach(j=>j!==i&&v.shade.add(j)))}});
  F.push({id:'remaining-digits',spot:true,cap:'Only '+list(ns)+' are left. Those are all it can be.',fx:v=>{v.outline=us}});
  F.push({id:'write-marks',cap:'Write them small in the middle of the square. These are center marks.',fx:v=>{v.outline=[];v.center[i]=maskOf(ns);ns.forEach(d=>v.markNew.add(i+':'+d))}});
  F.push({id:'digits-land',why:true,cap:L.length===1?'Later, '+aN(L[0][1])+' lands in its '+sharedKind(L[0][0],i)+'.':'Later, '+aN(L[0][1])+' and '+aN(L[1][1])+' land nearby.',fx:v=>{v.markNew=new Set();v.shade=new Set();L.forEach(([j,d])=>{v.b[j]=d;v.key.add(j)});v.pop=L[0][0]}});
  F.push({id:'erase-marks',cap:'That rules out the '+list(L.map(l=>l[1]))+' here.',fx:v=>{L.forEach(([,d])=>v.markCut.add(i+':'+d));v.links=L.map(([j])=>[j,i]);v.pop=-1}});
  F.push({id:'place',cap:'Only the '+ans+' is left, so it goes in!',fx:v=>{v.ghost=[i,ans];v.pop=i;v.miss=new Set()}});
  F.push({id:'look-alike',aside:true,alike:true,cap:'Back to before the '+list(L.map(l=>l[1]))+' landed. Careful: list every digit that’s left. Leave out the '+ans+', and this square looks like it can only be '+list(others,'or')+'.',fx:v=>{v.ghost=null;L.forEach(([j])=>v.b[j]=0);v.key=new Set();v.links=[];v.markCut=new Set();v.pop=-1;v.center[i]=maskOf(others);v.markMissing=new Set([i+':'+ans]);v.miss=new Set([i])}});
  inShort('when a square can only be two or three digits, write them all small in its middle.');
  // the preview: two squares in one area with the same two marks (Naked pairs builds on it)
  const c=candidates(x.b),p2=ns.length===2?peers[i].find(j=>!x.b[j]&&c[j]===c[i]):undefined;
  if(p2!=null){
   const U2=commonUnits([i,p2]).sort((a,b)=>a-b)[0];
   connects('matching-center-marks','Back to before the '+list(L.map(l=>l[1]))+' landed. Another square in '+unitName(U2)+' has the same two marks, '+list(ns)+'.',v=>{v.ghost=null;L.forEach(([j])=>v.b[j]=0);v.links=[];v.markCut=new Set();v.pop=-1;v.miss=new Set();v.center[i]=v.center[p2]=maskOf(ns);v.key=new Set([i,p2]);v.outline=[U2]});
   connects('naked-pair-preview','Between them, those two squares take the '+ns[0]+' and the '+ns[1]+'. Naked pairs builds on this.',v=>{});
  }
  return F;
 }
 if(t===S.NAKED_SINGLE){
  // the square with one note, why that digit is the only one that fits, place it; careful: two notes isn't a single
  const [i,n]=mv.put,B=f.focus[0],m=x.m||candidates(x.b);
  F.push({id:'look-in-area',spot:true,cap:'Look at the notes in '+unitName(B)+' (outlined).',fx:v=>{v.outline=[B]}});
  F.push({id:'one-note',spot:true,cap:'This square has just one note left: '+n+'.',fx:v=>{v.key.add(i);v.hiNotes=new Set([i+':'+n])}});
  F.push({id:'blockers',why:true,cap:'Its row, column and box already use every other digit.',fx:v=>{v.outline=unitsOfCell(i)}});
  F.push({id:'only-digit',cap:'With only one note left, '+n+' is the only thing that fits.',fx:v=>{}});
  F.push({id:'place',cap:'So the '+n+' goes here!',fx:v=>{v.hiNotes=null;v.ghost=mv.put;v.pop=i}});
  // the look-alike: a square nearby with two notes
  const two=[...peers[i],...cells].find(j=>j!==i&&!x.b[j]&&size(m[j])===2);
  if(two!=null){const ns=values(m[two]);F.push({id:'look-alike',aside:true,alike:true,cap:'Careful: this square has two notes, '+list(ns)+'. That isn’t a single yet. Wait until one of them is ruled out.',fx:v=>{v.ghost=null;v.pop=-1;v.key=new Set();v.outline=[];v.near=new Set([two]);v.hiNotes=new Set(ns.map(d=>two+':'+d))}})}
  inShort('when a {gold}square has just one note left, that digit goes in.');
  return F;
 }
 if(t===S.HIDDEN_SINGLE){
  // like Scanning, but on a board with notes: the placed digits that rule squares out, then the one square left
  const n=f.digit,u=f.unit,U=unitName(u),i0=mv.put[0],ev=scanEvidence(x.b,u,n);
  const rest=units[u].filter(i=>!x.b[i]&&i!==i0&&!ev.blocked.includes(i));
  F.push({id:'one-digit',cap:'Pick one digit: '+n+'. For now, only its notes are showing.',fx:v=>{v.only=n}});
  F.push({id:'find-digit',spot:true,cap:'Where can the '+n+' go in '+U+' (outlined)?',fx:v=>{v.outline=[u]}});
  ev.blockers.forEach((bk,k)=>{const ls=ev.links.filter(l=>l[0]===bk),one=ls.length===1;F.push({id:'blocker-'+k,cap:k===0?'See this '+n+'? It rules out '+(one?'a square':'squares')+' in '+U+'.':k===ev.blockers.length-1?'One more '+n+', one more '+(one?'square':'set of squares')+' ruled out.':'Here’s another '+n+'. '+(one?'Another square':'More squares')+' ruled out.',fx:v=>{v.key.add(bk);ls.forEach(([a,c])=>{v.ruled.add(c);v.links.push([a,c])})}})});
  if(rest.length)F.push({id:'earlier-erasures',cap:(rest.length===1?'This square has':'These squares have')+' no '+n+' note left. '+(rest.length===1?'It was':'They were')+' erased earlier.',fx:v=>{rest.forEach(i=>v.ruled.add(i))}});
  F.push({id:'only-square',spot:true,cap:'Only one square in '+U+' still has '+aN(n)+' note.',fx:v=>{v.answer.add(i0);v.hiNotes=new Set([i0+':'+n])}});
  F.push({id:'notes-back',back:true,cap:'All the notes are back. This square has other notes too.',fx:v=>{v.only=0}});
  F.push({id:'no-other-square',cap:'That doesn’t matter. Nowhere else in '+U+' can take the '+n+'.',fx:v=>{}});
  F.push({id:'place',cap:'So the '+n+' goes here!',fx:v=>{v.hiNotes=null;v.ghost=mv.put;v.pop=i0}});
  // a second, quick example in a box (the tip says boxes are the easiest place): with the digit in and its notes
  // tidied, a box where some digit has one square left
  const b2=x.b.slice(),m2=x.m.slice();b2[i0]=n;m2[i0]=0;peers[i0].forEach(j=>m2[j]&=~bit(n));
  let bx=null;
  for(let w=18;w<27&&!bx;w++)for(const d of digits){if(units[w].some(j=>b2[j]===d))continue;const sp=units[w].filter(j=>!b2[j]&&m2[j]&bit(d));if(sp.length===1){bx={w,d,j:sp[0]};break}}
  if(bx){
   connects('hidden-single-in-box','Boxes work the same way. With the '+n+' in, only one square in '+unitName(bx.w)+' still has '+aN(bx.d)+' note.',v=>{v.ghost=null;v.pop=-1;v.b[i0]=n;v.m=m2.slice();v.key=new Set();v.ruled=new Set();v.links=[];v.answer=new Set([bx.j]);v.outline=[bx.w];v.only=bx.d;v.hiNotes=new Set([bx.j+':'+bx.d])});
   connects('place-in-box','So the '+bx.d+' goes there.',v=>{v.hiNotes=null;v.ghost=[bx.j,bx.d];v.pop=bx.j});
  }
  inShort('when a digit fits in just one square of an area, it goes there, whatever other notes that square has.');
  return F;
 }
 if(t===S.ELIM){
  const n=x.digit;
  F.push({id:'digit-lands',cap:cap(aN(n))+' was just placed here.',fx:v=>{v.key.add(x.cell);v.pop=x.cell}});
  F.push({id:'affected-areas',cap:'Its row, column and box can’t have another '+n+'…',fx:v=>{v.outline=unitsOfCell(x.cell)}});
  F.push({id:'stale-notes',cap:mv.cut.length===1?'…so this '+n+' note is out of date.':'…so these '+n+' notes are out of date.',fx:v=>{mv.cut.forEach(c=>v.red.add(c.join(':')))}});
  F.push({id:'erase',cap:'Poof! Notes tidied.',fx:v=>{mv.cut.forEach(c=>{v.red.delete(c.join(':'));v.gone.add(c.join(':'))})}});
  F.push({id:'other-digits-stay',cap:'Only the '+n+' notes go. Other digits stay put.',fx:v=>{}});
  inShort('when a digit lands, {red}erase its notes from the rest of its row, column and box.');
  return F;
 }
 const eraseZone=(cap,fx=()=>{})=>F.push({id:'erase-zone',cap,fx:v=>{fx(v);mv.cut.forEach(c=>v.red.add(c.join(':')))}});
 const poof=()=>F.push({id:'erase',cap:'Poof! '+mv.cut.length+' '+plural(mv.cut.length,'note')+' erased.',fx:v=>{mv.cut.forEach(c=>{v.red.delete(c.join(':'));v.gone.add(c.join(':'))})}});
 if(t===S.NAKED_SUBSET||t===S.HIDDEN_SUBSET){
  const D=f.group,k=mv.key.length,U=unitName(f.unit),K=numWord(k);
  // a real triple and a real quad, each on its own board (tools/build-watch.mjs): the group in purple, what it erases
  // in red. Asides, so the lesson's own board comes back after them.
  const bigger=()=>pool(t,'watch').forEach((p,j)=>{const b=readBoard(p.b),m=decodeNotes(b,p.d),g=movesFor(b,m,t)[0];if(!g)return;
   const gf=facts(g,b,m),GD=gf.group,GU=unitName(gf.unit),K2=numWord(g.key.length),word=j===0?'Another board: a triple. ':'And a quad. ';
   const say=t===S.NAKED_SUBSET?word+cap(K2)+' squares hold only '+list(GD)+(j===0&&g.key.every(i=>size(m[i])<g.key.length)?', and none holds all three.':' between them.')+' The red notes go.'
    :word+'In '+GU+', '+list(GD)+' fit only in these '+K2+' squares. Their other notes (red) go.';
   F.push({id:'group-example-'+g.key.length,aside:true,other:true,cap:say,fx:v=>{Object.assign(v,{b:[...b],m:[...m],ghosts:null,ghost:null,pop:-1,only:0,onlySet:null,near:new Set(),shade:new Set(),links:[],chains:[],gone:new Set(),
    key:new Set(g.key),red:new Set(g.cut.map(c=>c.join(':'))),outline:[...gf.focus],hiNotes:t===S.HIDDEN_SUBSET?new Set(g.key.flatMap(i=>GD.filter(d=>m[i]&bit(d)).map(d=>i+':'+d))):null});v.given=v.b;v.ghostLabel=null;v.pencil=false}})});
  F.push({id:'look-in-area',spot:true,cap:'Look in '+U+' (outlined).',fx:v=>{v.outline=[...f.focus]}});
  if(t===S.NAKED_SUBSET){
   F.push({id:'group',spot:true,cap:'These '+K+' squares only hold '+list(D)+' between them. That’s the group (purple).',fx:v=>{mv.key.forEach(i=>v.key.add(i))}});
   const ws=twoWays(fillings(mv.key,D,x.m)),[e,d]=mv.cut[0],gu=commonUnits([...mv.key,e])[0];
   if(ws.length===2){whyFrame('first-filling',k===2?'Either the '+ws[0][0][1]+' goes here and the '+ws[0][1][1]+' here…':'The '+list(D)+' could go like this…',v=>{v.ghosts=ws[0]});whyFrame('second-filling',k===2?'…or the other way round.':'…or like this.',v=>{v.ghosts=ws[1]})}
   F.push({id:'digits-fill-group',cap:cap(K)+' squares, '+K+' digits: '+list(D)+' must '+(k===2?'both':'all')+' go in the group.',fx:v=>{}});
   ifFrame('If this square were '+d+', none of the group could be '+d+'. Then '+K+' squares would have only '+numWord(k-1)+' '+plural(k-1,'digit')+' between them: one too few.',e,d,v=>{v.outline=[gu];mv.key.filter(i=>x.m[i]&bit(d)).forEach(i=>v.red.add(i+':'+d))});
   eraseZone('So every other '+list(D,'or')+' note in '+(f.focus.length>1?'those areas':U)+' is the erase zone (red).');
   poof();
   F.push({id:'group-sizes',cap:'Same with three squares and three digits (a triple), or four (a quad). A square needn’t hold them all.',fx:v=>{}});
   bigger();
   lookAlike();
   inShort('if {gold}'+K+' squares in an area hold just '+K+' digits, {red}erase those digits from the rest of the area.');
   connects('naked-single-connection','A naked single is the same idea at its smallest: one square, one digit.');
   connects('center-marks-connection','You’ve seen this with center marks: two squares in one area with the same two marks.');
  }else{
   // just the group's digits first, so "only these squares" can be checked at a glance; then the rest come back
   F.push({id:'group-digits',cap:'Pick '+list(D)+'. For now, only their notes are showing.',fx:v=>{v.onlySet=D}});
   F.push({id:'group',spot:true,cap:'In '+U+', '+list(D)+' can only go in these '+K+' squares. That’s the group (purple).',fx:v=>{mv.key.forEach(i=>v.key.add(i));v.hiNotes=new Set(mv.key.flatMap(i=>D.map(d=>i+':'+d)))}});
   const ws=twoWays(fillings(mv.key,D,x.m)),[e,d]=mv.cut[0];
   if(ws.length===2){whyFrame('first-filling',k===2?'Either the '+ws[0][0][1]+' goes here and the '+ws[0][1][1]+' here…':'The '+list(D)+' could go like this…',v=>{v.ghosts=ws[0];v.hiNotes=null});whyFrame('second-filling',k===2?'…or the other way round.':'…or like this.',v=>{v.ghosts=ws[1];v.hiNotes=null})}
   F.push({id:'notes-back',back:true,cap:'All the notes are back. The group squares have other notes too.',fx:v=>{v.onlySet=null}});
   F.push({id:'no-room-in-group',cap:'The group has to hold '+list(D)+', so there’s no room for anything else in it.',fx:v=>{}});
   ifFrame(k===2?'If this square were '+d+', the '+D[0]+' and the '+D[1]+' would both need the one group square left. One would have nowhere to go.':'If this square were '+d+', the '+list(D)+' would have just '+numWord(k-1)+' group squares left. One would have nowhere to go.',e,d,v=>{v.outline=[f.unit];v.hiNotes=new Set(mv.key.filter(i=>i!==e).flatMap(i=>D.filter(z=>x.m[i]&bit(z)).map(z=>i+':'+z)))});
   eraseZone(mv.cut.length===1?'Its other note is the erase zone (red).':'Its other notes are the erase zone (red).');
   poof();
   F.push({id:'group-sizes',cap:'Same with three digits in three squares (a triple), or four (a quad).',fx:v=>{}});
   bigger();
   lookAlike();
   inShort('if '+K+' digits fit only in {gold}'+K+' squares of an area, {red}erase every other note from those squares.');
   connects('naked-group-connection','With its extra notes gone, the group holds just '+list(D)+'. Now it’s a naked '+groupWord(k)+' too.',v=>{v.red.forEach(id=>v.gone.add(id));v.red.clear()});
  }
  F.push(rotFrame());return F;
 }
 if(t===S.POINTING||t===S.BOXLINE){
  const n=f.digit,Bx=unitName(f.box),Ln=unitName(f.line),start=t===S.POINTING?f.box:f.line;
  digitOnly(n);
  F.push({id:'start-area',spot:true,cap:t===S.POINTING?'Look at the '+n+' notes in '+Bx+' (outlined).':'Look at the '+n+' notes on '+Ln+' (outlined).',fx:v=>{v.outline=[start];v.hiNotes=new Set(units[start].filter(i=>x.m[i]&bit(n)).map(i=>i+':'+n))}});
  F.push({id:'second-area',spot:true,cap:t===S.POINTING?'They all sit on one line: '+Ln+'.':'They all sit inside one box: '+Bx+'.',fx:v=>{v.outline=[f.box,f.line]}});
  F.push({id:'pattern-squares',spot:true,cap:'Call these the purple squares.',fx:v=>{mv.key.forEach(i=>v.key.add(i));v.keyLabel='The purple squares'}});
  mv.key.forEach((i,j)=>whyFrame('position-'+j,j===0?'Either the '+n+' goes here…':j===mv.key.length-1?'…or it goes here.':'…or it goes here…',v=>{v.ghosts=[[i,n]]}));
  notesBack();
  F.push({id:'digit-in-intersection',cap:t===S.POINTING?'The box needs '+aN(n)+', and it has to land on '+Ln+'.':cap(Ln)+' needs '+aN(n)+', and it has to land inside '+Bx+'.',fx:v=>{}});
  ifFrame('If this square were '+n+', none of the purple squares could be '+n+'. Then '+(t===S.POINTING?Bx:Ln)+' would have nowhere left for '+n+'.',mv.cut[0][0],n,v=>{v.outline=[t===S.POINTING?f.box:f.line];mv.key.forEach(i=>v.red.add(i+':'+n))});
  eraseZone(t===S.POINTING?'So the rest of '+Ln+', outside the box, is the erase zone (red).':'So the rest of '+Bx+', off the line, is the erase zone (red).');
  poof();
  lookAlike();
  if(t===S.POINTING){
   inShort('if a digit’s {gold}notes in a box all sit on one line, {red}erase it from the rest of that line.');
   connects('corner-marks-connection','You’ve seen this with corner marks: two marks in one row of a box put the box’s digit in that row.');
  }
  else{
   inShort('if a digit’s {gold}notes on a line all sit in one box, {red}erase it from the rest of that box.');
   connects('pointing-connection','It’s pointing in reverse: pointing goes from a box to a line, this goes from a line to a box.');
  }
  F.push(rotFrame());return F;
 }
 if(t===S.XYWING){
  const [px,py,z]=f.xyz,[w1,w2]=f.wings,P=f.pivot;
  F.push({id:'pivot',spot:true,cap:'This square has two notes, '+px+' and '+py+'. It’s the pivot (solid purple).',fx:v=>{v.roles=new Map([[P,'pivot']])}});
  F.push({id:'wings',spot:true,cap:'It sees two wings (purple). One has '+px+' and '+z+', the other '+py+' and '+z+'.',fx:v=>{v.roles.set(w1,'bwing');v.roles.set(w2,'bwing');v.outline=[...f.focus]}});
  whyFrame('first-pivot-digit','If the pivot is '+px+', the wing with '+px+' and '+z+' can’t be '+px+' too. So it’s '+z+'.',v=>{v.ghosts=[[P,px],[w1,z]]});
  whyFrame('second-pivot-digit','If the pivot is '+py+', the other wing can’t be '+py+'. So it’s '+z+'.',v=>{v.ghosts=[[P,py],[w2,z]]});
  F.push({id:'wing-has-digit',cap:'Either way, at least one wing is '+z+'. We just don’t know which.',fx:v=>{v.ghosts=null;v.hiNotes=new Set([w1,w2].map(i=>i+':'+z))}});
  ifFrame('If this square were '+z+', neither wing could be '+z+'. They’d be '+px+' and '+py+', and the pivot would have nothing left.',mv.cut[0][0],z,v=>{v.ghosts.push([w1,px],[w2,py]);[px,py].forEach(d=>v.red.add(P+':'+d))});
  eraseZone('Any square that sees both wings is the erase zone (red). It can’t be '+z+'.',v=>{v.hiNotes=null});
  poof();
  lookAlike();
  inShort('each {bwing}wing holds a different {pivot}pivot digit plus a shared one. {red}Squares that see both wings lose that one.');
  F.push(rotFrame());return F;
 }
 if(t===S.XYZWING){
  const [px,py,z]=f.xyz,[w1,w2]=f.wings,P=f.pivot,all=[P,w1,w2];
  F.push({id:'pivot',spot:true,cap:'This square has three notes: '+list([px,py,z].sort((a,b)=>a-b))+'. It’s the pivot (solid purple).',fx:v=>{v.roles=new Map([[P,'pivot']])}});
  F.push({id:'wings',spot:true,cap:'It sees two squares with two notes each (outlined in purple). One has '+px+' and '+z+', the other '+py+' and '+z+'. These are the wings.',fx:v=>{v.roles.set(w1,'bwing');v.roles.set(w2,'bwing');v.outline=[...f.focus]}});
  F.push({id:'shared-digit',spot:true,cap:'All three share one digit: '+z+' (circled). Now try each thing the pivot could be.',fx:v=>{v.hiNotes=new Set(all.map(i=>i+':'+z))}});
  whyFrame('first-pivot-digit','If the pivot is '+px+', the wing with '+px+' and '+z+' can’t be '+px+' too. So it’s '+z+'.',v=>{v.hiNotes=new Set();v.ghosts=[[P,px],[w1,z]]});
  whyFrame('second-pivot-digit','If the pivot is '+py+', the other wing can’t be '+py+'. So it’s '+z+'.',v=>{v.hiNotes=new Set();v.ghosts=[[P,py],[w2,z]]});
  whyFrame('third-pivot-digit','And if the pivot is '+z+', the '+z+' is right there in the pivot.',v=>{v.hiNotes=new Set();v.ghosts=[[P,z]]});
  F.push({id:'one-of-three-has-digit',cap:'Every way round, at least one of the three squares is '+z+'. We just don’t know which.',fx:v=>{v.ghosts=null;v.hiNotes=new Set(all.map(i=>i+':'+z))}});
  connects('xy-wing-connection','Here’s the difference from an XY-Wing: the '+z+' might be in the pivot.');
  F.push({id:'pivot-must-see',cap:'So a square has to see the pivot too, not just the two wings.',fx:v=>{v.outline=[...f.focus]}});
  ifFrame('If this square were '+z+', the wings would be '+px+' and '+py+'. The pivot sees this square and both wings, so '+list([px,py,z].sort((a,b)=>a-b))+' are all gone.',mv.cut[0][0],z,v=>{v.ghosts.push([w1,px],[w2,py]);[px,py,z].forEach(d=>v.red.add(P+':'+d))});
  eraseZone(new Set(mv.cut.map(([i])=>i)).size===1?'Only a square that sees all three is in the erase zone (red). It can’t be '+z+'.':'Only squares that see all three are the erase zone (red). They can’t be '+z+'.');
  poof();
  lookAlike();
  inShort('the {pivot}pivot holds three digits, each {bwing}wing two of them. {red}Squares that see all three lose the one they share.');
  F.push(rotFrame());return F;
 }
 if(t===S.WWING){
  // W-Wing: the wings first, then the strong link that ties them, then both ways round
  const w=f.ww,[a,c]=w.wings,[ea,ec]=w.ends,X=w.x,Y=w.y,U=unitName(w.linkU),e=mv.cut[0][0];
  F.push({id:'wings',spot:true,cap:'These two squares both hold just '+list(w.pair)+'. They’re the wings (purple).',fx:v=>{v.roles=new Map([[a,'bwing'],[c,'bwing']])}});
  F.push({id:'separate-wings',cap:'They don’t share a row, column or box, so they aren’t a naked pair. Something else has to tie them.',fx:v=>{}});
  F.push({id:'strong-link',spot:true,cap:'Look at the '+Y+'s in '+U+' (outlined). There are just two: a strong link (purple).',fx:v=>{v.outline=[w.linkU];v.hiNotes=new Set([ea,ec].map(i=>i+':'+Y));v.roles.set(ea,'link');v.roles.set(ec,'link');v.chains=[[ea,ec,Y,'chain']]}});
  F.push({id:'wings-see-ends',spot:true,cap:'One end sees one wing. The other end sees the other wing.',fx:v=>{v.links=[[ea,a],[ec,c]]}});
  whyFrame('first-link-end','Either this end is '+Y+'. Then the wing it sees can’t be '+Y+', so it’s '+X+'…',v=>{v.hiNotes=null;v.ghosts=[[ea,Y],[a,X]]});
  whyFrame('second-link-end','…or the other end is '+Y+', and the other wing is '+X+'.',v=>{v.hiNotes=null;v.ghosts=[[ec,Y],[c,X]]});
  F.push({id:'wing-has-digit',cap:'Either way, at least one wing is '+X+'. We just don’t know which.',fx:v=>{v.links=[];v.hiNotes=new Set([a,c].map(i=>i+':'+X))}});
  ifFrame('If this square were '+X+', both wings would be '+Y+'. Then neither end of the link could be '+Y+'.',e,X,v=>{v.ghosts.push([a,Y],[c,Y]);[ea,ec].forEach(i=>v.red.add(i+':'+Y));v.outline=[w.linkU]});
  eraseZone(new Set(mv.cut.map(([i])=>i)).size===1?'The square that sees both wings is the erase zone (red). It can’t be '+X+'.':'Any square that sees both wings is the erase zone (red). It can’t be '+X+'.',v=>{v.hiNotes=null;v.outline=[]});
  poof();
  lookAlike();
  inShort('when a {link}strong link ties two {bwing}wings with the same pair, {red}squares that see both wings lose the other digit.');
  connects('xy-wing-connection','It works like an XY-Wing, with a strong link joining the wings instead of a pivot.');
  F.push(rotFrame());return F;
 }
 if(t===S.ER){
  // Empty Rectangle: the box shape on its own, why its digit is in its row or its column, then the link, then the erase
  const e=f.er,n=f.digit,BX=unitName(e.boxU),R=unitName(e.rowU),C=unitName(e.colU),NL=unitName(e.nearU),FL=unitName(e.farU),LU=unitName(e.linkU),[e1,e2]=e.ends,target=e.target;
  const inLine=u=>e.box.filter(i=>units[u].includes(i)),ids=cs=>new Set(cs.map(i=>i+':'+n));
  digitOnly(n);
  F.push({id:'box-notes',spot:true,cap:'Look at the '+n+'s in '+BX+' (outlined).',fx:v=>{v.outline=[e.boxU];v.hiNotes=ids(e.box)}});
  F.push({id:'row-and-column',spot:true,cap:'They all sit in one row and one column of the box: '+R+' and '+C+'. These are the box’s '+n+'s (blue).',fx:v=>{v.roles=new Map(e.box.map(i=>[i,'boxn']))}});
  F.push({id:'empty-rectangle',spot:true,cap:'The other four squares of the box have no '+n+'s. That’s the empty rectangle (shaded).',fx:v=>{v.shade=new Set(e.rect);v.shadeHatch=true;v.shadeLabel='Empty rectangle'}});
  whyFrame('box-row','The box needs '+aN(n)+'. Either it’s in '+R+'…',v=>{v.shade=new Set();v.shadeHatch=false;v.outline=[e.boxU,e.rowU];v.hiNotes=ids(inLine(e.rowU))});
  whyFrame('box-column','…or it’s in '+C+'. There’s nowhere else in the box for it.',v=>{v.shade=new Set();v.outline=[e.boxU,e.colU];v.hiNotes=ids(inLine(e.colU))});
  F.push({id:'other-line',cap:'So if '+NL+' can’t have the box’s '+n+', the '+n+' has to be in '+FL+'.',fx:v=>{v.shade=new Set();v.hiNotes=ids(e.box.filter(i=>!units[e.nearU].includes(i)));v.ruled=new Set(inLine(e.nearU));v.outline=[e.boxU,e.farU]}});
  F.push({id:'strong-link',spot:true,cap:'Now look outside the box. In '+LU+', the '+n+' has just two places: a strong link (purple).',fx:v=>{v.ruled=new Set();v.hiNotes=null;v.outline=[e.boxU,e.linkU];e.ends.forEach(i=>v.roles.set(i,'link'));v.chains=[[e1,e2,n,'chain']]}});
  F.push({id:'near-and-far-ends',spot:true,cap:'The near end sits in '+NL+', in line with the box. The other is the far end.',fx:v=>{v.outline=[e.boxU,e.nearU,e.linkU]}});
  whyFrame('near-end','Either the near end is '+n+'. Then '+NL+' has its '+n+' there, so the box’s '+n+' is in '+FL+'…',v=>{v.ghosts=[[e1,n]];v.ruled=new Set(inLine(e.nearU));v.hiNotes=ids(e.box.filter(i=>!units[e.nearU].includes(i)));v.outline=[e.boxU,e.farU]});
  whyFrame('far-end','…or the far end is '+n+'.',v=>{v.ghosts=[[e2,n]];v.outline=[e.linkU]});
  F.push({id:'sees-both',spot:true,cap:'This square sees both places: '+FL+' in the box, and the far end.',fx:v=>{v.outline=[e.boxU,e.farU];v.hiNotes=ids([target]);v.miss=new Set([target]);v.links=[[e2,target],[e.box.find(i=>units[e.farU].includes(i)&&!units[e.nearU].includes(i)),target]]}});
  notesBack();
  ifFrame('If this square were '+n+', the far end couldn’t be. The near end would be, and the box would have no room for its '+n+'.',target,n,v=>{v.links=[];v.ghosts.push([e1,n]);[e2,...e.box].forEach(i=>v.red.add(i+':'+n));v.outline=[e.boxU]});
  eraseZone('So the square where '+FL+' meets '+unitName(e.crossU)+' is the erase zone (red).',v=>{v.links=[];v.hiNotes=null;v.miss=new Set();v.outline=[e.farU,e.crossU]});
  poof();
  lookAlike();
  inShort('if a {boxn}box’s notes fit a row and column and a {link}link lines up with one, {red}erase from the other in line with the far end.');
  connects('pointing-connection','It’s pointing with a twist: the box points along its row or its column, and either way that square is ruled out.',v=>{v.outline=[e.boxU]});
  F.push(rotFrame());return F;
 }
 if(t===S.XWING||t===S.SWORDFISH){
  const sh=f.shape,n=f.digit,B=lineList(sh.baseKind,sh.bases),Cr=lineList(sh.crossKind,sh.crosses),K=numWord(sh.bases.length),bk=sh.baseKind,ck=sh.crossKind;
  const baseOf=i=>bk==='row'?row(i):col(i);
  digitOnly(n);
  F.push({id:'base-lines',spot:true,cap:'In '+B+' (outlined), the '+n+' has just '+(t===S.XWING?'two':'two or three')+' places each. These are the base '+bk+'s.',fx:v=>{v.outline=[...sh.baseU];v.hiNotes=new Set(mv.key.map(i=>i+':'+n))}});
  F.push({id:'pattern-squares',spot:true,cap:t===S.XWING?'Those four squares are the corners (purple).':'Those squares are the pattern (purple).',fx:v=>{mv.key.forEach(i=>v.key.add(i))}});
  F.push({id:'crossing-lines',spot:true,cap:'They all sit in just '+K+' '+ck+'s: '+Cr+'.',fx:v=>{v.outline=[...sh.baseU,...sh.crossU]}});
  const crossOf=i=>bk==='row'?col(i):row(i),crossU=c=>ck==='column'?9+c:c;
  const ws=twoWays(fishWays(mv.key,baseOf,crossOf,sh.bases).map(w=>w.map(i=>[i,crossOf(i)])));
  if(ws.length===2){whyFrame('first-filling',t===S.XWING?'Either the '+n+'s go here and here…':'The '+n+'s could go like this…',v=>{v.ghosts=ws[0].map(([i])=>[i,n])});whyFrame('second-filling',t===S.XWING?'…or here and here.':'…or like this.',v=>{v.ghosts=ws[1].map(([i])=>[i,n])})}
  notesBack();
  F.push({id:'each-base-needs-digit',cap:'Each base '+bk+' needs '+aN(n)+' in one of '+(t===S.XWING?'its corners':'these squares')+'.',fx:v=>{}});
  F.push({id:'crossing-lines-fill',cap:'The '+K+' '+n+'s can’t share a '+ck+', so they fill '+Cr+', one each.',fx:v=>{}});
  {const e=mv.cut[0][0],cx=crossOf(e),rest=sh.crosses.filter(c=>c!==cx).map(crossU);
   ifFrame(t===S.XWING?'If this square were '+n+', no corner in '+lineName(crossU(cx))+' could be '+n+'. Both '+bk+'s would need '+lineName(rest[0])+', and '+aN(ck)+' holds only one '+n+'.':'If this square were '+n+', no purple square in '+lineName(crossU(cx))+' could be '+n+'. Then three '+bk+'s would have two '+ck+'s for three '+n+'s.',e,n,v=>{v.outline=rest;mv.key.filter(i=>crossOf(i)===cx).forEach(i=>v.red.add(i+':'+n))})}
  eraseZone('Everything else in '+Cr+' is the erase zone (red): none of it can be '+n+'.',v=>{v.outline=[...sh.crossU]});
  poof();
  lookAlike();
  if(t===S.XWING){
   inShort('if a digit’s {gold}two places in each of two '+bk+'s line up in two '+ck+'s, {red}erase it from the rest of those '+ck+'s.');
   connects('strong-links-connection','Each base '+bk+' is a strong link, so an X-Wing is two strong links side by side.',v=>{v.chains=sh.bases.map(b=>mv.key.filter(i=>baseOf(i)===b)).filter(p=>p.length===2).map(([a,c])=>[a,c,n,'chain'])});
  }else{
   inShort('if a digit’s {gold}places in three '+bk+'s all fall in three '+ck+'s, {red}erase it from the rest of those '+ck+'s.');
   connects('x-wing-connection','A Swordfish is an X-Wing grown by one: three '+bk+'s and three '+ck+'s instead of two.');
  }
  F.push(rotFrame());
  return F;
 }
 if(t===S.KITE){
  const k=f.kite,n=f.digit,R=unitName(k.rowU),C=unitName(k.colU),K=unitName(k.knotBox);
  digitOnly(n);
  F.push({id:'candidate-places',spot:true,cap:'In '+R+' and in '+C+' (outlined), the '+n+' has just two places each.',fx:v=>{v.outline=[k.rowU,k.colU];v.hiNotes=new Set(k.strings.flat().map(i=>i+':'+n))}});
  F.push({id:'two-strings',cap:'Each one is a strong link. These are the two strings.',fx:v=>{v.chains=k.strings.map(([a,b])=>[a,b,n,'string'])}});
  F.push({id:'knot',spot:true,cap:'One end of each sits in '+K+'. That’s the knot (purple).',fx:v=>{v.outline=[k.rowU,k.colU,k.knotBox];v.roles=new Map(k.knot.map(i=>[i,'knot']))}});
  F.push({id:'free-ends',spot:true,cap:'The other two are the free ends (solid purple).',fx:v=>{k.ends.forEach(i=>v.roles.set(i,'end'))}});
  notesBack();
  F.push({id:'knot-shares-box',cap:'The knot squares share a box, so only one of them can be '+n+'.',fx:v=>{}});
  whyFrame('first-knot-digit','Either this knot square is '+n+', so the other string’s '+n+' is on its free end…',v=>{v.ghosts=[[k.knot[0],n],[k.ends[1],n]];v.ghostKeep=true});
  whyFrame('second-knot-case','…or it isn’t, so this string’s '+n+' is on its free end.',v=>{v.ghosts=[[k.ends[0],n]];v.ghostKeep=true});
  F.push({id:'free-end-has-digit',cap:'That means at least one free end is '+n+'. Both can be.',fx:v=>{v.outline=[k.rowU,k.colU]}});
  ifFrame('If this square were '+n+', neither free end could be '+n+'. Both knot squares would be '+n+', and they share '+K+'.',mv.cut[0][0],n,v=>{v.outline=[k.knotBox];k.ends.forEach(i=>v.red.add(i+':'+n))});
  eraseZone('Any square that sees both free ends is the erase zone (red).');
  poof();
  lookAlike();
  inShort('two {string}strings tied in a {knot}knot put the digit on a {end}free end, so {red}squares that see both free ends lose it.');
  connects('skyscraper-connection','It’s a Skyscraper with a box for a floor: one string runs along a row, the other down a column.');
  F.push(rotFrame());return F;
 }
 if(t===S.COLORING){
  const c=f.colour,n=f.digit,role=i=>'c'+colourName(c.side.get(i));
  digitOnly(n);
  F.push({id:'linked-squares',spot:true,cap:'These '+numWord(c.cells.length)+' squares are joined by strong links on '+n+' (circled).',fx:v=>{v.hiNotes=new Set(c.cells.map(i=>i+':'+n))}});
  F.push({id:'start-color',spot:true,cap:'Start anywhere. Color this square blue.',fx:v=>{v.roles=new Map([[c.start,role(c.start)]]);v.chains=[]}});
  c.tree.forEach(([a,b,u],k)=>F.push({id:'color-link-'+k,spot:true,cap:k===0?'A strong link in '+unitName(u)+' joins it to the next square. One of them is '+n+' and the other isn’t, so it gets the other color: orange.':'Next link, in '+unitName(u)+': '+colourName(c.side.get(b))+'.',fx:v=>{v.roles.set(b,role(b));v.chains=[...v.chains,[a,b,n,'chain']]}}));
  F.push({id:'coloring-complete',cap:'Every square is colored.',fx:v=>{v.chains=[...v.chains,...c.extra.map(([a,b])=>[a,b,n,'chain'])]}});
  whyFrame('blue-is-true','Either every blue square is '+n+'…',v=>{v.ghosts=c.sides[0].map(i=>[i,n]);v.ghostKeep=true});
  whyFrame('orange-is-true','…or every orange square is.',v=>{v.ghosts=c.sides[1].map(i=>[i,n]);v.ghostKeep=true});
  F.push({id:'one-color-true',cap:'One color is all '+n+'s, the other has none. We just don’t know which yet.',fx:v=>{}});
  notesBack();
  if(c.rule==='wrap'){
   const C=colourName(c.clash.side),O=colourName(1-c.clash.side);
   F.push({id:'color-clash',spot:true,cap:'Two '+C+' squares share '+unitName(c.clash.u)+' (outlined).',fx:v=>{v.outline=[c.clash.u]}});
   F.push({id:'false-color',cap:'They can’t both be '+n+', so '+C+' is the false color.',fx:v=>{}});
   ifFrame('If this square were '+n+', every '+C+' square would be '+n+', and two of them share '+unitName(c.clash.u)+'.',mv.cut[0][0],n,v=>{v.ghosts=c.sides[c.clash.side].map(i=>[i,n]);v.outline=[c.clash.u]});
   eraseZone('So every '+C+' square loses its '+n+' (red). Every '+O+' square is '+aN(n)+'.');
   poof();
   F.push({id:'trap-rule',cap:'The other rule: a square that sees both colors can’t be '+n+'.',fx:v=>{}});
   lookAlike();
   inShort('color the chain {cblue}blue and {corange}orange, and if two squares of one color share an area, {red}that whole color loses the digit.');
  }else{
   const one=new Set(mv.cut.map(([i])=>i)).size===1,e=mv.cut[0][0],see=s=>c.sides[s].find(i=>peers[e].includes(i));
   ifFrame('If this square were '+n+', the blue square and the orange square it sees couldn’t be '+n+'. But one color has to be all '+n+'s.',e,n,v=>{[see(0),see(1)].forEach(i=>v.red.add(i+':'+n))});
   eraseZone((one?'This square sees':'These squares see')+' a blue square and an orange square. Whichever color is '+n+', '+(one?'it':'they')+' can’t be '+n+' (red).');
   poof();
   F.push({id:'wrap-rule',cap:'The other rule: if one color has two squares in the same row, column or box, it’s false. All its squares lose the '+n+'.',fx:v=>{}});
   lookAlike();
   inShort('color the chain {cblue}blue and {corange}orange, and {red}any square that sees both colors loses the digit.');
  }
  F.push(rotFrame());return F;
 }
 if(t===S.SKYSCRAPER){
  const sk=f.sky,n=f.digit,B=lineList(sk.baseKind,sk.bases),Fl=lineName(sk.floorU);
  digitOnly(n);
  F.push({id:'candidate-places',spot:true,cap:'In '+B+' (outlined), the '+n+' has just two places each.',fx:v=>{v.outline=[...sk.baseU];v.hiNotes=new Set(sk.ends.flat().map(i=>i+':'+n))}});
  F.push({id:'walls',cap:'Each '+sk.baseKind+' is a strong link. These are the walls.',fx:v=>{v.chains=sk.ends.map(([a,b])=>[a,b,n,'wall'])}});
  F.push({id:'floor',spot:true,cap:'Two ends line up in '+Fl+'. That’s the floor (a bar along the bottom).',fx:v=>{v.roles=new Map(sk.floor.map(i=>[i,'floor']))}});
  F.push({id:'roof',spot:true,cap:'The other two ends don’t line up. That’s the roof (a bar along the top).',fx:v=>{sk.roof.forEach(i=>v.roles.set(i,'roof'))}});
  notesBack();
  F.push({id:'floor-shares-line',cap:'The floor squares share '+Fl+', so only one of them can be '+n+'.',fx:v=>{v.outline=[...sk.baseU,sk.floorU]}});
  const fl=j=>sk.ends[j].find(i=>sk.floor.includes(i)),rf=j=>sk.ends[j].find(i=>sk.roof.includes(i));
  whyFrame('first-floor-digit','Either this floor square is '+n+', so the other wall’s '+n+' goes up to its roof…',v=>{v.ghosts=[[fl(0),n],[rf(1),n]];v.ghostKeep=true});
  whyFrame('second-floor-case','…or it isn’t, so this wall’s '+n+' goes up to its roof.',v=>{v.ghosts=[[rf(0),n]];v.ghostKeep=true});
  F.push({id:'roof-has-digit',cap:'So at least one roof square is '+n+'. Both can be.',fx:v=>{v.outline=[...sk.baseU]}});
  ifFrame('If this square were '+n+', neither roof square could be '+n+'. Both floor squares would be '+n+', and they share '+Fl+'.',mv.cut[0][0],n,v=>{v.outline=[sk.floorU];sk.roof.forEach(i=>v.red.add(i+':'+n))});
  eraseZone('Any square that sees both roof squares is the erase zone (red).');
  poof();
  lookAlike();
  inShort('two {wall}walls on a shared {floor}floor put the digit in a {roof}roof square, so {red}squares that see both roof squares lose it.');
  connects('x-wing-connection','If the roof squares lined up too, this would be an X-Wing.');
  F.push(rotFrame());return F;
 }
 if(t===S.STRONG){
  const n=x.digit,U=unitName(x.unit),[a,c]=mv.key,ids=cells.filter(i=>!x.b[i]&&x.m[i]&bit(n)).map(i=>i+':'+n);
  F.push({id:'one-digit',spot:true,cap:'Pick one digit: '+n+'. For now, only its notes are showing.',fx:v=>{v.only=n;v.hiNotes=new Set(ids)}});
  F.push({id:'pick-area',spot:true,cap:'An area is a row, column or box. Pick one: '+U+' (outlined).',fx:v=>{v.outline=[x.unit];v.hiNotes=new Set([...v.hiNotes].filter(id=>units[x.unit].includes(+id.split(':')[0])))}});
  F.push({id:'count-notes',spot:true,cap:'Count the '+n+' notes in '+U+'. There are just two.',fx:v=>{}});
  F.push({id:'two-ends',spot:true,cap:'These two squares are the ends (purple).',fx:v=>{v.key.add(a);v.key.add(c)}});
  notesBack();
  F.push({id:'join-ends',cap:'Join the two ends with a line. That line is a strong link.',fx:v=>{v.chains=[[a,c,n]]}});
  whyFrame('first-end','Either the '+n+' is in this end…',v=>{v.ghosts=[[a,n]]});
  whyFrame('second-end','…or it’s in the other one.',v=>{v.ghosts=[[c,n]]});
  F.push({id:'neither-end',breaks:true,aside:true,why:true,cap:'If neither end were '+n+', '+U+' would have nowhere left for '+n+'.',fx:v=>{v.outlineLabel='Where it breaks';v.redLabel='Ruled out';[a,c].forEach(i=>v.red.add(i+':'+n))}});
  F.push({id:'one-end',cap:'So one of the two ends is always '+n+'.',fx:v=>{}});
  F.push({id:'what-next',cap:'On its own a link doesn’t place anything. The next techniques join links together to make moves.',fx:v=>{}});
  // the closing example is a link inside a box (the Kite, Empty Rectangle and Coloring lean on those): the same
  // digit if it can, but first a box whose two places don't share a row or column (so it's a box link only)
  const twoIn=d=>boxes.map((B,w)=>({w:18+w,d,ps:B.filter(j=>!x.b[j]&&x.m[j]&bit(d))})).filter(o=>o.ps.length===2&&o.w!==x.unit);
  const bl=[n,...digits.filter(d=>d!==n)].flatMap(twoIn).sort((p,q)=>sameLine(p.ps)-sameLine(q.ps)||(p.d!==n)-(q.d!==n))[0];
  if(bl)connects('strong-link-in-box','Boxes have strong links too. In '+unitName(bl.w)+', the '+bl.d+' has just two places, so one of them is always '+bl.d+'.',v=>{v.only=bl.d;v.outline=[bl.w];v.key=new Set(bl.ps);v.chains=[[...bl.ps,bl.d]];v.hiNotes=new Set(bl.ps.map(j=>j+':'+bl.d))});
  else F.push(rotFrame());
  inShort('when a digit has just {gold}two places in an area, one of them is always that digit.');
  return F;
 }
 const ss=sentences(f.why);
 F.push({id:'partial-puzzle',cap:'Here’s a puzzle, halfway solved.',fx:v=>{}});
 if(t===S.TOGETHER)F.push({id:'try-patterns',cap:'No singles are left. So try the patterns in turn: pointing and box/line, then pairs, then the bigger ones.',fx:v=>{}});
 const tried=t===S.TOGETHER?togetherChecks(x):[];
 tried.forEach(c=>F.push(c));
 F.push({id:'move-area',spot:true,cap:(tried.length?cap(skillName(mv.t,'move',mv.key.length))+'? Yes. ':'')+'Look closely at '+areaList(f.focus)+'.',fx:v=>{v.near=new Set();v.hiNotes=null;v.only=0;v.outline=[...f.focus]}});
 if(f.pivot>=0&&f.xyz){
  // a wing in a real puzzle: one idea per step, with the pivot solid purple and the wings outlined as in the XY-Wing walkthrough
  const [px,py,z]=f.xyz,[w1,w2]=f.wings,P=f.pivot,three=mv.t===S.XYZWING;
  F.push({id:'pivot',spot:true,cap:'This square can only be '+list(three?[px,py,z]:[px,py],'or')+'. It’s the pivot (solid purple).',fx:v=>{v.roles=new Map([[P,'pivot']])}});
  F.push({id:'wings',spot:true,cap:'It sees two wings (purple). One has '+px+' and '+z+', the other '+py+' and '+z+'.',fx:v=>{v.roles.set(w1,'bwing');v.roles.set(w2,'bwing')}});
  F.push({id:'first-pivot-digit',cap:'If the pivot is '+px+', the wing with '+px+' and '+z+' must be '+z+'.',fx:v=>{v.ghosts=[[P,px],[w1,z]]}});
  F.push({id:'second-pivot-digit',cap:'If it’s '+py+', the other wing must be '+z+'.',fx:v=>{v.ghosts=[[P,py],[w2,z]]}});
  if(three)F.push({id:'third-pivot-digit',cap:'And if it’s '+z+', the '+z+' is in the pivot itself.',fx:v=>{v.ghosts=[[P,z]]}});
  F.push({id:'erase-zone',cap:three?'One of the three is '+z+' either way, so a square that sees all three can’t be '+z+' (red).':'One wing is '+z+' either way, so a square that sees both wings can’t be '+z+' (red).',fx:v=>{v.ghosts=null;mv.cut.forEach(c=>v.red.add(c.join(':')))}});
 }else{
  // one sentence per step; a naked single's row, column and box all come into focus
  ss.slice(0,Math.max(1,ss.length-1)).forEach((s,k)=>F.push({id:'reason-'+k,spot:k===0,cap:s,fx:v=>{if(t===S.NAKED_SINGLE)v.outline=unitsOfCell(mv.put[0]);mv.key.forEach(i=>v.key.add(i))}}));
  if(!mv.put)F.push({id:'erase-zone',cap:ss.at(-1),fx:v=>{mv.cut.forEach(c=>v.red.add(c.join(':')))}});
 }
 if(mv.put)F.push({id:'place',cap:'So the '+mv.put[1]+' goes here!',fx:v=>{v.ghost=mv.put;v.pop=mv.put[0]}});
 else{
  F.push({id:'erase',cap:'Poof! '+mv.cut.length+' '+plural(mv.cut.length,'note')+' erased. The board just got simpler.',fx:v=>{mv.cut.forEach(c=>{v.red.delete(c.join(':'));v.gone.add(c.join(':'))})}});
  if(t===S.TOGETHER)F.push({id:'return-to-singles',cap:'Now go back to singles. One erased note often opens up a placement.',fx:v=>{}});
 }
 if(t===S.TOGETHER)inShort('singles first. When none are left, try the patterns, easiest first, then go back to singles.');
 return F;
}
/* Putting it together: before the move, the checks that come first, in the order they're taught, each answered
   No on this board. A check is shown only when the engine finds no move for it here, and only for skills tried
   before the move's own. Where the board has a shape for it that erases nothing, that shape is marked (dashed,
   its area outlined, its digits circled), so you can see why the answer is No. */
function togetherChecks(x){
 const mv=x.move,b=x.b,m=x.m;if(!mv)return [];
 const at=tt=>logicOrder.indexOf(tt),out=[];
 const idle=tt=>{const y={t:tt,b,m},k=idleShapes(y).sort(compactFirst).find(k=>alikeParts(y,k));return k?{k,a:alikeParts(y,k)}:null};
 const checks=[
  [[S.POINTING,S.BOXLINE],'Pointing',()=>{const s=idle(S.POINTING);if(!s)return [null];
   const d=s.a.only,k=s.k,bx=boxOf(k[0]),ln=k.every(i=>row(i)===row(k[0]))?rowOf(k[0]):colOf(k[0]);
   return [s,'The '+d+'s in '+unitName(bx)+' all sit in '+unitName(ln)+', but the rest of that '+unitKind(ln)+' has no '+d+'s.']}],
  [[S.NAKED_SUBSET,S.HIDDEN_SUBSET],'Pairs',()=>{const s=idle(S.NAKED_SUBSET);if(!s)return [null];
   const k=s.k,D=values(k.reduce((a,i)=>a|m[i],0));
   return [s,'These '+numWord(k.length)+' squares hold just '+list(D)+', but nothing else in '+list(commonUnits(k).map(unitName),'or')+' has '+list(D,'or')+' notes.']}],
  [[S.XWING],'X-Wing',()=>{const s=idle(S.XWING);if(!s)return [null];
   const d=s.a.only,k=s.k,ck=s.a.units[0]<9?'row':'column',bk=ck==='row'?'column':'row',base=bk==='row'?row:col;
   return [s,'The '+d+'s in '+lineList(bk,[...new Set(k.map(base))].sort((p,q)=>p-q))+' line up in '+lineList(ck,s.a.units.map(u=>u%9))+', but those '+ck+'s have no other '+d+'s.']}],
 ];
 for(const [ts,name,look] of checks){
  if(!ts.every(tt=>at(tt)<at(mv.t)))break;
  if(ts.some(tt=>movesFor(b,m,tt).length))break;
  const [s,why]=look();
  out.push({id:'try-'+T[ts[0]].id,cap:name+'? '+(s?why:'Nothing to erase.')+' No.',fx:v=>{v.near=new Set(s?s.k:[]);v.outline=s?[...s.a.units]:[];v.hiNotes=s?new Set(s.a.circle):null;v.only=s?s.a.only:0}});
 }
 return out;
}
// Numeric-only saves used the Watch order from v34. Keep this list in that old order, even if frames move again.
// The old turned Strong links example was replaced by the box example.
const WATCH_V34={
 scan:'area-rule find-digit blocker-0 blocker-1 only-square place turned-board tip',
 notes:'all-digits check-row check-column check-box remaining-notes placed-digits-only tip',
 nakedsingle:'look-in-area one-note blockers only-digit place look-alike tip in-short',
 hiddensingle:'one-digit find-digit blocker-0 blocker-1 only-square notes-back no-other-square place tip',
 elim:'digit-lands affected-areas stale-notes erase other-digits-stay tip',
 nakedsubset:'look-in-area group first-filling second-filling digits-fill-group contradiction erase-zone erase group-sizes tip in-short naked-single-connection center-marks-connection turned-board',
 hiddensubset:'look-in-area group first-filling second-filling no-room-in-group contradiction erase-zone erase group-sizes look-alike tip in-short naked-group-connection turned-board',
 pointing:'one-digit start-area second-area pattern-squares position-0 position-1 notes-back digit-in-intersection contradiction erase-zone erase look-alike tip in-short corner-marks-connection turned-board',
 boxline:'one-digit start-area second-area pattern-squares position-0 position-1 notes-back digit-in-intersection contradiction erase-zone erase look-alike tip in-short pointing-connection turned-board',
 xwing:'one-digit base-lines pattern-squares crossing-lines first-filling second-filling notes-back each-base-needs-digit crossing-lines-fill contradiction erase-zone erase look-alike tip in-short strong-links-connection turned-board',
 swordfish:'one-digit base-lines pattern-squares crossing-lines first-filling second-filling notes-back each-base-needs-digit crossing-lines-fill contradiction erase-zone erase tip in-short x-wing-connection turned-board',
 xywing:'pivot wings first-pivot-digit second-pivot-digit wing-has-digit contradiction erase-zone erase tip in-short turned-board',
 together:'partial-puzzle try-patterns try-pointing try-nakedsubset try-xwing move-area pivot wings first-pivot-digit second-pivot-digit erase-zone erase return-to-singles tip',
 strong:'one-digit pick-area count-notes two-ends notes-back join-ends first-end second-end neither-end one-end what-next tip in-short strong-link-in-box',
 skyscraper:'one-digit candidate-places walls floor roof notes-back floor-shares-line first-floor-digit second-floor-case roof-has-digit contradiction erase-zone erase tip in-short x-wing-connection turned-board',
 kite:'one-digit candidate-places two-strings knot free-ends notes-back knot-shares-box first-knot-digit second-knot-case free-end-has-digit contradiction erase-zone erase look-alike tip in-short skyscraper-connection turned-board',
 colouring:'one-digit linked-squares start-color color-link-0 color-link-1 color-link-2 color-link-3 color-link-4 color-link-5 coloring-complete blue-is-true orange-is-true one-color-true notes-back contradiction erase-zone erase wrap-rule look-alike tip in-short turned-board',
 xyzwing:'pivot wings shared-digit first-pivot-digit second-pivot-digit third-pivot-digit one-of-three-has-digit xy-wing-connection pivot-must-see contradiction erase-zone erase look-alike tip in-short turned-board',
 corner:'find-digit blockers remaining-squares write-marks digit-lands erase-marks place look-alike tip in-short corner-marks-in-line pointing-preview',
 center:'target-square check-areas remaining-digits write-marks digits-land erase-marks place look-alike tip in-short matching-center-marks naked-pair-preview',
 wwing:'wings separate-wings strong-link wings-see-ends first-link-end second-link-end wing-has-digit contradiction erase-zone erase look-alike tip in-short xy-wing-connection turned-board',
 er:'one-digit box-notes row-and-column empty-rectangle box-row box-column other-line strong-link near-and-far-ends near-end far-end sees-both notes-back contradiction erase-zone erase look-alike tip in-short pointing-connection turned-board',
};
function tutStart(t){
 const x=watchPosition(t),frames=tutFrames(t,x),L=progress.lessons[t];
 const index=L.watchFrame??0;
 const legacy=!L.watchStep&&L.watchFrame!=null;
 const id=legacy?WATCH_V34[T[t].id]?.split(' ')[index]:L.watchStep;
 const found=frames.findIndex(f=>f.id===id);
 // If the saved step disappears, resume at the nearest remaining position.
 const k=found>=0?found:Math.min(index,frames.length-1);
 tut={t,x,frames,k,playing:false};
 if(legacy){
  L.watchStep=frames[k].id;
  L.watchFrame=k;
  save();
 }
}
// How long a frame stays up: at least 10 seconds, more for long captions, frames that ask you
// to spot something on the board, and the harder techniques.
function tutDuration(t,fr){
 let ms=10000+Math.max(0,fr.cap.length-100)*40+(fr.spot?2000:0);
 if(LONG_WALKTHROUGHS.has(t))ms*=1.15;
 return Math.min(16000,Math.round(ms));
}
// Remember the frame, and tick off Watch when it reaches the last step.
function tutRemember(){
 const L=progress.lessons[tut.t],finished=tut.k===tut.frames.length-1,id=tut.frames[tut.k].id;
 if(L.watchStep===id&&(L.watchFrame??0)===tut.k&&(!finished||L.learned))return;
 L.watchStep=id;
 if(tut.k)L.watchFrame=tut.k;else delete L.watchFrame;
 // reaching the end of Watch the first time counts as practice for the streak (markPractice saves)
 if(finished&&!L.learned){L.learned=true;markPractice(false);return}
 save();
}
function tutTick(){
 clearTimeout(tutTimer);
 if(!tut?.playing)return;
 tutTimer=setTimeout(()=>{
  if(!tabActive()||!(page==='lesson'&&lesson===tut.t&&progress.lessons[lesson].stage==='learn')){tut.playing=false;return}
  if(tut.k<tut.frames.length-1){tut.k++;tutRemember();render();tutTick()}else{tut.playing=false;render()}
 },tutDuration(tut.t,tut.frames[tut.k]));
}
// {gold}, {red}, {bwing}… in a caption become small color chips that match the board
// (each chip is glued to the word after it, so a line never ends on a lone chip)
// (and a name like W-Wing never breaks at its hyphen)
const capHtml=c=>escapeHtml(c).replace(/\{(\w+)\}([^\s{]*)/g,(_,k,w)=>'<span class="tut-nw"><i class="tut-chip chip-'+k+'" aria-hidden="true"></i>'+w+'</span>').replace(/(^|[\s(])([A-Z]+-Wing)\b/g,'$1<span class="tut-nw">$2</span>');
const chev=d=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(d<0?'M15 5l-7 7 7 7':'M9 5l7 7-7 7')+'"/></svg>';
