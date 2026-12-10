// Verifies every lesson / drill / "no move" / Apply board in js/data.js with the app's own engine.
//   node tests/verify-drills.mjs
import fs from 'node:fs';
import {loadEngine,readCatalog} from '../tools/engine.mjs';

const E=loadEngine();
const {cells,units,peers,bit,values,size,candidates,trace,solutions,logicOrder,movesFor,applyTools,decodeNotes,row,col,box,strongLinks}=E;
const catalog=readCatalog();
const names=['Scanning','Full notes','Naked singles','Hidden singles','Elimination','Naked pairs, triples & quads','Hidden pairs, triples & quads','Pointing','Box/line','X-Wing','Swordfish','XY-Wing','Putting it together','Strong links','Skyscraper','Two-String Kite','Simple Coloring','XYZ-Wing','Corner marks','Center marks','W-Wing','Empty Rectangle'];
// concept lessons with no move of their own: no Apply puzzle. The two notation lessons have no "no move" boards either.
const concept=t=>[13,18,19].includes(t),notation=t=>t===18||t===19;
// "No move" boards are kept only where a yes-or-no Practice question uses them (Full notes, Elimination, Putting it
// together, Strong links); every other skill has none (round 3: Practice never showed them).
const NONE_SKILLS=[1,4,12,13];

// skills whose Apply puzzle is a full mixed solve
const PATTERN=[7,8,5,6,9,14,15,21,16,10,11,17,20];
const failures=[];
const fail=(where,msg)=>failures.push(where+': '+msg);
const read=s=>Array.from(s,Number);
const empties=b=>b.filter(x=>!x).length;
const singles=(b,m)=>movesFor(b,m,2).length+movesFor(b,m,3).length;
const grids=new Map();
const boardsSeen=new Map();

{const C=catalog[16];if(C&&!C.ex.some(p=>{const b=read(p.b),m=decodeNotes(b,p.d),mv=movesFor(b,m,16)[0];return mv&&mv.cut.every(([i])=>mv.key.includes(i))}))fail('Simple Coloring','no lesson example shows the same-color rule')}
// Groups: each group lesson ends its examples with a quad, and its drill boards are about 6 pairs, 6 triples and
// 2 quads (quads are rare in real puzzles).
for(const t of [5,6]){const C=catalog[t];if(!C)continue;const sz=p=>{const b=read(p.b);return movesFor(b,decodeNotes(b,p.d),t)[0]?.key.length};
  if(sz(C.ex[C.ex.length-1])!==4)fail(names[t],'the last lesson example is not a quad');
  if(sz(C.drill[C.drill.length-1])!==2)fail(names[t],'the walkthrough board (last drill board) is not a pair');
  const n=k=>C.drill.filter(p=>sz(p)===k).length;if(Math.abs(n(2)-6)>1||Math.abs(n(3)-6)>1||n(4)<1||n(4)>3)fail(names[t],'drill boards are '+n(2)+' pairs, '+n(3)+' triples, '+n(4)+' quads (want about 6, 6, 2)')}
// Putting it together: What's next? boards spread across the techniques, two at most of any
{const C=catalog[12],by={};C.drill.forEach(p=>by[p.a]=(by[p.a]||0)+1);
  if(Object.values(by).some(n=>n>2)||Object.keys(by).length<10)fail(names[12],'drill boards by technique '+JSON.stringify(by)+' (two at most of any, ten techniques or more)')}
