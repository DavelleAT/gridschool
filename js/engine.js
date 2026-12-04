// Solving engine: board helpers, techniques (findMoves), solver, skill order (GROUPS/ORDER), spot practice board stream.
// No DOM: tools/engine.mjs loads this file in Node for the build tools and tests.
const S={SCAN:0,NOTES:1,NAKED_SINGLE:2,HIDDEN_SINGLE:3,ELIM:4,NAKED_SUBSET:5,HIDDEN_SUBSET:6,POINTING:7,BOXLINE:8,XWING:9,SWORDFISH:10,XYWING:11,TOGETHER:12,STRONG:13,SKYSCRAPER:14,KITE:15,COLORING:16,XYZWING:17,CORNER:18,CENTER:19,WWING:20,ER:21};
const SPOT_ONE_DIGIT=new Set([S.HIDDEN_SINGLE,S.POINTING,S.BOXLINE,S.XWING,S.SWORDFISH,S.SKYSCRAPER,S.KITE,S.COLORING,S.ER]);
const LONG_WALKTHROUGHS=new Set([S.XWING,S.SWORDFISH,S.XYWING,S.SKYSCRAPER,S.KITE,S.COLORING,S.XYZWING,S.WWING,S.ER]);
const YES_NO_SKILLS=new Set([S.NOTES,S.ELIM,S.TOGETHER]);
const FIND_IN_ONE_AREA=new Set([S.SCAN,S.STRONG,S.CORNER,S.CENTER]);
const SINGLE_SQUARE_ANSWERS=new Set([S.SCAN,S.NAKED_SINGLE,S.HIDDEN_SINGLE]);
const SUBSET_SKILLS=new Set([S.NAKED_SUBSET,S.HIDDEN_SUBSET]);
const FISH_SKILLS=new Set([S.XWING,S.SWORDFISH]);
const ERASE_ZONE_SKILLS=new Set([S.NAKED_SUBSET,S.HIDDEN_SUBSET,S.POINTING,S.BOXLINE,S.XWING,S.SWORDFISH,S.XYWING,S.SKYSCRAPER,S.KITE,S.COLORING,S.XYZWING,S.WWING,S.ER]);
const ONE_DIGIT_IDLE_SHAPES=new Set([S.POINTING,S.BOXLINE,S.XWING,S.SWORDFISH,S.SKYSCRAPER,S.KITE,S.COLORING,S.ER]);
const AREA_SINGLES=new Set([S.SCAN,S.HIDDEN_SINGLE]);
const FOUR_SPOT_TAPS=new Set([S.XWING,S.SKYSCRAPER,S.KITE,S.WWING]);
const digits=[1,2,3,4,5,6,7,8,9], cells=Array.from({length:81},(_,i)=>i);
const row=i=>Math.floor(i/9), col=i=>i%9, box=i=>Math.floor(row(i)/3)*3+Math.floor(col(i)/3);
const rows=digits.map(n=>cells.filter(i=>row(i)===n-1)), cols=digits.map(n=>cells.filter(i=>col(i)===n-1)), boxes=digits.map(n=>cells.filter(i=>box(i)===n-1));
const units=[...rows,...cols,...boxes], peers=cells.map(i=>cells.filter(j=>j!==i&&(row(i)===row(j)||col(i)===col(j)||box(i)===box(j))));
const bit=n=>1<<(n-1), values=mask=>digits.filter(n=>mask&bit(n)), size=mask=>values(mask).length;
const label=i=>'R'+(row(i)+1)+'C'+(col(i)+1);
const candidates=b=>b.map((n,i)=>n?0:peers[i].reduce((m,j)=>b[j]?m&~bit(b[j]):m,511));
function* choose(a,k,start=0,sofar=[]){
 if(!k){yield sofar;return}
 for(let i=start;i<=a.length-k;i++)yield* choose(a,k-1,i+1,[...sofar,a[i]]);
}
// keepIdle: also return patterns that erase nothing. Off by default, so solving and tests are unchanged.
function findMoves(b,m,t,keepIdle=false){
 const moves=[], seen=new Set();
 const has=(i,n)=>Boolean(m[i]&bit(n));
 const add=(key,reason,put=null,cut=[])=>{
  key=[...new Set(key)].sort((a,b)=>a-b);
  cut=cut.filter(([i,n])=>has(i,n)).sort(([a,x],[b,y])=>a-b||x-y);
  const id=JSON.stringify([key,put,cut]);
  if((put||cut.length||keepIdle)&&!seen.has(id)){seen.add(id);moves.push({t,key,reason,put,cut})}
 };
 if(t===S.SCAN||t===S.HIDDEN_SINGLE){
  for(const u of units)for(const n of digits){
   const at=u.filter(i=>has(i,n));
   if(at.length!==1)continue;
   const i=at[0];
   if(t===S.HIDDEN_SINGLE&&size(m[i])<2)continue;
   const blockers=peers[i].filter(j=>b[j]===n);
   const evidence=t===S.SCAN?u.filter(j=>j!==i).flatMap(j=>b[j]? [j]:peers[j].filter(k=>b[k]===n)):[...u.filter(j=>j!==i&&!b[j]),...blockers];
   if(t===S.SCAN&&u.some(j=>!b[j]&&j!==i&&!peers[j].some(k=>b[k]===n)))continue;
   add([i],n+' has only one available position in the '+(u===rows[row(i)]?'row':u===cols[col(i)]?'column':'box')+' containing '+label(i)+'.',[i,n]);
   const latest=moves.at(-1);
   if(latest?.put[0]===i&&latest.put[1]===n&&!latest.scope){
    latest.evidence=[...new Set(evidence)];
    latest.scope=[...u];
    if(t===S.SCAN){
     const blocked=u.filter(j=>j!==i&&!b[j]);
     latest.reason+=blocked.length?' '+blocked.map(j=>label(j)+' already sees a '+n+' at '+label(peers[j].find(k=>b[k]===n))).join('. ')+'.':' Every other square in that unit is filled.';
    }
   }
  }
 }
 if(t===S.NAKED_SINGLE)for(const i of cells)if(size(m[i])===1){const [n]=values(m[i]);add([i],label(i)+' has just one remaining candidate, '+n+'.',[i,n])}
 if(t===S.NAKED_SUBSET||t===S.HIDDEN_SUBSET)for(const u of units)for(const k of [2,3,4]){
  const empty=u.filter(i=>m[i]);
  if(empty.length<=k)continue;
  if(t===S.NAKED_SUBSET)for(const group of choose(empty.filter(i=>size(m[i])>=2&&size(m[i])<=k),k)){
   const ns=values(group.reduce((a,i)=>a|m[i],0));
   if(ns.length===k)add(group,'These '+k+' cells must use '+ns.join(', ')+'. Those digits can be erased from other cells in their shared unit.',null,empty.filter(i=>!group.includes(i)).flatMap(i=>ns.map(n=>[i,n])));
  }
  if(t===S.HIDDEN_SUBSET)for(const ns of choose(digits,k)){
   const group=empty.filter(i=>ns.some(n=>has(i,n)));
   if(group.length===k&&ns.every(n=>group.filter(i=>has(i,n)).length>=2))add(group,'Within this unit, '+ns.join(', ')+' appear only in these '+k+' cells. Erase every other candidate from those cells.',null,group.flatMap(i=>values(m[i]).filter(n=>!ns.includes(n)).map(n=>[i,n])));
  }
 }
 if(t===S.POINTING||t===S.BOXLINE)for(const [axis,lines] of [[row,rows],[col,cols]])for(const n of digits){
  if(t===S.POINTING)for(const u of boxes){
   const at=u.filter(i=>has(i,n));
   if(at.length>=2&&at.every(i=>axis(i)===axis(at[0])))add(at,'Every '+n+' in this box lies on one line. That line cannot contain another '+n+' outside the box.',null,lines[axis(at[0])].filter(i=>box(i)!==box(at[0])).map(i=>[i,n]));
  }
  if(t===S.BOXLINE)for(const u of lines){
   const at=u.filter(i=>has(i,n));
   if(at.length>=2&&at.every(i=>box(i)===box(at[0])))add(at,'Every '+n+' on this line lies in one box. Erase '+n+' from the other cells of that box.',null,boxes[box(at[0])].filter(i=>axis(i)!==axis(at[0])).map(i=>[i,n]));
  }
 }
 if(t===S.XWING||t===S.SWORDFISH)for(const [lines,cross,coord] of [[rows,cols,col],[cols,rows,row]])for(const n of digits){
  const k=t===S.XWING?2:3;
  const options=lines.map(u=>u.filter(i=>has(i,n))).filter(a=>a.length>=2&&a.length<=k);
  for(const group of choose(options,k)){
   const at=group.flat(), covering=[...new Set(at.map(coord))];
   if(covering.length!==k)continue;
   const bases=at.map(i=>lines===rows?row(i):col(i));
   add(at,'These '+k+' parallel lines must each place a '+n+' across the same '+k+' crossing lines. Erase '+n+' from the other cells on those crossing lines.',null,covering.flatMap(j=>cross[j]).filter(i=>!bases.includes(lines===rows?row(i):col(i))).map(i=>[i,n]));
  }
 }
 // Skyscraper: two parallel lines where n has exactly two notes each. One end of each shares a crossing line
 // (the floor); the other two ends (the roof) don't. Only one floor square can be n, so a roof square is n,
 // and any square that sees both roof squares can't be n. Both ends lining up would be an X-Wing instead.
 if(t===S.SKYSCRAPER)for(const [lines,coord] of [[rows,col],[cols,row]])for(const n of digits){
  const pairs=lines.map(u=>u.filter(i=>has(i,n))).filter(a=>a.length===2);
  for(const [p,q] of choose(pairs,2))for(const [fa,ra] of [[p[0],p[1]],[p[1],p[0]]])for(const [fb,rb] of [[q[0],q[1]],[q[1],q[0]]]){
   if(coord(fa)!==coord(fb)||coord(ra)===coord(rb))continue;
   add([...p,...q],'Skyscraper on '+n+': one of the roof cells must be '+n+'.',null,peers[ra].filter(i=>peers[rb].includes(i)&&![fa,fb].includes(i)).map(i=>[i,n]));
  }
 }
 // Two-String Kite: a row and a column where n has exactly two notes each. One end of each sits in the same box
 // (the knot), in different squares. Only one knot square can be n, so a free end is n, and any square that
 // sees both free ends can't be n.
 if(t===S.KITE)for(const n of digits){
  const two=us=>us.map(u=>u.filter(i=>has(i,n))).filter(a=>a.length===2);
  for(const R of two(rows))for(const C of two(cols))for(const [ka,ra] of [[R[0],R[1]],[R[1],R[0]]])for(const [kb,cb] of [[C[0],C[1]],[C[1],C[0]]]){
   if(R.some(i=>C.includes(i))||box(ka)!==box(kb)||box(ra)===box(ka)||box(cb)===box(kb))continue;
   add([...R,...C],'Two-String Kite on '+n+': one of the free ends must be '+n+'.',null,peers[ra].filter(i=>peers[cb].includes(i)&&![ka,kb].includes(i)).map(i=>[i,n]));
  }
 }
 // Simple Coloring: for one digit, join its strong links into a chain and color the squares in two alternating
 // colors. One color is the digit, the other isn't. Two squares of one color in the same area: that color is
 // false. A square outside the chain that sees both colors can't be the digit. Chains of 4+ squares only.
 if(t===S.COLORING)for(const n of digits)for(const ch of colourChains(b,m,n)){
  const [A,B]=ch.sides;
  for(const side of [A,B])if(side.some((i,k)=>side.slice(k+1).some(j=>peers[i].includes(j))))
   add(ch.cells,'Simple Coloring on '+n+': two squares of one color share an area, so that color can’t be '+n+'.',null,side.map(i=>[i,n]));
  add(ch.cells,'Simple Coloring on '+n+': these squares see both colors, so they can’t be '+n+'.',null,cells.filter(i=>!ch.cells.includes(i)&&has(i,n)&&A.some(a=>peers[i].includes(a))&&B.some(c=>peers[i].includes(c))).map(i=>[i,n]));
 }
 if(t===S.XYWING)for(const pivot of cells.filter(i=>size(m[i])===2)){
  const wings=peers[pivot].filter(i=>size(m[i])===2&&size(m[i]&m[pivot])===1);
  for(const [a,b] of choose(wings,2)){
   const shared=m[a]&m[b];
   if((m[a]&m[pivot])===(m[b]&m[pivot])||size(shared)!==1||shared&m[pivot])continue;
   const [n]=values(shared);
   add([pivot,a,b],'The pivot at '+label(pivot)+' sees both wings. Either pivot value forces '+n+' into one wing, so any cell seeing both wings can erase '+n+'.',null,peers[a].filter(i=>peers[b].includes(i)).map(i=>[i,n]));
  }
 }
 // XYZ-Wing: a pivot with three notes (x, y, z) and two wings it sees, one with x and z, one with y and z.
 // Whatever the pivot is, z lands in the pivot or a wing, so a square that sees all three can't be z.
 // All three in one area would be a naked triple, so that shape is left to the triple.
 if(t===S.XYZWING)for(const pivot of cells.filter(i=>size(m[i])===3)){
  const wings=peers[pivot].filter(i=>size(m[i])===2&&!(m[i]&~m[pivot]));
  for(const [a,c] of choose(wings,2)){
   if(m[a]===m[c]||(m[a]|m[c])!==m[pivot])continue;
   if(units.some(u=>u.includes(pivot)&&u.includes(a)&&u.includes(c)))continue;
   const [z]=values(m[a]&m[c]);
   add([pivot,a,c],'XYZ-Wing on '+z+': the pivot at '+label(pivot)+' or one of its wings must be '+z+'.',null,peers[pivot].filter(i=>peers[a].includes(i)&&peers[c].includes(i)).map(i=>[i,z]));
  }
 }
 // W-Wing: two squares with the same two notes (x, y) that don't see each other (seeing each other would make a
 // naked pair), and a strong link on y with one end seeing each square. If neither square were x, both would be y,
 // and neither end of the link could be y. So one of them is x, and a square that sees both can't be x.
 if(t===S.WWING){
  const two=cells.filter(i=>size(m[i])===2);
  for(const [a,c] of choose(two,2)){
   if(m[a]!==m[c]||peers[a].includes(c))continue;
   for(const [x,y] of [values(m[a]),values(m[a]).reverse()])for(const u of units){
    const at=u.filter(i=>has(i,y));
    if(at.length!==2||at.includes(a)||at.includes(c))continue;
    for(const [ea,ec] of [at,[at[1],at[0]]]){
     if(!peers[a].includes(ea)||!peers[c].includes(ec))continue;
     add([a,c,ea,ec],'W-Wing on '+x+': the squares at '+label(a)+' and '+label(c)+' are linked by a strong link on '+y+', so one of them is '+x+'.',null,peers[a].filter(i=>peers[c].includes(i)).map(i=>[i,x]));
    }
   }
  }
 }
 // Empty Rectangle: in a box, every note for n sits in one row r plus one column c of the box (with notes off the
 // crossing on both), so the box's n is in r or in c. A strong link on n in a line outside the box, with one end
 // in line with c (or r), puts n at that end or at the far end. The square in r (or c) that the far end sees
 // can't be n: if it were, the far end wouldn't be, the near end would, and the box would have no room for n.
 if(t===S.ER)for(const n of digits)for(const B of boxes){
  const at=B.filter(i=>has(i,n)),bR=[...new Set(B.map(row))],bC=[...new Set(B.map(col))];
  if(at.length<2)continue;
  for(const r of bR)for(const c of bC){
   if(!at.every(i=>row(i)===r||col(i)===c))continue;
   if(!at.some(i=>row(i)===r&&col(i)!==c)||!at.some(i=>col(i)===c&&row(i)!==r))continue;
   // a link along a row outside the box's band, near end in column c: erase in row r, under the far end
   // a link down a column outside the box's stack, near end in row r: erase in column c, beside the far end
   for(const [lines,band,near,far,cross,spot] of [[rows,bR,i=>col(i)===c,bC,col,i=>r*9+col(i)],[cols,bC,i=>row(i)===r,bR,row,i=>row(i)*9+c]])for(const L of lines){
    if(band.includes(lines===rows?row(L[0]):col(L[0])))continue;
    const ends=L.filter(i=>has(i,n));
    if(ends.length!==2)continue;
    for(const [e1,e2] of [ends,[ends[1],ends[0]]]){
     if(!near(e1)||far.includes(cross(e2)))continue;
     add([...at,e1,e2],'Empty Rectangle on '+n+': the box’s '+n+' is in row '+(r+1)+' or column '+(c+1)+', and the strong link puts '+n+' at '+label(e1)+' or '+label(e2)+'.',null,[[spot(e2),n]]);
    }
   }
  }
 }
 return moves;
}
const logicOrder=[S.NAKED_SINGLE,S.HIDDEN_SINGLE,S.POINTING,S.BOXLINE,S.NAKED_SUBSET,S.HIDDEN_SUBSET,S.XWING,S.SKYSCRAPER,S.KITE,S.ER,S.COLORING,S.SWORDFISH,S.XYWING,S.WWING,S.XYZWING];
function apply(b,m,move){
 if(move.put){
  const [i,n]=move.put;b[i]=n;m[i]=0;
  for(const j of peers[i])m[j]&=~bit(n);
 }
 for(const [i,n] of move.cut)m[i]&=~bit(n);
}
function trace(start,ban=-1,order=logicOrder,initial=null){
 const b=[...start],m=initial?[...initial]:candidates(b),steps=[];
 while(b.includes(0)){
  let move;
  for(const t of order){if(t===ban)continue;move=findMoves(b,m,t)[0];if(move)break}
  if(!move)break;
  steps.push(move);apply(b,m,move);
 }
 return {b,m,steps,done:!b.includes(0)};
}
// Merge engine moves that describe the same pattern (same cells, same placement) into one teaching move.
function movesFor(b,m,t){
 const map=new Map();
 for(const mv of findMoves(b,m,t)){
  const k=JSON.stringify([mv.key,mv.put]),e=map.get(k);
  if(e){for(const c of mv.cut)if(!e.cut.some(x=>x[0]===c[0]&&x[1]===c[1]))e.cut.push(c);e.cut.sort((a,b)=>a[0]-b[0]||a[1]-b[1])}
  else map.set(k,{...mv,cut:[...mv.cut]});
 }
 return [...map.values()];
}
// Strong links: a digit with exactly two notes in a row, column or box. One of the two squares must be that digit.
// Returns [{u,n,cells:[a,b]}] for one digit, or for every digit when n is left out.
// Look for a move on these notes that erases this candidate.
function canProveErase(b,m,i,d,onProof){
 for(const t of logicOrder)for(const mv of movesFor(b,m,t)){
  if(mv.cut.some(([j,n])=>j===i&&n===d)){onProof?.(mv);return true}
 }
 return false;
}

