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

console.log(`\n${passed} passed, ${failed} failed`);
await browser.close();
process.exit(failed?1:0);
