// Saved progress is keyed by technique id: old v3 saves and backup codes migrate onto the right lessons,
// and inserting a lesson in the middle of the list moves nobody's progress.
//   node tests/progress-ids.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {root,readCatalog} from '../tools/engine.mjs';

// the curriculum (T) is in js/lessons.js, the storage code in js/progress.js
const html=['js/lessons.js','js/progress.js'].map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n');
const fixture=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/v3-save.json'),'utf8'));
const v3=fixture.save;
let failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));if(!c)failed++};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// The catalog of lessons (T) and the storage code, run on their own. `insert` adds a lesson before `before`.
function loadStorage(insert=null){
  let tSrc=html.slice(html.indexOf('const T=['),html.indexOf('\n];',html.indexOf('const T=['))+3);
  if(insert){const at=tSrc.indexOf(" {id:'"+insert.before+"'");if(at<0)throw new Error('no '+insert.before);tSrc=tSrc.slice(0,at)+' '+insert.src+',\n'+tSrc.slice(at)}
  const store=html.slice(html.indexOf('const STORE='),html.indexOf('function save(){'));
  const mem={};
  const ctx={localStorage:{getItem:k=>mem[k]??null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}}};
  vm.createContext(ctx);
  vm.runInContext(tSrc+'\nconst N=T.length;\n'+store+'\nthis.S={T,IDS,sanitize,toStored,VERSION,APPLY_SWAPS,kindStreakOf,weekOf,localDay,mem:'+'null};',ctx);
  ctx.S.mem=mem;return ctx.S;
}
const A=loadStorage();
const byName=(S,p,name)=>p.lessons[S.T.findIndex(x=>x.name===name)];

console.log('== ids');
ok('every technique has a unique id',A.IDS.every(Boolean)&&new Set(A.IDS).size===A.IDS.length,A.IDS.join());
ok('VERSION is 7',A.VERSION===7);

console.log('== v3 save (real, from commit ebcc2ce)');
const p=A.sanitize(v3);
ok('mastered lessons stay on Scanning, Full notes, Naked singles',['Scanning','Full notes','Naked singles'].every(n=>byName(A,p,n).mastered)&&p.lessons.filter(L=>L.mastered).length===3);
ok('Pointing keeps passed + Apply stage + its attempt',(L=>L.passed&&!L.mastered&&L.stage==='apply'&&L.attempts.length===1&&!L.attempts[0].ok)(byName(A,p,'Pointing pairs & triples')));
ok('Elimination, part-way through the old Learn (step 2): Learn done, the warm-up starts at its first step',(L=>L.learned&&L.step===1&&L.stage==='learn')(byName(A,p,'Elimination')));
ok('a lesson still on the old walkthrough (step 0) is left as it was',p.lessons.filter(L=>!L.learned).every(L=>L.step===0));
ok('X-Wing keeps its Drill stage',byName(A,p,'X-Wing').stage==='drill');
ok('recent boards become id keys',eq(byName(A,p,'X-Wing').recent,['xwing:drill:7']));
ok('last lesson is X-Wing',A.T[p.last.t].id==='xwing');
ok('days kept',eq(p.days,v3.days));
const sess=p.sessions['drill:xwing:drill'];
ok('drill session key moves to the id',!!sess&&!p.sessions['drill:9:drill']);
ok('drill session question points at X-Wing by id',sess?.cur?.src?.id==='xwing'&&!('t' in sess.cur.src)&&sess.cur.src.idx===fixture.openQuestion.idx);
ok('drill session plan + used boards use ids',sess?.plan.every(([id])=>id==='xwing')&&sess.used.every(u=>u.startsWith('xwing:drill:')));

console.log('== stored v4 shape');
const st=A.toStored(p);
ok('lessons stored as an object keyed by id',!Array.isArray(st.lessons)&&eq(Object.keys(st.lessons),A.IDS));
ok('last stored by id',eq(st.last,{id:'xwing'}));
const round=A.sanitize(JSON.parse(JSON.stringify(st)));
ok('v4 save round-trips unchanged',eq(round,p));

