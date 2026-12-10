// Final fixes A: the bugs from Codex's final review (FINAL-CODEX.md), each built from its repro.
//   M1 earning mastery leads to Mastered        M2 browser Back after a lesson's own Back
//   S1 Spot timer after a reload, and its target  S2 a double tap on Skip
//   S3 H and S in Play's coach sheet              S4 a malformed saved Play session
//   S5 a reload with a Settings view open         N1 Restore is silent
//   N2 Start over resets Pick a start             N3 a malformed welcomed flag
//   node tests/fix-bugs.mjs
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import {root} from '../tools/engine.mjs';

const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  let f=decodeURIComponent(new URL(req.url,'http://x').pathname);if(f.endsWith('/'))f+='index.html';
  const file=path.join(root,path.normalize(f));
  if(!file.startsWith(root)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://localhost:'+server.address().port,url=origin+'/';
// pass section names (M1 S3 ...) to run only those
const only=process.argv.slice(2),run=id=>!only.length||only.includes(id);
let passed=0,failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));c?passed++:failed++};

const browser=widenText(await chromium.launch());
const STORE='stillgrid-training';
const WELCOMED={v:7,theme:'light',welcomed:true,lessons:{}};
// A tab whose only document is the app (storage set before the first load, so history is [about:blank, app]).
async function open({save=WELCOMED,w=402,h=874,touch=false,mobile=false}={}){
  const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:mobile,reducedMotion:'reduce',
    storageState:save?{cookies:[],origins:[{origin,localStorage:[{name:STORE,value:JSON.stringify(save)}]}]}:undefined});
  // the service worker would cache the old scripts between checks
  await ctx.route('**/sw.js',r=>r.fulfill({status:404,body:''}));
  const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);await p.waitForFunction(()=>typeof page!=='undefined'&&!!document.querySelector('#app').firstElementChild);
  return {p,ctx,errors,q:(f,a)=>p.evaluate(f,a)};
}
const back=async p=>{await p.goBack({waitUntil:'commit'}).catch(()=>{});await p.waitForTimeout(250)};
const fwd=async p=>{await p.goForward({waitUntil:'commit'}).catch(()=>{});await p.waitForTimeout(250)};
const where=p=>p.evaluate(()=>({url:location.href,page,lesson,settings:settingsUi.open?settingsUi.view:null})).catch(()=>({url:p.url()}));

// Answer the open Practice question right, through Check (as a tap and Check would), then Next.
const ANSWER_ROUND=()=>{let n=0;const bad=[];
  while(session.task&&n<30){const t=session.task,x=t.x,mv=x.move,k=t.kind;
    if(k==='find'||k==='spot'&&spotTaps(x.t))t.sel=new Set(mv.put&&[0,2,3].includes(x.t)?[mv.put[0]]:mv.key);
    else if(k==='spot')t.yes=x.kind==='none'||!mv?0:1;
    if(k==='place'){t.cell=mv.put[0];t.digit=mv.put[1]}
    if(k==='notes')t.notes=new Set(x.notes);
    if(k==='cut')t.cuts=new Set(mv.cut.map(c=>c.join(':')));
    if(k==='explain')t.choice=t.opts.all.findIndex(o=>o.right);
    if(k==='order')t.pick=logicOrder.find(o=>movesFor(x.b,x.m,o).length);
    action('check');if(t.state!=='right')bad.push(k);action('next');n++}
  return {n,bad}};

