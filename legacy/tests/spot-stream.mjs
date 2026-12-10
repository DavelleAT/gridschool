// Spot practice boards: the stream makes new-looking boards from catalog positions with sudoku symmetries.
// For a large sample per skill and level, checks every board the app would show. Every board has the pattern
// (Spot practice and Keep sharp ask you to find it): exactly one instance, no "no pattern" boards.
//   node tests/spot-stream.mjs
import fs from 'node:fs';
import {loadEngine,readCatalog} from '../tools/engine.mjs';

const E=loadEngine();
const {cells,units,row,col,box,bit,values,candidates,solutions,movesFor,decodeNotes,SPOT_SKILLS,spotOneDigit,symmetry,symBoard,symMove,spotLevel,spotBoard,spotEmpty}=E;
const cat=readCatalog();
const names={2:'Naked singles',3:'Hidden singles',5:'Naked groups',6:'Hidden groups',7:'Pointing',8:'Box/line',9:'X-Wing',10:'Swordfish',11:'XY-Wing',14:'Skyscraper',15:'Two-String Kite',16:'Simple Coloring',17:'XYZ-Wing',20:'W-Wing',21:'Empty Rectangle'};
const PER=Number(process.argv[2])||100;
const failures=[];let checked=0;
const fail=(where,msg)=>{if(failures.length<60)failures.push(where+': '+msg);else failures.length++};
const singles=(b,m)=>movesFor(b,m,2).length+movesFor(b,m,3).length;
const set=a=>JSON.stringify([...a].map(x=>JSON.stringify(x)).sort());
const sameMove=(a,b)=>!!a&&!!b&&set(a.key)===set(b.key)&&JSON.stringify(a.put)===JSON.stringify(b.put)&&set(a.cut)===set(b.cut);

// 1. The symmetries themselves: a bijection on squares and digits that keeps rows, columns and boxes together.
let kinds={flip:0,bandSwap:0,rowSwap:0,stackSwap:0,colSwap:0};
for(let seed=1;seed<=400;seed++){
  const S=symmetry(seed);
  if(new Set(S.cell).size!==81)fail('symmetry '+seed,'squares are not a one-to-one map');
  if(new Set(S.digit.slice(1)).size!==9||S.digit.slice(1).some(d=>d<1||d>9))fail('symmetry '+seed,'digits are not a relabeling');
  // squares sharing a row, column or box still share one afterwards (so peers stay peers)
  for(let i=0;i<81;i+=7)for(let j=0;j<81;j+=5){const was=row(i)===row(j)||col(i)===col(j)||box(i)===box(j),a=S.cell[i],b=S.cell[j],now=row(a)===row(b)||col(a)===col(b)||box(a)===box(b);if(was!==now){fail('symmetry '+seed,'squares '+i+' and '+j+' stop (or start) seeing each other');break}}
  if(S.flip)kinds.flip++;
  const bands=[0,3,6].map(r=>Math.floor(S.rows[r]/3));if(bands.join()!=='0,1,2')kinds.bandSwap++;
  if(S.rows.some((r,k)=>r%3!==k%3))kinds.rowSwap++;
  const stacks=[0,3,6].map(c=>Math.floor(S.cols[c]/3));if(stacks.join()!=='0,1,2')kinds.stackSwap++;
  if(S.cols.some((c,k)=>c%3!==k%3))kinds.colSwap++;
}
for(const [k,n] of Object.entries(kinds))if(n<50)fail('symmetries','only '+n+' of 400 use a '+k);

