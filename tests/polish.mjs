// Polish pass after launch (DESIGNER-VISION 3, "Polish for later"):
//   1. Watch on phones: the caption stays docked at the bottom (owner's call), Next in thumb reach, the board never moves
//   2. Laptop question screens (Practice, Spot, the Play coach, Watch, Play) show the BG-A corner top right, clear of
//      the board and of every word
//   3. Phone Play: a compact header (back, difficulty, time, pause) in place of the app's top bar and level row
//   node tests/polish.mjs
import {chromium} from 'playwright';
import path from 'node:path';
import {root} from '../tools/engine.mjs';
import {widenText} from './wide-text.mjs';

let passed=0,failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));c?passed++:failed++};
const app='file://'+path.join(root,'index.html');
const browser=widenText(await chromium.launch());
const open=async(viewport,theme='light',o={})=>{
  const phone=viewport.width<700;
  const ctx=await browser.newContext({viewport,reducedMotion:'reduce',colorScheme:theme,isMobile:phone,hasTouch:phone,...o});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(app);await page.evaluate(()=>localStorage.clear());await page.goto(app);
  await page.evaluate(th=>{progress.welcomed=true;progress.theme=th;save();action('home');render()},theme);
  return {ctx,page,errors};
};
const q=(page,f,a)=>page.evaluate(f,a);

