// The board comes first on a phone's question screens: on every kind (Practice, Practice with the number keys, Erase
// notes, the warm-up, Spot practice, Keep sharp) the board keeps at least 90% of the content width, at 402x760,
// 390x664 (an iPhone in Safari with its bars) and 320x568, light and dark. When it can't all fit the page may scroll
// a little, but scrolled to the end the board and its color key sit clear of the docked keys and the bar, and the
// page never scrolls sideways.
//   node tests/board-size.mjs
import {chromium} from 'playwright';
import path from 'node:path';
import {root} from '../tools/engine.mjs';

let passed=0,failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));c?passed++:failed++};
const app='file://'+path.join(root,'index.html');

// each screen opens from the skill map, by the skill's name
const screens={
  'Practice':page=>page.evaluate(()=>{const t=T.findIndex(x=>x.name==='Scanning');Object.assign(progress.lessons[t],{learned:true,warm:true});save();action('lesson:'+t);action('stage:drill');
    session.task=buildDrillTask(t,drillPlanBase(t)[0],'drill',0,'drill');render()}),
  'Practice with the number keys':page=>page.evaluate(()=>{const t=T.findIndex(x=>x.name==='Hidden singles');Object.assign(progress.lessons[t],{learned:true,warm:true});save();action('lesson:'+t);action('stage:drill');
    session.task=buildDrillTask(t,'place','drill',0,'drill');render()}),
  'Erase notes':page=>page.evaluate(()=>{const t=T.findIndex(x=>x.name.startsWith('Naked pairs'));Object.assign(progress.lessons[t],{learned:true,warm:true});save();action('lesson:'+t);action('stage:drill');
    session.task=buildDrillTask(t,'cut','drill',0,'drill');render();clickCell(session.task.x.move.cut[0][0])}),
  'warm-up':page=>page.evaluate(()=>{const t=T.findIndex(x=>x.name.startsWith('Naked pairs'));Object.assign(progress.lessons[t],{learned:true,warm:false,step:1});save();action('lesson:'+t);action('stage:drill')}),
  'Spot practice':page=>page.evaluate(()=>{const t=T.findIndex(x=>x.name==='Hidden singles');Object.assign(progress.lessons[t],{learned:true,warm:true,drilled:true,passed:true});save();action('lesson:'+t);action('stage:spot')}),
  'Keep sharp':page=>page.evaluate(()=>{for(const t of ORDER.slice(0,10))Object.assign(progress.lessons[t],{learned:true,warm:true,drilled:true,passed:true,mastered:true});save();action('home');action('keep')}),
};

const browser=await chromium.launch();
for(const [w,h] of [[402,760],[390,664],[320,568]])for(const theme of ['light','dark']){
  console.log(`\n== ${w}x${h} ${theme}`);
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:'reduce',colorScheme:theme});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(app);await page.locator('[data-a="welcome-skip"]').click();
  await page.evaluate(th=>{progress.theme=th;save();render()},theme);
  for(const [name,open] of Object.entries(screens)){
    await open(page);await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(120);
    const m=await page.evaluate(()=>{
      const st=document.querySelector('#app .studio.q-screen'),f=st?.querySelector('.practice-board>.board-frame,.board-frame');
      if(!st||!f)return {missing:true};
      const cs=getComputedStyle(st),cw=st.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
      const share=f.offsetWidth/cw;
      // scrolled to the end: the board and its color key end above whatever is docked at the bottom
      scrollTo(0,document.documentElement.scrollHeight);
      const lg=st.querySelector('.practice-board>.legend'),end=Math.max(f.getBoundingClientRect().bottom,lg?lg.getBoundingClientRect().bottom:0);
      const dock=dockTop();
      const side=document.documentElement.scrollWidth>innerWidth;
      scrollTo(0,0);
      return {share,bw:f.offsetWidth,cw:Math.round(cw),end:Math.round(end),dock:Math.round(dock),side}});
    if(m.missing){ok(`${name}: the question screen opens`,false,'no board');continue}
    ok(`${name}: the board keeps at least 90% of the width (${m.bw} of ${m.cw}px)`,m.share>=.9-1/m.cw,Math.round(m.share*100)+'%');
    ok(`${name}: scrolled to the end, the board and its key are clear of the docked keys and bar`,m.end<=m.dock+.5,`ends ${m.end}, dock starts ${m.dock}`);
    ok(`${name}: no sideways scroll`,!m.side);
  }
  ok('no page errors',!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed?1:0);
