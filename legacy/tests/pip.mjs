// Pip, the buddy (js/pip.js), in every spot it has today: the answer panel (right, not quite, hint, the answer shown;
// on a choices question and on a board-only one), the Play coach, the Play finish card, Mastered, and the two empty
// pages. At 402x874, 375x667, 320x568, 768x1024 and 1280x800, light and dark, each spot shows exactly one Pip with the
// right mood and size, hidden from screen readers and never focusable, sitting inside its own card, and its box never
// touches the board, the question, a button or any words. Nothing moves once Pip is there. Its loops pause off screen
// and with the page hidden, and with Motion off (or the phone's reduce-motion setting) nothing of Pip animates.
//   node tests/pip.mjs
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import path from 'node:path';
import {root} from '../tools/engine.mjs';

let passed=0,failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));c?passed++:failed++;return c};
const app='file://'+path.join(root,'index.html');

// Each spot: how to get there (in the page), the mood, and Pip's width at a phone (up to 620px) and a wider window.
const drill=kind=>`(()=>{action('home');const t=T.findIndex(x=>x.name==='Scanning');Object.assign(progress.lessons[t],{learned:true,warm:true});save();action('lesson:'+t);action('stage:drill');
  session.task=buildDrillTask(t,'${kind}','drill',0,'drill');render();return session.task.kind})()`;
const answer=right=>`(()=>{const t=__sg.task(),x=t.x,tap=i=>document.querySelector('#app .board [data-cell="'+i+'"]').click();
  if(t.kind==='explain'){const n=t.opts.all.length,r=t.opts.all.findIndex(o=>o.right);action('choice:'+(${right}?r:(r+1)%n))}
  else if(${right})x.move.key.forEach(tap);else tap(cells.find(c=>!x.b[c]&&!x.move.key.includes(c)));
  action('check')})()`;
const spots=[];
for(const kind of ['explain','find']){
  spots.push(
    {name:'right ('+kind+')',mood:'cheer',size:[52,58],go:[drill(kind),answer(true)]},
    {name:'not quite ('+kind+')',mood:'oops',size:[52,58],go:[drill(kind),answer(false)]},
    {name:'hint ('+kind+')',mood:'think',size:[52,58],go:[drill(kind),`action('hint')`]},
    {name:'here it is ('+kind+')',mood:'wave',size:[52,58],go:[drill(kind),`(()=>{for(let k=0;k<5&&!document.querySelector('#app [data-a="reveal"]');k++)action('hint');action('reveal')})()`]});
}
const play=`(()=>{action('home');action('play');if(!game){playUi.mode='coach';action('play-start')}})()`;
spots.push(
  // Round 6: the laptop coach card's Pip is 60px (3.11: bigger on wide screens); phones and tablets: the coach line's
  // 40 (32 at 360 wide and under), HANDOFF 3.13 #1
  {name:'Play coach',mood:'think',size:(w,h)=>w>=900?60:w<=360?32:40,go:[play,`action('hint')`]},
  // Round 6: the full-window finish has Pip at 76px (spec 76-86), 60px on short phones (v2-play.css, max-height 700)
  {name:'Play finish',mood:'cheer',size:(w,h)=>h<=700?60:76,go:[play,`(()=>{if(playUi.sheet)action('play-close');if(game.paused)action('play-resume');const g=game;for(const i of cells.filter(i=>g.data.b[i]!==g.solution[i])){clickCell(i);action('pad:'+g.solution[i])}})()`]},
  // Mastered (vision 2): Pip pops in once the seal has stamped (700 ms delay + 420 ms), and on short or narrow phones
  // it is 64px so the seal, title and buttons all fit (v2-lessons.css)
  {name:'Mastered',mood:'cheer',size:(w,h)=>h<=700||w<=360?64:80,wait:1300,go:[`(()=>{action('home');const t=T.findIndex(x=>x.name==='Naked singles');Object.assign(progress.lessons[t],{mastered:true,stage:'done'});save();action('lesson:'+t)})()`]},
  // the empty Keep sharp page shares All caught up's resting art (design fix S3), drawn at 75% on short phones
  {name:'empty Keep sharp',mood:'nap',size:(w,h)=>h<=700?105:140,go:[`(()=>{action('home');progress.lessons.forEach(L=>L.mastered=false);openKeep();render()})()`]},
  {name:'empty Use it',mood:'nap',size:[140,140],go:[`(()=>{action('home');action('lesson:0');action('stage:apply');solve={t:0,empty:true};render()})()`]},
);

