// Spot practice boards that move the catalog's drill boards through time (spotShift in js/core/spot-stream.js).
//   Level 3, every skill: "rewind" each drill and lesson board. Blank solved squares (one, or two at once when one
//   alone won't do), in a seeded random order, keeping a step only if the board still has one solution, every
//   blank square has at least two notes, and the skill's move is still the same single move (same squares, same
//   placement). Stops at REWIND empty squares.
//   Every board has the pattern: Spot practice asks you to find it, so there are no "no pattern" boards.
//   Level 1, skills whose level 1 shows every digit's notes (not spotOneDigit): "fast-forward" the same boards
//   the way a game goes on. Fill an empty square the move doesn't use, then every single that leaves (except
//   the move's own square), keeping it only if the move is still the only one and no other single is left.
//   Stops at FORWARD empty squares.
// The result is a list of squares per board (one character each, SPOT_SQ), written to tools/spot-boards.json and
// merged into the catalog by tools/inject-catalog.mjs (run at the end). Each skill runs in its own process.
//   node tools/build-spot-boards.mjs            (all skills, a few minutes)
//   node tools/build-spot-boards.mjs 5,6        (only those skills; the others keep their lists)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync,spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {loadEngine,root,readCatalog} from './engine.mjs';

const E=loadEngine();
const {cells,movesFor,solutions,decodeNotes,SPOT_SKILLS,spotOneDigit,spotFair,spotShift,spotSingles,SPOT_SQ,values}=E;
const REWIND=58,FORWARD=22,TRIES=4,PAIRS=160;
const cat=readCatalog();
const read=s=>Array.from(s,Number);
// the same pattern: same squares and the same placement (it may erase a few more or fewer notes)
const same=(a,b)=>JSON.stringify([a.key,a.put])===JSON.stringify([b.key,b.put])&&(!!a.put||a.cut.length>0);
function rand(seed){let s=seed>>>0||1;return n=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s%n}}
const shuffle=(a,r)=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=r(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const hash=s=>[...s].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);

