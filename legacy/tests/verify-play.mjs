// Re-verifies every puzzle in tools/play-puzzles.json with the app's own engine:
//  - 81 digits, givens count right and in its level's range;
//  - exactly one solution, and the full solve (every technique, plain notes) finishes it with that solution;
//  - the hardest technique and the per-technique step counts match what is stored, and the hardest
//    technique belongs to the puzzle's level;
//  - Medium and up stay hard to the end: the level's techniques are needed at least MIN_USES times (see neededUses), and the last
//    step that isn't a single leaves at most LATE empty squares (no long chain of singles after the hard part);
//  - 40 per level, ordered easier first, no solution grid shared with another Play puzzle, the catalog
//    or the app's puzzle library;
//  - js/data.js carries exactly this library (tools/inject-play.mjs);
//  - the first round of puzzles as Play deals them (shuffled by sudoku symmetries, as playPuzzle in js/lessons.js)
//    still needs the same hardest technique.
//   node tests/verify-play.mjs [file]
import fs from 'node:fs';
import path from 'node:path';
import {loadEngine,root,dataPath} from '../tools/engine.mjs';
import {playLine} from '../tools/inject-play.mjs';
import {LEVELS,RANGE,LEVEL_OF,PER_LEVEL,MIN_USES,LATE,grade,usedGrids,easierFirst} from '../tools/build-play.mjs';

const E=loadEngine();
const file=process.argv[2]||path.join(root,'tools/play-puzzles.json');
const data=JSON.parse(fs.readFileSync(file,'utf8'));
const failures=[];
const fail=(where,msg)=>failures.push(where+': '+msg);
const elsewhere=usedGrids(E);
const grids=new Map();

for(const level of LEVELS){
  const list=data[level];
  if(!Array.isArray(list)){fail(level,'missing');continue}
  if(list.length!==PER_LEVEL)fail(level,list.length+' puzzles (need '+PER_LEVEL+')');
  const graded=[];
  list.forEach((q,k)=>{
    const where=level+' #'+k;
    if(typeof q.p!=='string'||!/^[0-9]{81}$/.test(q.p)){fail(where,'not 81 digits');return}
    const b=[...q.p].map(Number),givens=b.filter(x=>x).length;
    if(givens!==q.givens)fail(where,'givens '+q.givens+' stored, '+givens+' on the board');
    const [lo,hi]=RANGE[level];
    if(givens<lo||givens>hi)fail(where,givens+' givens, outside '+lo+'-'+hi);
    const sols=E.solutions(b,2);
    if(sols.length!==1){fail(where,sols.length+' solutions');return}
    const g=sols[0].join('');
    if(grids.has(g))fail(where,'same solution grid as '+grids.get(g));else grids.set(g,where);
    if(elsewhere.has(g))fail(where,'solution grid already used in the catalog or puzzle library');
    const r=grade(E,b);
    if(!r.done){fail(where,'the full solve gets stuck');return}
    if(r.grid!==g)fail(where,'the solve ends on a different grid');
    if(r.hardest!==q.hardest)fail(where,'hardest is '+r.hardest+', stored '+q.hardest);
    if(LEVEL_OF[r.hardest]!==level)fail(where,'hardest technique '+r.hardest+' belongs to '+LEVEL_OF[r.hardest]);
    if(JSON.stringify(Object.entries(r.uses).sort())!==JSON.stringify(Object.entries(q.uses).map(([t,n])=>[t,n]).sort()))fail(where,'uses '+JSON.stringify(r.uses)+', stored '+JSON.stringify(q.uses));
    if(level!=='easy'&&r.levelUses<MIN_USES)fail(where,'the level’s techniques are used '+r.levelUses+' times (need '+MIN_USES+'+)');
    if(level!=='easy'&&r.left>LATE[level])fail(where,r.left+' empty squares left after the last hard step (at most '+LATE[level]+')');
    graded.push({hardSteps:r.hardSteps,givens,levelUses:r.levelUses,left:r.left});
  });
  for(let k=1;k<graded.length;k++)if(easierFirst(graded[k-1],graded[k])>0){fail(level,'not ordered easier first at #'+k);break}
  const by={};for(const q of list)by[q.hardest]=(by[q.hardest]||0)+1;
  const med=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)],U=graded.map(g=>g.levelUses),L=graded.map(g=>g.left);
  console.log(level.padEnd(7),list.length,'puzzles, givens',Math.min(...list.map(q=>q.givens))+'-'+Math.max(...list.map(q=>q.givens)),'hardest',JSON.stringify(by),level==='easy'?'':'level techniques needed min '+Math.min(...U)+' median '+med(U)+', empty after the last hard step median '+med(L)+' max '+Math.max(...L));
}

