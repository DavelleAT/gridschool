// Vision 2 Lessons (Round 5): the lesson header and stage pills, Watch's teaching motion, Spot practice (header,
// flame, timer ring, Your best, Skip), Keep sharp (the quietest screen) and its empty page, and Mastered.
//   node tests/lessons-v2.mjs
// Header and pills on every stage; pills hidden on short phones' question screens; Watch's bands still with Motion
// off; the timer ring's states (running, last 3 s, run out, stopped on an answer) and the saved best time (an old save
// without one loads unchanged); Skip; Keep sharp's board before its question; the empty page's button centered;
// Mastered at 320, 375, 402, 768 and 1280, light and dark: no sideways scroll, 44px taps, nothing cut off, laptop
// column centered with its buttons in a row, no rays or confetti with Motion off; no overlap with the board.
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import path from 'node:path';
import {root} from '../tools/engine.mjs';

let passed=0,failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));c?passed++:failed++};
const url='file://'+path.join(root,'index.html');
const browser=widenText(await chromium.launch());
const errors=[];

async function page(w=402,h=874,theme='light'){
  const p=await browser.newPage({viewport:{width:w,height:h}});
  p.on('pageerror',e=>errors.push(w+'x'+h+': '+e.message));
  await p.goto(url);await p.evaluate(()=>localStorage.clear());await p.goto(url);
  await p.evaluate(th=>{progress.welcomed=true;progress.theme=th;save()},theme);await p.goto(url);
  return p;
}
const MASTER=`(t=>{Object.assign(progress.lessons[t],{seen:true,learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'done'});save()})`;

// ---------- the header and the stage pills on every stage ----------
{
  const p=await page();
  const r=await p.evaluate(()=>{const out={};const t=S.XWING;progress.lessons[t].warm=true;
    for(const st of ['learn','drill','apply','spot']){openLesson(t,st);render();
      const h=document.querySelector('#app .ls-head');
      out[st]={head:!!h,name:h?.querySelector('.ls-name')?.textContent,sub:h?.querySelector('.ls-sub')?.textContent||'',
        back:h?.querySelector('.ls-back')?.dataset.a,segs:h?.querySelectorAll('.ls-segs i').length||0,
        pills:[...document.querySelectorAll('#app .ls-pills .ls-pill')].map(b=>b.textContent.replace(/\(done\)/,'').trim()),
        on:document.querySelector('#app .ls-pills .path-on')?.dataset.a,
        topbar:getComputedStyle(document.querySelector('header.top')).display}}
    return out});
  for(const [st,x] of Object.entries(r))ok(`header on ${st}: back, name, stage pills Watch / Practice / Spot / Use it, the current one filled; the top bar steps aside`,
    x.head&&x.back==='learn'&&x.pills.join('|').startsWith('Watch|Practice|Spot|Use it')&&x.on==='stage:'+st&&x.topbar==='none'&&
    (st==='spot'?x.name==='Spot practice'&&x.sub==='X-Wing · level 1':x.name==='X-Wing'&&x.segs===10),JSON.stringify(x));
  await p.close();
}

// ---------- short phones: the pill row hides on question screens; 402 keeps it ----------
for(const [w,h,hide] of [[402,874,false],[375,667,true],[320,568,true]]){
  const p=await page(w,h);
  const r=await p.evaluate(()=>{const out={};const t=S.XWING;progress.lessons[t].warm=true;
    for(const st of ['learn','drill','spot']){openLesson(t,st);render();const s=document.querySelector('#app .ls-pills');out[st]=!!s&&getComputedStyle(s).display!=='none'}
    return out});
  ok(`${w}x${h}: stage pills ${hide?'hidden':'shown'} on Watch, Practice and Spot`,Object.values(r).every(v=>v===!hide),JSON.stringify(r));
  await p.close();
}

// ---------- Watch: bands sweep and squares pop; Motion off stills them ----------
{
  const p=await page();
  const anim=()=>p.evaluate(()=>{const b=document.querySelector('#app .studio.intro .scan-overlay rect[class*="band-"]');return b?getComputedStyle(b).animationName:'no band'});
  const go=async()=>{await p.evaluate(()=>{const t=S.XWING;progress.lessons[t].seen=true;openLesson(t,'learn');tutStart(t);render();for(let k=0;k<20&&!document.querySelector('#app .scan-overlay rect[class*="band-"]');k++){action('tut-step:1');render()}})};
  await go();const on=await anim();
  await p.evaluate(()=>{progress.prefs.motion=false;save();render()});const off=await anim();
  ok('Watch: a band sweeps in (Motion on), and is still with Motion off',/^ls-sweep/.test(on)&&off==='none',on+' / '+off);
  await p.close();
}

