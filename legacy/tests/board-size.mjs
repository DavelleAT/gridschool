// The board comes first on a phone's question screens: on every kind (Practice, Practice with the number keys, Erase
// notes, the warm-up, Spot practice, Keep sharp) the board keeps at least 90% of the content width, at 402x760,
// 390x664 (an iPhone in Safari with its bars) and 320x568, light and dark. When it can't all fit the page may scroll
// a little, but scrolled to the end the board and its color key sit clear of the docked keys and the bar, and the
// page never scrolls sideways.
//   node tests/board-size.mjs
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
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


// The board's 3x3 boxes show: a box-edge square's right and bottom lines are opaque and at least 3:1 against the
// board (vision 2 review M1: they went see-through once with every test green). In the page, on the first board.
const boxLines=page=>page.evaluate(()=>{
  const b=document.querySelector('#app .board');if(!b)return {missing:true};
  const cs=[...b.querySelectorAll('.cell')];if(cs.length<81)return {missing:true};
  const rgb=s=>{const m=s.match(/[\d.]+/g).map(Number);return s.startsWith('color(srgb')?{r:m[0]*255,g:m[1]*255,b:m[2]*255,a:m[3]??1}:{r:m[0],g:m[1],b:m[2],a:m[3]??1}};
  const lum=({r,g,b})=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
  const ratio=(x,y)=>{const a=lum(x),c=lum(y);return (Math.max(a,c)+.05)/(Math.min(a,c)+.05)};
  const bg=rgb(getComputedStyle(document.documentElement).getPropertyValue('--bd-bg').trim().replace(/^#(..)(..)(..)$/,(_,r,g,bb)=>'rgb('+parseInt(r,16)+','+parseInt(g,16)+','+parseInt(bb,16)+')'));
  const right=getComputedStyle(cs[2]),bottom=getComputedStyle(cs[18]);
  const r=rgb(right.borderRightColor),d=rgb(bottom.borderBottomColor);
  return {right:+ratio(r,bg).toFixed(2),bottom:+ratio(d,bg).toFixed(2),ra:r.a,da:d.a,rw:parseFloat(right.borderRightWidth),dw:parseFloat(bottom.borderBottomWidth)};
});
const boxOk=x=>!x.missing&&x.ra===1&&x.da===1&&x.right>=3&&x.bottom>=3&&x.rw>=2&&x.dw>=2;
// The page is plain: no dotted paper pattern (review M2), in either theme.
const plainPage=page=>page.evaluate(()=>[document.body,document.documentElement].every(e=>getComputedStyle(e).backgroundImage==='none'));
const browser=widenText(await chromium.launch());
for(const [w,h] of [[402,760],[390,664],[320,568]])for(const theme of ['light','dark']){
  console.log(`\n== ${w}x${h} ${theme}`);
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:'reduce',colorScheme:theme});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(app);await page.locator('[data-a="onboard-go"]').click();await page.locator('[data-a="welcome-skip"]').click();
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
    const bx=await boxLines(page);
    ok(`${name}: the 3x3 box lines show (opaque, at least 3:1 on the board)`,boxOk(bx),JSON.stringify(bx));
  }
  ok('the page is plain: no background pattern',await plainPage(page));
  ok('no page errors',!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
// Laptop: the same box lines on Practice and Play, and a plain page
for(const theme of ['light','dark']){
  console.log(`\n== 1280x900 ${theme}`);
  const ctx=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce',colorScheme:theme});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(app);await page.locator('[data-a="onboard-go"]').click();await page.locator('[data-a="welcome-skip"]').click();
  await page.evaluate(th=>{progress.theme=th;save();render()},theme);
  await screens['Practice'](page);
  let bx=await boxLines(page);ok('Practice: the 3x3 box lines show',boxOk(bx),JSON.stringify(bx));
  await page.evaluate(()=>{action('play');if(!game){playUi.pick=0;startGame(true)}render()});
  bx=await boxLines(page);ok('Play: the 3x3 box lines show',boxOk(bx),JSON.stringify(bx));
  ok('the page is plain: no background pattern',await plainPage(page));
  ok('no page errors',!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed?1:0);
