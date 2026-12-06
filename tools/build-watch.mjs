// Makes the extra Watch boards: a naked triple and a naked quad (Naked pairs, triples & quads), a hidden triple and
// a hidden quad (Hidden pairs, triples & quads), so their walkthroughs can show a real one after the pair.
//   node tools/build-watch.mjs [minutes]   (default 6), then node tools/inject-catalog.mjs
// Each board: a fresh puzzle with one solution, its grid used nowhere else in the catalog; the group is the easiest
// move on the board and the only one of its kind, and it erases something. The naked triple is the tricky shape:
// three squares holding two of the three digits each (like 1 2, 2 3, 1 3), so no square holds all three.
// Boards go to tools/catalog.json as catalog[5].watch and catalog[6].watch: [triple, quad].
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {loadEngine,root} from './engine.mjs';

// the boards wanted: skill and group size
const WANT=[[5,3],[5,4],[6,3],[6,4]];
const slot=(t,k)=>t+':'+k;

if(isMainThread){
  const minutes=Number(process.argv[2]||6);
  const outPath=path.join(root,'tools/catalog.json');
  const cat=JSON.parse(fs.readFileSync(outPath,'utf8'));
  const E=loadEngine(),used=new Set();
  for(const t in cat)for(const k in cat[t])if(Array.isArray(cat[t][k])&&k!=='watch')cat[t][k].forEach(p=>{if(p)used.add(p.g??E.solutions([...p.b].map(Number),1)[0].join(''))});
  const found=new Map();
  const finish=()=>{
    for(const w of workers)w.terminate();
    for(const t of [5,6]){const ps=[3,4].map(k=>found.get(slot(t,k)));if(ps.every(Boolean))cat[t].watch=ps;else console.log('NOTE: '+t+' still needs '+[3,4].filter((k,j)=>!ps[j]).join(', '))}
    fs.writeFileSync(outPath,JSON.stringify(cat));
    console.log('watch boards:',[...found.keys()].join(' ')||'none');
    process.exit(0);
  };
  const workers=[];
  for(let w=0;w<Math.max(1,os.cpus().length-1);w++){
    const worker=new Worker(new URL(import.meta.url),{workerData:{seed:Date.now()%1e9+w*7919}});
    worker.on('message',({key,pos})=>{
      if(found.has(key)||used.has(pos.g))return;
      found.set(key,pos);used.add(pos.g);console.log('found',key,'empties',[...pos.b].filter(c=>c==='0').length);
      for(const x of workers)x.postMessage([...found.keys()]);
      if(found.size===WANT.length)finish();
    });
    workers.push(worker);
  }
  setTimeout(finish,minutes*60000);
}else{
  const E=loadEngine();
  const {cells,bit,values,size,candidates,solutions,logicOrder,movesFor,encodeNotes,apply}=E;
  let done=new Set();
  parentPort.on('message',k=>{done=new Set(k)});
  let s=workerData.seed>>>0;
  const rand=()=>{s|=0;s=s+0x6D2B79F5|0;let x=Math.imul(s^s>>>15,1|s);x=x+Math.imul(x^x>>>7,61|x)^x;return((x^x>>>14)>>>0)/4294967296};
  const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  // the naked triple shape: each square holds two of the three digits, three different pairs
  const tricky=(mv,m)=>{const ps=mv.key.map(i=>values(m[i]));return ps.every(p=>p.length===2)&&new Set(ps.map(p=>p.join())).size===3};
  for(;;){
    const full=solutions(Array(81).fill(0),1,shuffle)[0],b=[...full];
    for(const c of shuffle(cells)){const v=b[c];b[c]=0;if(solutions(b,2).length!==1)b[c]=v}
    const m=candidates(b),g=full.join('');
    for(let steps=0;b.includes(0)&&steps<200;steps++){
      let mv=null;for(const t of logicOrder){mv=movesFor(b,m,t)[0];if(mv)break}
      if(!mv)break;
      const e=b.filter(x=>!x).length,k=mv.key.length,key=slot(mv.t,k);
      if((mv.t===5||mv.t===6)&&k>=3&&e>=25&&!done.has(key)&&movesFor(b,m,mv.t).length===1&&mv.cut.length&&(mv.t!==5||k!==3||tricky(mv,m)))
        parentPort.postMessage({key,pos:{b:b.join(''),d:encodeNotes(b,m),g}});
      apply(b,m,mv);
    }
  }
}