// ---------- Spot practice: flame, timer ring states, Your best, Skip ----------
{
  const p=await page();
  const ring=()=>p.evaluate(()=>{const e=document.querySelector('#app .ls-timer');if(!e)return null;const f=e.querySelector('.ls-timer-fill');
    return {n:e.querySelector('.ls-timer-n').textContent,low:e.classList.contains('ls-timer-low'),out:e.classList.contains('ls-timer-out'),stroke:getComputedStyle(f).stroke,size:Math.round(e.getBoundingClientRect().width)}});
  await p.evaluate(()=>{openLesson(S.XWING,'spot');render()});
  let r=await ring();const best0=await p.evaluate(()=>document.querySelector('#app .ls-best')?.textContent);
  ok('spot: a 66px ring starts at 30 seconds in tang, "Your best: none yet", no flame yet',r&&r.n==='30'&&!r.low&&!r.out&&r.size===66&&r.stroke==='rgb(255, 154, 31)'&&best0==='Your best: none yet'&&!(await p.$('#app .ls-flame')),JSON.stringify({r,best0}));
  ok('spot: no help in the bar, Skip and Check instead',await p.evaluate(()=>!document.querySelector('#app .qbar [data-a="hint"],#app .qbar [data-a="reveal"]')&&!!document.querySelector('#app .qbar [data-a="spot-skip"]')&&!!document.querySelector('#app .qbar [data-a="check"]')));
  await p.evaluate(()=>{spotRun.t0=Date.now()-27500});await p.waitForTimeout(450);r=await ring();
  ok('spot: the last 3 seconds turn tomato',r.n==='3'&&r.low&&r.stroke==='rgb(255, 90, 71)',JSON.stringify(r));
  await p.evaluate(()=>{spotRun.t0=Date.now()-31000});await p.waitForTimeout(450);r=await ring();
  ok('spot: run out, the ring rests at 0 and nothing else happens',r.n==='0'&&r.out&&!r.low&&await p.evaluate(()=>currentTask().state==='open'),JSON.stringify(r));
  // answer right in about 7 seconds: the clock stops and a new best is kept
  const best=await p.evaluate(()=>{spotRun.t0=Date.now()-7200;currentTask().x.move.key.forEach(clickCell);action('check');render();return {fast:progress.lessons[S.XWING].spot.fast,line:document.querySelector('#app .ls-best').textContent,n:document.querySelector('#app .ls-timer-n').textContent}});
  await p.waitForTimeout(450);const after=await ring();
  ok('spot: right first time stops the clock and keeps the best time ("New best: 7 seconds")',best.fast===7&&best.line==='New best: 7 seconds'&&after.n===best.n&&!after.low,JSON.stringify({best,after}));
  ok('spot: the tang flame shows the streak',await p.evaluate(()=>{const f=document.querySelector('#app .ls-flame');return !!f&&f.textContent.trim()==='1 in a row'&&getComputedStyle(f).rotate==='3deg'}));
  await p.evaluate(()=>action('spot-next'));
  const next=await p.evaluate(()=>({line:document.querySelector('#app .ls-best').textContent,n:document.querySelector('#app .ls-timer-n').textContent}));
  ok('spot: the next board counts down from your best',next.line==='Your best: 7 seconds'&&next.n==='7',JSON.stringify(next));
  const skip=await p.evaluate(()=>{const S_=progress.lessons[S.XWING].spot,n=S_.n,tries=progress.lessons[S.XWING].attempts.length;action('spot-skip');render();
    return {moved:S_.n===n+1,streak:S_.streak,logged:progress.lessons[S.XWING].attempts.length===tries+1&&progress.lessons[S.XWING].attempts.at(-1).ok===false,open:currentTask().state==='open',flame:!!document.querySelector('#app .ls-flame')}});
  ok('spot: Skip moves on to a fresh board, the streak starts again, the board counts as a miss',skip.moved&&skip.streak===0&&skip.logged&&skip.open&&!skip.flame,JSON.stringify(skip));
  await p.reload();
  ok('spot: the best time survives a reload',await p.evaluate(()=>progress.lessons[S.XWING].spot.fast===7));
  await p.evaluate(()=>{progress.prefs.motion=false;save();openLesson(S.XWING,'spot');render();spotRun.t0=Date.now()-(Math.max(5,progress.lessons[S.XWING].spot.fast||30)-1.5)*1000});await p.waitForTimeout(450);r=await ring();
  ok('spot: Motion off, the ring still counts and turns tomato, without the tick',r.low&&await p.evaluate(()=>getComputedStyle(document.querySelector('#app .ls-timer')).animationName==='none'),JSON.stringify(r));
  await p.close();
}
// an old save (no best time) loads unchanged
{
  const p=await page();
  await p.evaluate(()=>{localStorage.setItem('stillgrid-training',JSON.stringify({v:7,welcomed:true,theme:'light',lessons:{xwing:{stage:'spot',seen:true,learned:true,spot:{level:2,best:2,streak:1,n:4,prev:'',spent:-1}}}}))});
  await p.goto(url);
  const r=await p.evaluate(()=>{const S_=progress.lessons[S.XWING].spot;openLesson(S.XWING,'spot');render();return {level:S_.level,n:S_.n,fast:'fast' in S_,best:document.querySelector('#app .ls-best')?.textContent,sub:document.querySelector('#app .ls-sub')?.textContent}});
  ok('an old save without a best time loads as it was ("Your best: none yet", level 2)',r.level===2&&r.n>=4&&!r.fast&&r.best==='Your best: none yet'&&r.sub==='X-Wing · level 2',JSON.stringify(r));
  await p.close();
}

