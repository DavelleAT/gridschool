// Solving engine: board helpers, techniques (findMoves), and search.
// No DOM: tools/engine.mjs loads this file in Node for the build tools and tests.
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
// Look for a move on these notes that erases this candidate.
function canProveErase(b,m,i,d,onProof){
 for(const t of logicOrder)for(const mv of movesFor(b,m,t)){
  if(mv.cut.some(([j,n])=>j===i&&n===d)){onProof?.(mv);return true}
 }
 return false;
}

// Strong links: a digit with exactly two notes in a row, column or box. One of the two squares must be that digit.
// Returns [{u,n,cells:[a,b]}] for one digit, or for every digit when n is left out.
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
