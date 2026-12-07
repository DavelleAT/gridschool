// Final design fixes (FINAL-DESIGN.md at b77329a, HANDOFF 3.13).
//   - contrast: the Welcome-family violet and blue buttons in dark, Mastered's eyebrow, the nap Pip's z's
//   - tablets: the Play coach sheet starts beside the rail
//   - Pick a start: Next stays in the window on short phones and with Bigger text
//   node tests/fix-design.mjs
import {chromium} from 'playwright';
import path from 'node:path';
import {root} from '../tools/engine.mjs';

let passed=0,failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));c?passed++:failed++};
const app='file://'+path.join(root,'index.html');
const browser=await chromium.launch();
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
  await q(page,()=>{let g;playUi.mode='coach';action('play');if(!game)action('play-start');game.mode='coach';render();g=game;g.hint=0;giveHint();render();action('play-coach');render()});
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

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed?1:0);