// ---------- M1: earning mastery leads to the Mastered screen ----------
if(run('M1')){
console.log('\n== M1 mastery');
{
  const {p,ctx,q,errors}=await open();
  // Scanning with its Use it puzzle solved and the warm-up done: a clean Practice round masters it
  await q(()=>{const L=progress.lessons[S.SCAN];L.seen=true;L.learned=true;L.warm=true;L.applied=true;save()});
  await q(()=>{openLesson(S.SCAN,'drill');render()});
  const round=await q(A=>{const was=progress.lessons[S.SCAN].mastered;const {n,bad}=eval(A)();
    return {was,now:progress.lessons[S.SCAN].mastered,n,bad,summary:!!document.querySelector('#app .summary-card'),
      text:document.querySelector('#app .summary-card')?.innerText,main:document.querySelector('#app .summary-actions .button')?.dataset.a}},ANSWER_ROUND.toString());
  ok('a clean round masters Scanning and shows its recap',!round.was&&round.now&&round.summary&&/Skill mastered/.test(round.text),JSON.stringify(round));
  ok('the recap’s main button goes to Mastered, not straight to the next skill',round.main==='stage:done',JSON.stringify(round.main));
  await p.reload();await p.waitForTimeout(200);
  ok('after a reload the recap still leads to Mastered',await q(()=>document.querySelector('#app .summary-actions .button')?.dataset.a==='stage:done'));
  await p.click('#app .summary-actions .button');
  const m=await q(()=>({lesson,stage:progress.lessons[lesson].stage,card:!!document.querySelector('#app .mastered-card'),next:document.querySelector('#app .ls-m-next')?.dataset.a}));
  ok('pressing it opens the Mastered celebration, with its named Next skill button',m.lesson===0&&m.stage==='done'&&m.card&&/^lesson:/.test(m.next||''),JSON.stringify(m));
  // a repeat round on a mastered skill keeps its regular recap
  await q(A=>{action('stage:drill');eval(A)()},ANSWER_ROUND.toString());
  const again=await q(()=>({main:document.querySelector('#app .summary-actions .button')?.dataset.a,text:document.querySelector('#app .summary-card')?.innerText}));
  ok('a repeat clean round: the regular recap with Next skill',/^lesson:/.test(again.main||'')&&!/Skill mastered/.test(again.text),JSON.stringify(again));
  ok('M1 practice: no page errors',!errors.length,errors.join(' | '));
  await ctx.close();
}
{
  const {p,ctx,q,errors}=await open();
  // Scanning with a clean round passed: solving its Use it puzzle masters it
  await q(()=>{const L=progress.lessons[S.SCAN];L.seen=true;L.learned=true;L.warm=true;L.drilled=true;L.passed=true;save()});
  await q(()=>{openLesson(S.SCAN,'apply');render();let n=0;while(!solve.done&&n<600){action('solve-hint');n++}});
  const r=await q(()=>({done:solve.done,mastered:progress.lessons[S.SCAN].mastered,card:!!document.querySelector('#app .use-solved'),
    main:document.querySelector('#app .use-solved .button')?.dataset.a,acts:[...document.querySelectorAll('#app .use-solved [data-a]')].map(b=>b.dataset.a)}));
  ok('solving the Use it puzzle masters Scanning, its card shows',r.done&&r.mastered&&r.card,JSON.stringify(r));
  ok('the solved card’s main button goes to Mastered, not straight to the next skill',r.main==='stage:done'&&!r.acts.some(a=>/^lesson:/.test(a)),JSON.stringify(r.acts));
  await p.click('#app .use-solved .button');
  ok('pressing it opens the Mastered celebration',await q(()=>progress.lessons[lesson].stage==='done'&&!!document.querySelector('#app .mastered-card')));
  ok('once Mastered has been seen, a solved card offers Next skill again',await q(()=>/^<button class="button[^"]*" data-a="lesson:/.test(applyNext(S.SCAN))),await q(()=>applyNext(S.SCAN)));
  ok('M1 Use it: no page errors',!errors.length,errors.join(' | '));
  await ctx.close();
}
}

