// Boards for the two notation lessons, Corner marks (18) and Center marks (19), from freshly generated puzzles.
// Each board is a mid-game position (30-50 empty squares) from its own puzzle (no solution grid is shared with the
// rest of the catalog or the Play library). Output: tools/catalog.json (entries 18 and 19), then run
// tools/inject-catalog.mjs to write js/data.js.
//   node tools/build-marks.mjs [seed]
//
// Corner marks: {b, u, n, i}. In box u (a unit index, 18-26) the digit n has two or three spots left, going by the
//   placed digits alone. i is an empty square outside the box whose answer is n: once n lands there, exactly one
//   spot is left (the box's n). Practice asks you to mark the spots, then to place the n once it lands.
// Center marks: {b, i, j}. Square i can only be two or three digits, going by its row, column and box. j lists the
//   digits that land later, [[square, digit], ...]: each square sees i and holds that digit in the solution, and
//   after them one digit is left for i (its answer).
// The last drill board of each is the walkthrough's: corner's two spots sit in one row or column (the Pointing
// preview) and another box still has four or more spots for the digit (the look-alike); center's square has a
// partner in one of its areas with the same two digits (the Naked pairs preview).
import fs from 'node:fs';
import path from 'node:path';
import {loadEngine,root} from './engine.mjs';

const E=loadEngine();
const {cells,row,col,box,units,peers,bit,values,size,candidates,solutions,logicOrder,movesFor,apply}=E;
const NEED={ex:3,drill:14};
const outPath=path.join(root,'tools/catalog.json');
const cat=JSON.parse(fs.readFileSync(outPath,'utf8'));
const used=new Set();
for(const t in cat)if(!['18','19'].includes(t))for(const k in cat[t])for(const p of cat[t][k])if(p.g)used.add(p.g);
const play=JSON.parse(fs.readFileSync(path.join(root,'tools/play-puzzles.json'),'utf8'));
for(const L of Object.values(play))for(const c of L){const s=solutions([...c.p].map(Number),1)[0];if(s)used.add(s.join(''))}