// ---------- Keep sharp: header, board, then the question beside a sun tile; no timer; Hint stays ----------
for(const [w,h] of [[402,874],[320,568],[1280,800]]){
  const p=await page(w,h);
  const r=await p.evaluate(m=>{(0,eval)(m)(S.XWING);(0,eval)(m)(S.POINTING);action('home');action('keep');render();
    const b=document.querySelector('#app .board-frame').getBoundingClientRect(),c=document.querySelector('#app .ls-keep-card').getBoundingClientRect(),hd=document.querySelector('#app .ls-keep-head').getBoundingClientRect();
    const tile=document.querySelector('#app .ls-qtile');
    return {name:document.querySelector('#app .ls-keep-head .ls-name')?.textContent,close:document.querySelector('#app .ls-keep-head .ls-close')?.dataset.a,
      after:w=>w>=900?c.left>=b.right:c.top>=b.bottom-1,overlapHead:hd.bottom>b.top+1,tile:tile&&getComputedStyle(tile).backgroundColor,
      timer:!!document.querySelector('#app .ls-timer'),hint:!!document.querySelector('#app .qbar [data-a="hint"]'),pills:!!document.querySelector('#app .ls-pills'),
      cTop:c.top,bBottom:b.bottom,cLeft:c.left,bRight:b.right,sx:document.documentElement.scrollWidth>innerWidth}},MASTER);
  const after=w>=900?r.cLeft>=r.bRight:r.cTop>=r.bBottom-1;if(w>=900)r.overlapHead=false;
  ok(`${w}x${h} Keep sharp: one header (close to Today), the board, then the question beside a sun tile; no timer, no pills, Hint kept`,
    r.name==='Keep sharp'&&r.close==='home'&&after&&!r.overlapHead&&r.tile==='rgb(255, 205, 46)'&&!r.timer&&r.hint&&!r.pills&&!r.sx,JSON.stringify(r));
  await p.close();
}
// the empty Keep sharp page: Keep sharp's own header (close to Today, title over its line), then the resting page All
// caught up uses (Pip asleep, 30px title, words and a 56px button centered)
for(const [w,h] of [[402,874],[1280,800]]){
  const p=await page(w,h);
  const r=await p.evaluate(()=>{action('home');openKeep();render();const s=document.querySelector('#app .wl-rest'),b=s.querySelector('.button').getBoundingClientRect(),h2=s.querySelector('h2').getBoundingClientRect();
    const hd=document.querySelector('#app .ls-keep-head');
    return {mid:Math.abs((b.left+b.right)/2-(h2.left+h2.right)/2),align:getComputedStyle(s.querySelector('h2')).textAlign,text:b.height,title:getComputedStyle(s.querySelector('h2')).fontSize,
      nap:!!s.querySelector('.pip-nap'),name:hd?.querySelector('.ls-name')?.textContent,sub:hd?.querySelector('.ls-sub')?.textContent,close:hd?.querySelector('.ls-close')?.dataset.a,pill:!!document.querySelector('#app .keep-top')}});
  ok(`${w}x${h} empty Keep sharp: Keep sharp's header (✕ to Today, its line under the name), Pip asleep, the 56px button centered under the centered words`,
    r.mid<2&&r.align==='center'&&r.text===56&&r.title==='30px'&&r.nap&&r.name==='Keep sharp'&&r.sub==='Mixed boards from finished skills'&&r.close==='home'&&!r.pill,JSON.stringify(r));
  await p.close();
}