console.log('== inserting a lesson in the middle');
const dummy={before:'nakedsubset',src:"{id:'dummy',name:'Dummy',tag:'A made-up lesson',builds:[],intro:[],tip:''}"};
const B=loadStorage(dummy);
ok('dummy lesson sits at position 5',B.T[5].id==='dummy'&&B.T.length===A.T.length+1);
for(const [label,src] of [['v4 save',st],['v3 save',v3]]){
  const q=B.sanitize(JSON.parse(JSON.stringify(src)));
  ok(label+': every lesson keeps its own progress',A.IDS.every((id,k)=>eq(q.lessons[B.IDS.indexOf(id)],p.lessons[k])));
  ok(label+': the dummy lesson starts fresh',eq(q.lessons[5],{stage:'learn',step:0,attempts:[],mastered:false,applied:false,passed:false,seen:false,recent:[]}));
  ok(label+': last lesson is still X-Wing',B.T[q.last.t].id==='xwing');
}

console.log('== Apply puzzles solved, one per board');
const ap=A.sanitize({v:4,lessons:{xwing:{applied:true,applyDone:['k1','k2','k1',7,null,'x'.repeat(40)],applyIdx:3},scan:{applied:true}}});
const apX=ap.lessons[A.IDS.indexOf('xwing')],apS=ap.lessons[A.IDS.indexOf('scan')];
ok('solved boards are kept, without repeats or junk',eq(apX.applyDone,['k1','k2'])&&apX.applyIdx===3&&apX.applied);
ok('an old save with just "applied" keeps it and gets no board list',apS.applied&&!('applyDone' in apS));
ok('solved boards round-trip through a v4 save',eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(ap)))).lessons[A.IDS.indexOf('xwing')].applyDone,['k1','k2']));
const sv=A.sanitize({v:4,lessons:{},sessions:{'apply:xwing:k1':{b:'1'.repeat(81),m:[],order:[],mistakes:2}}});
ok('unfinished Apply puzzles are kept in sessions by skill id and board',!!sv.sessions['apply:xwing:k1']);

console.log('== Use it puzzles replaced in round 1 (X-Wing before Skyscraper)');
{
  // a save as main wrote it, with main's retired boards (tests/fixtures/round1-apply-save.json)
  const R=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/round1-apply-save.json'),'utf8'));
  const hash=vm.runInNewContext(html.match(/const hash=[^\n]*/)[0]+';hash'),key=b=>hash(b).toString(36);
  const cat=readCatalog(),tOf={xwing:9,colouring:16,er:21},S=A.APPLY_SWAPS;
  ok('the swap list covers exactly the retired boards: each old key is a board from main, its new key the board now in that slot',
    eq(Object.keys(S).sort(),Object.keys(R.boards).sort())&&Object.entries(R.boards).every(([id,bs])=>eq(Object.keys(S[id]).sort(),bs.map(x=>key(x.b)).sort())&&bs.every(x=>S[id][key(x.b)]===key(cat[tOf[id]].apply[x.slot].b)&&cat[tOf[id]].apply[x.slot].b!==x.b)),JSON.stringify(S));
  const before=JSON.parse(JSON.stringify(R.save)),m=A.sanitize(JSON.parse(JSON.stringify(R.save))),L=id=>m.lessons[A.IDS.indexOf(id)];
  ok('Simple Coloring keeps its three solves, now on the boards in their place, and stays mastered',eq(L('colouring').applyDone,R.boards.colouring.map(x=>S.colouring[key(x.b)]))&&L('colouring').mastered&&L('colouring').applyIdx===1);
  ok('X-Wing keeps its one solve (still finished, so still in Keep sharp, which stays on it)',eq(L('xwing').applyDone,[S.xwing[key(R.boards.xwing[0].b)]])&&m.keep.id==='xwing'&&m.keep.sn===1);
  ok('unfinished puzzles on retired boards are dropped, nothing else is',Object.keys(m.sessions).length===0&&Object.keys(before.sessions).length===1);
  ok('the swap runs once: a migrated save loads the same again',eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(m)))),m));
  const other=A.sanitize({v:7,lessons:{colouring:{applyDone:['abc','1cp8wft']}},sessions:{'apply:colouring:abc':{b:'0'.repeat(81)}}});
  ok('other board keys and their unfinished puzzles are left alone',eq(other.lessons[A.IDS.indexOf('colouring')].applyDone,['abc','1cp8wft'])&&!!other.sessions['apply:colouring:abc']);
}

