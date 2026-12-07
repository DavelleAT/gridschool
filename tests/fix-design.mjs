// Final design fixes (FINAL-DESIGN.md at b77329a, HANDOFF 3.13).
//   - contrast: the Welcome-family violet and blue buttons in dark, Mastered's eyebrow, the nap Pip's z's
//   - tablets: the Play coach sheet starts beside the rail
//   - Pick a start: Next stays in the window on short phones and with Bigger text
//   node tests/fix-design.mjs
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import path from 'node:path';
import {root} from '../tools/engine.mjs';

let passed=0,failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));c?passed++:failed++};
const app='file://'+path.join(root,'index.html');
const browser=widenText(await chromium.launch());
const open=async(viewport,theme='light',o={})=>{
  const ctx=await browser.newContext({viewport,reducedMotion:'reduce',colorScheme:theme,isMobile:viewport.width<700,hasTouch:viewport.width<700,...o});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(app);await page.evaluate(()=>localStorage.clear());await page.goto(app);
  await page.evaluate(th=>{progress.theme=th;save();render()},theme);
  return {ctx,page,errors};
};
// the app's way in for a returning player: onboarding done
const skipIn=page=>page.evaluate(()=>{progress.welcomed=true;save();action('home');render()});
const q=(page,f,a)=>page.evaluate(f,a);
// WCAG contrast of an element's text (or an SVG fill) over the first opaque background behind it
const CONTRAST=`(el,prop='color')=>{
  const rgb=s=>{const m=s.match(/[\\d.]+/g).map(Number);return {r:m[0],g:m[1],b:m[2],a:m.length>3?m[3]:1}};
  const lum=({r,g,b})=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
  let bg=null;for(let e=el;e&&!bg;e=e.parentElement){const c=rgb(getComputedStyle(e).backgroundColor);if(c.a>.95)bg=c}
  bg=bg||rgb(getComputedStyle(document.body).backgroundColor);
  const fg=rgb(getComputedStyle(el)[prop]);const a=lum(fg),b=lum(bg);return Math.round((Math.max(a,b)+.05)/(Math.min(a,b)+.05)*100)/100}`;
const contrast=(page,sel,prop)=>page.evaluate(`(${CONTRAST})(document.querySelector(${JSON.stringify(sel)}),${JSON.stringify(prop||'color')})`);

