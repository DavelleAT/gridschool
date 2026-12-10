// Vision 2, Round 6: Play.
//   - corner and center marks, and duplicate / wrong digits, render per HANDOFF 3.6
//   - the coach card (laptop): blue, radius 20, lip 4, Pip thinking 58-64px, 15/600 words, sun next-step button, and
//     everything fits inside it; phones and tablets: no card, the coach sheet fits the window
//   - the finish: the color wave (55 ms a step from the middle square), then box tints; off with Motion off
//   - What you used matches the solve log
//   - Play's keyboard shortcuts (S, H, N, C, Backspace, Ctrl+Z, Space, Esc)
//   - a reload keeps the finished board with See results
//   node tests/v2-play.mjs
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import path from 'node:path';
import {root} from '../tools/engine.mjs';

let passed=0,failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));c?passed++:failed++};
const app='file://'+path.join(root,'index.html');
const browser=widenText(await chromium.launch());
const start=async(viewport,o={},prefs={})=>{
  const ctx=await browser.newContext({viewport,reducedMotion:'reduce',...o});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(app);await page.locator('[data-a="onboard-go"]').click();await page.locator('[data-a="welcome-skip"]').click();
  await page.evaluate(([th,prefs])=>{progress.theme=th;Object.assign(progress.prefs,prefs);save();render();action('play');if(!game)action('play-start')},[o.colorScheme||'light',prefs]);
  return {ctx,page,errors};
};
const q=(page,f,a)=>page.evaluate(f,a);
// fill every square but the last right (the coach's log stays as the hints made it)
const solveButOne=page=>q(page,()=>{const g=game;const left=cells.filter(i=>g.data.b[i]!==g.solution[i]);for(const i of left.slice(0,-1)){clickCell(i);action('pad:'+g.solution[i])}return left.at(-1)});
const solveWithHints=page=>q(page,()=>{const g=game;for(const i of cells)if(g.data.b[i]&&!g.given[i]&&g.data.b[i]!==g.solution[i]){clickCell(i);action('erase')}
  for(let k=0;k<400&&!g.data.finished;k++){g.hint=3;giveHint()}render();return !!g.data.finished});