console.log('== Spot practice, per skill');
const sp=A.sanitize({v:4,lessons:{xwing:{stage:'spot',spot:{level:2,best:3,streak:2,n:14,prev:'drill:3',spent:13}},swordfish:{spot:{level:7,best:'x',streak:-3,n:1.5,prev:9}},pointing:{spot:'junk'}}});
const spX=sp.lessons[A.IDS.indexOf('xwing')],spS=sp.lessons[A.IDS.indexOf('swordfish')];
ok('level, best, streak and stream position are kept, and the Spot practice stage',spX.stage==='spot'&&eq(spX.spot,{level:2,best:3,streak:2,n:14,prev:'drill:3',spent:13}));
ok('junk spot values fall back to level 1 and a fresh streak',eq(spS.spot,{level:1,best:1,streak:0,n:0,prev:'',spent:-1})&&!('spot' in sp.lessons[A.IDS.indexOf('pointing')]));
{const g=A.sanitize({v:7,lessons:{nakedsingle:{spot:{level:1,n:4,got:2}},xwing:{spot:{level:1,got:'x'}}}});const gN=g.lessons[A.IDS.indexOf('nakedsingle')].spot;
ok('the boards-right count (naked singles end their Spot practice after two) is kept through a save, junk dropped',gN.got===2&&A.sanitize(JSON.parse(JSON.stringify(A.toStored(g)))).lessons[A.IDS.indexOf('nakedsingle')].spot.got===2&&!('got' in g.lessons[A.IDS.indexOf('xwing')].spot))}
ok('spot progress round-trips through a v4 save',eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(sp)))).lessons[A.IDS.indexOf('xwing')].spot,spX.spot));

const ans={n:14,lv:1,yes:1,sel:[3,40],st:'right',hint:0,tries:0,counted:true,broke:false,up:2};
const sa=A.sanitize({v:4,lessons:{xwing:{spot:{level:2,best:2,streak:0,n:14,prev:'',spent:14,ans}},swordfish:{spot:{level:1,n:3,ans:{...ans,n:2}}},kite:{spot:{n:5,ans:{n:5,lv:9,st:'right',sel:[]}}}}});
ok('an answered board is kept with its answer, and round-trips through a save',eq(sa.lessons[A.IDS.indexOf('xwing')].spot.ans,ans)&&eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(sa)))).lessons[A.IDS.indexOf('xwing')].spot.ans,ans));
{const fa={...ans,find:true};delete fa.yes;const sf=A.sanitize({v:7,lessons:{xwing:{spot:{level:2,n:14,ans:fa}}}}).lessons[A.IDS.indexOf('xwing')].spot.ans;
ok('a Find answer keeps its find mark through a save (so it is never taken for one from before)',sf.find===true&&eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(A.sanitize({v:7,lessons:{xwing:{spot:{level:2,n:14,ans:fa}}}}))))).lessons[A.IDS.indexOf('xwing')].spot.ans,sf))}
{const ha={...ans,find:true,h:'k3x9a'};delete ha.yes;const sh=A.sanitize({v:7,lessons:{xwing:{spot:{level:2,n:14,ans:ha}},kite:{spot:{level:1,n:5,ans:{...ha,n:5,h:'x'.repeat(40)}}}}});
ok('a Spot answer keeps the board it was on (h) through a save; a junk one is dropped',sh.lessons[A.IDS.indexOf('xwing')].spot.ans.h==='k3x9a'&&eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(sh)))).lessons[A.IDS.indexOf('xwing')].spot.ans,sh.lessons[A.IDS.indexOf('xwing')].spot.ans)&&!('h' in sh.lessons[A.IDS.indexOf('kite')].spot.ans))}
ok('an answer for another board, or a junk one, is dropped',!('ans' in sa.lessons[A.IDS.indexOf('swordfish')].spot)&&!('ans' in sa.lessons[A.IDS.indexOf('kite')].spot));