// The board's move for t is the source's, and it is fair for its level.
function fair(t,src,b,m,late){
  const mv=movesFor(b,m,t);
  // singles skills: the single may move to another square as squares are blanked, as long as there is just one
  return mv.length===1&&(t===3&&!late||same(mv[0],src.move))&&spotFair(t,b,m,!late);
}
// Level 3: blank solved squares.
function rewind(t,src,seed){
  const r=rand(seed),Z=[];
  // naked groups: blank squares get at least three notes, or new pairs turn up everywhere
  const least=t===5?3:2;
  const ok=z=>{const {b,m}=spotShift(src.b,src.m,null,[],z);return z.every(i=>values(m[i]).length>=least)&&solutions(b,2).length===1&&fair(t,src,b,m,false)};
  while(src.e+Z.length<REWIND){
    const left=shuffle(cells.filter(i=>src.b[i]&&!Z.includes(i)),r);
    const step=left.find(i=>ok([...Z,i]));
    if(step!==undefined){Z.push(step);continue}
    // two at once; singles skills need many more tries (one blank alone often leaves a new single), mostly two
    // squares with the same digit, so the digit keeps two places in each row, column and box
    let pair=null;const singles=t===2||t===3;
    for(let k=0;k<(singles?6:1)*PAIRS&&!pair;k++){
      const i=left[r(left.length)],same=singles&&r(4)>0?left.filter(j=>src.b[j]===src.b[i]&&j!==i):left,j=same.length?same[r(same.length)]:i;
      if(i!==j&&ok([...Z,i,j]))pair=[i,j];
    }
    // hidden singles: three squares with the same digit at once
    for(let k=0;t===3&&k<3*PAIRS&&!pair;k++){
      const i=left[r(left.length)],same=left.filter(j=>src.b[j]===src.b[i]&&j!==i);
      if(same.length<2)continue;
      const j=same[r(same.length)],l=same[r(same.length)];
      if(j!==l&&ok([...Z,i,j,l]))pair=[i,j,l];
    }
    if(!pair)break;
    Z.push(...pair);
  }
  return Z;
}
// Level 1: fill squares and the singles they leave, as a game goes on.
function forward(t,src,seed){
  const r=rand(seed),g=src.g,keep=new Set(src.move?[...src.move.key,...(src.move.put?[src.move.put[0]]:[])]:[]);
  let F=[];
  const cascade=f=>{
    f=[...f];
    // naked singles: the board is all singles near the end, so fill one square at a time instead
    if(t===2)return f;
    for(;;){
      const {b,m}=spotShift(src.b,src.m,g,f,[]);
      const next=movesFor(b,m,2).concat(movesFor(b,m,3)).map(x=>x.put[0]).find(i=>!keep.has(i));
      if(next===undefined)return f;
      f.push(next);
    }
  };
  while(src.e-F.length>FORWARD){
    const left=shuffle(cells.filter(i=>!src.b[i]&&!F.includes(i)&&!keep.has(i)),r);
    let best=null;
    for(const i of left){
      const f=cascade([...F,i]),{b,m}=spotShift(src.b,src.m,g,f,[]);
      if(src.e-f.length<FORWARD-4)continue;
      if(fair(t,src,b,m,true)&&spotSingles(b,m)<=src.singles){best=f;break}
    }
    if(!best)break;
    F=best;
  }
  return F;
}
// The skill's own drill and lesson boards, then (for level 3) other skills' drill and lesson boards where this skill
// has exactly one fair move, keyed "skill/kind:k". Taken until level 3 has WANT boards.
// (A borrowed board may need no blanks if it is already early enough.)
const WANT=18,EARLY=8;
function boards(t,u){
  const C=cat[u],pre=u===t?'':u+'/';
  return [...C.drill.map((p,k)=>['drill:'+k,p]),...C.ex.map((p,k)=>['ex:'+k,p])].map(([key,p])=>{
    const b=read(p.b),m=decodeNotes(b,p.d),mv=movesFor(b,m,t);
    if(u!==t&&!(mv.length&&spotFair(t,b,m,true)))return null;
    return {key:pre+key,b,m,own:u===t,e:b.filter(x=>!x).length,g:solutions(b,1)[0],move:mv[0],singles:spotSingles(b,m)};
  }).filter(Boolean);
}
function skill(t){
  const own=boards(t,t),srcs=[...own,...SPOT_SKILLS.filter(u=>u!==t).flatMap(u=>boards(t,u))];
  // level 3 boards have at least EARLY more empty squares than the skill's catalog boards on average (its drill and
  // lesson boards)
  // (hidden singles: their level-2 boards are already early, and an earlier board with just one is rare, so 5)
  const C=cat[t],cb=[...C.drill,...C.ex].map(p=>read(p.b).filter(x=>!x).length);
  // (naked groups: 6, the bar they had before round 3 took their "no move" boards and swapped two quads for pairs)
  const early=Math.round(cb.reduce((a,e)=>a+e,0)/cb.length)+(t===3?5:t===5?6:EARLY);
  const R={1:[],3:[]};let kept=0;
  for(const src of srcs){
    if(!src.own&&kept>=WANT)continue;
    let best=[];
    for(let k=0;k<TRIES;k++){const z=rewind(t,src,hash(t+':'+src.key+':'+k));if(z.length>best.length)best=z}
    // a skill's own board must move by at least 3 squares, so it isn't its level-2 self
    if(src.e+best.length>=early&&(best.length>=3||!src.own)){R[3].push([src.key,best.map(i=>SPOT_SQ[i]).join('')]);kept++}
    if(spotOneDigit(t)||!src.own)continue;
    best=[];
    for(let k=0;k<TRIES;k++){const f=forward(t,src,hash(t+':'+src.key+':late'+k));if(f.length>best.length)best=f}
    if(best.length>=6)R[1].push([src.key,best.map(i=>SPOT_SQ[i]).join('')]);
  }
  // Still short (hidden singles: an early board almost always has several): play the Apply puzzles forward from
  // their start, filling squares with their answer (of a few, the one that leaves the fewest singles), and keep
  // each early position where this skill has exactly one fair move (a new move each time). Stored as the squares
  // filled, keyed "skill/apply:k".
  for(const u of SPOT_SKILLS)C: for(const [k,p] of cat[u].apply.entries()){
    if(kept>=WANT)break C;
    const b0=read(p.b),m0=decodeNotes(b0,p.d),g=solutions(b0,1)[0],r=rand(hash(t+':'+u+':'+k)),F=[],seen=new Set();
    srcs.push({key:u+'/apply:'+k,b:b0,e:b0.filter(x=>!x).length});
    for(;;){
      const {b,m}=spotShift(b0,m0,g,F,[]);
      if(b.filter(x=>!x).length<early)break;
      const mv=movesFor(b,m,t),id=mv[0]&&JSON.stringify([mv[0].key,mv[0].put]);
      if(mv.length===1&&!seen.has(id)&&spotFair(t,b,m,true)){seen.add(id);R[3].push([u+'/apply:'+k,F.map(i=>SPOT_SQ[i]).join('')]);kept++;if(kept>=WANT)break}
      // the next square to fill: of a few empty ones, the one that leaves the fewest singles
      let next=-1,low=99;
      for(const i of shuffle(cells.filter(i=>!b[i]),r).slice(0,24)){const q=spotShift(b0,m0,g,[...F,i],[]),n=spotSingles(q.b,q.m);if(n<low){low=n;next=i}}
      if(next<0)break;
      F.push(next);
    }
  }
  const e=(L,s)=>L.map(([key,q])=>srcs.find(x=>x.key===key).e+(/apply:/.test(key)?-1:s)*q.length),avg=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):'-';
  return {t,R,line:t+': L2 '+avg(srcs.filter(s=>s.own).map(s=>s.e))+' empty · L3 '+R[3].length+', '+avg(e(R[3],1))+' empty'+(spotOneDigit(t)?'':' · L1 '+R[1].length+', '+avg(e(R[1],-1))+' empty')};
}

const self=fileURLToPath(import.meta.url),one=process.argv.indexOf('--skill');
if(one>0){process.stdout.write(JSON.stringify(skill(+process.argv[one+1])));process.exit(0)}
// one process per skill, a few at a time
const only=process.argv[2]?process.argv[2].split(',').map(Number):null,spotPath=path.join(root,'tools/spot-boards.json');
const queue=SPOT_SKILLS.filter(t=>!only||only.includes(t)),jobs=Math.max(1,os.cpus().length-1);
const out=only&&fs.existsSync(spotPath)?JSON.parse(fs.readFileSync(spotPath,'utf8')):{};
await Promise.all(Array.from({length:jobs},async()=>{
  while(queue.length){
    const t=queue.shift();
    const text=await new Promise((ok,no)=>{let s='';const p=spawn('node',[self,'--skill',String(t)]);p.stdout.on('data',d=>s+=d);p.stderr.pipe(process.stderr);p.on('close',c=>c?no(new Error('skill '+t+' failed')):ok(s))});
    const r=JSON.parse(text);out[t]=r.R;console.log(r.line);
  }
}));
fs.writeFileSync(spotPath,JSON.stringify(Object.fromEntries(SPOT_SKILLS.map(t=>[t,out[t]]))));
execFileSync('node',[path.join(root,'tools/inject-catalog.mjs')],{stdio:'inherit'});
