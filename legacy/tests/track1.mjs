// Track 1 live fixes (12/8 audit): checks for each fix, over real HTTP (the offline checks need a service worker).
//   node tests/track1.mjs            (WIDE_TEXT=1 supported)
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import {root} from '../tools/engine.mjs';

const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
// fail: paths the server answers with this status instead (a server having a bad moment)
const fail=new Map();
const server=http.createServer((req,res)=>{
  let f=decodeURIComponent(new URL(req.url,'http://x').pathname);if(f.endsWith('/'))f+='index.html';
  if(fail.has(f)){res.writeHead(fail.get(f),{'content-type':'text/plain'});return res.end('Service Unavailable')}
  const file=path.join(root,path.normalize(f));
  if(!file.startsWith(root)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream','cache-control':'no-store'});fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://localhost:'+server.address().port+'/';
let failed=0,passed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));if(c)passed++;else failed++;return c};

const browser=widenText(await chromium.launch());
// A fresh save past Welcome, with no service worker (so every page load reads the files as they are now)
async function open({w=402,h=874,dark=false,touch=true,sw=false}={}){
  const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:touch,colorScheme:dark?'dark':'light',serviceWorkers:sw?'allow':'block'});
  const page=await ctx.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/503|Failed to load resource/.test(m.text()))errors.push(m.text())});
  await page.goto(url);await page.click('[data-a="onboard-go"]');await page.click('[data-a="welcome-skip"]');
  const q=(f,a)=>page.evaluate(f,a);
  return {ctx,page,q,errors};
}
const noErrors=(name,errors)=>ok(name+': no console errors',!errors.length,errors.join(' | '));

// ---------- 1. Use it: no proof gate; Play Auto-notes keeps a pattern's other erases ----------
console.log('\n== 1. Use it without the proof gate, Play Auto-notes');
{
  const {ctx,q,errors}=await open();
  // A7: Hard puzzle 21, after 34 coach moves the coach's move is Simple Coloring on 4, with 4s at r4c7 (33) and r1c6
  // (5) among its erases. Erasing r4c7 first breaks the chain the r1c6 erase was proved by; it still goes.
  const a7=await q(()=>{
    progress.prefs.auto=true;progress.play.level=2;progress.play.n[2]=21;progress.play.cur[2]=20;save();action('play');startGame();render();
    const g=game;
    for(let k=0;k<34;k++){const mv=available(g)[0];editGame(s=>{if(mv.put){const [i,n]=mv.put;s.b[i]=n}for(const [i,n] of mv.cut)s.removed[i]|=bit(n)})}
    const mv=available(g)[0],r={coloring:mv.t===S.COLORING,cuts:mv.cut.map(c=>c.join(':'))};
    g.noteMode=true;
    g.selected=33;action('pad:4');r.first=!(logicalNotes(g)[33]&bit(4));
    r.proofGone=!canProveErase(g.data.b,logicalNotes(g),5,4);
    g.selected=5;action('pad:4');r.second=!(logicalNotes(g)[5]&bit(4));r.toast=document.querySelector('#app .play-toast')?.innerText||'';
    action('undo');r.undone=!!(logicalNotes(g)[5]&bit(4));
    g.selected=5;action('pad:4');r.again=!(logicalNotes(g)[5]&bit(4));
    // erasing a digit forgets what the pattern proved (as Auto-notes' own erases are reset)
    const e=cells.find(i=>g.data.b[i]&&!g.given[i]);g.noteMode=false;g.selected=e;action('pad:0');r.reset=g.data.proven.every(x=>x===0);
    return r});
  ok('Auto-notes: after one erase breaks the pattern, its other erases still go (A7), with no toast',a7.coloring&&a7.cuts.includes('5:4')&&a7.cuts.includes('33:4')&&a7.first&&a7.proofGone&&a7.second&&!a7.toast,JSON.stringify(a7));
  ok('Auto-notes: undo brings that note back and it can be erased again; erasing a digit forgets the pattern',a7.undone&&a7.again&&a7.reset,JSON.stringify(a7));
  const msg=await q(()=>{const g=game;game=null;progress.play.level=0;progress.play.n[0]=1;progress.play.cur[0]=0;startGame();render();const h=game;h.noteMode=true;
    const i=cells.find(c=>!h.data.b[c]&&values(logicalNotes(h)[c]).length>1);h.selected=i;action('pad:'+h.solution[i]);return document.querySelector('#app .play-toast')?.innerText||''});
  ok('Auto-notes: a note no pattern rules out says so plainly: “No pattern rules that note out yet.”',msg==='No pattern rules that note out yet.',msg);
  // Use it mastery: a solve counts with 3 wrong digits or fewer; with more it says so and offers Start over
  const solveWith=n=>q(n=>{
    progress.lessons[S.NAKED_SINGLE].warm=true;openLesson(S.NAKED_SINGLE,'apply');startApply(S.NAKED_SINGLE,true);render();
    const s=solve,empty=cells.filter(i=>!s.b[i]);
    for(let k=0;k<n;k++){s.sel=empty[0];action('pad:'+(s.sol[empty[0]]%9+1))}
    for(const i of empty){s.sel=i;action('pad:'+s.sol[i])}
    const L=progress.lessons[S.NAKED_SINGLE];
    return {done:s.done,mistakes:s.mistakes,counted:applyIsSolved(S.NAKED_SINGLE,s.p),sub:document.querySelector('#app .use-solved-sub')?.innerText||'',reset:!!document.querySelector('#app .use-solved [data-a="apply-reset"]'),applied:!!L.applied}},n);
  const four=await solveWith(4);
  ok('Use it: a solve with 4 wrong digits is solved but doesn’t count, says so, and offers Start over',four.done&&four.mistakes===4&&!four.counted&&four.sub==='Try it again with fewer than 4 wrong digits to count it.'&&four.reset,JSON.stringify(four));
  const three=await solveWith(3);
  ok('Use it: a solve with 3 wrong digits counts toward mastery (no Start over on the card)',three.done&&three.mistakes===3&&three.counted&&three.applied&&!three.reset&&three.sub!==four.sub,JSON.stringify(three));
  noErrors('section 1',errors);await ctx.close();
}