// In the page: the one Pip on show, its card, and what its box touches.
const inspect=()=>{
  const pips=[...document.querySelectorAll('.pip')].filter(p=>p.checkVisibility()&&p.getBoundingClientRect().width>0);
  if(pips.length!==1)return {count:pips.length};
  const pip=pips[0],r=pip.getBoundingClientRect(),svg=pip.querySelector('svg');
  // the card it sits in: the nearest of these with a box of its own (on a wide screen the answer panel's wrapper has none)
  const host=[...function*(){for(let e=pip.parentElement;e;e=e.parentElement)yield e}()].find(e=>e.matches('.q-fb,.practice-response,.play-coach,.play-cline,.play-coach-sheet,.play-finish,.mastered-card,.summary-empty,.wl-rest')&&getComputedStyle(e).display!=='contents');
  const hr=host.getBoundingClientRect();
  // the answer panel's Pip peeks over the panel's (or wide card's) top edge (HANDOFF 3.8, 3.11): its top may sit above
  // the card, by less than its own height, so it still stands on the card. Every other spot sits wholly inside.
  const peek=pip.matches('.q-fb-pip>.pip,.pcl-pip');
  const inside=r.left>=hr.left-1&&r.right<=hr.right+1&&r.bottom<=hr.bottom+1&&(peek?r.bottom>hr.top+4&&r.top>=hr.top-r.height:r.top>=hr.top-1);
  // a fixed card (the phone's answer panel, the coach sheet, the finish card) covers the page under it by design:
  // only what's in that card counts there. Otherwise everything on the page counts.
  // A peek over a fixed panel's top edge is over the page, so there the whole page counts for the part above the panel.
  const fixedHost=(()=>{for(let e=host;e;e=e.parentElement)if(getComputedStyle(e).position==='fixed')return e;return null})();
  const ft=fixedHost&&fixedHost.getBoundingClientRect().top;
  const scope=fixedHost&&r.top>=ft-1?fixedHost:document.body;
  const hit=(a,b,e)=>{const t=fixedHost&&scope===document.body&&!(e&&fixedHost.contains(e))?{top:a.top,bottom:Math.min(a.bottom,ft),left:a.left,right:a.right}:a;
    return t.left<b.right-1&&b.left<t.right-1&&t.top<b.bottom-1&&b.top<t.bottom-1};
  const seen=e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const hits=[];
  const name=e=>e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\s+/).join('.'):'');
  for(const e of scope.querySelectorAll('.board,.mastered-board,#task-card,.task-title,.prompt,.play-bar,button,.button,a,input,[role=button],[role=radio]'))
    if(!pip.contains(e)&&!e.contains(pip)&&seen(e)&&hit(r,e.getBoundingClientRect(),e))hits.push(name(e));
  // words: every visible text node's own boxes
  const walk=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);
  for(let n;(n=walk.nextNode());){
    // (words only screen readers get, 1px boxes, don't count)
    if(!n.nodeValue.trim()||pip.contains(n)||!seen(n.parentElement)||n.parentElement.getBoundingClientRect().width<=1)continue;
    const rg=document.createRange();rg.selectNodeContents(n);
    if([...rg.getClientRects()].some(b=>b.width>0&&hit(r,b,n.parentElement)))hits.push('"'+n.nodeValue.trim().slice(0,30)+'"');
  }
  return {count:1,mood:pip.dataset.mood,cls:pip.className,w:Math.round(r.width),hidden:pip.getAttribute('aria-hidden'),
    focusable:pip.tabIndex>=0||!!pip.querySelector('[tabindex]')||svg.getAttribute('focusable')!=='false',
    inside,host:host.className,hits:[...new Set(hits)]};
};
// layout positions (not transforms, so a panel still rising reads the same) of every button and text block on the page
const layout=()=>[...document.querySelectorAll('#app button,#app .button,#app h2,#app p,#play-layer button,#play-layer h2,#play-layer p')].filter(e=>e.checkVisibility()).map(e=>{
  let x=0,y=0;for(let o=e;o;o=o.offsetParent){x+=o.offsetLeft;y+=o.offsetTop}return x+','+y+','+e.offsetWidth+','+e.offsetHeight}).join('|');

const browser=widenText(await chromium.launch());
for(const [w,h] of [[402,874],[375,667],[320,568],[768,1024],[1280,800]])for(const theme of ['light','dark']){
  console.log(`\n== ${w}x${h} ${theme}`);
  const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:w<900,isMobile:w<700,colorScheme:theme});
  const page=await ctx.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto(app);await page.evaluate(()=>localStorage.clear());await page.goto(app);await page.click('[data-a="onboard-go"]');await page.click('[data-a="welcome-skip"]');
  await page.evaluate(t=>{progress.theme=t;save();render()},theme);
  for(const s of spots){
    for(const js of s.go)await page.evaluate(js);
    const before=await page.evaluate(layout);
    await page.waitForTimeout(s.wait||700);
    const p=await page.evaluate(inspect);
    const tag=s.name+' '+w+'x'+h+' '+theme;
    if(!ok(tag+': one Pip shows',p.count===1,'found '+p.count))continue;
    const size=typeof s.size==='function'?s.size(w,h):w<=620?s.size[0]:s.size[1];
    ok(tag+': Pip is '+s.mood+', '+size+'px wide',p.mood===s.mood&&Math.abs(p.w-size)<=1&&p.cls.includes('pip-'+s.mood),JSON.stringify({mood:p.mood,w:p.w}));
    ok(tag+': hidden from screen readers, never focusable',p.hidden==='true'&&!p.focusable);
    ok(tag+': sits inside its card (the answer panel\'s Pip peeking over its top edge)',p.inside,p.host);
    ok(tag+': covers no board, question, button or words',!p.hits.length,p.hits.join(', '));
    ok(tag+': nothing moves once Pip is there',before===await page.evaluate(layout));
  }
  ok(w+'x'+h+' '+theme+': no console errors',!errors.length,errors.join(' | '));
  await ctx.close();
}