console.log('== settings and Play');
const fresh=A.sanitize(null);
ok('a fresh save is light (v7) with the default settings',fresh.theme==='light'&&fresh.v===7&&eq(fresh.prefs,{timer:true,mistakes:true,haptics:true,auto:false,match:true,peers:true,marks:false,motion:true,sound:false,bigText:false,shapes:false})&&eq(fresh.play,{level:0,mode:'coach',n:[0,0,0,0],cur:[-1,-1,-1,-1],tip:false}));
ok('an old save with dark keeps dark',A.sanitize({v:4,theme:'dark',lessons:{}}).theme==='dark');
ok('an old save with light keeps light',A.sanitize({v:4,theme:'light',lessons:{}}).theme==='light'&&A.sanitize(v3).theme===(v3.theme==='dark'?'dark':'light'));
ok('a save from the settings sheet keeps light',A.sanitize({v:4,theme:'light',prefs:{},lessons:{}}).theme==='light');
ok('a v5 save on match device (the old default) becomes light',A.sanitize({v:5,theme:'auto',prefs:{},lessons:{}}).theme==='light');
ok('a Play-side v6 save keeps match device and dark',A.sanitize({v:6,theme:'auto',lessons:{}}).theme==='auto'&&A.sanitize({v:6,theme:'dark',lessons:{}}).theme==='dark'&&A.sanitize({v:5,theme:'dark',lessons:{}}).theme==='dark');
ok('a save with no theme, or a junk one, is light',A.sanitize({v:5,lessons:{}}).theme==='light'&&A.sanitize({v:6,theme:'pink',lessons:{}}).theme==='light');
ok('match device round-trips through a save',A.sanitize(JSON.parse(JSON.stringify(A.toStored({...fresh,theme:'auto'})))).theme==='auto');
const st2=A.sanitize({v:4,theme:'light',prefs:{timer:false,haptics:false,auto:true,match:'yes',junk:true},play:{level:3,mode:'free',n:[4,2,'x',-1],cur:[3,2,0,0],tip:true},lessons:{}});
ok('settings are kept, junk ones fall back to the default',eq(st2.prefs,{timer:false,mistakes:true,haptics:false,auto:true,match:true,peers:true,marks:false,motion:true,sound:false,bigText:false,shapes:false})&&!('junk' in st2.prefs));
const st5=A.sanitize({v:7,prefs:{motion:false},lessons:{}}),st6=A.sanitize({v:7,prefs:{motion:'no'},lessons:{}});
ok('Motion (vision 2): an old save without it loads with motion on; off is kept and round-trips; junk is on',st2.prefs.motion===true&&st5.prefs.motion===false&&A.sanitize(JSON.parse(JSON.stringify(A.toStored(st5)))).prefs.motion===false&&st6.prefs.motion===true);
const st3=A.sanitize({v:7,prefs:{marks:true},lessons:{}}),st4=A.sanitize({v:7,prefs:{marks:'yes'},lessons:{}});
ok('the Note style (corner and center marks) is kept and round-trips through a save; junk is full notes',st3.prefs.marks===true&&A.sanitize(JSON.parse(JSON.stringify(A.toStored(st3)))).prefs.marks===true&&st4.prefs.marks===false);
ok('Play keeps its difficulty, mode, puzzle counts and open puzzles; junk falls back',eq(st2.play,{level:3,mode:'free',n:[4,2,0,0],cur:[3,-1,-1,-1],tip:true}));
ok('settings and Play round-trip through a save',eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(st2)))),st2));
const og=A.sanitize({v:4,lessons:{},sessions:{'coach:0:1':{data:{}},'free:2:0':{data:{}},'play:1:3':{data:{}},'drill:xwing:drill':{}}});
ok('games from the old free play library are dropped, others kept',eq(Object.keys(og.sessions).sort(),['drill:xwing:drill','play:1:3']));