// ---------- 2. Offline cache: HTTP errors fall back to the saved copy (A12); only Gridschool's caches go (A13) ----------
console.log('\n== 2. Offline cache');
{
  const ctx=await browser.newContext({viewport:{width:402,height:874},hasTouch:true});
  const page=await ctx.newPage();const q=(f,a)=>page.evaluate(f,a);
  // before Gridschool's worker is installed: another app's cache, and an old Gridschool one, on the same origin
  await page.goto(url+'nothing-here');
  await q(async()=>{await (await caches.open('sibling-app-v1')).put('/x',new Response('mine'));await caches.open('gridschool-v1')});
  await page.goto(url);
  await page.waitForFunction(()=>navigator.serviceWorker.ready.then(()=>true),null,{timeout:10000});
  await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:10000});
  const keys=await page.waitForFunction(async()=>{const k=await caches.keys();return !k.includes('gridschool-v1')&&k},null,{timeout:10000}).then(h=>h.jsonValue());
  const cur=fs.readFileSync(path.join(root,'sw.js'),'utf8').match(/CACHE=CACHE_PREFIX\+'(v\d+)'/)?.[1];
  ok('activation keeps another app’s cache, deletes an old Gridschool cache, keeps its own (A13)',keys.includes('sibling-app-v1')&&!keys.includes('gridschool-v1')&&keys.includes('gridschool-'+cur),JSON.stringify(keys));
  await page.click('[data-a="onboard-go"]');await page.click('[data-a="welcome-skip"]');
  // the server has a bad moment: every app file (and the page itself) answers 503
  for(const f of ['/','/index.html','/js/app.js','/js/play.js','/css/app.css'])fail.set(f,503);
  const errs=[];page.on('pageerror',e=>errs.push(e.message));
  await page.reload();
  const up=await page.waitForFunction(()=>typeof __sg!=='undefined'&&__sg.page==='home'&&!!document.querySelector('#app')?.children.length,null,{timeout:10000}).then(()=>true,()=>false);
  ok('a 503 from the server serves the saved copy: the app still opens on Today, no errors (A12)',up&&!errs.length,errs.join(' | '));
  fail.clear();
  // a 404 for a file never cached passes through as it came (no made-up page)
  const st=await q(()=>fetch('./not-a-file.js').then(r=>r.status));
  ok('a file that isn’t saved and isn’t on the server still answers 404',st===404,String(st));
  await ctx.close();
}

