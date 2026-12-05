// Generates every lesson, drill, "no move" and Apply board from freshly generated puzzles,
// using only the app's own engine. Each slot gets its own puzzle (no solution grid is shared
// anywhere in the catalog). Output: tools/catalog.json, then injected into js/data.js.
//   node tools/build-catalog.mjs [minutes] [skills]   (default 12; skills e.g. 20,21 fills only those, leaving the rest alone)
// Corner marks and Center marks (18, 19) are made by tools/build-marks.mjs; this one keeps their entries.
// "No move" boards are only made for the yes-or-no Practice questions that use them (NONE_SKILLS); other skills have
// none. Some pools keep a mix (MIX): a board over its kind's share leaves a hole at its place (never the last drill
// board, the walkthrough's), and a new board of a kind still short fills it, so the other boards keep their place.
// Holes go first where no Spot practice list uses the board (tools/spot-boards.json).
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {loadEngine,root} from './engine.mjs';

const NEED={ex:3,drill:14,none:6,apply:2};
// Full notes, Elimination, Putting it together and Strong links ask yes-or-no questions whose "no" boards these are.
const NONE_SKILLS=new Set([1,4,12,13]);
// Pool mixes. Naked and hidden groups: about 6 pairs, 6 triples and 2 quads (kind: the group's size). Putting it
// together: the technique that works (p.a), spread out, two at most of any. Strong links' "no" boards: three notes.
const MIX={'5.drill':{2:6,3:6,4:2},'6.drill':{2:6,3:6,4:2},'12.drill':{11:2,7:2,17:1,20:1,21:1,8:1,5:1,6:1,9:1,14:1,15:1,16:1,10:1},'13.none':{3:6}};
const ONLY=process.argv[3]?process.argv[3].split(',').map(Number):null;
const TECHS=ONLY??[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,20,21];
// the pattern skills, in the order the loop below offers them
const PATS=[5,6,7,8,9,10,11,14,15,16,17,20,21];
// Strong links (13) is a concept lesson with no move, so it has no Apply puzzle. W-Wing and Empty Rectangle get
// theirs from tools/build-apply.mjs only.
const need_=(t,k)=>t===13&&k==='apply'||[20,21].includes(t)&&k==='apply'||k==='none'&&!NONE_SKILLS.has(t)?0:NEED[k];

