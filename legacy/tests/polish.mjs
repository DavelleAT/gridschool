// Polish pass after launch (DESIGNER-VISION 3, "Polish for later"):
//   1. Watch on phones: the caption stays docked at the bottom (owner's call), Next in thumb reach, the board never moves
//   2. Laptop question screens (Practice, Spot, the Play coach, Watch, Play) show the BG-A corner top right, clear of
//      the board and of every word
//   3. Phone Play: a compact header (back, difficulty, time, pause) in place of the app's top bar and level row
//   4. Phones: no screen shows the old top bar (logo, Learn/Play, gear); each has the tab bar or its own way back.
//      Play's setup view has the tab bar with Play on, the title Play where Learn's sits, and ends clear of the bar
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
  ok(`${w}x${h} ${theme}: the header has back (to Play's setup), the difficulty, the time and squares filled, Settings and pause, each a 44px tap`,
    r.back==='play-setup'&&big(r.backBox)&&/^(Easy|Medium|Hard|Expert)/.test(r.level)&&big(r.levelBox)&&/^\d\d:\d\d · \d+ of 81$/.test(r.sub)&&r.pause&&big(r.pauseBox)&&r.gear&&big(r.gearBox),JSON.stringify(r));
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
  // back: Play's setup view, with the tab bar (Play on) and the puzzle offered again (Continue)
  await page.click('#app .ph-back');
  const back=await q(page,()=>({page,game:!!game,head:document.documentElement.classList.contains('gs-playhead'),setup:!!document.querySelector('#app .play-setup'),
    play:document.querySelector('.gs-tabbar [aria-current="page"]')?.dataset.a,go:document.querySelector('#app .play-setup .play-primary')?.textContent,paused:progress.sessions['play:'+progress.play.level+':'+progress.play.cur[progress.play.level]]?.paused}));
  ok(`${w}x${h} ${theme}: back goes to Play's setup view with the tab bar, the puzzle kept (paused) and offered as Continue`,back.page==='play'&&!back.game&&!back.head&&back.setup&&back.play==='play'&&/^Continue /.test(back.go)&&back.paused===true,JSON.stringify(back));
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

// ---------- 4. phones: the old top bar is gone from every screen; Play's setup view has the tab bar's chrome ----------
const MASTER_JS=`(t=>{Object.assign(progress.lessons[t],{seen:true,learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'done'});save()})`;
const PHONE_SCREENS={
  welcome:`page='welcome';onboard.step='hi'`,
  today:`action('home')`,
  learn:`action('learn')`,
  'play setup':`action('play')`,
  puzzle:`action('play');if(!game)action('play-start')`,
  finish:`action('play');if(!game)action('play-start');for(const i of cells)if(!game.data.b[i]){clickCell(i);action('pad:'+game.solution[i])}`,
  'keep sharp':`(0,eval)(MASTER)(S.XWING);(0,eval)(MASTER)(S.POINTING);action('home');action('keep')`,
  spot:`openLesson(S.XWING,'spot')`,
  lesson:`openLesson(S.SCAN,'learn')`,
  mastered:`(0,eval)(MASTER)(S.XWING);openLesson(S.XWING,'done')`,
  settings:`action('play');settingsUi.open=true;settingsUi.view='main'`,
};
const CHROME=()=>{const vis=e=>{if(!e)return false;const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&e.checkVisibility()&&r.bottom>0&&r.top<innerHeight};
  const top=document.querySelector('header.top'),bar=document.querySelector('.gs-tabbar');
  const back=[...document.querySelectorAll('#app .ls-back,#app .ls-m-close,#app .ph-back,#play-layer .play-finish-x,#settings-layer .settings-close,.settings-close')].some(vis);
  return {oldTop:vis(top.querySelector('.brand'))||(!bar&&vis(top.querySelector('.nav'))),tabbar:vis(bar),on:bar?.querySelector('[aria-current="page"]')?.dataset.a||null,back}};