// ---------- 1. Watch: the caption stays docked at the bottom (owner's call, as on main), so Next is in thumb reach ----------
for(const theme of ['light','dark'])for(const [w,h] of [[402,874],[430,932]]){
  const {ctx,page,errors}=await open({width:w,height:h},theme);
  const r=await q(page,()=>{const moved=[],far=[],under=[];let steps=0,pos='';
    for(const t of [S.XWING,S.NAKED_SUBSET,S.HIDDEN_SINGLE]){progress.lessons[t].seen=true;openLesson(t,'learn');tutStart(t);tut.playing=false;render();
      let first=null;
      for(let k=0;k<tut.frames.length;k++){action('tut-go:'+k);render();steps++;
        const dock=document.querySelector('#app .studio.intro .ls-dock'),cap=dock.querySelector('.tut-caption').getBoundingClientRect(),
          next=dock.querySelector('.tut-next').getBoundingClientRect(),bar=dock.querySelector('.tsec-bar').getBoundingClientRect(),
          b=document.querySelector('#app .studio.intro .board-frame').getBoundingClientRect().top+scrollY;
        pos=getComputedStyle(dock).position;first=first??b;
        if(Math.abs(b-first)>.5)moved.push(t+'#'+k);
        // Next within thumb reach: its foot in the bottom 200px of the window
        if(next.bottom<innerHeight-200||next.bottom>innerHeight)far.push(t+'#'+k+':'+Math.round(innerHeight-next.bottom));
        // nothing under the caption but the section tabs, and the tabs end at the foot (12px or less spare)
        if(bar.top<cap.bottom-.5||innerHeight-bar.bottom>12+parseFloat(getComputedStyle(dock).paddingBottom))under.push(t+'#'+k+':'+Math.round(innerHeight-bar.bottom));
        const below=[...document.querySelectorAll('#app *')].filter(e=>!dock.contains(e)&&e.checkVisibility()&&e.getBoundingClientRect().top>=cap.bottom-.5&&e.getBoundingClientRect().height>0);
        if(below.length)under.push(t+'#'+k+':'+below[0].className)}}
    return {steps,pos,moved:moved.slice(0,4),far:far.slice(0,4),under:under.slice(0,4)}});
  ok(`${w}x${h} ${theme}: Watch's caption is docked at the bottom (sticky dock)`,r.pos==='sticky',JSON.stringify(r));
  ok(`${w}x${h} ${theme}: on all ${r.steps} steps Next sits in thumb reach (bottom 200px of the window)`,!r.far.length,JSON.stringify(r));
  ok(`${w}x${h} ${theme}: nothing under the caption but the section tabs, at the foot`,!r.under.length,JSON.stringify(r));
  ok(`${w}x${h} ${theme}: the board never moves between steps`,!r.moved.length,JSON.stringify(r));
  ok(`${w}x${h} ${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}

// ---------- 2. laptops: one rule on every question screen, the corner top right, clear of the board and the words ----------
const SCREENS={
  watch:()=>{const t=S.XWING;progress.lessons[t].seen=true;openLesson(t,'learn');tutStart(t);tut.playing=false;render()},
  practice:()=>{const t=S.XWING;progress.lessons[t].warm=true;openLesson(t,'drill');render()},
  spot:()=>{openLesson(S.XWING,'spot');render()},
  useit:()=>{openLesson(S.XWING,'apply');render()},
  play:()=>{action('play');if(!game)action('play-start');render()},
  coach:()=>{action('play');if(!game)action('play-start');game.hint=0;giveHint();render()},
};
const CORNER=()=>{const L=document.querySelector('.bg-stickers'),c=L.querySelector('.bg-s1'),cs=getComputedStyle(c),r=c.getBoundingClientRect();
  const out={bg:L.dataset.bg,shown:cs.display!=='none'&&r.width>0,anim:c.getAnimations().length};
  if(!out.shown)return out;
  const cx=(r.left+r.right)/2,cy=(r.top+r.bottom)/2,rad=r.width/2;
  const disc=b=>{const x=Math.max(b.left,Math.min(cx,b.right)),y=Math.max(b.top,Math.min(cy,b.bottom));return Math.hypot(x-cx,y-cy)<rad};
  const box=b=>b.width&&b.height&&b.left<r.right&&b.right>r.left&&b.top<r.bottom&&b.bottom>r.top;
  out.board=[...document.querySelectorAll('#app .board-frame')].some(e=>box(e.getBoundingClientRect()));
  const words=[];const tw=document.createTreeWalker(document.querySelector('#app'),NodeFilter.SHOW_TEXT);
  for(let n;n=tw.nextNode();){if(!n.textContent.trim()||!n.parentElement.checkVisibility())continue;const rg=document.createRange();rg.selectNodeContents(n);
    if(![...rg.getClientRects()].some(disc))continue;
    // words on a solid control (the Play timer pill, a header button) cover the shape; words straight on the page may not touch it
    let solid=false;for(let e=n.parentElement;e&&e.id!=='app';e=e.parentElement){const m=getComputedStyle(e).backgroundColor.match(/[\d.]+/g);if(m&&(m.length<4||+m[3]>.95)){solid=true;break}}
    words.push((solid?'on solid: ':'')+n.textContent.trim().slice(0,24))}
  out.bare=words.filter(x=>!x.startsWith('on solid'));
  out.words=words;out.size=Math.round(r.width);out.bottom=Math.round(r.bottom);return out};
for(const theme of ['light','dark'])for(const [w,h] of [[1280,800],[1440,900],[1024,768]]){
  if(theme==='dark'&&w!==1280)continue;
  const {ctx,page,errors}=await open({width:w,height:h},theme);
  const res={};
  for(const [k,f] of Object.entries(SCREENS)){await q(page,f);await page.waitForTimeout(50);res[k]=await q(page,CORNER)}
  for(const [k,r] of Object.entries(res)){
    ok(`${w}x${h} ${theme} ${k}: the corner circle shows (data-bg question)`,r.bg==='question'&&r.shown,JSON.stringify(r));
    ok(`${w}x${h} ${theme} ${k}: it's clear of the board, and no word on the page touches it (words on a solid pill or button cover it)`,r.shown&&!r.board&&!r.bare.length,JSON.stringify(r));
  }
  ok(`${w}x${h} ${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}

// ---------- 3. phone Play: the still's compact header ----------
const PLAY=()=>{action('play');if(!game)action('play-start');game.paused=false;render();scrollTo(0,0)};
const HEAD=()=>{const v=s=>{const e=document.querySelector(s);return !!e&&e.checkVisibility()},box=s=>{const b=document.querySelector(s)?.getBoundingClientRect();return b?{w:Math.round(b.width),h:Math.round(b.height),top:Math.round(b.top)}:null};
  return {topbar:getComputedStyle(document.querySelector('header.top')).display,back:v('#app .play-bar .ph-back')&&document.querySelector('#app .ph-back').dataset.a,
    backBox:box('#app .ph-back'),level:document.querySelector('#app .play-bar .play-level')?.innerText.trim(),levelBox:box('#app .play-bar .play-level'),
    sub:v('#app .ph-sub')?document.querySelector('#app .ph-sub').textContent:'',pause:v('#app .play-right .play-pause'),pauseBox:box('#app .play-right .play-pause'),
    gear:v('#app .play-bar .ph-gear'),gearBox:box('#app .play-bar .ph-gear'),bar:box('#app .play-bar'),board:box('#app .play-board .board-frame'),vw:innerWidth}};
for(const theme of ['light','dark'])for(const [w,h] of [[402,874],[375,667],[320,568]]){
  if(theme==='dark'&&w!==402)continue;
  const {ctx,page,errors}=await open({width:w,height:h},theme);
  await q(page,PLAY);
  const r=await q(page,HEAD);
  const big=b=>b&&b.w>=44&&b.h>=44;
  ok(`${w}x${h} ${theme}: no app top bar on Play`,r.topbar==='none',r.topbar);
  ok(`${w}x${h} ${theme}: the header has back (to Today), the difficulty, the time and squares filled, Settings and pause, each a 44px tap`,
    r.back==='home'&&big(r.backBox)&&/^(Easy|Medium|Hard|Expert)/.test(r.level)&&big(r.levelBox)&&/^\d\d:\d\d · \d+ of 81$/.test(r.sub)&&r.pause&&big(r.pauseBox)&&r.gear&&big(r.gearBox),JSON.stringify(r));
  ok(`${w}x${h} ${theme}: the header is ${h<700?52:60}px tall and the board is >= 90% of the width`,r.bar.h===(h<700?52:60)&&r.board.w>=.9*r.vw,JSON.stringify({bar:r.bar,board:r.board}));
  // the words fit with headroom (Linux fonts run a few % wider): every difficulty, and a time past an hour, at 106%
  const room=await q(page,()=>{const out=[],g=game,L0=g.L,e0=g.elapsed;g.elapsed=(3600+2*60+48)*1000;
    const tw=e=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect().width};
    for(const L of [0,1,2,3]){g.L=L;render();const lv=document.querySelector('#app .play-bar .play-level'),sub=document.querySelector('#app .ph-sub');
      out.push({L,title:Math.round(tw(lv)*1.06),sub:Math.round(tw(sub)*1.06),box:lv.clientWidth,subBox:sub.clientWidth})}
    g.L=L0;g.elapsed=e0;render();return out});
  ok(`${w}x${h} ${theme}: the difficulty and "1:02:48 · N of 81" fit with 6% to spare`,room.every(x=>x.title<=x.box&&x.sub<=x.subBox),JSON.stringify(room));
  ok(`${w}x${h} ${theme}: the page doesn't scroll`,await q(page,()=>document.documentElement.scrollHeight<=innerHeight));
  // the time ticks in the header
  const t0=r.sub;await page.waitForTimeout(2100);
  ok(`${w}x${h} ${theme}: the time in the header ticks`,(await q(page,HEAD)).sub!==t0,t0);
  // difficulty: the tap opens the New puzzle sheet
  await page.click('#app .play-bar .play-level');
  ok(`${w}x${h} ${theme}: tapping the difficulty opens the difficulty sheet`,await q(page,()=>playUi.sheet==='level'));
  await q(page,()=>{playCloseSheet();render()});
  // pause and resume from the header
  await page.click('#app .play-right .play-pause');
  const paused=await q(page,()=>({p:game.paused,cover:!!document.querySelector('#app .play-paused'),on:document.querySelector('#app .play-right .play-pause').classList.contains('on')}));
  await page.click('#app .play-right .play-pause');
  ok(`${w}x${h} ${theme}: the pause button pauses (cover up, gold play key) and resumes`,paused.p&&paused.cover&&paused.on&&await q(page,()=>!game.paused),JSON.stringify(paused));
  // Settings: the gear opens it; closing it gives focus back to the gear
  await page.click('#app .play-bar .ph-gear');
  const sOpen=await q(page,()=>settingsUi.open);
  await page.keyboard.press('Escape');await page.waitForTimeout(100);
  ok(`${w}x${h} ${theme}: the gear opens Settings, and Esc gives focus back to it`,sOpen&&await q(page,()=>!settingsUi.open&&document.activeElement.matches('#app .ph-gear')),String(sOpen));
  // the timer setting off hides the time, the squares filled stay
  await q(page,()=>{progress.prefs.timer=false;save();render()});
  const nt=await q(page,HEAD);
  ok(`${w}x${h} ${theme}: with the timer off the header shows no time, just the squares filled, and keeps pause`,/^\d+ of 81$/.test(nt.sub)&&nt.pause&&big(nt.pauseBox),JSON.stringify(nt));
  await q(page,()=>{progress.prefs.timer=true;save();render()});
  // the coach line takes the header's own box: the board doesn't move; × brings the header back
  await q(page,()=>{game.mode='coach';render()});
  const b0=(await q(page,HEAD)).board.top;
  await q(page,()=>{action('hint');render()});
  const cl=await q(page,()=>{const l=document.querySelector('#app .play-cline'),b=l.getBoundingClientRect(),bar=document.querySelector('#app .play-bar').getBoundingClientRect();
    return {on:l.checkVisibility()&&b.height>0,inBar:b.top>=bar.top-1&&b.bottom<=bar.bottom+1,back:getComputedStyle(document.querySelector('#app .ph-back')).visibility,board:Math.round(document.querySelector('#app .play-board .board-frame').getBoundingClientRect().top)}});
  ok(`${w}x${h} ${theme}: the coach line takes the header's box (header steps aside) and the board doesn't move`,cl.on&&cl.inBar&&cl.back==='hidden'&&cl.board===b0,JSON.stringify({...cl,b0}));
  await page.click('#app .pcl-x');
  ok(`${w}x${h} ${theme}: × brings the header back`,await q(page,()=>getComputedStyle(document.querySelector('#app .ph-back')).visibility==='visible'));
  // back: Today, with the app's bar again
  await page.click('#app .ph-back');
  ok(`${w}x${h} ${theme}: back goes to Today`,await q(page,()=>page==='home'&&!document.documentElement.classList.contains('gs-playhead')));
  ok(`${w}x${h} ${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
// ---------- 3b. phone Play: the tools and keys dock at the foot, in thumb reach; the board never moves ----------
for(const theme of ['light','dark'])for(const [w,h] of [[402,874],[430,932],[390,844],[375,667],[320,568]]){
  if(theme==='dark'&&w!==402)continue;
  const {ctx,page,errors}=await open({width:w,height:h},theme);
  await q(page,()=>{playUi.mode='coach';action('play');if(!game)action('play-start');game.mode='coach';game.paused=false;render();scrollTo(0,0)});
  const G=()=>q(page,()=>{const r=s=>document.querySelector(s).getBoundingClientRect();
    return {board:Math.round(r('#app .play-board .board-frame').top),line:Math.round(r('#app .play-line').bottom),tools:Math.round(r('#app .play-tools').top),pad:Math.round(r('#app .play-board .pad').bottom),vh:innerHeight,scroll:document.documentElement.scrollHeight>innerHeight}});
  const a=await G();await q(page,()=>{action('hint');render()});const b=await G();await q(page,()=>{action('hint');render()});const c=await G();
  if(h>=844)ok(`${w}x${h} ${theme}: the number pad's bottom is within 24px of the window's foot (${a.vh-a.pad}px)`,a.vh-a.pad<=24&&a.vh-a.pad>=0,JSON.stringify(a));
  ok(`${w}x${h} ${theme}: the spare room sits between the board's line and the tools, and the page doesn't scroll`,a.tools>=a.line&&!a.scroll,JSON.stringify(a));
  ok(`${w}x${h} ${theme}: the board, tools and pad don't move when the coach line or a hint shows`,[b,c].every(x=>x.board===a.board&&x.tools===a.tools&&x.pad===a.pad),JSON.stringify({a,b,c}));
  ok(`${w}x${h} ${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
// tablets and laptops keep their rail and level row
for(const [w,h] of [[768,1024],[1280,800]]){
  const {ctx,page}=await open({width:w,height:h});
  await q(page,PLAY);
  const r=await q(page,HEAD);
  ok(`${w}x${h}: Play keeps the rail and its level row (no compact header parts)`,r.topbar!=='none'&&!r.back&&!r.gear&&!r.sub,JSON.stringify(r));
  await ctx.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
await browser.close();
process.exit(failed?1:0);