let s=Number(process.argv[2]||20261203)>>>0;
const rand=()=>{s|=0;s=s+0x6D2B79F5|0;let x=Math.imul(s^s>>>15,1|s);x=x+Math.imul(x^x>>>7,61|x)^x;return((x^x>>>14)>>>0)/4294967296};
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const pick=a=>a[Math.floor(rand()*a.length)];
const str=b=>b.join('');
const empties=b=>b.filter(x=>!x).length;
function genPuzzle(){
  const full=solutions(Array(81).fill(0),1,shuffle)[0];
  const b=[...full];
  for(const c of shuffle(cells)){const v=b[c];b[c]=0;if(solutions(b,2).length!==1)b[c]=v}
  return {b,full};
}
// Positions along a plain solve, 30-50 empty squares.
function positions(start){
  const b=[...start],m=candidates(b),out=[];
  for(let g=0;g<200&&b.includes(0);g++){
    const e=empties(b);
    if(e>=30&&e<=50)out.push([...b]);
    let mv=null;for(const t of logicOrder){mv=movesFor(b,m,t)[0];if(mv)break}
    if(!mv)break;
    apply(b,m,mv);
  }
  return out;
}
// Corner marks: every (box, digit) with 2 or 3 spots, a landing square that leaves one, and enough to scan
// (the box has at least two more empty squares than spots, and two or more placed digits block squares).
function cornerOptions(b,full){
  const cand=candidates(b),out=[];
  for(let u=18;u<27;u++)for(let n=1;n<=9;n++){
    const U=units[u];
    if(U.some(i=>b[i]===n))continue;
    const blank=U.filter(i=>!b[i]),open=blank.filter(i=>cand[i]&bit(n));
    if(open.length<2||open.length>3||blank.length<open.length+2)continue;
    const blockers=new Set(blank.filter(i=>!open.includes(i)).flatMap(i=>peers[i].filter(j=>b[j]===n)));
    if(blockers.size<2)continue;
    const lands=cells.filter(i=>!b[i]&&box(i)!==u-18&&full[i]===n&&open.filter(c=>!peers[i].includes(c)).length===1&&open.some(c=>peers[i].includes(c)));
    if(!lands.length)continue;
    const aligned=open.length===2&&(row(open[0])===row(open[1])||col(open[0])===col(open[1]));
    const wide=[...Array(9).keys()].some(x=>{const V=units[18+x];return 18+x!==u&&!V.some(i=>b[i]===n)&&V.filter(i=>!b[i]&&cand[i]&bit(n)).length>=4});
    out.push({p:{b:str(b),u,n,i:pick(lands)},k:open.length,aligned,wide});
  }
  return out;
}
// Center marks: every square with 2 or 3 digits left that has a landing square for each digit that isn't its answer.
function centerOptions(b,full){
  const cand=candidates(b),out=[];
  for(const i of cells){
    if(b[i]||size(cand[i])<2||size(cand[i])>3)continue;
    const others=values(cand[i]).filter(d=>d!==full[i]),j=[];
    for(const d of others){const at=peers[i].filter(x=>!b[x]&&full[x]===d);if(!at.length)break;j.push([pick(at),d])}
    if(j.length!==others.length)continue;
    // a partner with the same two digits in one of its areas (for the Naked pairs preview)
    const pair=size(cand[i])===2&&peers[i].some(x=>!b[x]&&cand[x]===cand[i]);
    out.push({p:{b:str(b),i,j},k:size(cand[i]),pair});
  }
  return out;
}
const want={18:{ex:[],drill:[]},19:{ex:[],drill:[]}};
// 3-spot (3-digit) boards: about one in four, never the walkthrough board or the first example
const slots=t=>[...Object.entries(NEED).flatMap(([k,n])=>Array.from({length:n},(_,j)=>[k,j]))].filter(([k,j])=>!want[t][k][j]);
const kOk=(k,j,x)=>x.k===2||(k==='drill'&&j%4===2)||(k==='ex'&&j===2);
let puzzles=0;
const t0=Date.now();
while([18,19].some(t=>slots(t).length)&&Date.now()-t0<20*60000){
  const {b:start,full}=genPuzzle();const g=str(full);
  if(used.has(g))continue;
  puzzles++;
  const pos=shuffle(positions(start));
  let took=false;
  for(const t of shuffle([18,19])){
    if(took)break;
    const open=slots(t);if(!open.length)continue;
    for(const b of pos){
      const opts=t===18?cornerOptions(b,full):centerOptions(b,full);
      for(const [k,j] of open){
        const last=k==='drill'&&j===NEED.drill-1;
        const fit=opts.filter(x=>kOk(k,j,x)&&(!last||(t===18?x.aligned&&x.wide:x.pair)));
        // spread the boxes and digits around
        const fresh=fit.filter(x=>t!==18||!want[t].drill.concat(want[t].ex).some(y=>y&&y.u===x.p.u&&y.n===x.p.n));
        const x=pick(fresh.length?fresh:fit);
        if(!x)continue;
        want[t][k][j]={...x.p,g};used.add(g);took=true;break;
      }
      if(took)break;
    }
  }
  if(puzzles%20===0)console.log(puzzles+' puzzles, open: 18 '+slots(18).length+', 19 '+slots(19).length);
}
for(const t of [18,19]){
  if(slots(t).length)throw new Error('could not fill lesson '+t);
  cat[t]={ex:want[t].ex,drill:want[t].drill,none:[],apply:[]};
}
fs.writeFileSync(outPath,JSON.stringify(cat));
console.log('done after '+puzzles+' puzzles: corner '+cat[18].drill.length+'+'+cat[18].ex.length+', center '+cat[19].drill.length+'+'+cat[19].ex.length);