console.log('== both migrations on one save');
// a v4 save from the Play branch (settings, Play, an old-style Learn step, an old game and a mastery round)
const both=A.sanitize({v:4,theme:'light',prefs:{timer:false},play:{level:2,n:[0,0,3,0],cur:[-1,-1,1,-1]},lessons:{elim:{stage:'mastery',step:3,seen:true}},sessions:{'coach:0:1':{},'drill:elim:mastery':{},'drill:elim:drill':{}}});
const bothElim=both.lessons[A.IDS.indexOf('elim')];
ok('the lesson path migration runs: Learn done, warm-up from step 1, mastery round opens Practice',bothElim.learned&&bothElim.step===1&&bothElim.stage==='drill');
ok('the settings migration runs: light kept (it came from Settings), timer off, Play kept',both.theme==='light'&&both.prefs.timer===false&&both.play.level===2&&both.play.cur[2]===1);
ok('old games and mastery rounds dropped, the Practice round kept',eq(Object.keys(both.sessions),['drill:elim:drill']));
// a v5 save from the live lesson page (no settings yet): light kept, Keep sharp kept
const live=A.sanitize({v:5,theme:'light',keep:{n:4,id:'xwing',sn:2,streak:3},lessons:{elim:{stage:'drill',step:2,learned:true,warm:true}}});
ok('a v5 lesson-page save: light kept, Keep sharp and the warm-up step kept',live.theme==='light'&&eq(live.keep,{n:4,id:'xwing',sn:2,streak:3})&&live.lessons[A.IDS.indexOf('elim')].step===2&&eq(live.play,fresh.play));
ok('a merged save round-trips',eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(both)))),both)&&eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(live)))),live));

console.log('== Learn-side v6: the tap-and-Check line, Spot answers in the attempts');
const xw0=A.IDS.indexOf('xwing');
ok('a fresh save has shown the line on no boards yet',eq(fresh.how,{spot:0,keep:0,drill:0}));
const old5=A.sanitize({v:5,keep:{n:7,id:'xwing',sn:2,streak:0},lessons:{xwing:{spot:{level:1,n:1}},pointing:{spot:{level:1,n:1},attempts:[{ok:true,time:1}]}}});
ok('a v5 save counts Spot and Keep sharp boards already played toward it (capped at 3); Practice starts at 0',eq(old5.how,{spot:2,keep:3,drill:0}));
const many5=A.sanitize({v:5,lessons:{xwing:{attempts:[1,2,3,4,5].map(time=>({ok:true,time}))},pointing:{attempts:[{ok:false,time:9}]}}});
ok('a v5 save with plenty of attempts still shows the Practice how-to line (drill 0)',many5.how.drill===0&&many5.lessons[xw0].attempts.length===5);
ok('a v3 or v4 save with attempts starts Practice at 0 too',A.sanitize({v:4,lessons:{xwing:{attempts:[{ok:true,time:1},{ok:true,time:2},{ok:true,time:3}]}}}).how.drill===0);
ok('the v3 save migrates too (four attempts already, Practice still at 0)',eq(p.how,{spot:0,keep:0,drill:0}));
const h6=A.sanitize({v:6,how:{spot:2,keep:'x',drill:99},lessons:{xwing:{spot:{level:1,n:4,logged:3}}}});
ok('a Learn-side v6 save keeps its counts; junk falls back, big ones cap at 3',eq(h6.how,{spot:2,keep:0,drill:3}));
ok('the last board logged in the attempts is kept and round-trips',h6.lessons[A.IDS.indexOf('xwing')].spot.logged===3&&eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(h6)))),h6));
ok('the old v3 fixture still loads and round-trips at v7',eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(p)))),p)&&A.toStored(p).v===7);