for(const theme of ['light','dark'])for(const [w,h] of [[402,874],[375,667]]){
  const bad=[],lost=[];
  for(const [name,js] of Object.entries(PHONE_SCREENS)){
    const {ctx,page,errors}=await open({width:w,height:h},theme);
    await q(page,([js,M])=>{const MASTER=M;(0,eval)('(MASTER=>{'+js+'})')(MASTER);render();scrollTo(0,0)},[js,MASTER_JS]);
    const r=await q(page,CHROME);
    if(r.oldTop)bad.push(name);
    if(name!=='welcome'&&!r.tabbar&&!r.back)lost.push(name);
    if(errors.length)bad.push(name+' errors: '+errors[0]);
    await ctx.close();
  }
  ok(`${w}x${h} ${theme}: no phone screen shows the old top bar (Welcome, Today, Learn, Play setup, a puzzle, its finish, Keep sharp, Spot, a lesson, Mastered, Settings)`,!bad.length,bad.join(', '));
  ok(`${w}x${h} ${theme}: every screen but Welcome has the tab bar or its own way back`,!lost.length,lost.join(', '));
}
for(const theme of ['light','dark'])for(const [w,h] of [[402,874],[375,667],[320,568],[430,932]]){
  if(theme==='dark'&&w!==402)continue;
  const {ctx,page,errors}=await open({width:w,height:h},theme);
  const learn=await q(page,()=>{action('learn');render();const t=document.querySelector('#app .learn-title').getBoundingClientRect(),g=document.querySelector('header .settings-btn').getBoundingClientRect();return {x:Math.round(t.left),top:Math.round(t.top+scrollY),font:getComputedStyle(document.querySelector('#app .learn-title')).font,gear:[Math.round(g.left),Math.round(g.top+scrollY)]}});
  const r=await q(page,()=>{action('play');render();scrollTo(0,0);
    const t=document.querySelector('#app .play-page-title'),tr=t.getBoundingClientRect(),g=document.querySelector('header .settings-btn').getBoundingClientRect(),bar=document.querySelector('.gs-tabbar');
    const on=bar.querySelector('[aria-current="page"]'),start=document.querySelector('#app .play-setup .play-primary').getBoundingClientRect(),barTop=bar.getBoundingClientRect().top;
    const strip=innerHeight-parseFloat(getComputedStyle(document.querySelector('header.top'),'::after').height||0);
    scrollTo(0,99999);const card=document.querySelector('#app .play-setup').getBoundingClientRect(),start2=document.querySelector('#app .play-setup .play-primary').getBoundingClientRect();
    const foot=document.querySelector('#app .play-setup .play-sheet-foot').getBoundingClientRect(),label=document.querySelector('#app .play-prefs h3').getBoundingClientRect();
    return {text:t.textContent,tag:t.tagName,x:Math.round(tr.left),top:Math.round(tr.top),font:getComputedStyle(t).font,gear:[Math.round(g.left),Math.round(g.top)],gearGap:Math.round(tr.right)<=Math.round(g.left),
      on:on?.dataset.a,fixed:getComputedStyle(bar).position,barTop:Math.round(barTop),strip:Math.round(strip),startBottom:Math.round(start.bottom),start2:[Math.round(start2.top),Math.round(start2.bottom)],cardBottom:Math.round(card.bottom),
      sideways:document.documentElement.scrollWidth>innerWidth,cls:document.documentElement.className,footBottom:Math.round(foot.bottom),labelTop:Math.round(label.top)}});
  ok(`${w}x${h} ${theme}: Play's setup has the tab bar (fixed, at the foot) with Play on`,r.on==='play'&&r.fixed==='fixed'&&/\bgs-tabs\b/.test(r.cls),JSON.stringify(r));
  ok(`${w}x${h} ${theme}: its title is Play, an h1 in Your path's type and place, with the gear where Learn has it (page positions; at 320 Learn's row wraps under its chip, so only x)`,r.text==='Play'&&r.tag==='H1'&&r.x===learn.x&&(w<375||Math.abs(r.top-learn.top)<=1)&&r.font===learn.font&&r.gear.join()===learn.gear.join()&&r.gearGap,JSON.stringify({r,learn}));
  ok(`${w}x${h} ${theme}: Start is on screen above the tab bar's strip, at the top and at the end of the scroll`,r.startBottom<=r.strip&&r.start2[0]>=0&&r.start2[1]<=r.strip,JSON.stringify(r));
  ok(`${w}x${h} ${theme}: at the end of the scroll Start's footer doesn't cover the In Play label`,r.footBottom<=r.labelTop,JSON.stringify(r));
  ok(`${w}x${h} ${theme}: the page ends clear of the tab bar (the card's foot above the strip) and doesn't scroll sideways`,r.cardBottom<=r.strip&&!r.sideways,JSON.stringify(r));
  ok(`${w}x${h} ${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
// tablets and laptops: Play's setup keeps the rail and its page; the title is for screen readers only
for(const [w,h] of [[768,1024],[1280,800]]){
  const {ctx,page}=await open({width:w,height:h});
  const r=await q(page,()=>{action('play');render();const t=document.querySelector('#app .play-page-top').getBoundingClientRect(),rail=document.querySelector('header.top').getBoundingClientRect(),card=document.querySelector('#app .play-setup').getBoundingClientRect();
    return {title:[Math.round(t.width),Math.round(t.height)],h1:document.querySelector('#app h1')?.textContent,rail:[Math.round(rail.width),Math.round(rail.height)],card:Math.round(card.top),barFixed:getComputedStyle(document.querySelector('header .nav')).position}});
  ok(`${w}x${h}: Play's setup keeps the rail, the card where it was, and the title Play for screen readers only`,r.title[0]<=1&&r.title[1]<=1&&r.h1==='Play'&&r.rail[1]===h&&r.card<=40&&r.barFixed!=='fixed',JSON.stringify(r));
  await ctx.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
await browser.close();
process.exit(failed?1:0);