// ---------- Spot: no overlap between the header, the card and the board; the board keeps 90% ----------
for(const [w,h] of [[402,874],[375,667],[320,568]]){
  const p=await page(w,h);
  const r=await p.evaluate(()=>{openLesson(S.XWING,'spot');render();
    const R=s=>document.querySelector(s).getBoundingClientRect(),hd=R('#app .ls-spot-head'),c=R('#app .ls-spot-card'),b=R('#app .board-frame'),app=R('#app');
    return {ok:hd.bottom<=c.top+1&&c.bottom<=b.top+1,share:b.width/(app.width-parseFloat(getComputedStyle(document.querySelector('#app')).paddingLeft)*2),sx:document.documentElement.scrollWidth>innerWidth}});
  ok(`${w}x${h} Spot: header, question and board don't overlap; board ≥ 90% wide; no sideways scroll`,r.ok&&r.share>=.9&&!r.sx,JSON.stringify(r));
  await p.close();
}

// ---------- Mastered at every size, light and dark ----------
for(const [w,h] of [[320,568],[375,667],[402,874],[768,1024],[1280,800]])for(const theme of ['light','dark']){
  const p=await page(w,h,theme);
  const r=await p.evaluate(m=>{const t=S.XWING;(0,eval)(m)(t);for(let i=0;i<10;i++)logAttempt(t,true);pool(t,'apply').slice(0,2).forEach(x=>markApplied(t,x));
    progress.lessons[t].spot={level:2,best:2,streak:0,n:3,prev:'',spent:-1,fast:6};save();action('lesson:'+t);render();
    const c=document.querySelector('#app .ls-mastered'),cr=c.getBoundingClientRect();
    const btns=[...c.querySelectorAll('button')],next=c.querySelector('.ls-m-next').getBoundingClientRect(),ghost=c.querySelector('.ls-m-ghost').getBoundingClientRect();
    const facts=[...c.querySelectorAll('.ls-m-facts li')];
    return {sx:document.documentElement.scrollWidth>innerWidth,bg:getComputedStyle(document.body).backgroundColor,top:getComputedStyle(document.querySelector('header.top')).display,
      taps:btns.every(b=>{const r=b.getBoundingClientRect();return r.height>=44&&r.width>=44}),cut:btns.filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.textContent),
      facts:facts.map(f=>f.textContent),factsIn:facts.every(f=>{const r=f.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&f.scrollWidth<=f.clientWidth+1}),
      seal:!!c.querySelector('.ls-seal .ls-scallop path'),pip:!!c.querySelector('.ls-m-pip .pip'),title:c.querySelector('.ls-m-title').textContent,
      next:c.querySelector('.ls-m-next').textContent,row:Math.abs(next.top-ghost.top)<8,width:Math.round(cr.width),center:Math.abs(cr.left+cr.width/2-innerWidth/2),
      confetti:c.querySelectorAll('.ls-confetti').length,rays:getComputedStyle(c.querySelector('.ls-rays')).animationName}},MASTER);
  const wide=w>=700;
  ok(`${w}x${h} ${theme} Mastered: grape page, no top bar, seal, Pip, facts in three tiles, sun Next skill, buttons ${wide?'in a row':'stacked'}, 44px taps, nothing cut off, no sideways scroll`,
    !r.sx&&r.bg==='rgb(123, 76, 255)'&&r.top==='none'&&r.taps&&!r.cut.length&&r.facts.length===3&&r.factsIn&&r.seal&&r.pip&&r.title==='You’ve mastered X-Wing'&&
    r.next==='Next skill: Skyscraper'&&r.row===wide&&r.confetti===34&&r.rays==='ls-spin'&&(w<1000||r.width===560&&r.center<2),JSON.stringify(r));
  if(w===402&&theme==='light'){
    await p.evaluate(()=>{progress.prefs.motion=false;save();render()});
    const still=await p.evaluate(()=>{const c=document.querySelector('#app .ls-mastered');return {burst:getComputedStyle(c.querySelector('.ls-burst')).display,rays:getComputedStyle(c.querySelector('.ls-rays')).display,seal:getComputedStyle(c.querySelector('.ls-seal')).animationName}});
    ok('Mastered with Motion off: no rays or confetti, the seal sits in place',still.burst==='none'&&still.rays==='none'&&still.seal==='none',JSON.stringify(still));
  }
  await p.close();
}
// the last skill: Back to Learn instead of a next skill
{
  const p=await page();
  const r=await p.evaluate(m=>{const t=ORDER.at(-1);(0,eval)(m)(t);action('lesson:'+t);render();const b=document.querySelector('#app .ls-m-next');return {text:b.textContent,a:b.dataset.a}},MASTER);
  ok('Mastered, last skill: the sun button goes Back to Learn',r.text==='Back to Learn'&&r.a==='learn',JSON.stringify(r));
  await p.close();
}