// ---------- M2: browser Back after a lesson's own Back button ----------
if(run('M2')){
console.log('\n== M2 history');
{
  const {p,ctx,q}=await open({save:{...WELCOMED,where:'home'}});
  ok('opens on Today',(await where(p)).page==='home');
  await p.click('#app .today-hero-go');
  ok('Up next opens the Scanning lesson',(await where(p)).page==='lesson');
  await p.click('#app .ls-back[data-a="learn"]');
  ok('its Back button (Learn) opens Learn',(await where(p)).page==='learn');
  await back(p);let w=await where(p);
  ok('browser Back from Learn: the lesson (still in Gridschool)',w.url.startsWith(origin)&&w.page==='lesson',JSON.stringify(w));
  await back(p);w=await where(p);
  ok('browser Back again: Today',w.url.startsWith(origin)&&w.page==='home',JSON.stringify(w));
  await fwd(p);w=await where(p);
  ok('Forward: the lesson',w.page==='lesson',JSON.stringify(w));
  await fwd(p);w=await where(p);
  ok('Forward again: Learn',w.page==='learn',JSON.stringify(w));
  await ctx.close();
}
{
  // the trip the in-app Back collapses: Learn → lesson → Learn, Back leaves Learn behind as before
  const {p,ctx,q}=await open({save:{...WELCOMED,where:'home'}});
  await p.locator('[data-a="learn"]:visible').first().click();
  await q(()=>action('lesson:0'));
  await p.click('#app .ls-back[data-a="learn"]');
  await back(p);let w=await where(p);
  ok('Today → Learn → lesson → its Back (Learn), browser Back: Today',w.page==='home'&&w.url.startsWith(origin),JSON.stringify(w));
  await ctx.close();
}
{
  // Next skill gets its own entry: Back returns to the lesson it was pressed on
  const save={...WELCOMED,where:'home',lessons:{scan:{seen:true,learned:true,warm:true,drilled:true,passed:true,applied:true,mastered:true,stage:'done'}}};
  const {p,ctx,q}=await open({save});
  await p.locator('[data-a="learn"]:visible').first().click();
  await q(()=>action('lesson:0'));
  ok('a mastered Scanning opens on Mastered',await q(()=>lesson===0&&!!document.querySelector('#app .mastered-card')));
  await p.click('#app .ls-m-next');
  const next=await q(()=>lesson);
  ok('Next skill opens the next lesson',next!==0&&(await where(p)).page==='lesson',String(next));
  await back(p);let w=await where(p);
  ok('browser Back: the lesson Next skill was pressed on',w.page==='lesson'&&w.lesson===0,JSON.stringify(w));
  await fwd(p);w=await where(p);
  ok('Forward: the next skill again',w.page==='lesson'&&w.lesson===next,JSON.stringify(w));
  await ctx.close();
}
}

// ---------- S1: the Spot timer after a reload, and its target on a new best ----------
if(run('S1')){
console.log('\n== S1 spot timer');
{
  const save={...WELCOMED,lessons:{xwing:{seen:true,learned:true,warm:true,drilled:true,stage:'spot'}}};
  const {p,ctx,q}=await open({save});
  await q(()=>{openLesson(S.XWING,'spot');render()});
  await q(()=>{clickCell(currentTask().x.move.key[0])});
  ok('a square tapped on an open board is saved as its answer',await q(()=>progress.lessons[S.XWING].spot.ans?.st==='open'&&progress.lessons[S.XWING].spot.ans.sel.length===1));
  await p.reload();await p.waitForTimeout(150);
  const a=await q(()=>({sel:currentTask()?.sel.size,n:document.querySelector('#app .ls-timer-n')?.textContent}));
  await p.waitForTimeout(2200);
  const b=await q(()=>document.querySelector('#app .ls-timer-n')?.textContent);
  ok('after a reload the selection is back and the countdown runs',a.sel===1&&Number(b)<Number(a.n),JSON.stringify({a,b}));
  await ctx.close();
}
{
  const save={...WELCOMED,lessons:{xwing:{seen:true,learned:true,warm:true,drilled:true,stage:'spot'}}};
  const {p,ctx,q}=await open({save});
  const r=await q(()=>{openLesson(S.XWING,'spot');render();spotRun.t0=Date.now()-5500;currentTask().x.move.key.forEach(clickCell);
    const before=+document.querySelector('#app .ls-timer-n').textContent;action('check');
    return {before,after:+document.querySelector('#app .ls-timer-n').textContent,fast:progress.lessons[S.XWING].spot.fast,best:document.querySelector('#app .ls-best').textContent}});
  ok('a first best: the ring stops where it was at Check (no jump to the new target)',r.fast===6&&Math.abs(r.after-r.before)<=1&&r.after>=24,JSON.stringify(r));
  ok('the card says New best',r.best==='New best: 6 seconds',r.best);
  const n=await q(()=>{action('spot-next');return +document.querySelector('#app .ls-timer-n').textContent});
  ok('the next board counts down from the new best',n===6,String(n));
  await ctx.close();
}
}