if(isMainThread){
  const minutes=Number(process.argv[2]||12);
  const outPath=path.join(root,'tools/catalog.json');
  const cat=fs.existsSync(outPath)?JSON.parse(fs.readFileSync(outPath,'utf8')):{};
  const used=new Set();
  if(!ONLY){const E0=loadEngine();for(const t of [5,6,7,8,9,10,11,14,15,16,17])if(cat[t]?.apply)cat[t].apply=cat[t].apply.filter(p=>{const b=[...p.b].map(Number),m=E0.decodeNotes(b,p.d);return !E0.trace(b,-1,[2,3],m).done&&E0.trace(b,-1,[2,3,t],m).done&&E0.movesFor(b,m,t).length>0})}
  if(!ONLY){const E0=loadEngine();for(const k of ['drill','ex','none'])if(cat[1]?.[k])cat[1][k]=cat[1][k].filter(p=>{const b=[...p.b].map(Number),c=E0.candidates(b)[p.i];return [1,2,3,4,5,6,7,8,9].some(d=>!(c&E0.bit(d))&&[E0.row(p.i),9+E0.col(p.i),18+E0.box(p.i)].filter(u=>E0.units[u].some(j=>j!==p.i&&b[j]===d)).length===1)})}
  for(const t in cat)if(!NONE_SKILLS.has(+t))delete cat[t].none;
  // the kind of a board in a mixed pool (see MIX)
  const E1=loadEngine(),kindOf=(t,k,p)=>{const b=[...p.b].map(Number),m=E1.decodeNotes(b,p.d);
    if(t===12)return p.a;if(t===13)return E1.units[p.u].filter(i=>!b[i]&&m[i]&E1.bit(p.n)).length;return E1.movesFor(b,m,t)[0]?.key.length};
  // boards Spot practice lists use, by another skill (2) or by their own (1)
  const spotPath=path.join(root,'tools/spot-boards.json'),spotUse=new Map();
  if(fs.existsSync(spotPath))for(const [t,lv] of Object.entries(JSON.parse(fs.readFileSync(spotPath,'utf8'))))for(const L of Object.values(lv))for(const [key] of L){const [u,k]=key.includes('/')?key.split('/'):[t,key];spotUse.set(u+'.'+k,Math.max(spotUse.get(u+'.'+k)||0,u===t?1:2))}
  const holes={};
  for(const [tk,want] of Object.entries(MIX)){const [t,k]=tk.split('.');if(!TECHS.includes(+t)||!cat[t]?.[k])continue;
    const P=cat[t][k],last=k==='drill'?P.length-1:-1,count={};P.forEach((p,i)=>{if(i!==last){const c=kindOf(+t,k,p);count[c]=(count[c]||0)+1}});
    if(last>=0){const c=kindOf(+t,k,P[last]);count[c]=(count[c]||0)+1}
    const order=P.map((_,i)=>i).filter(i=>i!==last).sort((a,b)=>(spotUse.get(t+'.'+k+':'+a)||0)-(spotUse.get(t+'.'+k+':'+b)||0)||a-b);
    for(const i of order){const c=kindOf(+t,k,P[i]);if(count[c]>(want[c]??0)){count[c]--;P[i]=null}}
    holes[tk]=P.map((p,i)=>p?-1:i).filter(i=>i>=0);
    if(holes[tk].length)console.log(tk,'holes at',holes[tk].join(','));
  }
  // the kinds a mixed pool still needs
  const short=(t,k)=>{const want=MIX[t+'.'+k];if(!want)return null;const have={};cat[t][k].forEach(p=>{if(p){const c=kindOf(t,k,p);have[c]=(have[c]||0)+1}});return Object.keys(want).filter(c=>(have[c]||0)<want[c]).map(Number)};
  for(const t in cat)for(const k in cat[t])if(Array.isArray(cat[t][k]))cat[t][k].forEach(p=>p?.g&&used.add(p.g));
  for(const t of TECHS){cat[t]??={};for(const k in NEED){if(k==='none'&&!NONE_SKILLS.has(t))continue;cat[t][k]??=[];cat[t][k].forEach(p=>p&&used.add(p.g))}}
  const filled=a=>a.filter(Boolean).length;
  const missing=()=>TECHS.flatMap(t=>Object.keys(NEED).map(k=>[t,k,need_(t,k)-filled(cat[t][k]??[])])).filter(x=>x[2]>0);
  const report=()=>console.log(new Date().toISOString().slice(11,19),'missing:',missing().map(([t,k,n])=>t+'.'+k+'×'+n).join(' ')||'none');
  report();
  const workers=[];let seen=0;
  // open slots: 't.k', and for a mixed pool 't.k#kind' for each kind it still needs
  const broadcast=()=>{const open=missing().flatMap(([t,k])=>{const s=short(t,k);return s?s.map(c=>t+'.'+k+'#'+c):[t+'.'+k]});for(const w of workers)w.postMessage(open)};
  const finish=()=>{
    for(const w of workers)w.terminate();
    // holes nothing filled in time are dropped (the boards after them move up)
    for(const t of TECHS)for(const k in cat[t])if(Array.isArray(cat[t][k])&&cat[t][k].some(p=>!p)){console.log('NOTE: '+t+'.'+k+' has '+cat[t][k].filter(p=>!p).length+' unfilled hole(s), dropped');cat[t][k]=cat[t][k].filter(Boolean)}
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
      const open=uses.filter(u=>filled(cat[u.t][u.k])<need_(u.t,u.k)&&(!MIX[u.t+'.'+u.k]||short(u.t,u.k).includes(kindOf(u.t,u.k,u.pos))));
      if(!open.length)return;
      const scarcity=u=>({20:0,21:0,17:0,16:0,15:0,14:0,10:0,11:1,9:2,6:3,12:4,5:5,8:6,7:7}[u.t]??9)*10+({apply:0,ex:1,drill:2,none:3}[u.k]);
      open.sort((a,b)=>scarcity(a)-scarcity(b));
      const u=open[0];
      const P=cat[u.t][u.k],hole=P.indexOf(null);
      if(hole>=0)P[hole]={...u.pos,g:grid};else P.push({...u.pos,g:grid});used.add(grid);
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
  // a mixed pool asks for the kinds it still needs (see MIX)
  const need=(t,k,c)=>!open||open.has(t+'.'+k)||c!==undefined&&open.has(t+'.'+k+'#'+c)||c===undefined&&[...open].some(o=>o.startsWith(t+'.'+k+'#'));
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
    const add=(t,k,pos,c)=>{if(need(t,k,c))uses.push({t,k,pos})};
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
        if(e>=32&&e<=52&&(need(0,'drill')||need(0,'ex')||need(1,'drill')||need(1,'ex')||need(1,'none'))){
          const cand=candidates(b);
          const options=[];
          for(let u=0;u<27;u++)for(let n=1;n<=9;n++){
            const unit=units[u];
            if(unit.some(i=>b[i]===n))continue;
            const open=unit.filter(i=>!b[i]&&cand[i]&bit(n)),blank=unit.filter(i=>!b[i]);
            if(blank.length>=4&&open.length===1)options.push({u,n,ok:1});
          }
          const yes=options.filter(o=>o.ok);
          if(yes.length){const o=pick(yes);add(0,'drill',{b:str(b),u:o.u,n:o.n});add(0,'ex',{b:str(b),u:o.u,n:o.n})}
          // Pencil marks: a cell with 2-4 candidates and plenty of blockers.
          const uniqueBlock=i=>[1,2,3,4,5,6,7,8,9].some(d=>!(cand[i]&bit(d))&&[row(i),9+col(i),18+box(i)].filter(u=>units[u].some(j=>j!==i&&b[j]===d)).length===1);
          const pc=cells.filter(i=>!b[i]&&size(cand[i])>=2&&size(cand[i])<=4&&uniqueBlock(i));
          if(pc.length){const i=pick(pc);add(1,'drill',{b:str(b),i});add(1,'ex',{b:str(b),i});add(1,'none',{b:str(b),i})}
        }
        const ns=movesFor(b,m,2),hs=movesFor(b,m,3);
        if(ns.length===1)add(2,'drill',pos()),add(2,'ex',pos());
        if(!ns.length&&hs.length===1)add(3,'drill',pos()),add(3,'ex',pos());
        // Elimination: the chosen placement, with neighbors' notes not yet updated.
        if(chosen.put){
          const [i,n]=chosen.put;
          const stale=peers[i].filter(j=>m[j]&bit(n));
          const kinds=new Set(stale.map(j=>row(j)===row(i)?'r':col(j)===col(i)?'c':'b'));
          if(stale.length>=3&&kinds.size>=2){add(4,'drill',{...pos(),i,n});add(4,'ex',{...pos(),i,n})}
          if(stale.length>=1)add(4,'none',{...pos(),i,n});
        }
        // Strong links: one digit in one area (4+ empty squares) with exactly two notes; "no" boards have 3 or 4.
        if(need(13,'drill')||need(13,'ex')||need(13,'none',3)){
          const yes=[],no=[];
          for(let u=0;u<27;u++)for(let n=1;n<=9;n++){
            if(units[u].some(i=>b[i]===n)||units[u].filter(i=>!b[i]).length<4)continue;
            const open=units[u].filter(i=>!b[i]&&m[i]&bit(n));
            if(open.length===2)yes.push({u,n});
            if(open.length===3)no.push({u,n});
          }
          // mix rows, columns and boxes
          const kind=Math.floor(rand()*3),byKind=a=>{const k=a.filter(o=>Math.floor(o.u/9)===kind);return k.length?k:a};
          if(yes.length){const o=pick(byKind(yes));add(13,'drill',{...pos(),u:o.u,n:o.n});add(13,'ex',{...pos(),u:o.u,n:o.n})}
          if(no.length){const o=pick(byKind(no));add(13,'none',{...pos(),u:o.u,n:o.n},3)}
        }
        // Pattern techniques: the pattern is the easiest move available and the only one of its kind.
        if(![2,3].includes(fam)){
          for(const t of PATS)if(t===fam&&movesFor(b,m,t).length===1&&(t<=6||new Set(movesFor(b,m,t)[0].cut.map(c=>c[1])).size===1)&&(t!==16||colouringOk(movesFor(b,m,t)[0]))&&(t!==21||E.erWide(movesFor(b,m,t)[0])))add(t,'drill',pos(),movesFor(b,m,t)[0].key.length),add(t,'ex',pos());
          // Putting it together: exactly one technique gives a move.
          const live=need(12,'drill')||need(12,'ex')?logicOrder.filter(t=>movesFor(b,m,t).length):[];
          if(live.length===1&&movesFor(b,m,live[0]).length===1)add(12,'drill',{...pos(),a:live[0]},live[0]),add(12,'ex',{...pos(),a:live[0]});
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