// ---------- laptops: the header spans the right column; Watch's sections in one row; Spot's key line has no H ----------
{
  const p=await page(1280,800);
  const r=await p.evaluate(()=>{const t=S.XWING;Object.assign(progress.lessons[t],{warm:true,seen:true});openLesson(t,'learn');tutStart(t);render();
    const h=document.querySelector('#app .ls-head').getBoundingClientRect(),sg=document.querySelector('#app .ls-segs').getBoundingClientRect();
    const tabs=[...document.querySelectorAll('#app .ls-dock > .tsec-bar .tsec')].map(b=>Math.round(b.getBoundingClientRect().top));
    openLesson(t,'spot');render();const keys=document.querySelector('#app .v2-keys-legend')?.textContent||'';
    return {head:Math.round(h.width),segs:Math.round(sg.width),tabs:tabs.length,rows:new Set(tabs).size,keys}});
  ok('1280x800: the ten segments run most of the column; Watch\'s sections sit in one row',r.segs>=r.head*.6&&r.tabs>=4&&r.rows===1,JSON.stringify(r));
  ok('1280x800 Spot: the key line leaves out H (no hint here), keeps Esc',!/hint/.test(r.keys)&&/back/.test(r.keys),r.keys);
  await p.close();
}
// ---------- Skip warm-up: a quiet link in the header with a 44px tap, phone and laptop ----------
for(const [w,h] of [[390,844],[1280,800]]){
  const p=await page(w,h);
  const r=await p.evaluate(()=>{openLesson(S.XWING,'drill');render();const a=document.querySelector('#app .warm-skip'),b=a.getBoundingClientRect();
    return {head:!!a.closest('.ls-head'),w:Math.round(b.width),h:Math.round(b.height),inside:b.left>=0&&b.right<=innerWidth}});
  ok(`${w}x${h}: Skip warm-up sits in the header, 44px tall, on screen`,r.head&&r.h>=44&&r.w>=44&&r.inside,JSON.stringify(r));
  await p.close();
}
// ---------- 320 wide: long skill names wrap instead of being cut off ----------
{
  const p=await page(320,568);
  const r=await p.evaluate(async()=>{await document.fonts.ready;const out=[];for(const t of [T.findIndex(x=>/^Naked pairs/.test(x.name)),T.findIndex(x=>/^Hidden pairs/.test(x.name))])for(const st of ['learn','spot']){openLesson(t,st);render();
    for(const e of document.querySelectorAll('#app .ls-name,#app .ls-sub'))if(e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>innerWidth)out.push(T[t].name+' '+st+' '+e.className)}
    return out});
  ok('320x568: Naked / Hidden pairs, triples & quads: name and subtitle never cut off',!r.length,r.join(' | '));
  await p.close();
}

// ---------- Mastered: white words stay 4.5:1 over the grape, a ray and a fact tile (light and dark) ----------
for(const theme of ['light','dark']){
  const p=await page(402,874,theme);
  const r=await p.evaluate(MASTER_JS=>{const t=S.XWING;openLesson(t,'spot');progress.lessons[t].spot.fast=6;progress.lessons[t].attempts=[{ok:true}];
    eval(MASTER_JS)(t);action('lesson:'+t);render();
    const P=s=>{const m=s.match(/[\d.]+/g).map(Number);return {r:m[0],g:m[1],b:m[2],a:m[3]??1}};
    const mix=(a,b,t)=>({r:a.r*(1-t)+b.r*t,g:a.g*(1-t)+b.g*t,b:a.b*(1-t)+b.b*t});
    const L=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b)};
    const cr=c=>1.05/(L(c)+.05);
    const page=P(getComputedStyle(document.body).backgroundColor),rays=document.querySelector('#app .ls-rays'),rs=getComputedStyle(rays);
    const ray=mix(page,P(rs.fill),+rs.opacity),tb=P(getComputedStyle(document.querySelector('#app .ls-m-facts li')).backgroundColor);
    const worst=Math.min(...[page,ray,mix(page,tb,tb.a),mix(ray,tb,tb.a)].map(cr));
    return {worst:+worst.toFixed(2)}},MASTER);
  ok(`${theme} Mastered: white words at least 4.5:1 over the grape, a ray and a fact tile`,r.worst>=4.5,JSON.stringify(r));
  await p.close();
}

ok('no page errors',!errors.length,errors.join(' | '));
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed?1:0);