// ---------- S2: one double tap on Skip skips one board ----------
if(run('S2')){
console.log('\n== S2 spot skip');
{
  const save={...WELCOMED,lessons:{xwing:{seen:true,learned:true,warm:true,drilled:true,stage:'spot'}}};
  const {p,ctx,q}=await open({save,touch:true,mobile:true});
  await q(()=>{openLesson(S.XWING,'spot');render()});
  const n0=await q(()=>({n:progress.lessons[S.XWING].spot.n,a:progress.lessons[S.XWING].attempts.length}));
  await p.dblclick('#app [data-a="spot-skip"]');await p.waitForTimeout(100);
  const n1=await q(()=>({n:progress.lessons[S.XWING].spot.n,a:progress.lessons[S.XWING].attempts.length}));
  ok('a double tap on Skip moves on one board and logs one miss',n1.n===n0.n+1&&n1.a===n0.a+1,JSON.stringify({n0,n1}));
  await p.waitForTimeout(400);
  await p.click('#app [data-a="spot-skip"]');
  ok('a later tap on Skip still works',await q(n=>progress.lessons[S.XWING].spot.n===n+1,n1.n));
  for(let k=0;k<2;k++){await p.focus('#app [data-a="spot-skip"]');await p.keyboard.press('Enter')}await p.waitForTimeout(50);
  ok('the keyboard still skips straight away, every press',await q(n=>progress.lessons[S.XWING].spot.n===n+3,n1.n));
  await ctx.close();
}
}

// ---------- S3: H and S in Play's coach sheet ----------
if(run('S3')){
console.log('\n== S3 coach keys');
for(const [w,h] of [[768,1024],[402,874]]){
  const {p,ctx,q}=await open({w,h});
  await q(()=>{progress.play.level=0;progress.play.mode='coach';save();action('play');if(!game)action('play-start');if(game.paused)action('play-resume');game.mode='coach';render()});
  await p.locator('#app .play-board').click({position:{x:5,y:5}}).catch(()=>{});
  await q(()=>document.activeElement?.blur());
  await p.keyboard.press('h');
  const one=await q(()=>({line:!!document.querySelector('#app .pcl-msg'),hint:game.hint}));
  // fix-design M1/M5: on phones and tablets H brings up the coach line; its More opens the sheet
  ok(`${w}px: H brings up the coach line at hint 1`,one.line&&one.hint===1,JSON.stringify(one));
  await p.locator('#app .pcl-msg').click();
  ok(`${w}px: More opens the coach sheet, still at hint 1`,await q(()=>playUi.sheet==='coach'&&game.hint===1));
  await p.keyboard.press('h');
  const two=await q(()=>({sheet:playUi.sheet,hint:game.hint,text:document.querySelector('#play-layer .play-coach-next')?.textContent}));
  ok(`${w}px: H again in the sheet moves on to Where? (hint 2)`,two.sheet==='coach'&&two.hint===2,JSON.stringify(two));
  ok(`${w}px: the sheet then offers Show me`,/Show me/.test(two.text||''),JSON.stringify(two));
  await p.keyboard.press('s');
  const three=await q(()=>({sheet:playUi.sheet,hint:game.hint}));
  ok(`${w}px: S in the sheet is Show me (hint 3), once`,three.hint===3,JSON.stringify(three));
  await p.keyboard.press('s');
  ok(`${w}px: S with no Show me on offer does nothing`,await q(()=>game.hint===3));
  await p.keyboard.press('Escape');
  ok(`${w}px: Escape still closes the sheet`,await q(()=>!playUi.sheet));
  await ctx.close();
}
}

