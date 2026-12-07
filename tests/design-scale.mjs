// Vision 2 final fixes C (design consistency): Text size Bigger is a real scale (S4), Color-blind shapes are big
// enough to read on their own (S6), and Play's finish card at 320x568 keeps What you used clear of New puzzle (S10).
//   node tests/design-scale.mjs
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import path from 'node:path';
import {root} from '../tools/engine.mjs';

let passed=0,failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));c?passed++:failed++};
const url='file://'+path.join(root,'index.html');
const browser=widenText(await chromium.launch());
const errors=[];
const SAVE=`((big,shapes)=>{progress.welcomed=true;progress.prefs.bigText=big;progress.prefs.shapes=shapes;for(const t of ORDER.slice(0,4))Object.assign(progress.lessons[t],{seen:true,learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'done'});save()})`;
async function page(w,h,{big=false,shapes=false}={}){
  const p=await browser.newPage({viewport:{width:w,height:h},isMobile:w<700,hasTouch:w<700});
  p.on('pageerror',e=>errors.push(w+'x'+h+': '+e.message));
  await p.goto(url);await p.evaluate(()=>localStorage.clear());await p.goto(url);
  await p.evaluate(`${SAVE}(${big},${shapes})`);await p.goto(url);
  return p;
}
// the sizes Bigger must change: what you read on Today, in a lesson and in Play, beyond the sentences
const SIZES=()=>{
  const fs=s=>{const e=[...document.querySelectorAll(s)].find(e=>e.getBoundingClientRect().width>0);return e?parseFloat(getComputedStyle(e).fontSize):null};
  const out={};
  action('home');render();
  Object.assign(out,{tab:fs('.gs-tabbar .gs-tab span'),week:fs('.today-week-day>span[aria-hidden]'),chip:fs('.today-hero-chip'),day:fs('.today-day'),row:fs('.today-task small'),title:fs('.today-title')});
  const t=S.HIDDEN_SINGLE;Object.assign(progress.lessons[t],{learned:true,warm:true});action('lesson:'+t);action('stage:drill');session.task=buildDrillTask(t,'find','drill',0,'drill');render();
  const x=session.task.x;clickCell(cells.find(i=>!x.b[i]&&!(x.move?.key||[]).includes(i)));action('check');render();
  Object.assign(out,{pill:fs('#app .ls-pills .ls-pill'),eyebrow:fs('#app .task-card .eyebrow'),legend:fs('#app .legend span'),panel:fs('#app .q-fb .notice p'),dock:document.querySelector('#app .qbar .qbar-main .button').getBoundingClientRect().height,
    name:fs('#app .ls-name'),board:document.querySelector('#app .board').getBoundingClientRect().width});
  action('play');if(!game)action('play-start');render();
  Object.assign(out,{tool:fs('#app .play-tools .play-tool')});
  return out;
};

// ---------- S4: Bigger steps up the small type too; the board, titles and button heights stay ----------
console.log('\n== Text size Bigger');
for(const [w,h] of [[402,874],[320,568]]){
  const a=await page(w,h),b=await page(w,h,{big:true});
  const d=await a.evaluate(SIZES),g=await b.evaluate(SIZES);
  // (short phones hide the stage pills on question screens)
  // (and on a 320 phone Play's 54px tools keep 12px, the most the coach's "Show me" fits in)
  const keys=['tab','week','chip','day','row','pill','eyebrow','legend','panel',...(w>=360?['tool']:[])];
  const grew=keys.filter(k=>!(d[k]==null&&g[k]==null)&&!(g[k]>d[k]));
  ok(`${w}x${h} Bigger: the tab bar, week letters, chips, eyebrows, stage pills, board key, panel sentences and tool labels all get bigger`,!grew.length,'not bigger: '+grew.join()+' '+JSON.stringify({d,g}));
  ok(`${w}x${h} Bigger: the board, titles and dock buttons keep their size`,g.board===d.board&&g.title===d.title&&g.name===d.name&&g.dock===d.dock,JSON.stringify({d,g}));
  ok(`${w}x${h} Bigger: nothing reads under 13px on Today, in Practice or in Play`,keys.every(k=>g[k]==null||g[k]>=13),JSON.stringify(g));
  // nothing sideways, and the one-line strips stay one line
  const lay=await b.evaluate(()=>{const r={};for(const pg of ['home','play']){action(pg);if(pg==='play'&&!game)action('play-start');render();
    let cut=[...document.querySelectorAll('#app .today-task strong,#app .today-hero-chip,#app .gs-tab span,#app .play-tool')].filter(e=>e.getBoundingClientRect().width>0&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent.trim());
    // every tool's word inside its button, the coach's "Show me" too
    if(pg==='play'){const h=game.hint;game.hint=2;render();cut=cut.concat([...document.querySelectorAll('#app .play-tools .play-tool')].filter(e=>{const s=e.querySelector('span'),r=e.getBoundingClientRect(),sr=s.getBoundingClientRect();return sr.left<r.left+2||sr.right>r.right-2}).map(e=>e.innerText.trim()));game.hint=h;render()}
    const line=document.querySelector('#app .play-line');
    r[pg]={sx:document.documentElement.scrollWidth>innerWidth,cut,line:line?line.scrollHeight<=line.clientHeight+1:true}}return r});
  ok(`${w}x${h} Bigger: no sideways scroll, no cut-off labels, Play's tip strip stays one line`,!lay.home.sx&&!lay.play.sx&&!lay.home.cut.length&&!lay.play.cut.length&&lay.play.line,JSON.stringify(lay));
  await a.close();await b.close();
}