console.log('== v7: both v6 migrations, whichever v6 a save came from');
const xw=A.IDS.indexOf('xwing'),rt=q=>A.sanitize(JSON.parse(JSON.stringify(A.toStored(q))));
// a Learn-side v6 save: match device was still the default, the tap-and-Check counts are there
const learn6=A.sanitize({v:6,theme:'auto',how:{spot:1,keep:0,drill:2},keep:{n:5,id:'xwing',sn:3,streak:1},lessons:{xwing:{spot:{level:2,n:3,logged:3}}}});
ok('a Learn-side v6 save on match device (the old default) becomes light',learn6.theme==='light');
ok('a Learn-side v6 save keeps its counts and logged mark',eq(learn6.how,{spot:1,keep:0,drill:2})&&learn6.lessons[xw].spot.logged===3);
ok('a Learn-side v6 save told only by a logged mark still becomes light',A.sanitize({v:6,theme:'auto',lessons:{xwing:{spot:{level:1,n:2,logged:1}}}}).theme==='light');
ok('a Learn-side v6 save keeps light and dark',A.sanitize({v:6,theme:'dark',how:{spot:0,keep:0,drill:0},lessons:{}}).theme==='dark'&&A.sanitize({v:6,theme:'light',how:{},lessons:{}}).theme==='light');
// a Play-side v6 save: light the default (its match device was chosen), no tap-and-Check counts yet
const play6=A.sanitize({v:6,theme:'auto',keep:{n:2,id:'xwing',sn:1,streak:0},play:{level:1,mode:'free',n:[0,3,0,0],cur:[-1,2,-1,-1]},lessons:{xwing:{spot:{level:1,n:4}},pointing:{attempts:[{ok:true,time:1},{ok:false,time:2}]}}});
ok('a Play-side v6 save keeps match device',play6.theme==='auto');
ok('a Play-side v6 save counts Spot and Keep sharp boards toward the tap-and-Check line, Practice from 0',eq(play6.how,{spot:3,keep:2,drill:0}));
ok('a Play-side v6 save has no logged mark and keeps its Play state',!('logged' in play6.lessons[xw].spot)&&play6.play.level===1&&play6.play.mode==='free'&&play6.play.cur[1]===2);
ok('a Play-side v6 save with dark keeps dark',A.sanitize({v:6,theme:'dark',lessons:{}}).theme==='dark');
// v7: what the save says is what you get
ok('a v7 save keeps match device, light and dark',['auto','light','dark'].every(t=>A.sanitize({v:7,theme:t,how:{spot:0,keep:0,drill:0},lessons:{}}).theme===t));
ok('a v7 save with no counts (a backup code) counts boards already played; match device kept',(q=>q.theme==='auto'&&eq(q.how,{spot:1,keep:0,drill:0}))(A.sanitize({v:7,theme:'auto',lessons:{xwing:{spot:{level:1,n:1}}}})));
// both migrations run once: loading the result again changes nothing
const v5auto=A.sanitize({v:5,theme:'auto',keep:{n:1,id:'xwing',sn:0,streak:0},lessons:{xwing:{spot:{level:1,n:2}}}});
ok('a v5 save on match device: light and counts, then stable',v5auto.theme==='light'&&eq(v5auto.how,{spot:2,keep:1,drill:0})&&eq(rt(v5auto),v5auto));
ok('both migrations are idempotent for every kind of save',[p,learn6,play6,v5auto,h6,old5,live,both].every(q=>eq(rt(q),q)&&eq(rt(rt(q)),q)&&A.toStored(q).v===7));
ok('a migrated save played on: counts and match device survive the reload',(()=>{const q=rt(play6);q.how.spot=3;q.how.keep=3;q.theme='auto';const r=rt(q);return r.theme==='auto'&&eq(r.how,{spot:3,keep:3,drill:0})})());


