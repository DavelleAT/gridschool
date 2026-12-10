// Generates the Apply puzzles for the pattern skills. An Apply puzzle only needs skills the player has
// been taught by then, in skill map order (applyTools). Rule for skill t:
//  - starting from the givens with plain full notes, the puzzle is solved with applyTools(t) and not without t;
//  - t is used at least twice (different patterns), ideally 2-3 times;
//  - except for Naked groups, Pointing and Box/line, at least one other non-single technique is used too
//    (a real mixed solve; Naked groups is the first pattern on the map, so there is nothing else to use);
//  - 35-55 empty squares, one solution, a solution grid not used anywhere else in the catalog.
// Boards already in the catalog that meet the rule are kept; only the missing ones are generated. Candidates
// are kept in a pool file between runs; when every skill has 5, a skill that got new boards has its 5
// written into tools/catalog.json, ordered easier to harder. Other boards are left untouched.
//   node tools/build-apply.mjs [minutes] [poolFile]   (default 30 minutes, pool in the OS temp folder)
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {loadEngine,root} from './engine.mjs';

export const APPLY_TECHS=[7,8,5,6,9,14,15,21,16,10,11,17,20];
const PER=5,MIN_E=35,MAX_E=55;
// skills that hardly ever need two uses on their own get a local search (see climb); steps per search
const RARE=[6,7,8,10,20,21],CLIMB=1000;
const NO_OTHERS=[5,7,8];

// What this position (plain notes) teaches for skill t, or null if the rule fails for t.
function judge(E,b,t){
  const {trace,applyTools}=E;
  const tools=applyTools(t),tr=trace(b,-1,tools);
  const uses=new Set(tr.steps.filter(x=>x.t===t).map(x=>JSON.stringify(x.key))).size;
  if(!uses)return {uses:0,ok:false};
  const hard=tr.steps.filter(x=>![2,3].includes(x.t));
  const others=[...new Set(hard.map(x=>x.t).filter(x=>x!==t))];
  const needed=tr.done&&!trace(b,-1,tools.filter(x=>x!==t)).done;
  return {uses,others,hardSteps:hard.length,done:tr.done,needed,ok:needed&&(NO_OTHERS.includes(t)||others.length>0)};
}