// Loops: running while seen; paused off screen and while the page is hidden; none at all with Motion off or the
// phone's reduce-motion setting.
{
  console.log('\n== loops');
  const ctx=await browser.newContext({viewport:{width:402,height:874}});const page=await ctx.newPage();
  await page.goto(app);await page.evaluate(()=>localStorage.clear());await page.goto(app);await page.click('[data-a="onboard-go"]');await page.click('[data-a="welcome-skip"]');
  const states=()=>page.evaluate(()=>[...document.querySelectorAll('.pip')].filter(p=>p.checkVisibility()).flatMap(p=>p.getAnimations({subtree:true}).map(a=>a.playState)));
  await page.evaluate(()=>{action('home');action('lesson:0');action('stage:apply');solve={t:0,empty:true};render()});await page.waitForTimeout(300);
  const nap=await states();
  ok('loops: napping Pip breathes, blinks never (eyes shut) and its z\'s float, all running on screen',nap.length===3&&nap.every(s=>s==='running'),nap.join());
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))});
  ok('loops: paused while the page is hidden',(await states()).every(s=>s==='paused'),(await states()).join());
  await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
  ok('loops: running again when the page shows',(await states()).every(s=>s==='running'));
  // off screen: a Pip far down the page pauses, and runs once scrolled to
  await page.evaluate(()=>{document.querySelector('#app .summary-empty').style.marginTop='3000px';pipWatch()});await page.waitForTimeout(300);
  ok('loops: paused while scrolled out of view',(await states()).every(s=>s==='paused'),(await states()).join());
  await page.evaluate(()=>document.querySelector('#app .pip').scrollIntoView());await page.waitForTimeout(300);
  ok('loops: running once scrolled into view',(await states()).every(s=>s==='running'),(await states()).join());
  await page.evaluate(()=>{document.querySelector('#app .summary-empty').style.marginTop='';scrollTo(0,0)});
  const idle=await page.evaluate(()=>{action('home');action('play');if(!game){playUi.mode='coach';action('play-start')}action('hint');return [...document.querySelectorAll('.pip')].filter(p=>p.checkVisibility()).flatMap(p=>p.getAnimations({subtree:true}).map(a=>a.animationName+' '+a.effect.getTiming().duration))});
  ok('loops: thinking Pip bobs every 2.6s and blinks every 4.2s',idle.includes('pip-bob 2600')&&idle.includes('pip-blink 4200'),idle.join());
  // Motion off in Settings
  await page.evaluate(()=>{progress.prefs.motion=false;save();render()});
  const still=async()=>page.evaluate(()=>[...document.querySelectorAll('.pip')].flatMap(p=>p.getAnimations({subtree:true})).length+[...document.querySelectorAll('.pip, .pip *')].filter(e=>getComputedStyle(e).animationName!=='none').length);
  const spotsStill=[];
  for(const js of [`action('hint')`,`(()=>{action('home');action('lesson:0');action('stage:apply');solve={t:0,empty:true};render()})()`,`(()=>{action('home');const t=T.findIndex(x=>x.name==='Naked singles');Object.assign(progress.lessons[t],{mastered:true,stage:'done'});action('lesson:'+t)})()`]){
    await page.evaluate(js);spotsStill.push(await page.evaluate(()=>document.querySelectorAll('.pip').length)+':'+await still());
  }
  ok('loops: with Motion off, Pip shows and nothing of it animates (coach, empty page, Mastered)',spotsStill.every(s=>/^[1-9]\d*:0$/.test(s)),spotsStill.join());
  await ctx.close();
  // the phone's reduce-motion setting, Motion left on
  const rctx=await browser.newContext({viewport:{width:402,height:874},reducedMotion:'reduce'});const rp=await rctx.newPage();
  await rp.goto(app);await rp.evaluate(()=>localStorage.clear());await rp.goto(app);await rp.click('[data-a="onboard-go"]');await rp.click('[data-a="welcome-skip"]');
  const rs=await rp.evaluate(()=>{action('home');action('lesson:0');action('stage:apply');solve={t:0,empty:true};render();const p=document.querySelector('.pip');return p&&p.getAnimations({subtree:true}).length});
  ok('loops: with the phone set to reduce motion, the napping Pip is still',rs===0,String(rs));
  await rctx.close();
}
await browser.close();
console.log('\n'+passed+' passed, '+failed+' failed');
process.exit(failed?1:0);