// ---------- 1. contrast pairs that failed (M4, S9) ----------
for(const theme of ['light','dark']){
  console.log(`\n== contrast, 402x874 ${theme}`);
  const {ctx,page,errors}=await open({width:402,height:874},theme);
  await q(page,()=>{action('onboard-go');render()});
  const next=await contrast(page,'[data-a="onboard-next"]');
  ok(`${theme}: Pick a start's violet Next is >= 4.5:1 (was 3.74 in dark)`,next>=4.5,String(next));
  const radio=await page.evaluate(`(${CONTRAST})(document.querySelector('.wl-opt-on .wl-opt-radio svg'),'color')`);
  ok(`${theme}: the picked card's check is >= 3:1 on its blue`,radio>=3,String(radio));
  // All caught up (Keep sharp with nothing due): the blue Play a puzzle instead, and the nap Pip's z's
  await skipIn(page);
  await q(page,()=>{const t=ORDER[0];Object.assign(progress.lessons[t],{seen:true,learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'done'});save();page='keep';session=null;keepRest=true;render()});
  const blue=await page.$('.wl-btn-blue');
  if(blue){const c=await contrast(page,'.wl-btn-blue');ok(`${theme}: All caught up's blue button is >= 4.5:1 (was 3.54 in dark)`,c>=4.5,String(c))}
  else ok(`${theme}: All caught up shows its blue button`,false,await q(page,()=>document.querySelector('#app').className+' '+document.querySelector('#app').textContent.slice(0,120)));
  const zz=await page.$('.pip-zz');
  if(zz){const c=await page.evaluate(`(${CONTRAST})(document.querySelector('.pip-zz text'),'fill')`);ok(`${theme}: the nap Pip's z's are >= 3:1 on the page (was 1.10 in light)`,c>=3,String(c))}
  else ok(`${theme}: All caught up has the nap Pip`,false);
  ok(`${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
// Mastered's eyebrow: white on the deep violet rays
for(const theme of ['light','dark']){
  const {ctx,page}=await open({width:402,height:874},theme);
  await skipIn(page);
  await q(page,()=>{const t=ORDER[0];Object.assign(progress.lessons[t],{seen:true,learned:true,warm:true,drilled:true,passed:true});for(let i=0;i<10;i++)logAttempt(t,true);try{pool(t,'apply').slice(0,2).forEach(x=>markApplied(t,x))}catch(e){}progress.lessons[t].spot={level:2,best:2,streak:0,n:3,prev:'',spent:-1,fast:6};save();action('lesson:'+t);render()});
  const eb=await page.$('.ls-m-eyebrow');
  const c=eb?await q(page,()=>getComputedStyle(document.querySelector('.ls-m-eyebrow')).color):'';
  ok(`${theme}: Mastered's eyebrow is solid white (4.13:1 at 88%)`,c==='rgb(255, 255, 255)',c||'no Mastered screen');
  await ctx.close();
}

// ---------- 2. tablets: the coach sheet clears the rail (M5) ----------
{
  console.log('\n== the Play coach sheet at 768x1024');
  const {ctx,page}=await open({width:768,height:1024});
  await skipIn(page);
  await q(page,()=>{let g;playUi.mode='coach';action('play');if(!game)action('play-start');game.mode='coach';render();g=game;g.hint=0;giveHint();render();action('play-coach-more');render()});
  const r=await q(page,()=>{const s=document.querySelector('#play-layer .play-coach-sheet'),rail=document.querySelector('header.top');return s?{sheet:s.getBoundingClientRect().left,rail:rail.getBoundingClientRect().right}:null});
  ok('768: the coach sheet starts right of the rail',r&&r.sheet>=r.rail,JSON.stringify(r));
  await ctx.close();
}

// ---------- 3. Pick a start: Next stays in the window (M6) ----------
for(const [w,h,big] of [[320,568,false],[320,568,true],[375,667,true],[402,874,false]]){
  const {ctx,page}=await open({width:w,height:h});
  await q(page,big=>{progress.prefs.bigText=big;save();action('onboard-go');render()},big);
  const r=await q(page,()=>{const b=document.querySelector('[data-a="onboard-next"]').getBoundingClientRect();return {top:Math.round(b.top),bottom:Math.round(b.bottom),h:innerHeight}});
  ok(`${w}x${h}${big?' Bigger text':''}: Pick a start's Next is fully in the window at rest`,r.top>=0&&r.bottom<=r.h,JSON.stringify(r));
  // the last card can still be reached and isn't left under Next
  await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
  const s=await q(page,()=>{const o=[...document.querySelectorAll('.wl-opt')].at(-1).getBoundingClientRect(),b=document.querySelector('[data-a="onboard-next"]').getBoundingClientRect();return {cardBottom:Math.round(o.bottom),nextTop:Math.round(b.top)}});
  ok(`${w}x${h}${big?' Bigger text':''}: scrolled down, the last card ends above Next`,s.cardBottom<=s.nextTop,JSON.stringify(s));
  await ctx.close();
}

// ---------- 4. the board never moves when an answer panel rises (M3), and the panel shows there's more (M7) ----------
const PRACTICE=`(t=>{progress.welcomed=true;Object.assign(progress.lessons[t],{seen:true,learned:true,warm:true});save();action('lesson:'+t);action('stage:drill');session.task=buildDrillTask(t,'find','drill',0,'drill');render();scrollTo(0,0)})`;
const ANSWER=act=>{const x=session.task.x,k=new Set(x.move?.key||[]);
  if(act==='Right'){(x.move?.key||[]).forEach(clickCell);action('check')}
  else if(act==='Not quite'){clickCell(cells.find(i=>!k.has(i)&&!session.task.b?.[i]));action('check')}
  else if(act==='Hint 1')action('hint');
  else action('reveal');
  render();showFeedback(true)};
const GEO=()=>{const r=document.querySelector('#app .practice-board .board-frame').getBoundingClientRect(),fb=document.querySelector('#app .q-fb'),pip=fb?.querySelector('.q-fb-pip');
  return {top:Math.round(r.top*10)/10,bottom:Math.round(r.bottom),y:scrollY,cls:fb?.className||'',pip:pip?Math.round(pip.getBoundingClientRect().bottom):null,pipTop:pip?Math.round(pip.getBoundingClientRect().top):null}};
for(const theme of ['light','dark'])for(const [w,h] of [[402,874],[375,667],[320,568]]){
  console.log(`\n== the answer panel, ${w}x${h} ${theme}`);
  for(const act of ['Right','Not quite','Hint 1','Here it is']){
    const {ctx,page,errors}=await open({width:w,height:h},theme);
    await page.evaluate(`${PRACTICE}(S.XWING)`);await page.waitForTimeout(150);
    const before=await q(page,GEO);
    await q(page,ANSWER,act);
    // the panel rises over 420ms (Motion on too: measure the board at every frame it moves through)
    const tops=[];for(let k=0;k<8;k++){tops.push((await q(page,GEO)).top);await page.waitForTimeout(70)}
    const after=await q(page,GEO);
    ok(`${w}x${h} ${theme} ${act}: the board's top stays at ${before.top} (no scroll, nothing above it moves)`,tops.every(t=>Math.abs(t-before.top)<.6)&&after.y===0,JSON.stringify({before:before.top,tops,y:after.y}));
    ok(`${w}x${h} ${theme} ${act}: a panel rose`,/q-fb/.test(after.cls),after.cls);
    // Pip peeks over the panel only into the room under the board (or tucks inside the panel)
    const pipTop=await q(page,()=>{const s=document.querySelector('#app .q-fb .q-fb-pip');return s?Math.round(s.offsetTop+document.querySelector('#app .q-fb').offsetTop):null});
    ok(`${w}x${h} ${theme} ${act}: Pip is never over the board`,/q-fb-tuck/.test(after.cls)||pipTop==null||pipTop>=after.bottom,JSON.stringify({pipTop,board:after.bottom,cls:after.cls}));
    if(w===320&&act==='Right'){
      // the words don't fit: a fade and a chevron at the panel's foot, gone once they're read to the end
      const more=await q(page,()=>{const f=document.querySelector('#app .q-fb'),i=f.querySelector('.q-fb-in');return {more:f.classList.contains('q-fb-more'),fade:getComputedStyle(f,'::after').opacity,top:i.scrollTop,over:i.scrollHeight>i.clientHeight}});
      ok(`320x568 ${theme}: Right's words that don't fit show a fade and a chevron, scrolled to their start`,more.over&&more.more&&more.fade==='1'&&more.top===0,JSON.stringify(more));
      await q(page,()=>{const i=document.querySelector('#app .q-fb .q-fb-in');i.scrollTop=i.scrollHeight});await page.waitForTimeout(250);
      const end=await q(page,()=>document.querySelector('#app .q-fb').classList.contains('q-fb-more'));
      ok(`320x568 ${theme}: read to the end, the fade goes`,!end);
    }
    ok(`${w}x${h} ${theme} ${act}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
    await ctx.close();
  }
}
// the same with Motion on (the panel's spring): the board doesn't move while it rises either
{
  const {ctx,page}=await open({width:375,height:667},'light',{reducedMotion:'no-preference'});
  await page.evaluate(`${PRACTICE}(S.XWING)`);await page.waitForTimeout(400);
  const before=await q(page,GEO);await q(page,ANSWER,'Right');
  const tops=[];for(let k=0;k<10;k++){tops.push((await q(page,GEO)).top);await page.waitForTimeout(50)}
  ok('375x667 Motion on, Right: the board never moves while the panel springs up',tops.every(t=>Math.abs(t-before.top)<.6),JSON.stringify({before:before.top,tops}));
  await ctx.close();
}

// ---------- 4b. 402x760 (an iPhone with Safari's bars): the panel fits under the board, which stays put (M3) ----------
for(const theme of ['light','dark']){
  const {ctx,page}=await open({width:402,height:760},theme);
  for(const act of ['Hint 1','Here it is','Right']){
    await page.evaluate(`${PRACTICE}(S.XWING)`);await page.waitForTimeout(100);
    const before=await q(page,GEO);await q(page,ANSWER,act);await page.waitForTimeout(500);
    const r=await q(page,()=>{const f=document.querySelector('#app .practice-board .board-frame').getBoundingClientRect(),p=document.querySelector('#app .q-fb').getBoundingClientRect(),pills=document.querySelector('#app .ls-pills');
      return {top:Math.round(f.top*10)/10,bottom:Math.round(f.bottom),panel:Math.round(p.top),y:scrollY,pills:pills?getComputedStyle(pills).display:'none'}});
    ok(`402x760 ${theme} ${act}: the board stays (${before.top}), the panel starts under it, the pills step aside`,Math.abs(r.top-before.top)<.6&&r.y===0&&r.panel>=r.bottom&&r.pills==='none',JSON.stringify(r));
  }
  await ctx.close();
}

// ---------- 5. Watch on short phones: the caption sits under the board, never on it (M2, HANDOFF 3.13 #2) ----------
for(const theme of ['light','dark'])for(const [w,h] of [[320,568],[375,667]]){
  console.log(`\n== Watch, ${w}x${h} ${theme}`);
  const {ctx,page,errors}=await open({width:w,height:h},theme);
  await skipIn(page);
  // every Watch, every step: the caption's top is at least 8px under the board's bottom, and nothing in it is cut
  const r=await q(page,()=>{const bad=[];let steps=0,trunc=[];
    for(const t of ORDER){progress.lessons[t].seen=true;openLesson(t,'learn');tutStart(t);tut.playing=false;render();
      for(let k=0;k<tut.frames.length;k++){action('tut-go:'+k);render();steps++;
        const b=document.querySelector('#app .studio.intro .board-frame')?.getBoundingClientRect(),c=document.querySelector('#app .studio.intro .tut-caption')?.getBoundingClientRect();
        if(!b||!c||c.top<b.bottom+8-.5)bad.push(t+'#'+k+':'+(b&&c?Math.round(c.top-b.bottom):'missing'));
        const n=document.querySelector('#app .lesson-top .ls-name');if(n&&n.scrollWidth>n.clientWidth+1)trunc.push(t)}}
    return {steps,bad:bad.slice(0,6),nbad:bad.length,trunc:[...new Set(trunc)]}});
  ok(`${w}x${h} ${theme}: on all ${r.steps} Watch steps the caption's top is >= the board's bottom + 8`,r.nbad===0,JSON.stringify(r));
  ok(`${w}x${h} ${theme}: skill names wrap, never cut`,r.trunc.length===0,r.trunc.join(','));
  // the step chip is inside the card's head row, the section tabs fold into one chip with a 44px hit area
  await q(page,()=>{openLesson(S.NAKED_SUBSET,'learn');tutStart(S.NAKED_SUBSET);tut.playing=false;render()});
  const g=await q(page,()=>{const card=document.querySelector('#app .tut-caption').getBoundingClientRect(),chip=document.querySelector('#app .tut-caption .tut-step').getBoundingClientRect(),
    btn=document.querySelector('#app .tut-secbtn'),bb=btn.getBoundingClientRect(),bar=document.querySelector('#app .ls-dock > .tsec-bar');
    const hit=bb.height;
    return {chipIn:chip.top>=card.top&&chip.bottom<=card.bottom,btn:getComputedStyle(btn).display,hit:Math.round(hit),bar:getComputedStyle(bar).display}});
  ok(`${w}x${h} ${theme}: the step chip sits inside the card, the section row is folded into a chip (44px hit)`,g.chipIn&&g.btn!=='none'&&g.hit>=44&&g.bar==='none',JSON.stringify(g));
  // the section sheet opens and closes with the keyboard and Esc
  await page.focus('#app .tut-secbtn');await page.keyboard.press('Enter');await page.waitForTimeout(100);
  const open1=await q(page,()=>document.querySelector('#tut-secs').matches(':popover-open'));
  await page.keyboard.press('Escape');await page.waitForTimeout(100);
  const open2=await q(page,()=>document.querySelector('#tut-secs')?.matches(':popover-open')??'left the lesson');
  ok(`${w}x${h} ${theme}: the section sheet opens with Enter and closes with Esc`,open1&&open2===false,JSON.stringify({open1,open2}));
  const cc=await contrast(page,'#app .tut-secbtn');
  ok(`${w}x${h} ${theme}: the section chip's words are >= 4.5:1`,cc>=4.5,String(cc));
  ok(`${w}x${h} ${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
// taller phones keep the docked caption and the section row
{
  const {ctx,page}=await open({width:402,height:874});await skipIn(page);
  const r=await q(page,()=>{openLesson(S.NAKED_SUBSET,'learn');tutStart(S.NAKED_SUBSET);tut.playing=false;render();
    return {dock:getComputedStyle(document.querySelector('#app .studio.intro .ls-dock')).position,bar:getComputedStyle(document.querySelector('#app .ls-dock > .tsec-bar')).display,btn:document.querySelector('#app .tut-secbtn')?getComputedStyle(document.querySelector('#app .tut-secbtn')).display:'none'}});
  ok('402x874: Watch keeps its docked caption and the section row, no section chip',r.dock!=='static'&&r.bar!=='none'&&r.btn==='none',JSON.stringify(r));
  await ctx.close();
}

// ---------- 6. Phone and tablet Play: the coach talks on a line in the level row, not a sheet over the keys (M1, HANDOFF 3.13 #1) ----------
const PLAYC=`(()=>{progress.welcomed=true;save();action('home');playUi.mode='coach';action('play');if(!game)action('play-start');game.mode='coach';game.paused=false;render();scrollTo(0,0)})`;
const PGEO=()=>{const r=s=>{const e=document.querySelector(s);if(!e||!e.checkVisibility())return null;const b=e.getBoundingClientRect();return {top:Math.round(b.top*10)/10,bottom:Math.round(b.bottom),left:Math.round(b.left),right:Math.round(b.right),h:Math.round(b.height)}};
  return {board:r('#app .play-board .board-frame'),line:r('#app .play-cline'),tools:r('#app .play-tools'),pad:r('#app .play-board .pad'),sheet:!!document.querySelector('#play-layer .play-coach-sheet'),level:getComputedStyle(document.querySelector('#app .play-level')).visibility}};
for(const theme of ['light','dark'])for(const [w,h] of [[402,874],[375,667],[320,568],[768,1024]]){
  console.log(`\n== the Play coach line, ${w}x${h} ${theme}`);
  const {ctx,page,errors}=await open({width:w,height:h},theme,{reducedMotion:'no-preference'});
  await page.evaluate(`${PLAYC}()`);await page.waitForTimeout(200);
  const before=await q(page,PGEO);
  await q(page,()=>{action('hint');render()});
  const tops=[];for(let k=0;k<6;k++){tops.push((await q(page,PGEO)).board.top);await page.waitForTimeout(70)}
  const on=await q(page,PGEO);
  ok(`${w}x${h} ${theme}: a hint puts up the coach line, no sheet; the level row steps aside`,!!on.line&&!on.sheet&&on.level==='hidden',JSON.stringify(on));
  ok(`${w}x${h} ${theme}: the board's top stays at ${before.board.top} while the line rises`,tops.every(t=>Math.abs(t-before.board.top)<.6),JSON.stringify(tops));
  ok(`${w}x${h} ${theme}: the line sits above the board and covers nothing below it`,on.line&&on.line.bottom<=on.board.top&&on.tools.top>=on.board.bottom,JSON.stringify(on));
  ok(`${w}x${h} ${theme}: the line is ${h<700?52:60}px tall`,on.line?.h===(h<700?52:60),String(on.line?.h));
  // hit areas: the next step and × are at least 44 tall, the words are white on blue at 4.5:1
  const hit=await q(page,()=>{const m=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect(),a=getComputedStyle(e,'::before');return {w:Math.round(Math.max(b.width,parseFloat(a.width)||0)),h:Math.round(Math.max(b.height,parseFloat(a.height)||0)),label:e.getAttribute('aria-label')}};return {go:m('#app .pcl-go'),x:m('#app .pcl-x')}});
  ok(`${w}x${h} ${theme}: the next step (${hit.go?.label}) and × have 44px hit areas and names`,hit.go&&hit.go.h>=44&&hit.go.w>=44&&hit.x.h>=44&&hit.x.w>=44&&hit.x.label==='Close the coach'&&!!hit.go.label,JSON.stringify(hit));
  const c=await contrast(page,'#app .pcl-text');ok(`${w}x${h} ${theme}: the coach's words are >= 4.5:1`,c>=4.5,String(c));
  if(w<400)ok(`${w}x${h}: the next step is the bulb alone, its word kept as its name`,await q(page,()=>getComputedStyle(document.querySelector('#app .pcl-go span')).display==='none'));
  // the words: for every coach message along a whole solve, never cut (two lines at most, or a shorter line and More)
  const fit=await q(page,()=>{const bad=[];let n=0;
    for(let k=0;k<200&&!game.data.finished;k++){action('hint');render();const t=document.querySelector('#app .pcl-text');if(!t)continue;n++;
      if(t.scrollHeight>t.clientHeight+1)bad.push(game.message.slice(0,60));
      const long=t.closest('.pcl-msg').classList.contains('pcl-long');if(long&&getComputedStyle(t.closest('.pcl-msg').querySelector('.pcl-more')).display==='none')bad.push('no More: '+game.message.slice(0,40))}
    return {n,bad:bad.slice(0,4)}});
  ok(`${w}x${h} ${theme}: all ${fit.n} coach lines of a solve fit, none cut`,fit.n>10&&!fit.bad.length,JSON.stringify(fit));
  ok(`${w}x${h} ${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
// More opens the full words in the sheet; × puts the level row back; a wrong digit's message fits too
{
  const {ctx,page}=await open({width:320,height:568});
  await page.evaluate(`${PLAYC}()`);
  await q(page,()=>{action('hint');action('hint');action('hint');render()});
  await page.click('#app .pcl-msg');await page.waitForTimeout(100);
  const s=await q(page,()=>{const t=document.querySelector('#play-layer .play-coach-sheet .play-coach-text');return t?{whole:t.textContent===game.message,focus:document.activeElement.className}:null});
  ok('320x568: tapping the words opens the sheet with all of them',s&&s.whole,JSON.stringify(s));
  await page.keyboard.press('Escape');await page.waitForTimeout(100);
  ok('320x568: Esc closes it, focus back on the words',await q(page,()=>!document.querySelector('#play-layer .play-coach-sheet')&&document.activeElement.matches('.pcl-msg')));
  await page.click('#app .pcl-x');await page.waitForTimeout(100);
  const g=await q(page,()=>({line:!!document.querySelector('#app .pcl-text'),level:getComputedStyle(document.querySelector('#app .play-level')).visibility,focus:document.activeElement.className,link:!!document.querySelector('#app .play-line [data-a="play-coach"]')}));
  ok('320x568: × puts the level row back (focus on it) and leaves a way back to the hint',!g.line&&g.level==='visible'&&/play-level/.test(g.focus)&&g.link,JSON.stringify(g));
  await page.click('#app .play-line [data-a="play-coach"]');
  ok('320x568: Read the hint brings the line back',await q(page,()=>!!document.querySelector('#app .pcl-text')&&!document.querySelector('#play-layer .play-coach-sheet')));
  const wrong=await q(page,()=>{const i=game.data.b.findIndex((n,i)=>!n);const d=[1,2,3,4,5,6,7,8,9].find(d=>d!==game.solution[i]);game.selected=i;action('pad',null,d);game.hint=0;game.shown=null;action('hint');render();const t=document.querySelector('#app .pcl-text');return {msg:game.message,fits:t.scrollHeight<=t.clientHeight+1}});
  ok('320x568: a wrong digit\'s message fits the line',wrong.fits,JSON.stringify(wrong));
  await ctx.close();
}
// laptops keep the card beside the board, no line
{
  const {ctx,page}=await open({width:1280,height:800});
  await page.evaluate(`${PLAYC}()`);await q(page,()=>{action('hint');render()});
  const r=await q(page,()=>({card:!!document.querySelector('#app .play-coach')?.checkVisibility(),line:getComputedStyle(document.querySelector('#app .play-cline')).display,level:getComputedStyle(document.querySelector('#app .play-level')).visibility}));
  ok('1280x800: the coach card talks, no line, the level row stays',r.card&&r.line==='none'&&r.level==='visible',JSON.stringify(r));
  await ctx.close();
}

// ---------- 7. Use it on phones: the pad and tools dock at the bottom, the coach's message right above them (S7) ----------
for(const theme of ['light','dark'])for(const [w,h] of [[402,874],[375,667],[320,568]]){
  console.log(`\n== Use it docked, ${w}x${h} ${theme}`);
  const {ctx,page,errors}=await open({width:w,height:h},theme);
  await skipIn(page);
  const G=()=>{const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {top:Math.round(b.top*10)/10,bottom:Math.round(b.bottom)}};
    return {board:r('#app .use-board .board-frame'),pad:r('#app .use-dock .pad'),tools:r('#app .use-dock .use-tools'),msg:r('#app .use-dock-msg'),y:scrollY,H:innerHeight,docH:document.documentElement.scrollHeight}};
  await q(page,()=>{const t=S.HIDDEN_SINGLE;Object.assign(progress.lessons[t],{seen:true,learned:true,warm:true,drilled:true,passed:true});save();openLesson(t,'apply');render();scrollTo(0,0)});
  const a=await q(page,G);
  ok(`${w}x${h} ${theme}: the pad and the tools are docked, whole in the window`,a.pad&&a.tools&&a.tools.bottom<=a.H&&a.pad.top>=0,JSON.stringify(a));
  await q(page,()=>{action('solve-hint');action('solve-hint');render()});await page.waitForTimeout(150);
  const b=await q(page,G);
  ok(`${w}x${h} ${theme}: a hint's words show right above the dock, on screen`,b.msg&&b.msg.bottom<=b.pad.top&&b.msg.top>=0&&b.msg.bottom<=b.H,JSON.stringify(b));
  ok(`${w}x${h} ${theme}: the board doesn't move or change size when the coach speaks`,Math.abs(a.board.top-b.board.top)<.6&&a.board.bottom===b.board.bottom&&b.y===0,JSON.stringify({a:a.board,b:b.board,y:b.y}));
  if(h>600)ok(`${w}x${h} ${theme}: the message strip sits under the board, never over it`,b.msg.top>=b.board.bottom,JSON.stringify(b));
  const c=await contrast(page,'#app .use-dock-msg');ok(`${w}x${h} ${theme}: the strip's words are >= 4.5:1`,c>=4.5,String(c));
  // the words show once: when the strip holds the whole message the card under the board keeps it for screen readers only
  const once=await q(page,()=>{const sp=document.querySelector('#app .use-dock-msg span'),n=document.querySelector('#app .practice-response .notice'),r=n.getBoundingClientRect();
    return {whole:sp.scrollHeight<=sp.clientHeight+1,said:document.querySelector('#app .studio').classList.contains('use-said'),w:r.width,status:n.getAttribute('role'),same:n.textContent.trim()===sp.textContent.trim(),key:!!document.querySelector('#app .practice-response .legend'),restart:document.querySelector('#app .apply-restart').getBoundingClientRect().height>0}});
  ok(`${w}x${h} ${theme}: the strip holds the whole message, so the card doesn't repeat it (kept for screen readers; the key and Start over stay)`,once.whole===once.said&&(!once.said||once.w<=1&&once.status==='status'&&once.same&&once.key&&once.restart),JSON.stringify(once));
  // the page's end clears the dock: Start over can be scrolled into view above it
  await q(page,()=>scrollTo(0,document.documentElement.scrollHeight));
  const end=await q(page,()=>({end:Math.round(document.querySelector('#app .apply-restart').getBoundingClientRect().bottom),dock:Math.round(document.querySelector('#app .use-dock').getBoundingClientRect().top)}));
  ok(`${w}x${h} ${theme}: scrolled down, Start over clears the dock`,end.end<=end.dock,JSON.stringify(end));
  ok(`${w}x${h} ${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
// tablets and laptops keep the pad and tools in the page
for(const [w,h] of [[768,1024],[1280,800]]){
  const {ctx,page}=await open({width:w,height:h});await skipIn(page);
  const r=await q(page,()=>{const t=S.HIDDEN_SINGLE;Object.assign(progress.lessons[t],{seen:true,learned:true,warm:true,drilled:true,passed:true});save();openLesson(t,'apply');render();return {dock:!!document.querySelector('#app .use-dock'),pad:!!document.querySelector('#app .use-board>.pad')}});
  ok(`${w}x${h}: Use it keeps its pad in the page (no dock)`,!r.dock&&r.pad,JSON.stringify(r));
  await ctx.close();
}

// ---------- vision check MUST-FIX 1: the answer panel on phones under 700px tall ----------
// The explanation shows whole (44svh cap, 1.35 line height); when it still scrolls, its box ends on a whole line,
// never a sliced one; and every pattern square sits at least 8px above the panel's top once it's settled.
for(const [w,h] of [[375,667],[320,568]])for(const theme of ['light','dark']){
  console.log(`\n== the answer panel, ${w}x${h} ${theme}`);
  const {ctx,page,errors}=await open({width:w,height:h},theme);await skipIn(page);
  for(const name of ['Hidden singles','X-Wing'])for(const state of ['right','wrong','hint','answer']){
    await q(page,([name,state])=>{const t=T.findIndex(x=>x.name===name);Object.assign(progress.lessons[t],{learned:true,warm:true});save();action('lesson:'+t);action('stage:drill');session.task=buildDrillTask(t,'find','drill',0,'drill');render();scrollTo(0,0);
      const T0=session.task,k=T0.x.move.key;
      if(state==='right'){k.forEach(i=>clickCell(i));action('check')}
      if(state==='wrong'){clickCell(cells.find(i=>!T0.x.b[i]&&!k.includes(i)));action('check')}
      if(state==='hint')action('hint');
      if(state==='answer')action('reveal');
      render()},[name,state]);
    await page.waitForTimeout(120);
    const m=await q(page,()=>{
      const fb=document.querySelector('#app .q-fb'),inn=fb?.querySelector('.q-fb-in');if(!inn)return null;
      const foot=inn.getBoundingClientRect().top+inn.clientHeight,rg=document.createRange();let sliced=0;
      for(const w=document.createTreeWalker(inn,NodeFilter.SHOW_TEXT);w.nextNode();){rg.selectNodeContents(w.currentNode);for(const r of rg.getClientRects())if(r.height&&r.top<foot-.5&&r.bottom>foot+.5)sliced++}
      const top=fb.getBoundingClientRect().top,sq=session.task.x.move.key.map(i=>document.querySelector('#app .board [data-cell="'+i+'"]').getBoundingClientRect());
      return {whole:inn.scrollHeight<=inn.clientHeight+1,sliced,lh:getComputedStyle(inn).lineHeight,gap:Math.round((top-Math.max(...sq.map(r=>r.bottom)))*10)/10,topSq:Math.round(Math.min(...sq.map(r=>r.top))),sh:inn.scrollHeight,ch:inn.clientHeight};
    });
    ok(`${name} ${state}: the explanation shows whole, or its box ends on a whole line`,m&&(m.whole||m.sliced===0),JSON.stringify(m));
    ok(`${name} ${state}: every pattern square is 8px or more above the panel, and in the window`,m&&m.gap>=8-.5&&m.topSq>=0,JSON.stringify(m));
  }
  const full=await q(page,()=>{const t=S.HIDDEN_SINGLE;session.task=buildDrillTask(t,'find','drill',0,'drill');render();scrollTo(0,0);session.task.x.move.key.forEach(i=>clickCell(i));action('check');render();const i=document.querySelector('#app .q-fb .q-fb-in');return {sh:i.scrollHeight,ch:i.clientHeight,lh:getComputedStyle(i).lineHeight}});
  ok(`Hidden singles right: the whole explanation shows with no inner scroll, at a 1.35 line height`,full.sh<=full.ch+1&&full.lh==='20.25px',JSON.stringify(full));
  ok(`${w}x${h} ${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}

// ---------- vision check polish (a): Mastered under 600px tall, a 150px seal so Next skill is well in view ----------
for(const theme of ['light','dark'])for(const rm of ['reduce','no-preference']){
  const {ctx,page,errors}=await open({width:320,height:568},theme,{reducedMotion:rm});await skipIn(page);
  await q(page,()=>{const t=ORDER[0];Object.assign(progress.lessons[t],{seen:true,learned:true,warm:true,drilled:true,passed:true});for(let i=0;i<10;i++)logAttempt(t,true);try{pool(t,'apply').slice(0,2).forEach(x=>markApplied(t,x))}catch(e){}progress.lessons[t].spot={level:2,best:2,streak:0,n:3,prev:'',spent:-1,fast:6};save();action('lesson:'+t);render();scrollTo(0,0)});
  await page.waitForTimeout(rm==='reduce'?100:1300);
  const m=await q(page,()=>{const n=document.querySelector('#app .ls-m-next')?.getBoundingClientRect(),s=document.querySelector('#app .ls-seal');return n&&s?{seal:s.offsetWidth,next:Math.round(n.bottom),h:innerHeight,side:document.documentElement.scrollWidth>innerWidth}:null});
  ok(`320x568 ${theme} motion ${rm}: Mastered's seal is 150px and Next skill (with its lip) is in view at rest`,m&&m.seal===150&&m.next+6<=m.h&&!m.side,JSON.stringify(m));
  ok(`320x568 ${theme} motion ${rm}: Mastered has no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed?1:0);