if(isMainThread){
  const t0=Date.now();
  const E=loadEngine();
  const minutes=Number(process.argv[2]||30);
  const poolPath=process.argv[3]||path.join(os.tmpdir(),'gridschool-apply-pool-v2.json');
  const outPath=path.join(root,'tools/catalog.json');
  const cat=JSON.parse(fs.readFileSync(outPath,'utf8'));
  const pool=fs.existsSync(poolPath)?JSON.parse(fs.readFileSync(poolPath,'utf8')):{};
  const names={7:'Pointing',8:'Box/line',5:'Naked groups',6:'Hidden groups',9:'X-Wing',14:'Skyscraper',15:'Kite',16:'Coloring',10:'Swordfish',11:'XY-Wing',17:'XYZ-Wing',20:'W-Wing',21:'Empty Rectangle'};
  const good=p=>p.kept||p.uses>=2&&p.uses<=3;
  const empties=s=>[...s].filter(c=>c==='0').length;
  // keep the catalog's Apply boards that meet the rule; their grids stay in use
  const used=new Set(),keep={},fresh={};
  for(const t in cat)for(const k in cat[t])if(!(k==='apply'&&APPLY_TECHS.includes(+t)))cat[t][k].forEach(p=>used.add(p.g));
  for(const t of APPLY_TECHS){
    keep[t]=[];
    for(const p of cat[t].apply){
      const j=judge(E,[...p.b].map(Number),t);
      if(j.ok&&j.uses>=2){used.add(p.g);keep[t].push({...p,kept:true,uses:j.uses,others:j.others,e:empties(p.b),score:empties(p.b)+4*j.hardSteps})}
    }
    fresh[t]=keep[t].length<PER;
    pool[t]=(pool[t]||[]).filter(p=>!p.kept&&!used.has(p.g)&&judge(E,[...p.b].map(Number),t).ok&&(used.add(p.g),true));
    pool[t]=[...keep[t],...pool[t]];
  }
  console.log('kept',APPLY_TECHS.map(t=>names[t]+':'+keep[t].length).join(' '));
  const open=()=>APPLY_TECHS.filter(t=>pool[t].filter(good).length<PER);
  const report=()=>console.log(((Date.now()-t0)/60000).toFixed(1)+'m','seen',seen,open().map(t=>names[t]+':'+pool[t].filter(good).length+(pool[t].length>pool[t].filter(good).length?'(+'+(pool[t].length-pool[t].filter(good).length)+')':'')).join(' ')||'all done');
  const save=()=>fs.writeFileSync(poolPath,JSON.stringify(pool));
  let seen=0;
  const workers=[];
  const broadcast=()=>{const o=open();for(const w of workers)w.postMessage(o)};
  const finish=()=>{
    for(const w of workers)w.terminate();
    save();report();
    for(const t of APPLY_TECHS){
      if(!fresh[t])continue;
      // prefer kept boards, then 2-3 uses; if a skill never reached that, take the boards with the most uses found
      const ranked=[...pool[t]].sort((a,b)=>!!b.kept-!!a.kept||good(b)-good(a)||(good(a)?0:b.uses-a.uses)||a.score-b.score);
      const pick=ranked.slice(0,PER).sort((a,b)=>a.score-b.score);
      console.log(names[t]+':',pick.map(p=>(p.kept?'kept ':'new ')+p.e+'e u'+p.uses+' o['+p.others.join(',')+']').join(' | '));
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
  const {cells,solutions,trace,logicOrder}=E;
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
  // The full solve (every technique) says whether the position is stuck or singles-only.
  function overview(b){
    const tr=trace(b,-1,logicOrder);
    if(!tr.done)return {stuck:true};
    const hard=tr.steps.filter(x=>![2,3].includes(x.t));
    if(!hard.length)return {singles:true};
    return {used:true};
  }
  const qualifies=(b,t,min=2)=>{const j=judge(E,b,t);return j.ok&&j.uses>=min?j:null};
  // Fill in solution digits (random order) down to a random target size while t stays qualified.
  function fillTo(b,full,t,min=2){
    const target=MIN_E+3+Math.floor(rand()*(MAX_E-MIN_E-2));
    let best=qualifies(b,t,min);
    if(!best)return null;
    for(const c of shuffle(cells.filter(i=>!b[i]))){
      if(empties(b)<=target)break;
      const b2=[...b];b2[c]=full[c];
      const q=qualifies(b2,t,min);
      if(q){b=b2;best=q}
    }
    const e=empties(b);
    return e>=MIN_E&&e<=MAX_E?{b,q:best,e}:null;
  }
  // For rare skills: a position whose solve uses t is nudged around (one given added or taken away at a time,
  // keeping one solution) while t stays in the solve, scoring more uses first, then the rule being met
  // (solved with the skills taught so far and not without t), then another technique besides it. 23 = all of it.
  const fitness=(b,t)=>{
    const j=judge(E,b,t);if(!j.uses)return -1;
    return Math.min(j.uses,3)*10+(j.needed?2+(j.ok?1:0):-3);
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
  const post=(t,f,g)=>parentPort.postMessage({t,b:f.b.join(''),g,e:f.e,uses:f.q.uses,others:f.q.others,score:f.e+4*f.q.hardSteps});
  let count=0;
  function step(){
    if(!open)return;
    const {b:start,full}=genPuzzle();
    count++;
    const g=full.join('');
    let b=[...start];
    // walk down from the minimal puzzle, adding one solution digit at a time, until singles alone finish it
    for(let k=0;k<30;k++){
      const r=overview(b);
      if(r.singles)break;
      if(r.used){
        const hit=open.filter(t=>qualifies(b,t)).sort((x,y)=>APPLY_TECHS.indexOf(y)-APPLY_TECHS.indexOf(x));
        for(const t of hit){
          const f=fillTo(b,full,t);
          if(f){post(t,f,g);return}
        }
        for(const t of open.filter(t=>RARE.includes(t)&&judge(E,b,t).uses>0)){
          // a second use found, or else (fallback, used only if a skill never reaches two) one use with another technique
          const c=climb(b,full,t,CLIMB);
          const f=c.f>=23?fillTo(c.b,full,t):c.f===13?fillTo(c.b,full,t,1):null;
          if(f){post(t,f,g);return}
        }
      }
      const blank=cells.filter(i=>!b[i]);
      const c=blank[Math.floor(rand()*blank.length)];
      b=[...b];b[c]=full[c];
    }
  }
  const loop=()=>{step();if(count>=20){parentPort.postMessage({seen:count});count=0}setImmediate(loop)};loop();
}