// ---------- S4: a malformed saved Play session ----------
if(run('S4')){
console.log('\n== S4 play save');
{
  const {p,ctx,q}=await open();
  const saved=await q(()=>{progress.play.level=0;save();action('play');if(!game)action('play-start');if(game.paused)action('play-resume');persistGame();return JSON.parse(localStorage.getItem('stillgrid-training'))});
  const key=Object.keys(saved.sessions).find(k=>/^play:0:/.test(k));
  delete saved.sessions[key].data.removed;
  saved.sessions[key].undo=[{b:'nope'},{...saved.sessions[key].data,notes:null}];
  await ctx.close();
  const o=await open({save:saved});
  const r=await o.q(()=>{action('play');if(game.paused)action('play-resume');const i=cells.find(i=>!game.data.b[i]);clickCell(i);action('pad:'+game.solution[i]);
    return {i,placed:game.data.b[i]===game.solution[i],removed:Array.isArray(game.data.removed)&&game.data.removed.length===81,undo:game.undo.length}});
  ok('a save missing data.removed resumes and takes a digit',r.placed&&r.removed,JSON.stringify(r));
  ok('a broken undo step is dropped, a repairable one kept (plus the new move)',r.undo===2,JSON.stringify(r));
  await o.q(()=>action('undo'));await o.q(()=>action('undo'));
  ok('undo through the repaired step works',await o.q(()=>Array.isArray(game.data.removed)&&game.data.notes.length===81));
  ok('S4: no page errors',!o.errors.length,o.errors.join(' | '));
  await o.ctx.close();
}
{
  const {p,ctx,q}=await open();
  const saved=await q(()=>{progress.play.level=0;save();action('play');if(!game)action('play-start');persistGame();return JSON.parse(localStorage.getItem('stillgrid-training'))});
  const key=Object.keys(saved.sessions).find(k=>/^play:0:/.test(k));
  saved.sessions[key].data.b=saved.sessions[key].data.b.map(()=>'x');
  await ctx.close();
  const o=await open({save:saved});
  const r=await o.q(()=>{action('play');if(game.paused)action('play-resume');const i=cells.find(i=>!game.data.b[i]);clickCell(i);action('pad:'+game.solution[i]);return game.data.b[i]===game.solution[i]});
  ok('an unrecoverable board is replaced by a fresh one that takes digits',r);
  ok('S4 fresh: no page errors',!o.errors.length,o.errors.join(' | '));
  await o.ctx.close();
}
}

// ---------- S5: a reload with a Settings view open ----------
if(run('S5')){
console.log('\n== S5 settings reload');
{
  const {p,ctx,q}=await open({save:{...WELCOMED,where:'home'}});
  await p.locator('[data-a="settings"]:visible').first().click();
  await p.click('.settings-sheet [data-a="about"]');
  ok('Settings → Why I made this',(await where(p)).settings==='about');
  await p.reload();await p.waitForTimeout(200);
  let w=await where(p);
  ok('a reload brings back Why I made this over Today',w.page==='home'&&w.settings==='about',JSON.stringify(w));
  await back(p);w=await where(p);
  ok('Back: the main Settings view',w.url.startsWith(origin)&&w.settings==='main',JSON.stringify(w));
  await back(p);w=await where(p);
  ok('Back: Today, Settings closed',w.url.startsWith(origin)&&w.page==='home'&&!w.settings,JSON.stringify(w));
  await fwd(p);w=await where(p);
  ok('Forward: Settings again',w.settings==='main',JSON.stringify(w));
  await fwd(p);w=await where(p);
  ok('Forward: Why I made this again',w.settings==='about',JSON.stringify(w));
  await ctx.close();
}
{
  // a dialog that can't come back (the coach sheet over a paused game): Today's history stays consistent
  const {p,ctx,q}=await open({save:{...WELCOMED,where:'home'}});
  await p.locator('[data-a="settings"]:visible').first().click();
  await q(()=>{const st=history.state.gridschool;history.replaceState({gridschool:{...st,layer:'play:coach'}},'')});
  await p.reload();await p.waitForTimeout(200);
  let w=await where(p);
  ok('a layer that can’t be reopened: the screen, nothing open',w.page==='home'&&!w.settings&&await q(()=>!playUi.sheet),JSON.stringify(w));
  await back(p);w=await where(p);
  ok('Back from there leaves for the page before (Today was the first screen), no dead press',!w.url.startsWith(origin),JSON.stringify(w));
  await ctx.close();
}
{
  // Settings shut with its own buttons stays shut after a reload (its history entry is left behind)
  const {p,ctx,q}=await open({save:{...WELCOMED,where:'home'}});
  await p.locator('[data-a="settings"]:visible').first().click();
  await p.click('.settings-sheet [data-a="about"]');
  await q(()=>{action('settings-main');render()});
  await p.reload();await p.waitForTimeout(200);
  let w=await where(p);
  ok('Why I made this left by its back button: a reload shows the main Settings view',w.settings==='main',JSON.stringify(w));
  await p.click('#settings-layer .settings-close');
  await p.reload();await p.waitForTimeout(200);
  w=await where(p);
  ok('Settings closed by its Close button: a reload shows Today, nothing open',w.page==='home'&&!w.settings,JSON.stringify(w));
  await ctx.close();
}
}

