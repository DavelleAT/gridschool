// Generates every lesson, drill, "no move" and Apply board from freshly generated puzzles,
// using only the app's own engine. Each slot gets its own puzzle (no solution grid is shared
// anywhere in the catalog). Output: tools/catalog.json, then injected into js/data.js.
//   node tools/build-catalog.mjs [minutes] [skills]   (default 12; skills e.g. 20,21 fills only those, leaving the rest alone)
// Corner marks and Center marks (18, 19) are made by tools/build-marks.mjs; this one keeps their entries.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {loadEngine,root} from './engine.mjs';

const NEED={ex:3,drill:14,none:6,apply:2};
const ONLY=process.argv[3]?process.argv[3].split(',').map(Number):null;
const TECHS=ONLY??[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,20,21];
// the pattern skills, in the order the loop below offers them
const PATS=[5,6,7,8,9,10,11,14,15,16,17,20,21];
// Strong links (13) is a concept lesson with no move, so it has no Apply puzzle. W-Wing and Empty Rectangle get
// theirs from tools/build-apply.mjs only.
const need_=(t,k)=>t===13&&k==='apply'||[20,21].includes(t)&&k==='apply'?0:NEED[k];

if(isMainThread){
  const minutes=Number(process.argv[2]||12);
  const outPath=path.join(root,'tools/catalog.json');
  const cat=fs.existsSync(outPath)?JSON.parse(fs.readFileSync(outPath,'utf8')):{};
  const used=new Set();
  if(!ONLY){const E0=loadEngine();for(const t of [5,6,7,8,9,10,11,14,15,16,17])if(cat[t]?.apply)cat[t].apply=cat[t].apply.filter(p=>{const b=[...p.b].map(Number),m=E0.decodeNotes(b,p.d);return !E0.trace(b,-1,[2,3],m).done&&E0.trace(b,-1,[2,3,t],m).done&&E0.movesFor(b,m,t).length>0})}
  if(!ONLY){const E0=loadEngine();for(const k of ['drill','ex','none'])if(cat[1]?.[k])cat[1][k]=cat[1][k].filter(p=>{const b=[...p.b].map(Number),c=E0.candidates(b)[p.i];return [1,2,3,4,5,6,7,8,9].some(d=>!(c&E0.bit(d))&&[E0.row(p.i),9+E0.col(p.i),18+E0.box(p.i)].filter(u=>E0.units[u].some(j=>j!==p.i&&b[j]===d)).length===1)})}
  for(const t in cat)for(const k in cat[t])if(Array.isArray(cat[t][k]))cat[t][k].forEach(p=>p.g&&used.add(p.g));
  for(const t of TECHS){cat[t]??={};for(const k in NEED){cat[t][k]??=[];cat[t][k].forEach(p=>used.add(p.g))}}
  const missing=()=>TECHS.flatMap(t=>Object.keys(NEED).map(k=>[t,k,need_(t,k)-cat[t][k].length])).filter(x=>x[2]>0);
  const report=()=>console.log(new Date().toISOString().slice(11,19),'missing:',missing().map(([t,k,n])=>t+'.'+k+'×'+n).join(' ')||'none');
  report();
  const workers=[];let seen=0;
  const broadcast=()=>{const open=missing().map(([t,k])=>t+'.'+k);for(const w of workers)w.postMessage(open)};
  const finish=()=>{
    for(const w of workers)w.terminate();
    fs.writeFileSync(outPath,JSON.stringify(cat));
    report();
    console.log('puzzles analyzed:',seen);
    process.exit(0);
  };
  const n=Math.max(1,os.cpus().length-1);
  for(let w=0;w<n;w++){
    const worker=new Worker(new URL(import.meta.url),{workerData:{seed:Date.now()%1e9+w*7919}});
    worker.on('message',({grid,uses})=>{
      seen++;
      if(used.has(grid))return;
      // give this puzzle to the slot that is hardest to fill and still needs boards
      const open=uses.filter(u=>cat[u.t][u.k].length<need_(u.t,u.k));
      if(!open.length)return;
      const scarcity=u=>({20:0,21:0,17:0,16:0,15:0,14:0,10:0,11:1,9:2,6:3,12:4,5:5,8:6,7:7}[u.t]??9)*10+({apply:0,ex:1,drill:2,none:3}[u.k]);
      open.sort((a,b)=>scarcity(a)-scarcity(b));
      const u=open[0];
      cat[u.t][u.k].push({...u.pos,g:grid});used.add(grid);
      broadcast();
      if(seen%25===0){fs.writeFileSync(outPath,JSON.stringify(cat));report()}
      if(!missing().length)finish();
    });
    workers.push(worker);
  }
  broadcast();
  setTimeout(finish,minutes*60000);
}else{
  const E=loadEngine();
  let open=null;
  parentPort.on('message',o=>{open=new Set(o)});
  const need=(t,k)=>!open||open.has(t+'.'+k);
  const {cells,row,col,box,units,peers,bit,values,size,candidates,trace,solutions,logicOrder,movesFor,toolsUpTo,encodeNotes,apply}=E;
  let s=workerData.seed>>>0;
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
  // Simple Coloring boards for lessons and drills: a chain of 8 squares at most, and only one of the two rules.
  const colouringOk=mv=>{const inC=mv.cut.filter(([i])=>mv.key.includes(i)).length;return mv.key.length<=8&&(inC===0||inC===mv.cut.length)};
  const singlesLeft=(b,m)=>movesFor(b,m,2).length+movesFor(b,m,3).length;
  // Apply rule: singles alone get stuck, and singles plus this one technique finish the position.
  const cracks=(b,m,t)=>!trace(b,-1,[2,3],m).done&&trace(b,-1,[2,3,t],m).done;
  function requires(b,m,t){
    const tools=toolsUpTo(t);
    return trace(b,-1,tools,m).done&&!trace(b,-1,tools.filter(x=>x!==t),m).done;
  }
  // Fill solution digits into cells away from the pattern until the position is short (10-20 empty cells)
  // while the technique stays necessary.
  function shrink(b,m,full,keep,ok){
    b=[...b];m=[...m];
    for(const c of shuffle(cells.filter(i=>!b[i]&&!keep.has(i)))){
      if(empties(b)<=14)break;
      const b2=[...b];b2[c]=full[c];
      const cand=candidates(b2),m2=m.map((x,i)=>b2[i]?0:x&cand[i]);
      if(m2.some((x,i)=>!b2[i]&&!x))continue;
      if(ok(b2,m2)){b=b2;m=m2}
    }
    const e=empties(b);
    return e>=10&&e<=20?{b,m}:null;
  }
  function analyse(){
    const {b:start,full}=genPuzzle();
    const grid=str(full);
    const uses=[];
    const b=[...start],m=candidates(b);
    let steps=0;
    const add=(t,k,pos)=>{if(need(t,k))uses.push({t,k,pos})};
    while(b.includes(0)&&steps<200){
      steps++;
      const e=empties(b);
      let chosen=null;
      for(const t of logicOrder){chosen=movesFor(b,m,t)[0];if(chosen)break}
      if(!chosen)break;
      const fam=chosen.t;
      const pos=()=>({b:str(b),d:encodeNotes(b,m)});
      if(e>=26&&e<=56){
        // Scanning: one unit + digit, decided by placed digits alone.
        if(e>=32&&e<=52&&(need(0,'drill')||need(0,'ex')||need(0,'none')||need(1,'drill')||need(1,'ex')||need(1,'none'))){
          const cand=candidates(b);
          const options=[];
          for(let u=0;u<27;u++)for(let n=1;n<=9;n++){
            const unit=units[u];
            if(unit.some(i=>b[i]===n))continue;
            const open=unit.filter(i=>!b[i]&&cand[i]&bit(n)),blank=unit.filter(i=>!b[i]);
            if(blank.length>=4&&open.length===1)options.push({u,n,ok:1});
            if(blank.length>=4&&open.length>=2&&open.length<=3)options.push({u,n,ok:0});
          }
          const yes=options.filter(o=>o.ok),no=options.filter(o=>!o.ok);
          if(yes.length){const o=pick(yes);add(0,'drill',{b:str(b),u:o.u,n:o.n});add(0,'ex',{b:str(b),u:o.u,n:o.n})}
          if(no.length){const o=pick(no);add(0,'none',{b:str(b),u:o.u,n:o.n})}
          // Pencil marks: a cell with 2-4 candidates and plenty of blockers.
          const uniqueBlock=i=>[1,2,3,4,5,6,7,8,9].some(d=>!(cand[i]&bit(d))&&[row(i),9+col(i),18+box(i)].filter(u=>units[u].some(j=>j!==i&&b[j]===d)).length===1);
          const pc=cells.filter(i=>!b[i]&&size(cand[i])>=2&&size(cand[i])<=4&&uniqueBlock(i));
          if(pc.length){const i=pick(pc);add(1,'drill',{b:str(b),i});add(1,'ex',{b:str(b),i});add(1,'none',{b:str(b),i})}
        }
        const ns=movesFor(b,m,2),hs=movesFor(b,m,3);
        if(ns.length===1)add(2,'drill',pos()),add(2,'ex',pos());
        if(!ns.length&&hs.length===1)add(3,'drill',pos()),add(3,'ex',pos());
        if(!ns.length&&hs.length)add(2,'none',pos());
        if(!ns.length&&!hs.length)add(3,'none',pos());
        // Elimination: the chosen placement, with neighbors' notes not yet updated.
        if(chosen.put){
          const [i,n]=chosen.put;
          const stale=peers[i].filter(j=>m[j]&bit(n));
          const kinds=new Set(stale.map(j=>row(j)===row(i)?'r':col(j)===col(i)?'c':'b'));
          if(stale.length>=3&&kinds.size>=2){add(4,'drill',{...pos(),i,n});add(4,'ex',{...pos(),i,n})}
          if(stale.length>=1)add(4,'none',{...pos(),i,n});
        }
        // Strong links: one digit in one area (4+ empty squares) with exactly two notes; "no" boards have 3 or 4.
        if(need(13,'drill')||need(13,'ex')||need(13,'none')){
          const yes=[],no=[];
          for(let u=0;u<27;u++)for(let n=1;n<=9;n++){
            if(units[u].some(i=>b[i]===n)||units[u].filter(i=>!b[i]).length<4)continue;
            const open=units[u].filter(i=>!b[i]&&m[i]&bit(n));
            if(open.length===2)yes.push({u,n});
            if(open.length>=3&&open.length<=4)no.push({u,n});
          }
          // mix rows, columns and boxes
          const kind=Math.floor(rand()*3),byKind=a=>{const k=a.filter(o=>Math.floor(o.u/9)===kind);return k.length?k:a};
          if(yes.length){const o=pick(byKind(yes));add(13,'drill',{...pos(),u:o.u,n:o.n});add(13,'ex',{...pos(),u:o.u,n:o.n})}
          if(no.length){const o=pick(byKind(no));add(13,'none',{...pos(),u:o.u,n:o.n})}
        }
        // Pattern techniques: the pattern is the easiest move available and the only one of its kind.
        if(![2,3].includes(fam)){
          for(const t of PATS)if(t===fam&&movesFor(b,m,t).length===1&&(t<=6||new Set(movesFor(b,m,t)[0].cut.map(c=>c[1])).size===1)&&(t!==16||colouringOk(movesFor(b,m,t)[0]))&&(t!==21||E.erWide(movesFor(b,m,t)[0])))add(t,'drill',pos()),add(t,'ex',pos());
          for(const t of PATS)if(need(t,'none')&&!movesFor(b,m,t).length)add(t,'none',pos());
          // Putting it together: exactly one technique gives a move.
          const live=need(12,'drill')||need(12,'ex')?logicOrder.filter(t=>movesFor(b,m,t).length):[];
          if(live.length===1&&movesFor(b,m,live[0]).length===1)add(12,'drill',{...pos(),a:live[0]}),add(12,'ex',{...pos(),a:live[0]});
        }else add(12,'none',pos());
        // Apply: shrink the board around this pattern so that the technique stays required.
        if([2,3].includes(fam)&&need(fam,'apply')){
          const keep=new Set([...chosen.key,...chosen.cut.map(([i])=>i)]);
          let r=null;for(let k=0;k<3&&!r;k++)r=shrink(b,m,full,keep,(b2,m2)=>singlesLeft(b2,m2)===0&&requires(b2,m2,fam));
          if(r)add(fam,'apply',{b:str(r.b),d:encodeNotes(r.b,r.m)});
        }
        if(![2,3].includes(fam)&&need(12,'apply')&&trace(b,-1,logicOrder,m).done){
          const keep=new Set([...chosen.key,...chosen.cut.map(([i])=>i)]);
          const r=shrink(b,m,full,keep,(b2,m2)=>{const tr=trace(b2,-1,logicOrder,m2);return tr.done&&tr.steps.some(x=>![2,3].includes(x.t))});
          if(r)add(12,'apply',{b:str(r.b),d:encodeNotes(r.b,r.m)});
        }
      }
      // Apply: late positions where a pattern is required right now (no singles, pattern present, and the rest
      // can't be finished without it). Positions slightly too big get a few extra digits filled in.
      if(e>=10&&e<=34&&singlesLeft(b,m)===0){
        for(const t of [5,6,7,8,9,10,11,14,15,16,17]){
          if(!need(t,'apply')||!movesFor(b,m,t).length||!cracks(b,m,t))continue;
          if(e<=20){add(t,'apply',{b:str(b),d:encodeNotes(b,m)});continue}
          const mv=movesFor(b,m,t)[0],keep=new Set([...mv.key,...mv.cut.map(([i])=>i)]);
          let r=null;for(let k=0;k<4&&!r;k++)r=shrink(b,m,full,keep,(b2,m2)=>movesFor(b2,m2,t).length>0&&cracks(b2,m2,t));
          if(r)add(t,'apply',{b:str(r.b),d:encodeNotes(r.b,r.m)});
        }
        if(need(12,'apply')&&e<=20){const tr=trace(b,-1,logicOrder,m);if(tr.done&&tr.steps.some(x=>![2,3].includes(x.t)))add(12,'apply',{b:str(b),d:encodeNotes(b,m)})}
      }
      if(e>=12&&e<=18&&(need(4,'apply')||need(0,'apply')||need(1,'apply'))&&trace(b,-1,[2,3],m).done){
        add(4,'apply',{b:str(b),d:encodeNotes(b,m)});
        if(trace(b,-1,[0]).done&&!m.some((x,i)=>!b[i]&&x!==candidates(b)[i]))add(0,'apply',{b:str(b)});
        const bx=[...new Set(cells.filter(i=>!b[i]).map(box))].find(x=>{const n=units[18+x].filter(i=>!b[i]).length;return n>=3&&n<=5});
        if(bx!==undefined)add(1,'apply',{b:str(b),x:bx});
      }
      apply(b,m,chosen);
    }
    // one use per technique/kind per puzzle: keep a random one
    const byKey=new Map();for(const u of shuffle(uses))byKey.set(u.t+u.k,u);
    parentPort.postMessage({grid,uses:[...byKey.values()]});
  }
  const loop=()=>{analyse();setImmediate(loop)};loop();
}