function strongLinks(b,m,n=0){
 const out=[];
 for(const d of n?[n]:digits)for(let u=0;u<27;u++){
  if(units[u].some(i=>b[i]===d))continue;
  const cs=units[u].filter(i=>!b[i]&&m[i]&bit(d));
  if(cs.length===2)out.push({u,n:d,cells:cs});
 }
 return out;
}
// Chains for Simple Coloring: each group of squares joined by strong links on digit n, colored in two
// alternating sides. links lists [a,b,unit] in the order the coloring reaches them (for the walkthrough).
function colourChains(b,m,n){
 const L=strongLinks(b,m,n),adj=new Map();
 for(const {u,cells:[a,c]} of L){for(const [x,y] of [[a,c],[c,a]]){if(!adj.has(x))adj.set(x,[]);adj.get(x).push([y,u])}}
 const seen=new Map(),out=[];
 for(const start of [...adj.keys()].sort((x,y)=>x-y)){
  if(seen.has(start))continue;
  const side=new Map([[start,0]]),links=[],q=[start],done=new Set();let odd=false;
  while(q.length){const x=q.shift();for(const [y,u] of adj.get(x)){const id=Math.min(x,y)+'-'+Math.max(x,y);if(!done.has(id)){done.add(id);links.push([x,y,u])}
   if(!side.has(y)){side.set(y,1-side.get(x));q.push(y)}else if(side.get(y)===side.get(x))odd=true}}
  side.forEach((v,k)=>seen.set(k,v));
  const cs=[...side.keys()];
  if(odd||cs.length<4)continue;
  out.push({n,cells:cs,side,links,sides:[cs.filter(i=>!side.get(i)),cs.filter(i=>side.get(i))]});
 }
 return out;
}
// Difficulty rank of each technique id; used to decide which tools a position may assume.
const techRank={[S.SCAN]:1,[S.NAKED_SINGLE]:1,[S.HIDDEN_SINGLE]:1,[S.POINTING]:2,[S.BOXLINE]:2,[S.NAKED_SUBSET]:3,[S.HIDDEN_SUBSET]:4,[S.XWING]:5,[S.SKYSCRAPER]:5.5,[S.KITE]:5.6,[S.ER]:5.7,[S.COLORING]:5.8,[S.SWORDFISH]:6,[S.XYWING]:7,[S.WWING]:7.2,[S.XYZWING]:7.5};
const toolsUpTo=t=>logicOrder.filter(x=>techRank[x]<=techRank[t]);
// Skill map sections, easiest first. Lesson ids index T.
const GROUPS=[['Basics','Fill the easy squares',[S.SCAN,S.CORNER,S.CENTER,S.NOTES,S.NAKED_SINGLE,S.HIDDEN_SINGLE,S.ELIM]],['Intermediate','Patterns in the notes',[S.NAKED_SUBSET,S.HIDDEN_SUBSET,S.POINTING,S.BOXLINE]],['Advanced','Patterns across the board',[S.STRONG,S.XWING,S.SKYSCRAPER,S.KITE,S.ER,S.COLORING,S.SWORDFISH,S.XYWING,S.XYZWING,S.WWING]],['Final step','Everything on one board',[S.TOGETHER]]];
// The order lessons are taken in, as shown on the skill map. Next skill and Continue follow it.
const ORDER=GROUPS.flatMap(g=>g[2]);
// Skills an Apply puzzle may use: the solving techniques taught at or before t on the skill map.
const applyTools=t=>logicOrder.filter(x=>ORDER.indexOf(x)<=ORDER.indexOf(t));
// Notes are stored as differences from the plain candidates of the board.
const decodeNotes=(b,d=[])=>{const m=candidates(b);for(const [i,mask] of d)m[i]=mask;return m};
const encodeNotes=(b,m)=>{const c=candidates(b);return cells.filter(i=>!b[i]&&m[i]!==c[i]).map(i=>[i,m[i]])};
// Search for completed grids to verify uniqueness, check moves in Play and Use it, and deal Spot boards.
function solutions(start,limit=2,shuffle=a=>a){
 const b=[...start],out=[];
 function visit(){
  let best=-1, choices=[];
  for(let i=0;i<81;i++)if(!b[i]){
   let mask=511;for(const j of peers[i])if(b[j])mask&=~bit(b[j]);
   const ns=values(mask);if(!ns.length)return;
   if(best<0||ns.length<choices.length){best=i;choices=ns;if(ns.length===1)break}
  }
  if(best<0){out.push([...b]);return}
  for(const n of shuffle(choices)){b[best]=n;visit();b[best]=0;if(out.length>=limit)return}
 }
 if(!b.some((n,i)=>n&&peers[i].some(j=>b[j]===n)))visit();
 return out;
}
/* ---------- Spot practice: an endless stream of boards made from the catalog's own ones ----------
   A board is a catalog (or mid-Apply) position made new-looking by sudoku symmetries: relabeled digits,
   rows swapped within their band, bands swapped, columns within their stack, stacks swapped, and maybe a
   transpose. The same change goes to the givens, the notes and the move, so the logic is untouched. */