// ---------- N1: Restore is silent ----------
if(run('N1')){
console.log('\n== N1 restore sound');
{
  const {p,ctx,q}=await open();
  const code=await q(async()=>{const was=progress.lessons.map(L=>L.mastered);progress.lessons[S.SCAN].mastered=true;progress.lessons[S.SCAN].passed=true;progress.lessons[S.SCAN].stage='done';save();const c=await makeBackupCode();progress.lessons.forEach((L,k)=>L.mastered=was[k]);progress.lessons[S.SCAN].stage='learn';progress.prefs.sound=true;progress.lessons[1].seen=true;save();render();return c});
  await q(()=>{window.__played=[];soundPlay=n=>{__played.push(n);return false}});
  await p.locator('[data-a="settings"]:visible').first().click();
  await p.click('.settings-sheet [data-a="backup"]');
  await p.fill('#restore-input',code);
  await p.click('.settings-sheet [data-a="restore"]');await p.waitForTimeout(200);
  if(await p.$('.settings-sheet [data-a="restore-yes"]'))await p.click('.settings-sheet [data-a="restore-yes"]');
  await p.waitForTimeout(200);
  const r=await q(()=>({mastered:progress.lessons[S.SCAN].mastered,played:__played,msg:backup.msg,view:settingsUi.view,pending:!!backup.pending}));
  ok('restoring a backup with more mastered skills: restored, and no sound',r.mastered&&!r.played.includes('mastered'),JSON.stringify(r));
  await ctx.close();
}
}

// ---------- N2: Start over resets Pick a start ----------
if(run('N2')){
console.log('\n== N2 start over');
{
  const {p,ctx,q}=await open({save:null});
  await p.click('[data-a="onboard-go"]');await p.click('[data-a="onboard-pick:play"]');await p.click('[data-a="onboard-next"]');
  ok('I just want to play: Play',await q(()=>page==='play'));
  await p.locator('[data-a="settings"]:visible').first().click();
  await p.click('.settings-sheet [data-a="reset"]');await p.click('.settings-sheet [data-a="reset-yes"]');
  ok('Start over: Welcome',await q(()=>page==='welcome'));
  await p.click('[data-a="onboard-go"]');
  ok('Let’s go: Pick a start shows the fresh default, I’m new to sudoku',await q(()=>onboard.pick==='new'&&document.querySelector('.wl-opt-on')?.dataset.a==='onboard-pick:new'));
  await p.click('[data-a="onboard-pick:basics"]');await p.click('[data-a="onboard-next"]');await p.click('[data-a="onboard-back"]');
  ok('the pick still carries between Welcome steps in one visit',await q(()=>onboard.pick==='basics'));
  await ctx.close();
}
}

// ---------- N3: a malformed welcomed flag ----------
if(run('N3')){
console.log('\n== N3 welcomed flag');
{
  const {q,ctx}=await open({save:{v:7,theme:'light',welcomed:'false',lessons:{}}});
  ok('a save with welcomed "false" and no history opens Welcome',await q(()=>page==='welcome'));
  ok('the sanitizer: only true counts; history still counts for old saves',await q(()=>sanitize({v:7,welcomed:'false',lessons:{}}).welcomed===false&&sanitize({v:7,welcomed:1,lessons:{}}).welcomed===false&&sanitize({v:7,welcomed:true,lessons:{}}).welcomed===true&&sanitize({v:7,lessons:{scan:{seen:true}}}).welcomed===true));
  await ctx.close();
}
}

await browser.close();server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed?1:0);