// Play deals puzzle s of level L as library[s % 40] shuffled by symmetry(spotSeed(L+1, s+1, 4099)) (js/lessons.js playPuzzle)
const dealtBefore=failures.length,seedOf=(...xs)=>xs.reduce((h,x)=>Math.imul(h^(x>>>0),16777619)>>>0,2166136261);
LEVELS.forEach((level,L)=>(data[level]||[]).forEach((q,s)=>{
  const S=E.symmetry(seedOf(L+1,s+1,4099)),{b}=E.symBoard(S,[...q.p].map(Number),[]);
  const r=grade(E,b);
  if(!r.done||r.hardest!==q.hardest)fail(level+' #'+s,'shuffled as Play deals it, the hardest technique is '+r.hardest+', not '+q.hardest);
}));
if(failures.length===dealtBefore)console.log('first round as dealt: hardest technique unchanged');
// Each difficulty's "Needs" line (PLAY_LEVEL_NEEDS in js/lessons.js) names exactly the techniques that are the hardest of at
// least one of its puzzles: every puzzle's hardest technique is on its line, and every name on a line is the hardest
// technique of some puzzle there (groups go by size: pairs, triples, quads).
const lessonSrc=fs.readFileSync(path.join(root,'js/lessons.js'),'utf8');
const NEEDS=new Function('return '+lessonSrc.match(/const PLAY_LEVEL_NEEDS=(\[.*?\]);/)[1])();
const NAME={7:'pointing',8:'box/line',9:'X-Wing',10:'Swordfish',14:'Skyscraper',15:'Kite',21:'Empty Rectangle',16:'Coloring',11:'XY-Wing',20:'W-Wing',17:'XYZ-Wing'};
const needsBefore=failures.length;
LEVELS.forEach((level,L)=>{
  if(level==='easy')return;
  const named=NEEDS[L].replace(/^Needs /,'').split(/, | or /).map(s=>s.trim().toLowerCase()),hardest=new Set();
  (data[level]||[]).forEach((q,s)=>{
    const t=q.hardest;
    let name=NAME[t];
    if(t===5||t===6){const tr=E.trace([...q.p].map(Number),-1,E.logicOrder),st=tr.steps.filter(x=>x.t===t).sort((a,b)=>b.key.length-a.key.length)[0];name=['pairs','triples','quads'][st.key.length-2]}
    hardest.add(name.toLowerCase());
    if(!named.includes(name.toLowerCase()))fail(level+' #'+s,'needs '+name+', but the line says "'+NEEDS[L]+'"');
  });
  for(const nm of named)if(!hardest.has(nm))fail(level,'the line names '+nm+', but no '+level+' puzzle needs it');
});
if(failures.length===needsBefore)console.log('"Needs" lines: each names exactly the hardest techniques of its puzzles');
if(!process.argv[2]&&!fs.readFileSync(dataPath,'utf8').split('\n').includes(playLine(data)))fail('js/data.js','Play library is out of date (run node tools/inject-play.mjs)');
if(failures.length){console.log(failures.length+' failure(s):\n'+failures.join('\n'));process.exit(1)}
console.log('all Play puzzles verified');