// ---------- S6: Color-blind shapes: 34% of the square, never under 12px, on a white ring, over the notes ----------
console.log('\n== Color-blind shapes');
for(const [w,h] of [[402,874],[320,568]]){
  const p=await page(w,h,{shapes:true});
  const r=await p.evaluate(()=>{
    const look=sel=>{const c=document.querySelector('#app .board>.cell'+sel);if(!c)return null;const a=getComputedStyle(c,'::after'),n=c.querySelector('.notes');
      const cw=c.getBoundingClientRect().width,size=a.backgroundSize;
      // the badge's drawn width: 34% of the square, never under 12px
      const px=/max\(12px, 34%\)/.test(size)?Math.max(12,.34*cw):parseFloat(size)/100*cw;
      return {svg:decodeURIComponent(a.backgroundImage),px,cw,z:+a.zIndex,notesZ:n?+getComputedStyle(n).zIndex||0:0,cellImg:getComputedStyle(c).backgroundImage,pad:n?parseFloat(getComputedStyle(n).paddingTop):null}};
    const t=S.HIDDEN_SINGLE;Object.assign(progress.lessons[t],{learned:true,warm:true});action('lesson:'+t);action('stage:drill');session.task=buildDrillTask(t,'find','drill',0,'drill');render();
    const x=session.task.x;clickCell(cells.find(i=>!x.b[i]&&!(x.move?.key||[]).includes(i)));action('check');render();
    const bad=look('.bad');
    session.task=buildDrillTask(t,'find','drill',0,'drill');render();(session.task.x.move?.key||[]).forEach(clickCell);action('check');render();
    const good=look(':is(.answer,.ghost-cell)');
    return {bad,good}});
  for(const [k,x] of Object.entries(r)){
    const shape=k==='bad'?/<path d='M7.5 1.2L14 13.4H1z'/.test(x?.svg):/<circle cx='7.5' cy='7.5' r='6'/.test(x?.svg);
    ok(`${w}x${h} shapes, ${k==='bad'?'wrong':'right'} square: the ${k==='bad'?'triangle':'check'} is at least 12px and a third of the square, on a white ring, above the notes, notes nudged down`,
      !!x&&shape&&/fill='#fff'|stroke='#fff' stroke-width='1.5'/.test(x.svg)&&x.px>=12&&x.px>=.33*x.cw&&x.z>x.notesZ&&x.cellImg==='none'&&(x.pad==null||x.pad>0),JSON.stringify({...x,svg:x?.svg.slice(0,60)}));
  }
  await p.close();
}
// with shapes off nothing is drawn
{
  const p=await page(402,874);
  const img=await p.evaluate(()=>{const t=S.HIDDEN_SINGLE;Object.assign(progress.lessons[t],{learned:true,warm:true});action('lesson:'+t);action('stage:drill');session.task=buildDrillTask(t,'find','drill',0,'drill');render();
    const x=session.task.x;clickCell(cells.find(i=>!x.b[i]&&!(x.move?.key||[]).includes(i)));action('check');render();return getComputedStyle(document.querySelector('#app .board>.cell.bad'),'::after').backgroundImage});
  ok('shapes off: no badge on a wrong square',img==='none',img);
  await p.close();
}

// ---------- S10: Play's finish: What you used is never under New puzzle ----------
console.log('\n== Play finish');
for(const [w,h,big] of [[320,568],[375,667],[402,874],[320,568,true]]){
  const p=await page(w,h,{big});
  const r=await p.evaluate(()=>{progress.prefs.motion=false;action('play');if(!game)action('play-start');const g=game;for(const i of cells.filter(i=>g.data.b[i]!==g.solution[i])){clickCell(i);action('pad:'+g.solution[i])}render();
    const box=s=>document.querySelector('#play-layer '+s).getBoundingClientRect();
    const used=box('.pfin-used'),act=box('.pfin-actions'),btn=box('.pfin-new'),board=box('.pfin-board'),fin=document.querySelector('#play-layer .play-finish');
    const out={usedBottom:Math.round(used.bottom),actTop:Math.round(act.top),btnTop:Math.round(btn.top),board:Math.round(board.width),h:innerHeight,pos:getComputedStyle(document.querySelector('#play-layer .pfin-actions')).position,sx:fin.scrollWidth>fin.clientWidth};
    fin.scrollTop=fin.scrollHeight;out.btnEnd=Math.round(box('.pfin-new').bottom);return out});
  const short=h<=700;
  ok(`${w}x${h}${big?' Bigger':''} finish: What you used ends before New puzzle starts${short?', in the first view, with New puzzle right after it (one scroll away)':', New puzzle pinned at the foot'}`,
    r.usedBottom<=r.actTop+1&&r.usedBottom<=r.btnTop&&r.btnEnd<=r.h&&!r.sx&&(short?r.pos==='static'&&(big||r.usedBottom<=r.h):r.pos==='sticky'),JSON.stringify(r));
  // CI (Linux) sets these words wider than a Mac: at 320x568 What you used keeps 24px or more of the first view spare
  if(w===320&&!big)ok('320x568 finish: What you used ends 24px or more above the fold (room for wider text)',r.usedBottom<=r.h-24,JSON.stringify(r));
  // 375x667: New puzzle is in the first view with 24px or more to spare (it fit by 2px, and fell under the fold where words set wider)
  if(w===375)ok('375x667 finish: New puzzle ends 24px or more above the fold (room for wider text)',r.btnEnd<=r.h-24,JSON.stringify(r));
  await p.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
if(errors.length){console.log('page errors:\n'+errors.join('\n'));failed++}
await browser.close();
process.exit(failed?1:0);