for(let t=0;t<names.length;t++){
  const C=catalog[t];
  if(!C){fail(names[t],'missing from catalog');continue}
  if(C.drill.length<12)fail(names[t],'only '+C.drill.length+' drill boards (need 12+)');
  const nn=C.none?.length??0;
  if(NONE_SKILLS.includes(t)?nn<4:nn)fail(names[t],NONE_SKILLS.includes(t)?'only '+nn+' "no move" boards (need 4+)':'should have no "no move" boards (no question uses them)');
  if(C.ex.length<3)fail(names[t],'only '+C.ex.length+' lesson examples (need 3)');
  // Strong links, Corner marks and Center marks are concept lessons: no move, so no Apply puzzle
  if(concept(t)?C.apply.length:C.apply.length<1)fail(names[t],concept(t)?'should have no Apply position':'no Apply position');
  for(const kind of ['ex','drill','none','apply'])(C[kind]??[]).forEach((p,k)=>{
    const where=names[t]+' '+kind+' #'+k;
    const b=read(p.b);
    // one solution, and every board's grid appears exactly once in the whole catalog
    const sols=solutions(b,2);
    if(sols.length!==1){fail(where,sols.length+' solutions');return}
    const g=sols[0].join('');
    if(grids.has(g))fail(where,'reuses the puzzle of '+grids.get(g));else grids.set(g,where);
    if(boardsSeen.has(p.b))fail(where,'same board as '+boardsSeen.get(p.b));else boardsSeen.set(p.b,where);
    const e=empties(b);
    if(kind==='apply'){if(PATTERN.includes(t)?e<35||e>55:t!==1&&(e<10||e>20))fail(where,e+' empty squares (Apply needs '+(PATTERN.includes(t)?'35-55':'10-20')+')')}
    else if(e<25)fail(where,'near-solved: only '+e+' empty squares');
    const m=t<=1||notation(t)?candidates(b):decodeNotes(b,p.d);
    if(m.some((x,i)=>!b[i]&&(x&~candidates(b)[i])))fail(where,'notes contain a digit that is already blocked');
    if(m.some((x,i)=>!b[i]&&!x))fail(where,'an empty square has no notes');
    // notes never remove the real answer
    if(m.some((x,i)=>!b[i]&&!(x&bit(sols[0][i]))))fail(where,'notes have erased the correct digit');

    if(kind==='apply'){
      if(t===0&&!trace(b,-1,[0]).done)fail(where,'not solvable by scanning alone');
      if(t===1){const n=units[18+p.x].filter(i=>!b[i]).length;if(n<3||n>5)fail(where,'box has '+n+' empty squares')}
      if(t===4&&!trace(b,-1,[2,3],m).done)fail(where,'not solvable with singles');
      if([2,3].includes(t)){
        if(!trace(b,-1,[2,3],m).done)fail(where,'cannot be finished with singles');
        if(trace(b,-1,[t===2?3:2],m).done)fail(where,'does not actually require '+names[t]);
      }
      // Apply rule for patterns: a real solve from plain notes. The skills taught up to this one (skill map order)
      // finish it, it can't be done without this one, this one is used at least twice (different patterns), and
      // except for Naked groups, Pointing and Box/line at least one other non-single technique is used too.
      if(PATTERN.includes(t)){
        if(p.d.length)fail(where,'starts with edited notes (should be plain notes from the givens)');
        const tools=applyTools(t),tr=trace(b,-1,tools,m);
        if(!tr.done)fail(where,'cannot be finished with the skills taught up to '+names[t]);
        else{
          if(trace(b,-1,tools.filter(x=>x!==t),m).done)fail(where,'can be finished without '+names[t]);
          const uses=new Set(tr.steps.filter(x=>x.t===t).map(x=>JSON.stringify(x.key))).size;
          if(t===21&&k===0&&!tr.steps.some(x=>x.t===21&&E.erWide(x)))fail(where,'the first Empty Rectangle puzzle only has two-note boxes');
          if(uses<2)fail(where,names[t]+' is used '+uses+' time(s) (need 2+)');
          if(![5,7,8].includes(t)&&!tr.steps.some(x=>![2,3,t].includes(x.t)))fail(where,'no other technique besides singles and '+names[t]);
        }
      }
      if(t===12){const tr=trace(b,-1,logicOrder,m);if(!tr.done||!tr.steps.some(s=>![2,3].includes(s.t)))fail(where,'does not need anything beyond singles')}
      return;
    }
    const positive=kind!=='none';
    if(t===0){
      const u=units[p.u],open=u.filter(i=>!b[i]&&candidates(b)[i]&bit(p.n));
      if(u.some(i=>b[i]===p.n))fail(where,'the digit is already in the unit');
      if(u.filter(i=>!b[i]).length<4)fail(where,'unit has fewer than 4 empty squares');
      if(positive&&open.length!==1)fail(where,'expected exactly one open square, found '+open.length);
      if(!positive&&open.length<2)fail(where,'"no move" board actually has a single open square');
    }
    if(t===1){
      const c=values(candidates(b)[p.i]);
      if(b[p.i])fail(where,'target square is filled');
      if(c.length<2||c.length>4)fail(where,'target has '+c.length+' candidates');
      if(kind==='drill'){
        const uniq=[1,2,3,4,5,6,7,8,9].filter(d=>!c.includes(d)&&[row(p.i),9+col(p.i),18+box(p.i)].filter(u=>units[u].some(j=>j!==p.i&&b[j]===d)).length===1);
        if(!uniq.length)fail(where,'no digit is ruled out by exactly one area (needed for "Explain it")');
      }
    }
    if(t===2){
      const n=movesFor(b,m,2).length;
      if(positive&&n!==1)fail(where,n+' naked singles (need exactly 1)');
      if(!positive&&n)fail(where,'"no move" board has a naked single');
    }
    if(t===3){
      const ns=movesFor(b,m,2).length,hs=movesFor(b,m,3).length;
      if(positive&&(ns||hs!==1))fail(where,'expected 0 naked + 1 hidden single, found '+ns+' + '+hs);
      if(!positive&&(ns||hs))fail(where,'"no move" board has a single');
    }
    if(t===4){
      const n=p.n,i=p.i;
      if(b[i]||!(candidates(b)[i]&bit(n))||sols[0][i]!==n)fail(where,'placed digit is not correct');
      const stale=peers[i].filter(j=>m[j]&bit(n));
      if(positive&&stale.length<3)fail(where,'only '+stale.length+' notes to erase');
      if(!positive&&!stale.length)fail(where,'none board has nothing to clean even before cleaning');
    }
    if(t>=5&&t<=11||t>=14&&t<=17||t===20||t===21){
      const n=movesFor(b,m,t).length;
      if(positive&&n!==1)fail(where,n+' '+names[t]+' patterns (need exactly 1)');
      if(positive&&singles(b,m))fail(where,'singles are still available, so the technique is not needed yet');
      if(!positive&&n)fail(where,'"no move" board has a '+names[t]+' move');
      if(positive){const mv=movesFor(b,m,t)[0];if(mv.cut.some(([i,d])=>sols[0][i]===d))fail(where,'move erases a correct digit (engine bug)')}
      if(positive&&t!==6&&t!==5&&new Set(movesFor(b,m,t)[0].cut.map(c=>c[1])).size>1)fail(where,'the move erases more than one digit (two patterns on the same squares), so the explanation would only cover one')
    }
    // Empty Rectangle: three or more box notes, so the box's row and column read as an L or a cross
    if(t===21&&positive&&!E.erWide(movesFor(b,m,21)[0]))fail(where,'the box has just two notes (needs three or more, an L or a cross)');
    // Simple Coloring: short chains (8 squares at most) and one rule per board, so the walkthrough stays readable.
    if(t===16&&positive){const mv=movesFor(b,m,16)[0],inC=mv.cut.filter(([i])=>mv.key.includes(i)).length;
      if(mv.key.length>8)fail(where,'chain has '+mv.key.length+' squares (8 at most)');
      if(inC&&inC!==mv.cut.length)fail(where,'board uses both coloring rules at once')}
    if(t===13){
      const u=units[p.u],open=u.filter(i=>!b[i]&&m[i]&bit(p.n));
      if(u.some(i=>b[i]===p.n))fail(where,'the digit is already in the area');
      if(u.filter(i=>!b[i]).length<4)fail(where,'area has fewer than 4 empty squares');
      const link=strongLinks(b,m,p.n).some(L=>L.u===p.u);
      if(positive&&(open.length!==2||!link))fail(where,'expected a strong link (2 notes), found '+open.length+' notes');
      if(!positive&&(open.length!==3||link))fail(where,'"no" board ("Is this a strong link?") should have 3 notes, found '+open.length);
      if(open.length&&!open.some(i=>sols[0][i]===p.n))fail(where,'none of the notes is the real '+p.n);
    }
    // Corner marks: in box u the digit n has two or three spots, and they really are the only ones: every other empty
    // square in the box sees a placed n. Once n lands on square i (outside the box, n in the solution), one spot is
    // left, and it is the box's n.
    if(t===18){
      const u=units[p.u],n=p.n,cand=candidates(b),open=u.filter(i=>!b[i]&&cand[i]&bit(n));
      if(p.u<18||p.u>26)fail(where,'not a box');
      if(u.some(i=>b[i]===n))fail(where,'the digit is already in the box');
      if(open.length<2||open.length>3)fail(where,open.length+' spots (need 2 or 3)');
      if(u.some(i=>!b[i]&&!open.includes(i)&&!peers[i].some(j=>b[j]===n)))fail(where,'a square left out of the marks can still take the digit');
      if(open.some(i=>peers[i].some(j=>b[j]===n)))fail(where,'a marked square already sees the digit');
      if(u.filter(i=>!b[i]).length<open.length+2)fail(where,'too few empty squares in the box to scan');
      if(b[p.i]||box(p.i)===p.u-18||sols[0][p.i]!==n)fail(where,'the landing square is not an empty square outside the box whose answer is the digit');
      const left=open.filter(i=>!peers[p.i].includes(i));
      if(left.length!==1||sols[0][left[0]]!==n)fail(where,'after the landing '+left.length+' spots are left (need exactly 1, the answer)');
      if(kind==='drill'&&k===C.drill.length-1&&!(open.length===2&&(row(open[0])===row(open[1])||col(open[0])===col(open[1]))))fail(where,'the walkthrough board needs its two spots in one row or column');
    }
    // Center marks: square i can only be two or three digits, and the marks are every one of them: each digit left
    // out is already in its row, column or box, and none of the marks is. The landing squares see i, hold their digit
    // in the solution, and leave just i's answer.
    if(t===19){
      const i=p.i,ns=values(candidates(b)[i]);
      if(b[i])fail(where,'the square is filled');
      if(ns.length<2||ns.length>3)fail(where,ns.length+' digits left (need 2 or 3)');
      for(let d=1;d<=9;d++){const seen=peers[i].some(j=>b[j]===d);if(seen===ns.includes(d))fail(where,d+(seen?' is a mark but already in the row, column or box':' is left out of the marks but nothing blocks it'))}
      if(!ns.includes(sols[0][i]))fail(where,'the answer is not one of the marks');
      const J=p.j||[];
      if(J.length!==ns.length-1||new Set(J.map(x=>x[1])).size!==J.length)fail(where,'needs one landing per digit that isn’t the answer');
      for(const [j,d] of J)if(b[j]||!peers[i].includes(j)||sols[0][j]!==d||!ns.includes(d)||d===sols[0][i])fail(where,'landing '+j+':'+d+' is not an empty square that sees it and holds a mark that isn’t the answer');
      const left=ns.filter(d=>!J.some(x=>x[1]===d));
      if(left.length!==1||left[0]!==sols[0][i])fail(where,'after the landings '+left.join(',')+' left (need just the answer)');
      if(kind==='drill'&&k===C.drill.length-1&&!(ns.length===2&&peers[i].some(j=>!b[j]&&candidates(b)[j]===candidates(b)[i])))fail(where,'the walkthrough board needs a partner square with the same two digits');
    }
    if(t===12){
      if(positive){
        const live=logicOrder.filter(k=>movesFor(b,m,k).length);
        if(live.length!==1||live[0]!==p.a)fail(where,'expected only technique '+p.a+', live: '+live.join(','));
        else if(movesFor(b,m,p.a).length!==1)fail(where,'answer technique has more than one move');
      }else if(!singles(b,m))fail(where,'"no move" board should still have a single');
    }
  });
}
// Spot practice lists (made by tools/build-spot-boards.mjs): every board has its skill's pattern, since Spot
// practice and Keep sharp ask you to find it. None comes from the skill's own "no move" boards, and each one,
// moved through time, still has exactly one instance of the pattern.
let spotChecked=0;
for(const t of E.SPOT_SKILLS)for(const lv of ['1','3'])for(const [key,sq] of catalog[t].spot?.[lv]??[]){
  const where=names[t]+' spot L'+lv+' '+key;spotChecked++;
  if(/(^|\/)none:/.test(key)){fail(where,'a "no move" board in a Spot practice list');continue}
  const [u,k]=key.includes('/')?key.split('/'):[t,key],[kind,n]=k.split(':'),p=catalog[u]?.[kind]?.[n];
  if(!p){fail(where,'source board missing');continue}
  const b0=read(p.b),m0=decodeNotes(b0,p.d),list=Array.from(sq,c=>E.SPOT_SQ.indexOf(c));
  const {b,m}=lv==='1'||kind==='apply'?E.spotShift(b0,m0,solutions(b0,1)[0],list,[]):E.spotShift(b0,m0,null,[],list);
  const mv=movesFor(b,m,t).length;
  if(mv!==1)fail(where,mv+' instances of the pattern (need exactly 1)');
  if(t===21&&mv===1&&!E.erWide(movesFor(b,m,t)[0]))fail(where,'the box has just two notes (needs three or more, an L or a cross)');
}
if(spotChecked<200)fail('Spot practice lists','only '+spotChecked+' boards');
// Watch boards (tools/build-watch.mjs): a real triple, then a real quad, for each group lesson's walkthrough. The
// group is the easiest move on the board, the only one of its kind, and erases something; the naked triple is the
// shape where no square holds all three digits.
let watchChecked=0;
for(const t of [5,6]){const W=catalog[t].watch;
  if(!W||W.length!==2){fail(names[t],'needs two Watch boards (a triple and a quad)');continue}
  W.forEach((p,k)=>{const where=names[t]+' watch #'+k,size=k+3,b=read(p.b),m=decodeNotes(b,p.d);watchChecked++;
    const sols=solutions(b,2);if(sols.length!==1){fail(where,sols.length+' solutions');return}
    const g=sols[0].join('');if(grids.has(g))fail(where,'reuses the puzzle of '+grids.get(g));else grids.set(g,where);
    if(boardsSeen.has(p.b))fail(where,'same board as '+boardsSeen.get(p.b));else boardsSeen.set(p.b,where);
    if(empties(b)<25)fail(where,'near-solved');
    if(m.some((x,i)=>!b[i]&&(!x||x&~candidates(b)[i]||!(x&bit(sols[0][i])))))fail(where,'notes are wrong');
    const first=logicOrder.map(x=>movesFor(b,m,x)[0]).find(Boolean),mv=movesFor(b,m,t);
    if(!first||first.t!==t||first.key.length!==size)fail(where,'the easiest move is not a '+['','','pair','triple','quad'][size]);
    if(mv.length!==1||!mv[0].cut.length)fail(where,mv.length+' groups (need exactly 1, erasing something)');
    if(t===5&&size===3&&mv[0]){const ps=mv[0].key.map(i=>values(m[i]).join());if(!ps.every(x=>x.length===3)||new Set(ps).size!==3)fail(where,'the triple is not the two-digits-each shape: '+ps.join(' | '))}
  })}
const total=Object.values(catalog).reduce((a,C)=>a+C.ex.length+C.drill.length+(C.none?.length??0)+C.apply.length+(C.watch?.length??0),0);
if(failures.length){console.log('FAILED ('+failures.length+'):\n - '+failures.join('\n - '));process.exit(1)}
console.log('All '+total+' boards verified: unique solutions, distinct puzzles, intended move present and unique, "no move" boards have no move, Apply positions require their technique. All '+spotChecked+' Spot practice list boards have their pattern, exactly once, and none is a "no move" board.');