// ---------- 3. Color-blind shapes never put a check on a wrong Play digit (A15) ----------
console.log('\n== 3. Color-blind shapes in Play');
{
  const {ctx,page,q,errors}=await open();
  const shapeAt=(i,mistakes,d)=>q(([i,mistakes,d])=>{progress.prefs.shapes=true;progress.prefs.mistakes=mistakes;save();
    if(!game){progress.play.level=0;action('play');action('play-start')}
    const g=game;if(g.data.b[i])action('pad:0');g.selected=i;action('pad:'+(d==='right'?g.solution[i]:digits.find(n=>n!==g.solution[i]&&!peers[i].some(j=>g.data.b[j]===n))));render();
    const c=document.querySelector('#app .play-board [data-cell="'+i+'"]'),bg=getComputedStyle(c,'::after').backgroundImage;
    return {d:g.data.b[i],cls:c.className,shape:/%23139250/.test(bg)?'check':/%23c8261a/.test(bg)?'warning':'none',wrong:g.data.b[i]!==g.solution[i]}},[i,mistakes,d]);
  // r1c3 of the first Easy puzzle: a wrong digit there has no row, column or box clash
  const off=await shapeAt(2,false,'wrong');
  ok('Show mistakes off: a wrong digit with no clash gets no check (no shape at all)',off.wrong&&off.shape==='none'&&/placed-ungraded/.test(off.cls),JSON.stringify(off));
  const offRight=await shapeAt(2,false,'right');
  ok('Show mistakes off: a right digit gets no check either (the shape never grades)',offRight.shape==='none',JSON.stringify(offRight));
  const onWrong=await shapeAt(2,true,'wrong'),onRight=await shapeAt(2,true,'right');
  ok('Show mistakes on: a wrong digit gets the warning shape, a right one the check',onWrong.shape==='warning'&&onRight.shape==='check',JSON.stringify({onWrong,onRight}));
  noErrors('section 3',errors);await ctx.close();
}

// ---------- 4. Restore refuses a code it can't read, never as empty progress (A16) ----------
console.log('\n== 4. Restore');
{
  const {ctx,page,q,errors}=await open();
  const enc=o=>'GS0.'+Buffer.from(JSON.stringify(o)).toString('base64url');
  const read=c=>q(c=>__sg.readBackupCode(c).then(p=>({ok:true,mastered:p.lessons.filter(L=>L.mastered).length}),e=>({ok:false,why:e.message})),c);
  const newer=await read(enc({v:999,lessons:{'future-skill':{mastered:true}}}));
  ok('a code from a newer version is refused as newer (the synthetic v999 code from the audit)',!newer.ok&&newer.why==='newer',JSON.stringify(newer));
  const odd=[await read(enc({v:'7',lessons:{}})),await read(enc({v:7,lessons:{'future-skill':{mastered:true}}})),await read(enc({v:2,lessons:{scan:{mastered:true}}}))];
  ok('a made-up version, or lessons this version doesn’t know, are refused (never read as empty)',odd.every(r=>!r.ok&&r.why==='shape'),JSON.stringify(odd));
  // codes this app makes, and older shapes it still reads, go through as before
  const own=await q(async()=>{progress.lessons[0].mastered=true;save();return __sg.readBackupCode(await makeBackupCode()).then(p=>p.lessons.filter(L=>L.mastered).length)});
  const v3=await read(enc({v:3,lessons:[{mastered:true}]})),v7=await read(enc({v:7,lessons:{}}));
  ok('this app’s own code, a v3 list code and an empty v7 code still restore',own===1&&v3.ok&&v7.ok,JSON.stringify({own,v3,v7}));
  // in Settings: the plain message, and the save untouched
  const before=await q(()=>localStorage.getItem('stillgrid-training'));
  await q(()=>{action('settings');render()});
  await q(()=>{settingsUi.view='backup';render()});
  await page.fill('#restore-input',enc({v:999,lessons:{'future-skill':{mastered:true}}}));await page.click('[data-a="restore"]');
  const msg=await page.waitForFunction(()=>document.querySelector('.settings-sheet .backup-msg')?.innerText,null,{timeout:3000}).then(h=>h.jsonValue(),()=>'');
  ok('Settings: “This code is from a newer Gridschool…”, no Replace confirm, and the save is unchanged',/^This code is from a newer Gridschool\./.test(msg)&&!(await page.locator('.backup-confirm').count())&&await q(()=>localStorage.getItem('stillgrid-training'))===before,msg);
  noErrors('section 4',errors);await ctx.close();
}

