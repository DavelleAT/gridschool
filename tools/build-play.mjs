// Generates the graded Play library: 40 puzzles per difficulty, each with one solution and solved
// start to finish by the app's own techniques (trace with every technique, from plain notes), so the
// coach can always give a hint. A puzzle's difficulty is the hardest technique its solve needs:
//   easy    singles only (2, 3)                                   36-42 givens
//   medium  Pointing, Box/line, Naked or Hidden groups (7 8 5 6)  28-34 givens
//   hard    X-Wing, Skyscraper, Kite, Colouring, Swordfish        24-30 givens
//   expert  XY-Wing, XYZ-Wing (11 17)                             22-28 givens
// Each difficulty has a quota per hardest technique so no one technique dominates. Medium and up prefer
// puzzles that use their hardest technique more than once; Expert also prefers ones using more of the
// other pattern skills. No two puzzles share a solution grid, and no grid from the catalog or the app's
// puzzle library is reused. Candidates are kept in a pool file between runs (resumable).
// Output: tools/play-puzzles.json {easy,medium,hard,expert}, each [{p,givens,uses,hardest}], easier first.
//   node tools/build-play.mjs [minutes] [poolFile]   (default 30 minutes, pool in the OS temp folder)
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {loadEngine,root,dataPath} from './engine.mjs';

export const LEVELS=['easy','medium','hard','expert'];
export const RANGE={easy:[36,42],medium:[28,34],hard:[24,30],expert:[22,28]};
export const LEVEL_OF={2:'easy',3:'easy',7:'medium',8:'medium',5:'medium',6:'medium',9:'hard',14:'hard',15:'hard',16:'hard',10:'hard',11:'expert',17:'expert'};
// puzzles wanted per hardest technique (each level adds up to 40)
export const QUOTA={easy:{2:12,3:28},medium:{7:10,8:10,5:10,6:10},hard:{9:8,14:8,15:8,16:8,10:8},expert:{11:20,17:20}};
export const PER_LEVEL=40;
const SINGLES=[2,3];
const CLIMB=300;

// Solve from plain notes with every technique. hardest = the step technique with the highest techRank
// (ties go to the one later in logicOrder). uses = steps per technique.
export function grade(E,b){
  const {trace,logicOrder,techRank}=E;
  const tr=trace(b,-1,logicOrder);
  if(!tr.done)return {done:false};
  const uses={};
  let hardest=2;
  for(const s of tr.steps){
    uses[s.t]=(uses[s.t]||0)+1;
    if(techRank[s.t]>techRank[hardest]||techRank[s.t]===techRank[hardest]&&logicOrder.indexOf(s.t)>logicOrder.indexOf(hardest))hardest=s.t;
  }
  const hardSteps=tr.steps.filter(s=>!SINGLES.includes(s.t)).length;
  const others=Object.keys(uses).map(Number).filter(t=>!SINGLES.includes(t)&&t!==hardest).length;
  return {done:true,hardest,level:LEVEL_OF[hardest],uses,hardSteps,others,grid:tr.b.join('')};
}