// ---------- 1. marks and duplicates (HANDOFF 3.6) ----------
for(const theme of ['light','dark']){
  console.log(`\n== marks and duplicates, 402x874 ${theme}`);
  const {ctx,page,errors}=await start({width:402,height:874},{colorScheme:theme,isMobile:true,hasTouch:true},{marks:true,mistakes:false});
  const cellsUsed=await q(page,()=>{const e=cells.filter(i=>!game.data.b[i]);
    clickCell(e[0]);action('mark-mode:corner');[1,4,7].forEach(d=>action('pad:'+d));
    action('mark-mode:center');clickCell(e[1]);[2,6].forEach(d=>action('pad:'+d));
    clickCell(e[2]);[1,2,3,5,8].forEach(d=>action('pad:'+d));
    action('mark-mode:center');
    // a clash: a digit a given peer already has
    const i=e.slice(3).find(i=>peers[i].some(j=>game.given[j]));const j=peers[i].find(j=>game.given[j]);
    clickCell(i);action('pad:'+game.data.b[j]);clickCell(-1);game.selected=-1;render();return {corner:e[0],center:e[1],many:e[2],clash:i,given:j}});
  const look=await q(page,c=>{const sq=document.querySelector('#app .play-board .board>.cell').getBoundingClientRect().width,mine=getComputedStyle(document.documentElement).getPropertyValue('--bd-mine').trim();
    const st=sel=>{const e=document.querySelector(sel);if(!e)return null;const s=getComputedStyle(e);return {fs:parseFloat(s.fontSize),fw:s.fontWeight,ff:s.fontFamily,color:s.color}};
    const probe=document.createElement('i');probe.style.color='var(--bd-mine)';document.body.append(probe);const mineRgb=getComputedStyle(probe).color;probe.style.color='var(--bd-cut-ink)';const cutRgb=getComputedStyle(probe).color;
    probe.style.color='var(--bd-cut-tint)';const tintRgb=getComputedStyle(probe).color;probe.remove();
    const cell=i=>document.querySelector('#app .play-board [data-cell="'+i+'"]');
    return {sq,mine,mineRgb,cutRgb,tintRgb,corner:st('#app .play-board [data-cell="'+c.corner+'"] .marks-corner'),center:st('#app .play-board [data-cell="'+c.center+'"] .marks-center'),many:st('#app .play-board [data-cell="'+c.many+'"] .marks-center'),
      clash:{cls:cell(c.clash).className,color:getComputedStyle(cell(c.clash)).color,bg:getComputedStyle(cell(c.clash)).backgroundColor},given:{cls:cell(c.given).className,bg:getComputedStyle(cell(c.given)).backgroundColor}}},cellsUsed);
  const near=(a,b)=>Math.abs(a-b)<=1;
  ok(`${theme}: corner marks are Gabarito 700 at 0.24 of a square, in your blue`,look.corner&&near(look.corner.fs,Math.max(8,look.sq*.24))&&look.corner.fw==='700'&&/Gabarito/.test(look.corner.ff)&&look.corner.color===look.mineRgb,JSON.stringify(look.corner)+' sq '+look.sq);
  ok(`${theme}: center marks are Gabarito 700 at 0.27 of a square, in your blue`,look.center&&near(look.center.fs,Math.max(9,look.sq*.27))&&look.center.fw==='700'&&look.center.color===look.mineRgb,JSON.stringify(look.center));
  ok(`${theme}: five or more center marks drop to 0.22 of a square`,look.many&&near(look.many.fs,Math.max(8,look.sq*.22)),JSON.stringify(look.many));
  ok(`${theme}: a clashing digit is in cut-ink on the tomato tint (Show mistakes off)`,/\bbad\b/.test(look.clash.cls)&&look.clash.color===look.cutRgb&&look.clash.bg===look.tintRgb,JSON.stringify(look.clash));
  ok(`${theme}: the given it clashes with gets no color`,!/\bbad\b/.test(look.given.cls)&&look.given.bg!==look.tintRgb,JSON.stringify(look.given));
  // Show mistakes on: a wrong digit is red and shakes once (the class comes off when the shake ends)
  await q(page,()=>{progress.prefs.mistakes=true;progress.prefs.marks=false;save();render()});
  const shake=await q(page,()=>{const i=cells.find(i=>!game.data.b[i]);const d=digits.find(d=>d!==game.solution[i]);clickCell(i);action('pad:'+d);const c=document.querySelector('#app .play-board [data-cell="'+i+'"]');return {i,bad:c.classList.contains('bad'),shake:c.classList.contains('play-shake')}});
  ok(`${theme}: Show mistakes on, a wrong digit is marked and shakes`,shake.bad&&shake.shake,JSON.stringify(shake));
  ok(`${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}

{
  // with motion: the shake plays once and its class comes off when it ends
  const {ctx,page}=await start({width:402,height:874},{isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
  const i=await q(page,()=>{const i=cells.find(i=>!game.data.b[i]);clickCell(i);action('pad:'+digits.find(d=>d!==game.solution[i]));const c=document.querySelector('#app .play-board [data-cell="'+i+'"]');return {i,n:getComputedStyle(c).animationIterationCount,name:getComputedStyle(c).animationName}});
  await page.waitForTimeout(700);
  ok('Motion on: a wrong digit shakes once (one run, then the class comes off)',i.n==='1'&&/shake/.test(i.name)&&await q(page,i=>{const c=document.querySelector('#app .play-board [data-cell="'+i+'"]');return c.classList.contains('bad')&&!c.classList.contains('play-shake')},i.i),JSON.stringify(i));
  await ctx.close();
}

// ---------- 2. the coach: the laptop card fits at every size; phones and tablets get the sheet ----------
for(const [w,h] of [[1280,800],[1024,700],[900,640],[1440,900]])for(const theme of ['light','dark']){
  console.log(`\n== coach card ${w}x${h} ${theme}`);
  const {ctx,page,errors}=await start({width:w,height:h},{colorScheme:theme});
  const fits=[];
  for(const steps of [0,1,2,3]){
    const r=await q(page,steps=>{game.hint=0;game.shown=null;game.marks={};game.message='';for(let k=0;k<steps;k++)action('hint');render();
      const c=document.querySelector('#app .play-coach');if(!c)return null;const cs=getComputedStyle(c),R=c.getBoundingClientRect(),pip=c.querySelector('.pip-coach').getBoundingClientRect(),msg=c.querySelector('.play-coach-msg'),M=msg.getBoundingClientRect(),go=c.querySelector('.pcoach-go');
      const inside=b=>b.left>=R.left-1&&b.right<=R.right+1&&b.top>=R.top-1&&b.bottom<=R.bottom+1;const apart=(a,b)=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top;
      const btns=[...c.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
      return {steps,radius:cs.borderRadius,shadow:cs.boxShadow,bg:cs.backgroundColor,pipW:Math.round(pip.width),mood:c.querySelector('.pip-coach').outerHTML.includes('think'),font:getComputedStyle(msg).fontSize+'/'+getComputedStyle(msg).fontWeight,
        goBg:go&&getComputedStyle(go).backgroundColor,goText:go?.innerText.trim(),
        fit:inside(pip)&&inside(M)&&btns.every(inside)&&apart(pip,M)&&btns.every(b=>apart(pip,b)),over:msg.scrollWidth>msg.clientWidth+1,inWin:R.right<=innerWidth&&R.bottom<=innerHeight}},steps);
    fits.push(r);
  }
  const sun=await q(page,()=>{const p=document.createElement('i');p.style.color='var(--sun)';document.body.append(p);const c=getComputedStyle(p).color;p.style.color='var(--blue-fill)';const b=getComputedStyle(p).color;p.remove();return {sun:c,blue:b}});
  const f0=fits[0];
  ok(`${w} ${theme}: the coach card is blue, radius 20, with a 4px lip`,f0&&f0.radius==='20px'&&/0px 4px 0px/.test(f0.shadow)&&f0.bg===sun.blue,JSON.stringify(f0));
  ok(`${w} ${theme}: Pip thinks on the card at 58-64px`,f0&&f0.mood&&f0.pipW>=58&&f0.pipW<=64,f0&&f0.pipW+'px');
  ok(`${w} ${theme}: the coach's words are 15/600`,f0&&f0.font==='15px/600',f0?.font);
  ok(`${w} ${theme}: the next-step button is sun`,fits.every(f=>f&&(f.goBg===null||f.goBg===sun.sun)),JSON.stringify(fits.map(f=>f&&f.goBg)));
  ok(`${w} ${theme}: Pip, the words and the buttons fit inside the card at every hint step, Pip clear of both`,fits.every(f=>f&&f.fit&&!f.over&&f.inWin),JSON.stringify(fits.map(f=>f&&{s:f.steps,fit:f.fit,over:f.over,inWin:f.inWin})));
  ok(`${w} ${theme}: on step 3 the button says Show me`,fits[2]?.goText?.startsWith('Show me'),fits[2]?.goText);
  ok(`${w} ${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
for(const [w,h] of [[402,874],[375,667],[320,568],[768,1024]]){
  // the sheet opens only from the coach line's words (More, HANDOFF 3.13 #1)
  console.log(`\n== coach sheet (More) ${w}x${h}`);
  const {ctx,page,errors}=await start({width:w,height:h},{isMobile:true,hasTouch:true});
  ok(`${w}: no coach card in the page`,await q(page,()=>{const c=document.querySelector('#app .play-coach');return !c||!c.checkVisibility()}));
  await q(page,()=>{action('hint');action('hint');action('play-coach-more')});
  await page.waitForTimeout(100);
  const s=await q(page,()=>{const d=document.querySelector('.play-coach-sheet');if(!d)return null;const R=d.getBoundingClientRect(),cs=getComputedStyle(d),pip=d.querySelector('.pip-coach').getBoundingClientRect(),h2=d.querySelector('h2').getBoundingClientRect(),x=d.querySelector('.play-close').getBoundingClientRect(),go=d.querySelector('.play-coach-next');
    const apart=(a,b)=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top;
    return {inWin:R.left>=0&&R.right<=innerWidth&&R.bottom<=innerHeight&&R.top>=0,radius:cs.borderRadius,blue:cs.backgroundColor,pipClear:apart(pip,h2)&&apart(pip,x),go:go?.innerText.trim(),goH:go?.getBoundingClientRect().height,noSide:document.documentElement.scrollWidth<=innerWidth}});
  ok(`${w}: the coach sheet is blue, radius 20, inside the window, no sideways scroll`,s&&s.inWin&&s.radius==='20px'&&s.noSide,JSON.stringify(s));
  ok(`${w}: Pip sits clear of the title and ×; the sun button says Show me and is 44px or taller`,s&&s.pipClear&&/^Show me/.test(s.go)&&s.goH>=44,JSON.stringify(s));
  ok(`${w}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}

// ---------- 3. the finish: wave with Motion on, none with Motion off; What you used = the solve log ----------
for(const motion of [true,false]){
  console.log(`\n== finish, Motion ${motion?'on':'off'}`);
  const {ctx,page,errors}=await start({width:402,height:874},{isMobile:true,hasTouch:true,reducedMotion:'no-preference'},{motion});
  const last=await solveButOne(page);
  await q(page,i=>{clickCell(i);action('pad:'+game.solution[i])},last);
  await page.waitForTimeout(50);
  const fin=await q(page,()=>{const f=document.querySelector('.play-finish');const grid=f?.querySelector('.pfin-grid');const cs=[...(grid?.querySelectorAll('.cell')||[])];
    const dl=cs.map(c=>getComputedStyle(c).animationName+'@'+getComputedStyle(c).animationDelay);
    return {shown:!!f?.checkVisibility(),wave:!!f?.querySelector('.pfin-wave'),names:[...new Set(cs.map(c=>getComputedStyle(c).animationName))],d:[0,40,80].map(i=>cs[i]&&getComputedStyle(cs[i]).getPropertyValue('--pfin-d').trim()),
      title:f?.querySelector('h2')?.innerText,confetti:f?.querySelectorAll('.pfin-burst .pf-bit').length||0,newBtn:f?.querySelector('.pfin-new')?.innerText.trim(),pip:!!f?.querySelector('.pip-finish'),inert:f?.querySelector('.pfin-board')?.hasAttribute('inert')}});
  ok(`Motion ${motion?'on':'off'}: the finish fills the window with Nice solve!, Pip cheering and a New puzzle button`,fin.shown&&fin.title==='Nice solve!'&&fin.pip&&/^New .* puzzle$/.test(fin.newBtn),JSON.stringify(fin));
  ok(`Motion ${motion?'on':'off'}: the solved board on it is a picture (inert, no taps)`,fin.inert);
  if(motion){
    ok('Motion on: the wave plays, out from the middle square at 55 ms a step (corner 440 ms, middle 0)',fin.wave&&fin.names.includes('pfin-wave')&&fin.d.join()==='440ms,0ms,440ms',JSON.stringify(fin));
    ok('Motion on: confetti from the board',fin.confetti>0,String(fin.confetti));
  }else{
    ok('Motion off: no wave and no confetti',!fin.wave&&!fin.names.includes('pfin-wave')&&fin.confetti===0,JSON.stringify(fin));
  }
  const tints=await q(page,()=>{document.getAnimations().forEach(a=>{if(a.effect?.getComputedTiming().endTime!==Infinity)a.finish()});const cs=[...document.querySelectorAll('.play-finish .pfin-grid .cell')];return [...new Set([0,3,6,27,30,33,54,57,60].map(i=>getComputedStyle(cs[i]).backgroundColor))].length});
  ok(`Motion ${motion?'on':'off'}: each box ends on its own sticker tint`,tints>=5,tints+' different box colors');
  // See results, after closing: the wave doesn't play again
  await q(page,()=>{action('play-hide-done');action('play-show-done')});
  ok(`Motion ${motion?'on':'off'}: See results shows the tints in place (no second wave)`,await q(page,()=>!document.querySelector('.play-finish .pfin-wave')));
  ok(`Motion ${motion?'on':'off'}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
{
  console.log('\n== What you used = the solve log');
  for(const L of [0,1,2]){
    const {ctx,page,errors}=await start({width:402,height:874},{isMobile:true,hasTouch:true});
    await q(page,L=>{playUi.pick=L;playUi.mode='coach';action('play-start')},L);
    const done=await solveWithHints(page);
    const r=await q(page,()=>{const want=new Map();for(const e of game.data.log){const [t,size]=[].concat(e);const name=t===S.POINTING&&size?cap(skillName(t,'move',size)):skillName(t,'play',size);want.set(name,(want.get(name)||0)+1)}
      const chips=[...document.querySelectorAll('.play-finish .pfin-chip')].map(c=>({t:c.childNodes[0].textContent.trim(),n:+c.querySelector('b').textContent}));
      const total=chips.reduce((s,c)=>s+c.n,0),logTotal=[...want.values()].reduce((a,b)=>a+b,0);
      const same=chips.length===want.size&&chips.every(c=>{const base=[...want.keys()].find(k=>c.t===k||c.t===k+'s');return base&&want.get(base)===c.n});
      return {same,total,logTotal,chips,log:game.data.log.length,eyebrow:document.querySelector('.play-finish .pfin-eyebrow')?.innerText}});
    ok(`${['Easy','Medium','Hard'][L]}: What you used has one chip per technique in the solve log, with its count`,done&&r.same&&r.total===r.logTotal&&r.total>0&&/what you used/i.test(r.eyebrow),JSON.stringify(r).slice(0,400));
    ok(`${['Easy','Medium','Hard'][L]}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
    await ctx.close();
  }
  // On my own: no chips, just the time and the wrong digits
  const {ctx,page}=await start({width:402,height:874},{isMobile:true,hasTouch:true});
  await q(page,()=>{playUi.mode='free';action('play-start')});
  const last=await solveButOne(page);await q(page,i=>{clickCell(i);action('pad:'+game.solution[i])},last);
  const free=await q(page,()=>({chips:document.querySelectorAll('.play-finish .pfin-chip').length,sub:document.querySelector('.play-finish .play-finish-sub').innerText}));
  ok('On my own: no What you used, and the line has the time and wrong digits, no hints',free.chips===0&&/wrong digit/.test(free.sub)&&!/hint/.test(free.sub),JSON.stringify(free));
  await ctx.close();
}

// ---------- 4. laptop: the finish column and Play's keys ----------
{
  console.log('\n== laptop: finish column and keys');
  const {ctx,page,errors}=await start({width:1280,height:800});
  // S: Show me (only when the coach offers it); H: the next hint step
  await q(page,()=>{game.hint=0;game.shown=null;render()});
  await page.locator('#app .play-board [data-cell="0"]').focus();
  await page.keyboard.press('s');
  ok('S does nothing before the coach offers Show me',await q(page,()=>game.hint===0));
  await page.keyboard.press('h');await page.keyboard.press('h');
  const before=await q(page,()=>({hint:game.hint,kbd:document.querySelector('#app .play-coach .pcoach-go .v2-kbd')?.dataset.k,label:document.querySelector('#app .play-coach .pcoach-go')?.innerText.trim(),ks:document.querySelector('#app .play-coach .pcoach-go')?.getAttribute('aria-keyshortcuts')}));
  ok('H twice: the coach card offers Show me, with an S keycap and aria-keyshortcuts',before.hint===2&&/^Show me/.test(before.label)&&before.kbd==='S'&&/\bS\b/.test(before.ks),JSON.stringify(before));
  await page.keyboard.press('s');
  ok('S: Show me (the next step of the hint)',await q(page,()=>game.hint===3));
  // N notes, C (marks style) corner marks, Backspace erases, Ctrl+Z undoes, Space pauses, Esc resumes
  await q(page,()=>{game.hint=0;game.shown=null;game.marks={};game.message='';const i=cells.find(i=>!game.data.b[i]);clickCell(i);render()});
  await page.keyboard.press('n');
  ok('N: notes on',await q(page,()=>game.noteMode===true));
  await page.keyboard.press('n');
  const i=await q(page,()=>game.selected);
  await page.keyboard.press(String(await q(page,i=>game.solution[i],i)));
  ok('1-9: the digit goes in',await q(page,i=>game.data.b[i]===game.solution[i],i));
  await page.keyboard.press('Backspace');
  ok('Backspace: erased',await q(page,i=>!game.data.b[i],i));
  await page.keyboard.press('Control+z');
  ok('Ctrl+Z: undo brings it back',await q(page,i=>game.data.b[i]===game.solution[i],i));
  await page.keyboard.press(' ');
  ok('Space: paused',await q(page,()=>!!game.paused));
  await page.keyboard.press('Escape');
  ok('Esc: resumed',await q(page,()=>!game.paused));
  await q(page,()=>{progress.prefs.marks=true;save();render()});
  await page.keyboard.press('c');
  ok('C (marks style): corner marks',await q(page,()=>game.markMode==='corner'));
  await q(page,()=>{progress.prefs.marks=false;game.markMode=null;save();render()});
  // the finish: the 560px column, centered, the button its own width; Esc shows the board with See results
  const last=await solveButOne(page);await q(page,i=>{clickCell(i);action('pad:'+game.solution[i])},last);
  const col=await q(page,()=>{const c=document.querySelector('.play-finish .pfin-col').getBoundingClientRect(),b=document.querySelector('.play-finish .pfin-new').getBoundingClientRect(),x=document.querySelector('.play-finish .play-finish-x').getBoundingClientRect(),board=document.querySelector('.play-finish .pfin-board').getBoundingClientRect();
    return {w:Math.round(c.width),mid:Math.round(c.left+c.width/2),W:innerWidth,btn:Math.round(b.width),xLeft:Math.round(x.left),boardIn:board.bottom<=innerHeight,scroll:document.querySelector('.play-finish').scrollHeight<=innerHeight+1,focus:document.activeElement?.classList.contains('play-finish-x')}});
  ok('laptop finish: a centered 560px column, New puzzle its own width, × at the window\'s top left',col.w===560&&Math.abs(col.mid-col.W/2)<=1&&col.btn<560&&col.xLeft<=40,JSON.stringify(col));
  ok('laptop finish: everything fits the window at 1280x800, focus on ×',col.boardIn&&col.scroll&&col.focus,JSON.stringify(col));
  await page.keyboard.press('Escape');
  ok('Esc closes the finish: the solved board with See results',await q(page,()=>!document.querySelector('.play-finish')?.checkVisibility()&&/See results/.test(document.querySelector('#app .play-line')?.innerText||'')));
  // a reload keeps the finished board with See results, and See results opens the finish without the wave
  await page.reload();
  await q(page,()=>{if(document.querySelector('[data-a="welcome-skip"]'))action('welcome-skip');action('play')});
  const re=await q(page,()=>({fin:!!game?.data.finished,see:/See results/.test(document.querySelector('#app .play-line')?.innerText||''),open:!!document.querySelector('.play-finish')?.checkVisibility()}));
  ok('reload: the finished board stays, with See results',re.fin&&re.see&&!re.open,JSON.stringify(re));
  await q(page,()=>action('play-show-done'));
  ok('reload: See results opens the finish, tints in place (no wave)',await q(page,()=>!!document.querySelector('.play-finish')?.checkVisibility()&&!document.querySelector('.play-finish .pfin-wave')));
  ok('laptop: no page errors',!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}

// ---------- 5. the finish on every phone and tablet: nothing cut off, New puzzle reachable ----------
for(const [w,h] of [[402,874],[375,667],[320,568],[768,1024]])for(const theme of ['light','dark']){
  const {ctx,page,errors}=await start({width:w,height:h},{colorScheme:theme,isMobile:true,hasTouch:true});
  const last=await solveButOne(page);await q(page,i=>{clickCell(i);action('pad:'+game.solution[i])},last);
  const r=await q(page,()=>{const f=document.querySelector('.play-finish'),n=f.querySelector('.pfin-new').getBoundingClientRect(),x=f.querySelector('.play-finish-x').getBoundingClientRect(),chip=f.querySelector('.pfin-solved').getBoundingClientRect(),board=f.querySelector('.pfin-board').getBoundingClientRect();
    const apart=(a,b)=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top;
    // a 568px-tall phone can't show the board, the words, What you used and New puzzle at once: New puzzle follows
    // What you used there, one scroll away (design fix S10), instead of covering it
    let btn=n.bottom<=innerHeight&&n.top>=0&&n.height>=56,scrolled=false;
    if(!btn&&innerHeight<=600){f.scrollTop=f.scrollHeight;const m=f.querySelector('.pfin-new').getBoundingClientRect();btn=m.bottom<=innerHeight&&m.top>=0&&m.height>=56;scrolled=true;f.scrollTop=0}
    return {btn,scrolled,x:x.width>=44&&x.height>=44,chipClear:apart(chip,board)&&apart(x,board),side:f.scrollWidth<=f.clientWidth,title:getComputedStyle(f.querySelector('h2')).whiteSpace}});
  ok(`${w}x${h} ${theme}: the finish has New puzzle in view (on a 568px phone, one scroll down, right after What you used), a 44px ×, the chip and × clear of the board, no sideways scroll`,r.btn&&r.x&&r.chipClear&&r.side&&(h<=600||!r.scrolled),JSON.stringify(r));
  if(errors.length)ok(`${w}x${h} ${theme}: no page errors`,false,errors.slice(0,3).join(' | '));
  await ctx.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed?1:0);