// 2. Every board in a long stream of each skill at each level.
const stats=[];
for(const t of SPOT_SKILLS){
  const was={1:0,2:0,3:0},empt={1:0,2:0,3:0};
  for(const level of [1,2,3]){
    let prev='';
    for(let n=0;n<PER;n++){
      const B=spotBoard(cat,t,level,n,prev),where=names[t]+' L'+level+' #'+n+' ('+B.src+')';
      checked++;
      if(B.src===prev)fail(where,'same source as the board before');
      const again=spotBoard(cat,t,level,n,prev);
      if(again.src!==B.src||again.b.join('')!==B.b.join('')||again.m.join()!==B.m.join())fail(where,'not reproducible');
      prev=B.src;
      if('none' in B)fail(where,'the board still says whether it has a pattern');
      if(!B.move){fail(where,'no pattern');continue}
      was[level]+=B.wasNone?1:0;empt[level]+=spotEmpty(B.b);
      const {b,m}=B,from=B.from;
      // one solution, and it is the source's solution put through the same symmetry
      const sols=solutions(b,2);
      if(sols.length!==1){fail(where,sols.length+' solutions');continue}
      const src=solutions(from.b,1)[0],mapped=Array(81);for(const i of cells)mapped[B.sym.cell[i]]=B.sym.digit[src[i]];
      if(mapped.join('')!==sols[0].join(''))fail(where,'the solution does not follow the symmetry');
      // notes: only possible digits, never the answer erased, no empty square without notes
      const cand=candidates(b);
      if(m.some((x,i)=>!b[i]&&(x&~cand[i])))fail(where,'notes contain a digit that is already blocked');
      if(m.some((x,i)=>!b[i]&&!x))fail(where,'an empty square has no notes');
      if(m.some((x,i)=>!b[i]&&!(x&bit(sols[0][i]))))fail(where,'notes have erased the correct digit');
      // the source still checks out, and the symmetry maps its notes and move
      const back=symBoard(B.sym,from.b,from.m);if(back.b.join('')!==b.join('')||back.m.join()!==m.join())fail(where,'board and notes do not follow the symmetry');
      const mv=movesFor(b,m,t);
      {
        if(mv.length!==1){fail(where,mv.length+' moves (need exactly 1)');continue}
        if(!sameMove(mv[0],B.move))fail(where,'the move found is not the source move put through the symmetry');
        if(!sameMove(symMove(B.sym,from.move),mv[0]))fail(where,'symMove does not map the source move');
        if(mv[0].cut.some(([i,d])=>sols[0][i]===d))fail(where,'move erases a correct digit');
        if(mv[0].put&&sols[0][mv[0].put[0]]!==mv[0].put[1])fail(where,'move places a wrong digit');
        if(t===3&&movesFor(b,m,2).length)fail(where,'hidden-singles board has a naked single');
        if(![2,3,5,6].includes(t)&&new Set(mv[0].cut.map(c=>c[1])).size>1)fail(where,'move erases more than one digit');
        // before level 3 the skill is what you need next: no single on the board
        if(level<3&&![2,3].includes(t)&&singles(b,m))fail(where,'singles are still available');
      }
      // level 1 on one-digit skills shows that digit's notes only: the answer must be the same on that view
      if(level===1&&spotOneDigit(t)){
        if(!B.only){fail(where,'level 1 board has no digit to show');continue}
        const d=B.only,view=m.map(x=>x&bit(d));
        if(!m.some(x=>x&bit(d)))fail(where,'the shown digit has no notes');
        // hidden singles: on that view, a lone note of the digit in a row, column or box that still needs it
        const lone=units.filter(u=>!u.some(i=>b[i]===d)).map(u=>u.filter(i=>view[i])).filter(a=>a.length===1).map(a=>a[0]);
        const vm=t===3?[...new Set(lone)].map(i=>({key:[i],put:[i,d],cut:[]})):movesFor(b,view,t);
        if(!(vm.length===1&&sameMove(vm[0],mv[0])))fail(where,'the one-digit view changes the answer ('+vm.length+' moves)');
      }else if(B.only)fail(where,'only one digit shown outside level 1');
    }
  }
  const mean=l=>empt[l]/PER;
  // level 3 is its own set of boards (rewound or played forward, not level 2's), plenty of them, clearly earlier
  const L2=spotLevel(cat,t,2),L3=spotLevel(cat,t,3),src=L=>L.pos,avgE=L=>src(L).reduce((a,x)=>a+x.e,0)/src(L).length;
  const want=t===3?12:15;
  if(L3.pos.length<want)fail(names[t]+' L3','only '+L3.pos.length+' pattern boards (want '+want+')');
  for(const l of [1,2,3]){const L=spotLevel(cat,t,l);if(Object.keys(L).join()!=='pos')fail(names[t]+' L'+l,'has boards other than pattern boards: '+Object.keys(L).join());if(L.pos.length<9)fail(names[t]+' L'+l,'only '+L.pos.length+' boards (want 9+ for variety)');if(L.pos.some(x=>!x.move))fail(names[t]+' L'+l,'a source has no pattern')}
  if(src(L3).some(x=>!x.key.startsWith('early:')))fail(names[t]+' L3','uses a level-2 board as it is');
  if(new Set(src(L3).map(x=>x.b.join('')+x.m.join())).size!==src(L3).length)fail(names[t]+' L3','two boards are the same');
  if(avgE(L3)<avgE(L2)+(t===3?5:8))fail(names[t]+' L3','not clearly earlier: '+avgE(L3).toFixed(1)+' empty squares on average, level 2 has '+avgE(L2).toFixed(1));
  // skills that show every note on level 1 get later boards there instead: clearly fewer empty squares
  if(!spotOneDigit(t)){const L1=spotLevel(cat,t,1);if(src(L1).filter(x=>x.key.startsWith('late:')).length<12)fail(names[t]+' L1','fewer than 12 fast-forwarded boards');if(avgE(L1)>avgE(L2)-6)fail(names[t]+' L1','not clearly later: '+avgE(L1).toFixed(1)+' empty squares on average, level 2 has '+avgE(L2).toFixed(1))}
  if(!(mean(1)<mean(2)&&mean(2)<mean(3)))fail(names[t],'levels are not later-to-earlier in the game (mean empty squares '+[1,2,3].map(l=>mean(l).toFixed(1)).join(', ')+')');
  // the draw that used to make about 1 in 4 boards "no pattern" is still made (so other boards stay the same)
  for(const l of [1,2,3]){const r=was[l]/PER;if(r<.12||r>.4)fail(names[t]+' L'+l,Math.round(r*100)+'% marked as once without a pattern (want about 1 in 4)')}
  stats.push(names[t]+' '+[1,2,3].map(l=>'L'+l+': '+spotLevel(cat,t,l).pos.length+' sources, '+mean(l).toFixed(0)+' empty').join(' · '));
}
if(failures.length){console.log('FAILED ('+failures.length+'):\n - '+failures.join('\n - '));process.exit(1)}
console.log(stats.join('\n'));
console.log('All '+checked+' spot practice boards verified ('+SPOT_SKILLS.length+' skills x 3 levels x '+PER+'): one solution that follows the symmetry, notes intact, every board has the pattern, once: the source move moved and the only one for the skill; no source twice in a row; at least 9 sources per level; level 3 has at least 15 (hidden singles 12), all rewound or played forward and clearly earlier; level 1 of the all-notes skills is clearly later.');