// Solution grids already used by the catalog (lessons, drills, Apply), and by the old free play library
// if js/data.js still has one (the Play library itself is these puzzles, so it isn't counted).
export function usedGrids(E){
  const html=fs.readFileSync(dataPath,'utf8'),used=new Set();
  const cat=JSON.parse(html.match(/\/\*CATALOG\*\/([\s\S]*?)\/\*END\*\//)[1]);
  const add=c=>{for(const t in c)for(const k in c[t])if(Array.isArray(c[t][k]))for(const p of c[t][k])if(p.g)used.add(p.g)};
  add(cat);
  const catPath=path.join(root,'tools/catalog.json');
  if(fs.existsSync(catPath))add(JSON.parse(fs.readFileSync(catPath,'utf8')));
  const old=html.match(/const library=(\{[\s\S]*?\});\n/),lib=old?JSON.parse(old[1]):{puzzles:{}};
  for(const s of Object.values(lib.puzzles)){const sol=E.solutions([...s].map(Number),1)[0];if(sol)used.add(sol.join(''))}
  return used;
}

// Order within a level: fewer non-single steps first, then more givens first.
export const easierFirst=(a,b)=>a.hardSteps-b.hardSteps||b.givens-a.givens;

const isMain=isMainThread&&process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url);

if(isMain){
  const t0=Date.now();
  const E=loadEngine();
  const minutes=Number(process.argv[2]||30);
  const poolPath=process.argv[3]||path.join(os.tmpdir(),'gridschool-play-pool.json');
  const outPath=path.join(root,'tools/play-puzzles.json');
  const slots=LEVELS.flatMap(l=>Object.keys(QUOTA[l]).map(t=>l+':'+t));
  const quota=k=>{const [l,t]=k.split(':');return QUOTA[l][t]};
  // a good candidate uses its hardest technique twice or more (singles-only puzzles are always good)
  const good=c=>c.level==='easy'||c.uses[c.hardest]>=2;
  const used=usedGrids(E);
  const pool=fs.existsSync(poolPath)?JSON.parse(fs.readFileSync(poolPath,'utf8')):{};
  for(const k of slots){
    pool[k]=(pool[k]||[]).filter(c=>!used.has(c.g)&&(used.add(c.g),true));
  }
  const goodCount=k=>pool[k].filter(good).length;
  // Expert slots also want puzzles that use several other pattern skills, so they keep collecting
  // until enough of those are in hand.
  const rich=c=>c.level!=='expert'||c.others>=3;
  const open=()=>slots.filter(k=>pool[k].filter(c=>good(c)&&rich(c)).length<quota(k));
  const save=()=>fs.writeFileSync(poolPath,JSON.stringify(pool));
  let seen=0;
  const report=()=>console.log(((Date.now()-t0)/60000).toFixed(1)+'m seen '+seen+' '+slots.map(k=>k+'='+goodCount(k)+(pool[k].length>goodCount(k)?'(+'+(pool[k].length-goodCount(k))+')':'')+'/'+quota(k)).join(' '));
  const workers=[];
  const broadcast=()=>{const o=open();for(const w of workers)w.postMessage(o)};
  const finish=()=>{
    for(const w of workers)w.terminate();
    save();report();
    const out={};
    for(const l of LEVELS){
      const ks=Object.keys(QUOTA[l]).map(t=>l+':'+t);
      const rank=(a,b)=>good(b)-good(a)||(l==='expert'?b.others-a.others:0)||b.uses[b.hardest]-a.uses[a.hardest]||b.hardSteps-a.hardSteps;
      const picked=[];
      for(const k of ks)picked.push(...[...pool[k]].sort(rank).slice(0,quota(k)));
      // a slot that came up short is made up from the level's other slots, most plentiful first
      const spare=ks.flatMap(k=>[...pool[k]].sort(rank).slice(quota(k))).sort(rank);
      while(picked.length<PER_LEVEL&&spare.length)picked.push(spare.shift());
      if(picked.length<PER_LEVEL)console.log('NOTE',l,'has only',picked.length);
      out[l]=picked.sort(easierFirst).map(c=>({p:c.p,givens:c.givens,uses:c.uses,hardest:c.hardest}));
      const by={};for(const c of out[l])by[c.hardest]=(by[c.hardest]||0)+1;
      console.log(l,out[l].length,'givens',Math.min(...out[l].map(c=>c.givens))+'-'+Math.max(...out[l].map(c=>c.givens)),'hardest',JSON.stringify(by));
    }
    fs.writeFileSync(outPath,JSON.stringify(out,null,1)+'\n');
    console.log('wrote',outPath,'in',((Date.now()-t0)/60000).toFixed(1),'minutes');
    process.exit(0);
  };
  report();
  if(!open().length)finish();
  const n=Math.max(1,os.cpus().length-1);
  for(let w=0;w<n;w++){
    const worker=new Worker(new URL(import.meta.url),{workerData:{seed:Date.now()%1e9+w*7919}});
    worker.on('message',msg=>{
      if(msg.seen){seen+=msg.seen;return}
      // one grid, several candidate states: give the grid to the open slot that is furthest from done
      const o=open();
      if(used.has(msg.g))return;
      const fits=msg.cands.filter(c=>o.includes(c.level+':'+c.hardest));
      if(!fits.length)return;
      const need=c=>{const k=c.level+':'+c.hardest;return pool[k].filter(x=>good(x)&&rich(x)).length/quota(k)-(good(c)&&rich(c)?1:0)};
      fits.sort((a,b)=>need(a)-need(b));
      const c=fits[0],k=c.level+':'+c.hardest;
      // don't hoard weak candidates: at most a quota's worth of non-good ones per slot
      if(!(good(c)&&rich(c))&&pool[k].filter(x=>!(good(x)&&rich(x))).length>=quota(k))return;
      used.add(msg.g);pool[k].push({...c,g:msg.g});
      save();broadcast();
      if(!open().length)finish();
    });
    workers.push(worker);
  }
  broadcast();
  setInterval(report,60000);
  setTimeout(finish,minutes*60000);
}else if(!isMainThread){
  const E=loadEngine();
  const {cells,solutions}=E;
  let open=null;
  parentPort.on('message',o=>{open=o});
  let s=workerData.seed>>>0;
  const rand=()=>{s|=0;s=s+0x6D2B79F5|0;let x=Math.imul(s^s>>>15,1|s);x=x+Math.imul(x^x>>>7,61|x)^x;return((x^x>>>14)>>>0)/4294967296};
  const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  const genPuzzle=()=>{
    const full=solutions(Array(81).fill(0),1,shuffle)[0];
    const b=[...full];
    for(const c of shuffle(cells)){const v=b[c];b[c]=0;if(solutions(b,2).length!==1)b[c]=v}
    return {b,full};
  };
  let count=0;
  const cand=(b,r)=>({p:b.join(''),givens:b.filter(x=>x).length,uses:r.uses,hardest:r.hardest,level:r.level,hardSteps:r.hardSteps,others:r.others});
  // Add solution digits (random squares) towards a random givens count in the level's range while the
  // puzzle keeps the same hardest technique, as many uses of it (up to 2) and, for Expert, as many
  // other pattern skills (up to 3).
  function fillTo(b,full,r){
    const [lo,hi]=RANGE[r.level];
    let givens=b.filter(x=>x).length;
    if(givens>hi)return null;
    const target=Math.max(lo,givens)+Math.floor(rand()*(hi-Math.max(lo,givens)+1));
    const minUses=Math.min(2,r.uses[r.hardest]),minOthers=r.level==='expert'?Math.min(3,r.others):0;
    for(const c of shuffle(cells.filter(i=>!b[i]))){
      if(givens>=target)break;
      const b2=[...b];b2[c]=full[c];
      const r2=grade(E,b2);
      if(r2.done&&r2.hardest===r.hardest&&r2.uses[r2.hardest]>=minUses&&r2.others>=minOthers){b=b2;r=r2;givens++}
    }
    return givens>=lo&&givens<=hi?cand(b,r):null;
  }
  // When the hardest technique is used only once (or an Expert solve uses few other pattern skills), nudge
  // the puzzle (one given added or taken away at a time, keeping one solution) while the hardest
  // technique stays the same, towards two uses of it and, for Expert, three other pattern skills.
  const fitness=(r,t)=>!r.done||r.hardest!==t?-1:Math.min(2,r.uses[t])*10+(r.level==='expert'?Math.min(3,r.others):0);
  function climb(b,full,r,steps=CLIMB){
    const t=r.hardest,top=r.level==='expert'?23:20;
    let f=fitness(r,t);
    for(let k=0;k<steps&&f<top;k++){
      const b2=[...b];
      if(rand()<0.5){const gv=cells.filter(i=>b[i]),c=gv[Math.floor(rand()*gv.length)];b2[c]=0;if(solutions(b2,2).length!==1)continue}
      else{const bl=cells.filter(i=>!b[i]),c=bl[Math.floor(rand()*bl.length)];b2[c]=full[c]}
      const r2=grade(E,b2),f2=fitness(r2,t);
      if(f2>=f){b=b2;r=r2;f=f2}
    }
    return {b,r};
  }
  // Start from a minimal puzzle and add one solution digit at a time (random squares). The first time the
  // solve lands on an open slot (level + hardest technique), fill that state up into the level's givens
  // range; once singles alone finish it, Easy is the only level left, so stop there. Send every slot's
  // candidate for this grid.
  function step(){
    if(!open||!open.length)return;
    const {b:start,full}=genPuzzle();
    count++;
    const g=full.join('');
    const best={};
    let b=[...start];
    const order=shuffle(cells.filter(i=>!b[i]));
    while(order.length){
      const givens=b.filter(x=>x).length;
      if(givens>RANGE.easy[1])break;
      const r=grade(E,b);
      if(r.done){
        const k=r.level+':'+r.hardest;
        if(!best[k]&&open.includes(k)){
          let s0={b,r};
          if(r.level!=='easy'&&(r.uses[r.hardest]<2||r.level==='expert'&&r.others<3))s0=climb(b,full,r);
          const c=fillTo(s0.b,full,s0.r);if(c)best[k]=c;
        }
        if(r.level==='easy')break;
      }
      const c=order.pop();b=[...b];b[c]=full[c];
    }
    const cands=Object.values(best);
    if(cands.length)parentPort.postMessage({g,cands});
  }
  const loop=()=>{step();if(count>=20){parentPort.postMessage({seen:count});count=0}setImmediate(loop)};loop();
}
