// Polish pass after launch (DESIGNER-VISION 3, "Polish for later"):
//   1. Watch on phones: the caption sits 8px under the board (no empty band), and the board never moves between steps
//   2. Laptop question screens (Practice, Spot, the Play coach, Watch, Play) show the BG-A corner top right, clear of
//      the board and of every word
//   3. Phone Play: a compact header (back, difficulty, time, pause) in place of the app's top bar and level row
//   node tests/polish.mjs
import {chromium} from 'playwright';
import path from 'node:path';
import {root} from '../tools/engine.mjs';

let passed=0,failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));c?passed++:failed++};
const app='file://'+path.join(root,'index.html');
const browser=await chromium.launch();
const open=async(viewport,theme='light',o={})=>{
  const phone=viewport.width<700;
  const ctx=await browser.newContext({viewport,reducedMotion:'reduce',colorScheme:theme,isMobile:phone,hasTouch:phone,...o});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(app);await page.evaluate(()=>localStorage.clear());await page.goto(app);
  await page.evaluate(th=>{progress.welcomed=true;progress.theme=th;save();action('home');render()},theme);
  return {ctx,page,errors};
};
const q=(page,f,a)=>page.evaluate(f,a);

// ---------- 1. Watch: the caption follows the board ----------
for(const theme of ['light','dark'])for(const [w,h] of [[402,874],[375,667],[390,760],[320,568]]){
  const {ctx,page,errors}=await open({width:w,height:h},theme);
  const r=await q(page,()=>{const gaps=[],moved=[],capMoved=[];let steps=0;
    const geo=()=>{const b=document.querySelector('#app .studio.intro .board-frame').getBoundingClientRect(),cap=document.querySelector('#app .studio.intro .tut-caption'),
      c=cap.getBoundingClientRect(),chip=cap.querySelector('.tut-step').getBoundingClientRect();
      return {board:b.top+scrollY,bottom:b.bottom,top:Math.min(c.top,chip.top),capTop:c.top+scrollY}};
    for(const t of [S.XWING,S.NAKED_SUBSET,S.HIDDEN_SINGLE]){progress.lessons[t].seen=true;openLesson(t,'learn');tutStart(t);tut.playing=false;render();
      let first=null;
      for(let k=0;k<tut.frames.length;k++){action('tut-go:'+k);render();steps++;const g=geo();first=first||g;
        gaps.push(Math.round(g.top-g.bottom));
        if(Math.abs(g.board-first.board)>.5)moved.push(t+'#'+k);
        if(Math.abs(g.capTop-first.capTop)>.5)capMoved.push(t+'#'+k)}}
    return {steps,min:Math.min(...gaps),max:Math.max(...gaps),moved:moved.slice(0,4),capMoved:capMoved.slice(0,4)}});
  ok(`${w}x${h} ${theme}: on all ${r.steps} Watch steps the caption's top is 8-12px under the board`,r.min>=8&&r.max<=12,JSON.stringify(r));
  ok(`${w}x${h} ${theme}: the board and the caption's top never move between steps`,!r.moved.length&&!r.capMoved.length,JSON.stringify(r));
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

console.log(`\n${passed} passed, ${failed} failed`);
await browser.close();
process.exit(failed?1:0);