console.log('== kind streak (vision 2: saved apart, rest days never break it)');
{
  const day=(base,k)=>{const d=new Date(base);d.setDate(d.getDate()-k);return A.localDay(d)};
  const sun=new Date(2026,11,6,15),at=(...ks)=>({streak:{days:ks.map(k=>day(sun,k)).sort(),did:{}}});
  // an old save (v7, before the streak) with years of practice days: loads, the streak starts at 0
  const old=A.sanitize({v:7,theme:'light',days:['2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06'],lessons:{scan:{mastered:true,stage:'done'}},how:{spot:0,keep:0,drill:0}});
  ok('an old save loads with an empty kind streak and the streak at 0',eq(old.streak,{days:[],did:{}})&&A.kindStreakOf(old,sun)===0&&old.lessons[0].mastered&&old.days.length===6);
  ok('an old save keeps its old days list as it was',eq(old.days,['2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06']));
  ok('the week of an old save has no practiced days',A.weekOf(old,sun).every(d=>d.st!=='on'&&!d.done));
  ok('junk streak data gives an empty streak',[null,5,'x',[],{days:'x'},{days:[1,'nope','2026-13-99x']}].every(q=>eq(A.sanitize({v:7,lessons:{},streak:q}).streak.days,[])));
  // Codex 4: what was done is kept per day now; Round 4's first one-day record ({day,k}) moves over
  ok('streak days are kept sorted, once each; a one-day record moves to the per-day list, known kinds only',(q=>eq(q.days,['2026-12-01','2026-12-02'])&&eq(q.did,{'2026-12-02':['keep','play']}))(A.sanitize({v:7,lessons:{},streak:{days:['2026-12-02','2026-12-01','2026-12-02'],did:{day:'2026-12-02',k:['keep','x','play','keep']}}}).streak));
  ok('the streak survives a save and a reload',(q=>eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(q)))).streak,q.streak))(A.sanitize({v:7,lessons:{},streak:{days:['2026-12-05','2026-12-06'],did:{day:'2026-12-06',k:['lesson']}}})));
  ok('practice days in a row count, today included',A.kindStreakOf(at(0,1,2),sun)===3);
  ok('today not practiced yet breaks nothing',A.kindStreakOf(at(1,2,3),sun)===3);
  ok('a rest day keeps the streak (it counts practice days only)',A.kindStreakOf(at(0,2,3),sun)===3);
  ok('two rest days in a row keep it',A.kindStreakOf(at(0,3,4),sun)===3);
  ok('a third day off in a row ends it',A.kindStreakOf(at(0,4,5),sun)===1);
  ok('two days off so far, today not yet practiced: still on',A.kindStreakOf(at(3,4),sun)===2);
  ok('three days off, today not yet practiced: over',A.kindStreakOf(at(4,5),sun)===0);
  const wk=A.weekOf(at(0,1,2,4,5,6),sun);
  ok('the week runs Monday to Sunday',wk.length===7&&wk[0].key==='2026-11-30'&&wk[6].key==='2026-12-06');
  ok('the week marks practice, a rest day and today',wk.map(d=>d.st).join()==='on,on,on,rest,on,on,today'&&wk[6].done,wk.map(d=>d.st).join());
  const gap=A.weekOf(at(0,4,5,6),sun);
  ok('three days off in a row are not rest days',gap.map(d=>d.st).join()==='on,on,off,off,off,on,today'||gap.map(d=>d.st).join()==='on,on,on,off,off,off,today',gap.map(d=>d.st).join());
  // Codex 4: days recorded out of order (a clock set back) still count from the earliest
  ok('Codex 4: a day recorded out of order (Tuesday first, then Monday) counts right away',A.kindStreakOf({streak:{days:['2026-12-08','2026-12-07'],did:{}}},new Date(2026,11,7,12))===1&&A.kindStreakOf({streak:{days:['2026-12-08','2026-12-07'],did:{}}},new Date(2026,11,8,12))===2);
  ok('Codex 4: each day keeps its own ticks',(q=>eq(q.did,{'2026-12-06':['play'],'2026-12-07':['keep','lesson']}))(A.sanitize({v:7,lessons:{},streak:{days:['2026-12-06','2026-12-07'],did:{'2026-12-06':['play'],'2026-12-07':['keep','lesson']}}}).streak));
  // Codex 5: impossible dates go; ticks only on practice days
  const bad=A.sanitize({v:7,lessons:{},streak:{days:['2026-02-30','2026-13-99','2026-12-07','2027-01-05'],did:{day:'2026-12-08',k:['play','spot','junk']}}}).streak;
  ok('Codex 5: Feb 30 and month 13 are dropped, a date ahead of the clock stays',eq(bad.days,['2026-12-07','2027-01-05']),JSON.stringify(bad.days));
  ok('Codex 5: ticks on a day that isn\'t a practice day are dropped',eq(bad.did,{}),JSON.stringify(bad.did));
  ok('Codex 5: leap day 2028-02-29 is a real date',eq(A.sanitize({v:7,lessons:{},streak:{days:['2028-02-29']}}).streak.days,['2028-02-29']));
  // Codex 12: 401 days in a row read 401 (the run is never trimmed), old runs beyond 400 go
  {const runDays=n=>Array.from({length:n},(_,k)=>day(sun,k)).sort();
   const long=A.sanitize({v:7,lessons:{},streak:{days:runDays(401)}}).streak;
   ok('Codex 12: an unbroken 401-day streak reads 401',long.days.length===401&&A.kindStreakOf({streak:long},sun)===401,long.days.length+' days, streak '+A.kindStreakOf({streak:long},sun));
   const split=A.sanitize({v:7,lessons:{},streak:{days:[...runDays(500).slice(0,450).map(d=>d.replace(/^2026|^2025/,y=>String(+y-3))),...runDays(10)]}}).streak;
   ok('Codex 12: an old run past the limit is trimmed to 400 days, the current run kept',split.days.length===400&&A.kindStreakOf({streak:split},sun)===10,split.days.length+' days');}
  // Codex 2: Up next is saved with the last skill opened
  {const q=A.sanitize({v:7,lessons:{},last:{id:'xwing',up:'scan'}});
   ok('Codex 2: the last skill opened and Up next are saved apart, and survive a reload',q.last.t===A.IDS.indexOf('xwing')&&q.last.up===A.IDS.indexOf('scan')&&eq(A.toStored(q).last,{id:'xwing',up:'scan'})&&eq(A.sanitize(JSON.parse(JSON.stringify(A.toStored(q)))).last,q.last));
   ok('Codex 2: an older save (no up) loads as before',eq(A.sanitize({v:7,lessons:{},last:{id:'xwing'}}).last,{t:A.IDS.indexOf('xwing')}));}
  const mid=A.weekOf(at(5,6),new Date(2026,11,2,9));
  ok('mid-week, later days are still to come',mid.map(d=>d.st).join()==='on,on,today,later,later,later,later',mid.map(d=>d.st).join());
}

console.log('== unknown and junk data');
const extra=A.sanitize({v:4,lessons:{gone:{mastered:true},__proto__:{mastered:true},scan:{mastered:true}},last:{id:'gone'}});
ok('unknown ids are ignored',extra.lessons.filter(L=>L.mastered).length===1&&extra.lessons[0].mastered&&extra.last===null);
ok('garbage still gives a fresh save',eq(A.sanitize({v:4,lessons:'x',sessions:[1]}).lessons,A.sanitize(null).lessons));

console.log(failed?'\n'+failed+' FAILED':'\nAll progress-id checks passed');process.exit(failed?1:0);