// ---------- 5. Laptop Hint holds still under a resting pointer (A1) ----------
console.log('\n== 5. Laptop Hint under a still pointer');
{
  const {ctx,page,q,errors}=await open({w:1280,h:900,touch:false});
  await q(()=>{action('play');render();action('play-start');render()});
  // the e2e ladder loop, with a short timeout: a click that waits on a moving button fails here
  let stalls=0;
  for(let k=0;k<40;k++){
    const el=page.locator('#app :is(.play-hint-tool,.pcoach-go):visible').first();
    try{await el.scrollIntoViewIfNeeded({timeout:2500});await el.click({timeout:2500})}catch{stalls++;await page.mouse.move(5,5);await el.click()}
    if(await q(()=>!!game.data.finished))break;
  }
  ok('40 Hint clicks in a row, the pointer left where each landed: none waits on a moving button',!stalls,stalls+' stalled');
  // a pointer resting 1px inside the bottom edge: the button lifts once and stays (no hover on-off loop)
  await q(()=>{game.hint=0;game.shown=null;game.message='';render()});
  const go=page.locator('#app .pcoach-go');const r=await go.boundingBox();
  await page.mouse.move(r.x+r.width/2,r.y+r.height-1);await page.waitForTimeout(600);
  const tops=await q(()=>new Promise(res=>{const out=[],b=document.querySelector('#app .pcoach-go');let n=0;const f=()=>{out.push(+b.getBoundingClientRect().top.toFixed(2));if(++n<30)requestAnimationFrame(f);else res({tops:[...new Set(out)],hover:b.matches(':hover')})};f()}));
  ok('a pointer resting on the bottom edge: the button holds one position and stays hovered',tops.tops.length===1&&tops.hover,JSON.stringify(tops));
  // the coach's words never move the button: the resting line, then a dozen ladder steps (Hint, Where?, Show me, Do it)
  const ladder=await q(()=>{game.hint=0;game.shown=null;game.message='';render();const top=()=>Math.round(document.querySelector('#app .pcoach-go').getBoundingClientRect().top);const out=[top()];
    for(let k=0;k<12&&!game.data.finished;k++){action('hint');render();out.push(top())}return out});
  ok('the coach button holds one position through the ladder (three lines kept for the words)',new Set(ladder).size===1,JSON.stringify(ladder));
  noErrors('section 5',errors);await ctx.close();
}

