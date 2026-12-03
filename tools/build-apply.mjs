// Generates the Apply puzzles for the pattern skills. Rule for skill t:
//  - starting from the givens with plain full notes, the puzzle is solved with toolsUpTo(t) and not without t;
//  - t is used at least twice (different patterns), ideally 2-3 times;
//  - above pointing / box-line, at least one other non-single technique is used too (a real mixed solve);
//  - 35-55 empty squares, one solution, a solution grid not used anywhere else in the catalog.
// Candidates are kept in a pool file between runs; when every skill has enough, the best 5 per skill
// (ordered easier to harder) are written into tools/catalog.json. Other boards are left untouched.
//   node tools/build-apply.mjs [minutes] [poolFile]   (default 30 minutes, pool in the OS temp folder)
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {loadEngine,root} from './engine.mjs';

export const APPLY_TECHS=[7,8,5,6,9,14,15,16,10,11,17];
const PER=5,MIN_E=35,MAX_E=55;
// skills that hardly ever need two uses on their own get a local search (see climb); steps per search
const RARE=[6,10],CLIMB=1000;

if(isMainThread){
  const t0=Date.now();
  const minutes=Number(process.argv[2]||30);
  const poolPath=process.argv[3]||path.join(os.tmpdir(),'gridschool-apply-pool.json');
  const outPath=path.join(root,'tools/catalog.json');
  const cat=JSON.parse(fs.readFileSync(outPath,'utf8'));
  const pool=fs.existsSync(poolPath)?JSON.parse(fs.readFileSync(poolPath,'utf8')):{};
  for(const t of APPLY_TECHS)pool[t]??=[];
  // grids in use elsewhere in the catalog (the Apply boards being replaced don't count)
  const used=new Set();
  for(const t in cat)for(const k in cat[t])if(!(k==='apply'&&APPLY_TECHS.includes(+t)))cat[t][k].forEach(p=>used.add(p.g));
  for(const t of APPLY_TECHS)pool[t]=pool[t].filter(p=>!used.has(p.g)&&(used.add(p.g),true));
  const good=p=>p.uses>=2&&p.uses<=3;
  const open=()=>APPLY_TECHS.filter(t=>pool[t].filter(good).length<PER);
  const names={7:'Pointing',8:'Box/line',5:'Naked groups',6:'Hidden groups',9:'X-Wing',14:'Skyscraper',15:'Kite',16:'Colouring',10:'Swordfish',11:'XY-Wing',17:'XYZ-Wing'};
  const report=()=>console.log(((Date.now()-t0)/60000).toFixed(1)+'m','seen',seen,APPLY_TECHS.map(t=>names[t]+':'+pool[t].filter(good).length+(pool[t].length>pool[t].filter(good).length?'(+'+(pool[t].length-pool[t].filter(good).length)+')':'')).join(' '));
  const save=()=>fs.writeFileSync(poolPath,JSON.stringify(pool));
  let seen=0;
  const workers=[];
  const broadcast=()=>{const o=open();for(const w of workers)w.postMessage(o)};
  const finish=()=>{
    for(const w of workers)w.terminate();
    save();report();
    for(const t of APPLY_TECHS){
      // prefer 2-3 uses; if a skill never reached that, take the boards with the most uses found
      const ranked=[...pool[t]].sort((a,b)=>good(b)-good(a)||(good(a)?0:b.uses-a.uses)||a.score-b.score);
      const pick=ranked.slice(0,PER).sort((a,b)=>a.score-b.score);
      if(pick.length<PER||pick.some(p=>!good(p)))console.log('NOTE',names[t],'has',pick.length,'boards, uses',pick.map(p=>p.uses).join(','));
      if(pick.length)cat[t].apply=pick.map(({b,g})=>({b,d:[],g}));
    }
    fs.writeFileSync(outPath,JSON.stringify(cat));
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
      const {t,g}=msg;
      if(used.has(g)||!open().includes(t)||!good(msg)&&pool[t].filter(p=>!good(p)).length>=PER)return;
      used.add(g);pool[t].push(msg);save();report();broadcast();
      if(!open().length)finish();
    });
    workers.push(worker);
  }
  broadcast();
  setInterval(report,60000);
  setTimeout(finish,minutes*60000);
}else{
  const E=loadEngine();
  const {cells,solutions,trace,logicOrder,techRank,toolsUpTo}=E;
  let open=null;
  parentPort.on('message',o=>{open=o});
  let s=workerData.seed>>>0;
  const rand=()=>{s|=0;s=s+0x6D2B79F5|0;let x=Math.imul(s^s>>>15,1|s);x=x+Math.imul(x^x>>>7,61|x)^x;return((x^x>>>14)>>>0)/4294967296};
  const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  const empties=b=>b.filter(x=>!x).length;
  const genPuzzle=()=>{
    const full=solutions(Array(81).fill(0),1,shuffle)[0];
    const b=[...full];
    for(const c of shuffle(cells)){const v=b[c];b[c]=0;if(solutions(b,2).length!==1)b[c]=v}
    return {b,full};
  };
  // What this position (plain notes) teaches: for each hardest technique of the full solve, whether it is
  // required, how many separate patterns of it are used, and which other non-single techniques appear.
  function classify(b){
    const tr=trace(b,-1,logicOrder);
    if(!tr.done)return {stuck:true};
    const hard=tr.steps.filter(x=>![2,3].includes(x.t));
    if(!hard.length)return {singles:true};
    const usesOf=t=>new Set(tr.steps.filter(x=>x.t===t).map(x=>JSON.stringify(x.key))).size;
    const top=Math.max(...hard.map(x=>techRank[x.t]));
    const out=[];
    for(const t of new Set(hard.filter(x=>techRank[x.t]===top).map(x=>x.t))){
      if(trace(b,-1,toolsUpTo(t).filter(x=>x!==t)).done)continue;
      const uses=usesOf(t);
      const others=[...new Set(hard.map(x=>x.t).filter(x=>x!==t))];
      out.push({t,uses,others,hardSteps:hard.length});
    }
    return {out,used:new Set(hard.map(x=>x.t)),usesOf};
  }
  const qualifies=(r,t,min=2)=>r.out?.find(x=>x.t===t&&x.uses>=min&&([7,8].includes(t)||x.others.length));
  // Fill in solution digits (random order) down to a random target size while t stays qualified.
  function fillTo(b,full,t,min=2){
    const target=MIN_E+3+Math.floor(rand()*(MAX_E-MIN_E-2));
    let best=qualifies(classify(b),t,min);
    for(const c of shuffle(cells.filter(i=>!b[i]))){
      if(empties(b)<=target)break;
      const b2=[...b];b2[c]=full[c];
      const q=qualifies(classify(b2),t,min);
      if(q){b=b2;best=q}
    }
    const e=empties(b);
    return e>=MIN_E&&e<=MAX_E?{b,q:best,e}:null;
  }
  // For rare skills: a position whose solve uses t is nudged around (one given added or taken away at a time,
  // keeping one solution) while t stays in the solve, scoring more uses first, then t being the hardest skill
  // and required, then another technique besides it. 23 = everything the rule asks for.
  const fitness=(b,t)=>{
    const r=classify(b);if(!r.out||!r.used.has(t))return -1;
    const x=r.out.find(x=>x.t===t);
    return Math.min(r.usesOf(t),3)*10+(x?2+(x.others.length||[7,8].includes(t)?1:0):-3);
  };
  function climb(b,full,t,steps){
    let f=fitness(b,t);
    for(let k=0;k<steps&&f<23;k++){
      const b2=[...b];
      if(rand()<0.5){const gv=cells.filter(i=>b[i]),c=gv[Math.floor(rand()*gv.length)];b2[c]=0;if(solutions(b2,2).length!==1)continue}
      else{const bl=cells.filter(i=>!b[i]),c=bl[Math.floor(rand()*bl.length)];b2[c]=full[c]}
      const f2=fitness(b2,t);
      if(f2>=f){b=b2;f=f2}
    }
    return {b,f};
  }
  let count=0;
  function step(){
    if(!open)return;
    const {b:start,full}=genPuzzle();
    count++;
    const g=full.join('');
    let b=[...start];
    // walk down from the minimal puzzle, adding one solution digit at a time, until singles alone finish it
    for(let k=0;k<30;k++){
      const r=classify(b);
      if(r.singles)break;
      const hit=open.filter(t=>qualifies(r,t)).sort((x,y)=>APPLY_TECHS.indexOf(y)-APPLY_TECHS.indexOf(x));
      for(const t of hit){
        const f=fillTo(b,full,t);
        if(f){parentPort.postMessage({t,b:f.b.join(''),g,e:f.e,uses:f.q.uses,others:f.q.others,score:f.e+4*f.q.hardSteps});return}
      }
      for(const t of open.filter(t=>RARE.includes(t)&&r.used?.has(t))){
        // a second use found, or else (fallback, used only if a skill never reaches two) one use with another technique
        const c=climb(b,full,t,CLIMB);
        const f=c.f>=23?fillTo(c.b,full,t):c.f===13?fillTo(c.b,full,t,1):null;
        if(f){parentPort.postMessage({t,b:f.b.join(''),g,e:f.e,uses:f.q.uses,others:f.q.others,score:f.e+4*f.q.hardSteps});return}
      }
      const blank=cells.filter(i=>!b[i]);
      const c=blank[Math.floor(rand()*blank.length)];
      b=[...b];b[c]=full[c];
    }
  }
  const loop=()=>{step();if(count>=20){parentPort.postMessage({seen:count});count=0}setImmediate(loop)};loop();
}