// Skills with spot practice: naked and hidden singles plus every pattern skill (the solving techniques).
const SPOT_SKILLS=logicOrder;
// Skills whose pattern is about one digit: level 1 shows only that digit's notes.
const spotOneDigit=t=>SPOT_ONE_DIGIT.has(t);
function spotRand(seed){let s=(seed>>>0)||1;return n=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s%n}}
const spotSeed=(...xs)=>xs.reduce((h,x)=>Math.imul(h^(x>>>0),16777619)>>>0,2166136261);
function symmetry(seed){
 const r=spotRand(seed),shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=r(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
 // where each row (or column) goes: its band moves as a whole, and it can move within the band
 const lines=()=>{const band=shuf([0,1,2]),inBand=[0,1,2].map(()=>shuf([0,1,2]));return digits.map((_,k)=>3*band[Math.floor(k/3)]+inBand[Math.floor(k/3)][k%3])};
 const R=lines(),C=lines(),flip=r(2)===1,D=[0,...shuf(digits)];
 return {rows:R,cols:C,flip,digit:D,cell:cells.map(i=>flip?C[col(i)]*9+R[row(i)]:R[row(i)]*9+C[col(i)])};
}
const symMask=(S,mask)=>values(mask).reduce((a,n)=>a|bit(S.digit[n]),0);
function symBoard(S,b,m){
 const b2=Array(81).fill(0),m2=Array(81).fill(0);
 for(const i of cells){const j=S.cell[i];b2[j]=b[i]?S.digit[b[i]]:0;m2[j]=symMask(S,m[i]||0)}
 return {b:b2,m:m2};
}
const symMove=(S,mv)=>mv&&{...mv,key:mv.key.map(i=>S.cell[i]),put:mv.put?[S.cell[mv.put[0]],S.digit[mv.put[1]]]:null,cut:mv.cut.map(([i,n])=>[S.cell[i],S.digit[n]])};
const spotEmpty=b=>b.filter(x=>!x).length;
const spotSingles=(b,m)=>movesFor(b,m,S.NAKED_SINGLE).length+movesFor(b,m,S.HIDDEN_SINGLE).length;
// The one digit a level-1 board shows: the pattern's digit.
const spotDigitOf=mv=>mv.put?mv.put[1]:mv.cut[0][1];
// An Empty Rectangle worth teaching: three or more box notes, so the row and column show as an L or a cross
// (its key is the box's notes and the link's two ends).
const erWide=mv=>!!mv&&mv.key.length>=5;
// Is this position a fair spot-practice board for skill t? It has exactly one move of the skill and it erases
// one digit (as the drill boards do); before level 3 it also needs no single first.
function spotFair(t,b,m,early=false){
 const mv=movesFor(b,m,t);
 if(mv.length!==1)return false;
 if(t===S.NAKED_SINGLE)return true;
 if(t===S.HIDDEN_SINGLE)return !movesFor(b,m,S.NAKED_SINGLE).length;
 // an Empty Rectangle box with just two notes (one in its row, one in its column) is too thin to read as a shape
 if(t===S.ER&&!erWide(mv[0]))return false;
 if(!early&&spotSingles(b,m))return false;
 return t===S.NAKED_SUBSET||t===S.HIDDEN_SUBSET||new Set(mv[0].cut.map(c=>c[1])).size===1;
}
// Moving a board through time. Fill squares f with their answer (later in the game: the digit leaves the notes of
// the squares it sees), or blank solved squares z (earlier in the game: they get plain notes back, and their digit
// returns to the notes of the empty squares they see, where it is still possible). The squares are stored one
// character each (SPOT_SQ) in the catalog's spot lists, made offline by tools/build-spot-boards.mjs.
const SPOT_SQ='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#%&()+,-.:;=>?@^_~';
function spotShift(b0,m0,g,f=[],z=[]){
 const b=[...b0],m=[...m0];
 for(const i of f){b[i]=g[i];m[i]=0}
 for(const i of f)for(const j of peers[i])if(!b[j])m[j]&=~bit(g[i]);
 for(const i of z)b[i]=0;
 const cand=candidates(b);
 for(const i of z)m[i]=cand[i];
 for(const i of z)for(const j of peers[i])if(!b[j]&&!z.includes(j))m[j]|=cand[j]&bit(b0[i]);
 return {b,m};
}
// The source positions for each level of one skill.
//   Every board has the pattern (Spot practice asks you to find it), so the catalog's "no move" boards aren't used.
//   Level 1, skills about one digit (spotOneDigit): the later half of the drill and lesson boards (fewest empty
//   squares), shown with one digit's notes. Other skills show
//   every note at every level, so their level 1 is the same boards fast-forwarded: squares filled in as a game
//   goes on, with the move kept and no single left (catalog spot[1]), about 10 fewer empty squares.
//   Level 2: every drill and lesson board, all notes.
//   Level 3: earlier in the game, about 8 more empty squares than level 2 (catalog spot[3]): the drill and lesson
//   boards rewound (solved squares blanked, their notes back), topped up with other skills' boards rewound and
//   Apply puzzles played forward, where this skill has exactly one move. Singles may still
//   be on a level-3 board (not for the singles skills): the question is only about this skill.
//   spot entries are [board, squares]: board is "kind:k" (this skill's) or "skill/kind:k"; squares one character
//   each (SPOT_SQ), filled for level 1 and Apply boards, blanked otherwise. tools/build-spot-boards.mjs makes them.
const spotCache=new Map();
function spotSources(cat,t){
 if(spotCache.has(t))return spotCache.get(t);
 const C=cat[t],read=s=>Array.from(s,Number);
 const mk=(key,b,m)=>({key,b,m,e:spotEmpty(b),move:movesFor(b,m,t)[0]});
 const pos=[...C.drill.map((p,k)=>['drill:'+k,p]),...C.ex.map((p,k)=>['ex:'+k,p])].map(([key,p])=>{const b=read(p.b);return mk(key,b,decodeNotes(b,p.d))});
 const byE=(L,dir=1)=>[...L].sort((a,b)=>dir*(a.e-b.e)||(a.key<b.key?-1:1)),half=Math.ceil(pos.length/2);
 const moved=lv=>{
  const out={pos:[]};
  for(const [key,sq] of C.spot?.[lv]??[]){
   const [u,k]=key.includes('/')?key.split('/'):[t,key],[kind,n]=k.split(':'),p=cat[u][kind][n],b0=read(p.b),m0=decodeNotes(b0,p.d);
   const list=Array.from(sq,c=>SPOT_SQ.indexOf(c)),fwd=lv===1||kind==='apply';
   const {b,m}=fwd?spotShift(b0,m0,solutions(b0,1)[0],list,[]):spotShift(b0,m0,null,[],list);
   // (a board without the move would be from an older build: left out)
   const x=mk((lv===1?'late:':'early:')+key,b,m);
   if(x.move)out.pos.push(x);
  }
  return out;
 };
 // never fewer than 6 boards to pick from
 const fill=(L,from,n)=>{for(const x of from)if(L.length<n&&!L.includes(x))L.push(x);return L};
 const late=spotOneDigit(t)?{pos:[]}:moved(1),early=moved(3);
 const out={
  1:{pos:spotOneDigit(t)?byE(pos).slice(0,half):fill(late.pos,byE(pos),6)},
  2:{pos},
  3:{pos:fill(early.pos,byE(pos,-1),6)}
 };
 spotCache.set(t,out);
 return out;
}
function spotLevel(cat,t,level){return spotSources(cat,t)[level]}
// Board n of skill t's stream at a level. Reproducible: the same (t, level, n, avoid) gives the same board.
// avoid is the source of the board before, so the same source never comes twice in a row.
// About 1 in 4 boards used to have no pattern. That draw is still made, so every other board is the board it always
// was; wasNone marks the rest, so an answer saved on one of those before is skipped (spot.js).
function spotBoard(cat,t,level,n,avoid=''){
 const r=spotRand(spotSeed(t+1,level,n+1,7)),P=spotLevel(cat,t,level).pos;
 const wasNone=r(4)===0;
 let k=r(P.length);if(P[k].key===avoid&&P.length>1)k=(k+1+r(P.length-1))%P.length;
 const s=P[k],S=symmetry(spotSeed(t+1,level,n+1,13)),{b,m}=symBoard(S,s.b,s.m);
 let only=0;
 if(level===1&&spotOneDigit(t))only=S.digit[spotDigitOf(s.move)];
 return {t,level,n,src:s.key,wasNone,b,m,move:symMove(S,s.move),only,sym:S,from:s};
}