// ---------- 6. The old icon scripts are gone (they drew the retired grid over the new logo) ----------
console.log('\n== 6. Icon scripts');
{
  const gone=['tools/make-icons.mjs','tools/make-og.mjs'].filter(f=>fs.existsSync(path.join(root,f)));
  ok('tools/make-icons.mjs and tools/make-og.mjs are deleted',!gone.length,gone.join());
  const docs=['README.md','tools/README.md','design.md','package.json'].filter(f=>fs.existsSync(path.join(root,f))&&/make-(icons|og)\.mjs`?:|node tools\/make-(icons|og)/.test(fs.readFileSync(path.join(root,f),'utf8')));
  ok('no doc or script still says to run them',!docs.length,docs.join());
  ok('the logo’s source files are there',['icons/favicon.svg','icons/mark.svg'].every(f=>fs.existsSync(path.join(root,f))));
}

// ---------- 7. CI: the browser suites split across parallel jobs; Pages deploys the new app after app.yml passes on main ----------
console.log('\n== 7. CI');
{
  const wf=f=>fs.readFileSync(path.join(root,'.github/workflows',f),'utf8');
  const test=wf('test.yml'),deploy=wf('deploy.yml');
  // every suite in package.json's test script runs in exactly one CI job (the data job runs the four data checks)
  const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
  const names=pkg.scripts.test.split('&&').map(c=>c.trim().match(/tests\/([\w-]+)\.mjs/)[1]).flatMap(n=>n==='e2e'?['e2e-desktop','e2e-phone']:[n]);
  const data=pkg.scripts['test:data'].split('&&').map(c=>c.trim().match(/tests\/([\w-]+)\.mjs/)[1]);
  const groups=[...test.matchAll(/- group: .+\n\s+only: '?([^'\n]*)'?\n\s+skip: '?([^'\n]*)'?/g)].map(m=>({only:m[1].split(',').filter(Boolean),skip:m[2].split(',').filter(Boolean)}));
  const runs=n=>groups.filter(g=>g.only.length?g.only.includes(n):!g.skip.includes(n)).length+(data.includes(n)&&/run: npm run test:data/.test(test)?1:0);
  const off=names.filter(n=>runs(n)!==1);
  ok('test.yml: every suite runs in exactly one job ('+names.length+' suites, '+groups.length+' browser jobs + data)',groups.length>=2&&!off.length,off.map(n=>n+':'+runs(n)).join());
  ok('test.yml: the browser jobs use the parallel runner, 30 minutes each at most',/run: npm run test:par/.test(test)&&/browser:[\s\S]*timeout-minutes: 30/.test(test)&&!/timeout-minutes: 40/.test(test));
  // since the switch (plan step 8) the new app (app.yml) gates main and is published at /; the old app is the rollback
  ok('deploy.yml: runs after app passes on a push to main and publishes its build at /; site=legacy rolls back to the old app at tag legacy-v55',/workflow_run:\s*\n\s*workflows: \[app\]\s*\n\s*types: \[completed\]\s*\n\s*branches: \[main\]/.test(deploy)&&/conclusion == 'success'/.test(deploy)&&/event == 'push'/.test(deploy)&&/head_branch == 'main'/.test(deploy)&&/options: \[new, legacy\]/.test(deploy)&&/ref: legacy-v55/.test(deploy)&&/name: site/.test(deploy));
  ok('deploy.yml: pages: write and id-token: write, upload-pages-artifact then deploy-pages',/pages: write/.test(deploy)&&/id-token: write/.test(deploy)&&deploy.indexOf('actions/upload-pages-artifact')>0&&deploy.indexOf('actions/upload-pages-artifact')<deploy.indexOf('actions/deploy-pages'));
}

// ---------- 8. A new install follows the phone (Auto); saved choices stay; the browser bar matches what's shown (C4) ----------
console.log('\n== 8. Theme default');
{
  const ctx=await browser.newContext({viewport:{width:402,height:874},hasTouch:true,colorScheme:'dark',serviceWorkers:'block'});
  const page=await ctx.newPage();const q=(f,a)=>page.evaluate(f,a);
  const state=()=>q(()=>({saved:__sg.progress().theme,shown:document.documentElement.dataset.theme,bar:[...new Set([...document.querySelectorAll('meta[name="theme-color"]')].map(m=>m.content))]}));
  await page.goto(url);await page.click('[data-a="onboard-go"]');await page.click('[data-a="welcome-skip"]');
  const fresh=await state();
  ok('a new install on a dark phone: Auto, dark, and the browser bar the night color',fresh.saved==='auto'&&fresh.shown==='dark'&&fresh.bar.join()==='#15122c',JSON.stringify(fresh));
  await page.emulateMedia({colorScheme:'light'});await page.waitForTimeout(100);
  const flip=await state();
  ok('the phone switches to light: the app and the bar follow, live',flip.saved==='auto'&&flip.shown==='light'&&flip.bar.join()==='#f5f3fb',JSON.stringify(flip));
  await page.emulateMedia({colorScheme:'dark'});
  const saved=[];
  for(const [theme,want] of [['light','light'],[undefined,'light'],['dark','dark'],['auto','dark']]){
    await q(t=>{const o={v:7,welcomed:true,lessons:{}};if(t)o.theme=t;localStorage.setItem('stillgrid-training',JSON.stringify(o))},theme);await page.goto(url);
    const st=await state();saved.push({theme,...st});
    ok((theme?'a saved '+theme:'a save with no theme')+' on a dark phone opens '+want+' (unchanged), bar to match',st.shown===want&&st.saved===(theme||'light')&&st.bar.join()===(want==='dark'?'#15122c':'#f5f3fb'),JSON.stringify(st));
  }
  await ctx.close();
}

// ---------- 9. Phones held sideways: no board taller than the window, the keys reachable with the board in view (D4) ----------
console.log('\n== 9. Landscape boards');
for(const [w,h] of [[874,402],[844,390],[667,375],[568,320],[932,430]]){
  const {ctx,page,q,errors}=await open({w,h});
  const fails=[];
  const look=async name=>{await page.waitForTimeout(300);
    const r=await q(()=>{const f=[...document.querySelectorAll('#app .board-frame')].find(e=>e.offsetParent),pad=document.querySelector('#app .pad'),bar=document.querySelector('#app .qbar');
      const box=()=>f.getBoundingClientRect(),inView=e=>{const b=e.getBoundingClientRect();return b.top>=-1&&b.bottom<=innerHeight+1};
      const out={bd:Math.round(box().height),H:innerHeight,sideways:document.documentElement.scrollWidth>innerWidth};
      // scrolled to the board: is the pad on screen too? if not, scrolled to the pad: is the whole board still there?
      scrollTo(0,box().top+scrollY-12);out.together=!pad||inView(f)&&inView(pad);
      if(pad&&!out.together){pad.scrollIntoView({block:'end'});out.atKeys=inView(f)&&inView(pad)}
      // a question bar pinned to the window never covers the board
      if(bar&&getComputedStyle(bar).position==='fixed'){const a=bar.getBoundingClientRect(),b=box();out.barClear=a.left>=b.right||a.top>=b.bottom}
      scrollTo(0,0);return out});
    if(!(r.bd<=r.H-20&&!r.sideways&&(r.together||r.atKeys)&&r.barClear!==false))fails.push(name+' '+JSON.stringify(r))};
  await q(()=>{action('play');render();action('play-start');render()});await look('play');
  await q(()=>{progress.lessons[9].warm=true;openLesson(9,'learn');render()});await look('watch');
  await q(()=>{action('stage:drill');render()});await look('practice');
  await q(()=>{action('stage:apply');render()});await look('useit');
  ok(w+'x'+h+': Play, Watch, Practice and Use it boards fit the window’s height, keys reachable with the whole board in view, no bar over it',!fails.length,fails.join(' | '));
  noErrors(w+'x'+h,errors);await ctx.close();
}
// held upright nothing changes: Play's board is still the phone's width
{
  const {ctx,q}=await open({w:402,h:874});
  const bw=await q(()=>{action('play');render();action('play-start');render();return document.querySelector('#app .board-frame').getBoundingClientRect().width});
  ok('402x874 upright: Play’s board still at least 90% of the width',bw>=402*.9,String(bw));await ctx.close();
}

await browser.close();server.close();
console.log('\n'+passed+' passed, '+failed+' failed');
process.exit(failed?1:0);

