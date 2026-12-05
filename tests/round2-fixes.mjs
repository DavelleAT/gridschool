const fixes=new Map();
export async function checkRound2Fixes(browser,url,ok,only){
  for(const [id,test] of fixes){
    if(only&&only!==id)continue;
    const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
    try{
      const p=await ctx.newPage();p.setDefaultTimeout(4000);
      const click=a=>p.locator('[data-a="'+a+'"]:visible').first().click();
      const open=async()=>{await p.goto(url);await click('welcome-skip')};
      await test({p,url,click,open,ok});
    }finally{await ctx.close()}
  }
}
fixes.set(1,async({p,click,open,ok})=>{
  await open();await click('lesson:1');await click('stage:apply');
  const gold=p.locator('.board .cell.key').last();
  const cell=await gold.getAttribute('data-cell');
  await gold.click();await click('pad:4');
  const hasEntry=()=>p.evaluate(cell=>document.querySelector('[data-cell="'+cell+'"][aria-current="true"] .notes')?.textContent.trim()==='4'&&document.querySelector('[data-a="pad:4"]').getAttribute('aria-pressed')==='true',cell);
  const entered=await hasEntry();
  await p.goBack();await p.goForward();
  const forward=await hasEntry();
  await p.reload();
  ok('Full notes Use it keeps a real pad entry after Back, Forward and reload',entered&&forward&&await hasEntry(),JSON.stringify({entered,forward}));
});
fixes.set(2,async({p,click,open,ok})=>{
  await p.setViewportSize({width:320,height:568});
  await open();await p.evaluate(()=>action('set-theme:dark'));
  await click('lesson:9');await click('stage:drill');
  const initial=await p.evaluate(()=>{
    const board=document.querySelector('.board').getBoundingClientRect(),bar=document.querySelector('.qbar').getBoundingClientRect();
    return {board:board.bottom,bar:bar.top,cell:document.querySelector('.board .cell').getBoundingClientRect().width};
  });
  await p.addStyleTag({content:'.qbar {padding-bottom:46px !important}'});
  await p.locator('.board [data-cell="0"]').focus();
  for(let i=0;i<8;i++)await p.keyboard.press('ArrowDown');
  const cursor=await p.evaluate(()=>({cell:document.activeElement.dataset.cell,bottom:document.activeElement.getBoundingClientRect().bottom,bar:document.querySelector('.qbar').getBoundingClientRect().top}));
  ok('320px warm-up clears the pinned bar with 26px cells and keeps arrow focus above a safe-area bar',initial.board<=initial.bar&&initial.cell>=26&&cursor.cell==='72'&&cursor.bottom<=cursor.bar,JSON.stringify({initial,cursor}));
});
fixes.set(3,async({p,click,open,ok})=>{
  await open();await click('lesson:9');await click('stage:drill');
  await p.evaluate(()=>{revealTask(currentTask());action('learn-next')});
  async function selectAndMeasure(){
    await p.evaluate(()=>scrollTo(0,0));
    await p.locator('.board .cell[aria-disabled="false"],.board .cell:not([aria-disabled])').last().click();
    return p.evaluate(()=>{
      const r=document.querySelector('.erase-pad').getBoundingClientRect(),bar=document.querySelector('.qbar').getBoundingClientRect(),sel=document.querySelector('.board [aria-current="true"]').getBoundingClientRect();
      return {top:r.top,bottom:r.bottom,bar:bar.top,selected:sel.top,selectedBottom:sel.bottom};
    });
  }
  const warm=await selectAndMeasure();
  await p.setViewportSize({width:320,height:568});
  await p.evaluate(()=>{action('warm-done');session.task=buildDrillTask(S.XWING,'cut','drill',0,'drill');render()});
  const practice=await selectAndMeasure();
  ok('Selecting an erase square exposes the whole pad above the pinned bar in warm-up and Practice',
    [warm,practice].every(r=>r.top>=0&&r.bottom<=r.bar&&r.selected>=0&&r.selectedBottom<=r.bar),JSON.stringify({warm,practice}));
});
fixes.set(4,async({p,click,open,ok})=>{
  await open();await click('lesson:9');await click('stage:drill');
  await p.evaluate(()=>{for(const i of currentTask().x.move.key)clickCell(i)});
  const tapPair=()=>p.evaluate(()=>{
    const main=document.querySelector('.qbar-main button'),r=main.getBoundingClientRect();
    const event={clientX:r.x+r.width/2,clientY:r.y+r.height/2,detail:1,bubbles:true,cancelable:true};
    main.dispatchEvent(new MouseEvent('click',event));
    const second=document.elementFromPoint(event.clientX,event.clientY)?.closest('button');
    second?.dispatchEvent(new MouseEvent('click',event));
    return {second:second?.dataset.a,state:currentTask()?.state,step:progress.lessons[lesson].step,issue:currentTask()?.issue};
  });
  const check=await tapPair();
  ok('A pointer double-tap on Check stays on the answered question',check.second==='learn-next'&&check.state==='right'&&check.step===1,JSON.stringify(check));
  if(check.step!==1)await p.evaluate(()=>{action('learn-back');for(const i of currentTask().x.move.key)clickCell(i);action('check')});
  await p.waitForTimeout(375);
  const next=await tapPair();
  ok('A pointer double-tap on Next does not also submit Check',next.second==='check'&&next.state==='open'&&next.step===2&&!next.issue,JSON.stringify(next));
});
fixes.set(5,async({p,url,click,ok})=>{
  const previous='data:text/html,Previous%20page';
  for(const mode of ['Settings','Welcome']){
    if(mode==='Welcome'){await p.goto(url);await p.evaluate(()=>localStorage.clear())}
    await p.goto(previous);await p.goto(url);
    const code=await p.evaluate(()=> 'GS0.'+b64(new TextEncoder().encode(JSON.stringify({v:7,theme:'dark',lessons:{scan:{seen:true}}}))));
    if(mode==='Settings'){
      await click('welcome-skip');await click('lesson:1');await click('stage:apply');
      await click('settings');await click('backup');
    }else await click('restore-open');
    await p.locator('#restore-input').fill(code);await click('restore');
    if(mode==='Settings')await click('restore-yes');
    await p.locator('.backup-msg').getByText(/Restored/).waitFor();
    if(mode==='Settings')await p.goBack();
    await p.goBack();
    const map=await p.evaluate(()=>window.__sg?.page==='home'&&!document.querySelector('.settings-sheet')&&progress.theme==='dark');
    await p.goBack();
    const left=await p.waitForURL(previous,{timeout:1200}).then(()=>true,()=>false);
    ok(mode+' Restore Back skips all routes from before the restored save',map&&left,JSON.stringify({map,left,url:p.url()}));
  }
});
fixes.set(6,async({p,open,ok})=>{
  await p.setViewportSize({width:195,height:422});await open();
  const bad=[];
  for(const [name,actions] of [['Warm-up',['lesson:9','stage:drill']],['Practice',['warm-done']],['Spot',['stage:spot']],['Full notes',['lesson:1','stage:apply']]]){
    const fit=await p.evaluate(actions=>{
      actions.forEach(action);scrollTo(0,0);
      const controls=[...document.querySelectorAll('.path-step,.qbar button')].map(b=>{
        const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        return {name:b.textContent.trim()||b.getAttribute('aria-label'),fits:r.left>=0&&r.right<=innerWidth&&r.width>=44&&r.height>=44&&b.scrollWidth<=b.clientWidth+1&&b.contains(hit)};
      });
      return {width:document.documentElement.scrollWidth,controls:controls.filter(b=>!b.fits)};
    },actions);
    if(fit.width>195||fit.controls.length)bad.push({name,...fit});
  }
  ok('Question path and pinned controls reflow to fully hittable targets at 195px',!bad.length,JSON.stringify(bad));
});
fixes.set(7,async({p,click,open,ok})=>{
  await open();
  await p.locator('#header [data-a="play"]').click();await click('play-pick:0');await click('play-start');
  await p.evaluate(()=>{for(let i=0;i<81;i++)if(!game.data.b[i]){clickCell(i);action('pad:'+game.solution[i])}render()});
  const finished=await p.evaluate(()=>!!game.data.finished);
  await p.goBack();await p.goBack();
  const map=await p.evaluate(()=>page);
  await p.goForward();
  const view=await p.evaluate(()=>({page,finished:!!game?.data.finished,results:!!document.querySelector('#app [data-a="play-show-done"]'),card:playFinishOpen(),setup:!!document.querySelector('.play-setup')}));
  ok('Play Forward after finishing reopens the solved board with the finish card closed',finished&&map==='home'&&view.page==='play'&&view.finished&&view.results&&!view.card&&!view.setup,JSON.stringify({finished,map,view}));
});
fixes.set(8,async({p,click,open,ok})=>{
  await open();await click('lesson:1');await click('stage:apply');
  const bar=()=>p.evaluate(()=>[...document.querySelectorAll('.qbar .qbar-mid button')].map(b=>b.textContent.trim()));
  const first=await bar();
  await p.locator('.qbar [data-a="hint"]').click();
  const look=await p.evaluate(()=>document.querySelector('.hint-note p')?.textContent);
  const second=await bar();
  await p.locator('.qbar [data-a="hint"]').click();
  const where=await p.evaluate(()=>{const t=solve.multi,i=notesMultiTarget(t);return {i,outline:JSON.stringify(boardView(t).outline)===JSON.stringify(cellUnits(i)),units:cellUnits(i),text:document.querySelector('.hint-note p')?.textContent}});
  const third=await bar();
  await p.locator('.qbar [data-a="reveal"]').click();
  const after=await p.evaluate(i=>{const t=solve.multi,m=candidates(t.x.b);return {filled:sameSet(t.notesBy[i],values(m[i])),others:t.cells.filter(c=>c!==i).every(c=>t.notesBy[c].size===0),next:notesMultiTarget(t),hint:t.hint,hints:t.hints,bar:[...document.querySelectorAll('.qbar .qbar-mid button')].map(b=>b.textContent.trim())}},where.i);
  await p.reload();
  const kept=await p.evaluate(i=>({hints:solve.multi.hints,filled:solve.multi.notesBy[i].size>0}),where.i);
  ok('Full notes Use it has the gold Hint: Hint, Where? (outlined), then Answer fills one square',
    first.join()==='Hint'&&look==='For the gold square, go through 1 to 9 and drop any digit already in its row, column or box.'&&second.join()==='Where?'&&where.i>=0&&where.outline&&/\(outlined\)\.$/.test(where.text)&&third.join()==='Answer'&&after.filled&&after.others&&after.next!==where.i&&after.hint===0&&after.hints===1&&after.bar.join()==='Hint'&&kept.hints===1&&kept.filled,
    JSON.stringify({first,look,second,where,third,after,kept}));
});
fixes.set(11,async({p,click,open,ok})=>{
  await open();await p.evaluate(()=>action('set-theme:dark'));await click('lesson:1');await click('stage:learn');
  const c=await p.evaluate(()=>{const n=document.querySelector('.tut-controls .tut-next'),q=document.createElement('div');q.className='qbar-main';q.innerHTML='<button class="button">x</button>';document.body.append(q);const want=getComputedStyle(q.firstChild).backgroundColor;q.remove();return {next:getComputedStyle(n).backgroundColor,want}});
  ok('Dark walkthrough Next is purple like the other main actions',c.next===c.want,JSON.stringify(c));
});
fixes.set(12,async({p,click,open,ok})=>{
  const fs=await import('node:fs');
  const css=fs.readFileSync(new URL('../css/app.css',import.meta.url),'utf8');
  const stray=[...css.matchAll(/@media[^{]*?(max|min)-height:\s*(\d+)px/g)].map(m=>m[2]).filter(h=>h!=='720');
  const fit=[];
  await open();await click('lesson:9');await click('stage:drill');
  for(const [w,h] of [[390,740],[390,720],[375,667],[320,568]]){
    await p.setViewportSize({width:w,height:h});await p.evaluate(()=>render());await p.waitForTimeout(100);
    fit.push(await p.evaluate(([w,h])=>{scrollTo(0,0);const board=document.querySelector('.board').getBoundingClientRect(),bar=document.querySelector('.qbar').getBoundingClientRect(),quiet=document.querySelector('.lesson-quiet');
      return {size:w+'x'+h,clear:board.bottom<=bar.top+1,builds:!!quiet&&getComputedStyle(quiet).display!=='none',short:h<=720}},[w,h]));
  }
  ok('One short-phone height: no 700/760 breakpoints, and the board clears the bar at 390x740, 390x720, 375x667 and 320x568',
    !stray.length&&fit.every(f=>f.clear&&f.builds!==f.short),JSON.stringify({stray,fit}));
});
fixes.set(13,async({p,click,open,ok})=>{
  await p.setViewportSize({width:320,height:568});
  await open();await p.evaluate(()=>action('set-theme:dark'));await click('lesson:9');await click('stage:apply');
  await click('note-mode');
  const d=await p.evaluate(()=>{const s=solve,i=cells.find(c=>!s.b[c]&&s.m[c]);clickCell(i);return [1,2,3,4,5,6,7,8,9].find(n=>!(s.m[i]&bit(n)))});
  // scroll just enough that the pad is fully on screen, as a player would
  await p.evaluate(()=>{const r=document.querySelector('#app .use-board .pad, #app .use-board [class*="pad"]').getBoundingClientRect();scrollBy(0,r.bottom-innerHeight+2)});
  await p.locator('#app [data-a="pad:'+d+'"]').click();
  await p.waitForTimeout(700);
  const r=await p.evaluate(()=>{const t=document.querySelector('#app .use-toast'),pad=document.querySelector('#app [data-a="pad:1"]');if(!t)return null;const a=t.getBoundingClientRect(),b=pad.getBoundingClientRect();return {text:t.textContent,top:a.top,bottom:a.bottom,h:innerHeight,padTop:b.top}});
  ok('320px Use it refusal toast shows inside the viewport with the pad still on screen',!!r&&r.top>=0&&r.bottom<=r.h&&r.padTop>=0,JSON.stringify(r));
});
// Live bug hunt (after Round 3): reloads and history keep what the player did.
fixes.set(21,async({p,click,open,ok})=>{
  await open();
  await p.locator('#header [data-a="play"]').click();await click('play-pick:0');await click('play-start');
  await p.evaluate(()=>{for(let i=0;i<81;i++)if(!game.data.b[i]){clickCell(i);action('pad:'+game.solution[i])}render()});
  const card=await p.evaluate(()=>playFinishOpen());
  await p.reload();
  const view=await p.evaluate(()=>({page,finished:!!game?.data.finished,results:!!document.querySelector('#app [data-a="play-show-done"]'),card:playFinishOpen(),setup:!!document.querySelector('.play-setup')}));
  await click('play-show-done');
  const shown=await p.evaluate(()=>playFinishOpen()&&!!document.querySelector('[data-a="play-new"]'));
  ok('Reload after finishing a Play puzzle keeps the solved board, with See results opening the card',card&&view.page==='play'&&view.finished&&view.results&&!view.card&&!view.setup&&shown,JSON.stringify({card,view,shown}));
});
fixes.set(22,async({p,click,open,ok})=>{
  await open();await click('lesson:9');await click('stage:drill');
  await p.evaluate(()=>{for(const i of currentTask().x.move.key)clickCell(i);action('check')});
  const state=()=>p.evaluate(()=>({step:progress.lessons[lesson].step,state:currentTask()?.state,next:!!document.querySelector('.qbar [data-a="learn-next"]')}));
  const checked=await state();
  await p.reload();
  const reloaded=await state();
  await p.goBack();await p.goForward();
  const forward=await state();
  await p.evaluate(()=>action('learn-next'));
  const step2=await state();
  ok('A checked warm-up answer survives reload and Back then Forward, and the next step starts fresh',
    [checked,reloaded,forward].every(s=>s.step===1&&s.state==='right'&&s.next)&&step2.step===2&&step2.state==='open',JSON.stringify({checked,reloaded,forward,step2}));
});
fixes.set(23,async({p,click,open,ok})=>{
  await open();
  await p.locator('#header [data-a="play"]').click();await click('play-mode:coach');await click('play-pick:0');await click('play-start');
  await p.evaluate(()=>action('hint'));
  const first=await p.evaluate(()=>({hint:game.hint,count:playHintCount(game)}));
  await p.reload();
  await p.evaluate(()=>{action('play-resume');action('hint')});
  const second=await p.evaluate(()=>({hint:game.hint,count:playHintCount(game)}));
  ok('Play: Hint, reload, Hint goes on to the next rung of the same hint and counts it once',first.hint===1&&first.count===1&&second.hint===2&&second.count===1,JSON.stringify({first,second}));
});
fixes.set(24,async({p,click,open,ok})=>{
  await open();await click('lesson:0');await click('stage:apply');
  await p.evaluate(()=>action('solve-hint'));
  const first=await p.evaluate(()=>({hint:solve.hint,hints:solve.hints}));
  await p.reload();
  await p.evaluate(()=>action('solve-hint'));
  const second=await p.evaluate(()=>({hint:solve.hint,hints:solve.hints}));
  ok('Use it: Hint, reload, Hint goes on to the next rung of the same hint and counts it once',first.hint===1&&first.hints===1&&second.hint===2&&second.hints===1,JSON.stringify({first,second}));
});
fixes.set(25,async({p,url,click,ok})=>{
  await p.goto(url);
  await p.locator('#header [data-a="play"]').click();await click('play-pick:0');await click('play-start');
  await p.reload();
  const play=await p.evaluate(()=>page);
  const ctx=await p.context().browser().newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
  let back;
  try{
    const q=await ctx.newPage();q.setDefaultTimeout(4000);
    await q.goto(url);
    await q.locator('[data-a="welcome-start"]:visible').click();await q.locator('[data-a="stage:drill"]:visible').first().click();
    await q.goBack();await q.goBack();
    back=await q.evaluate(()=>({page,welcome:!!document.querySelector('.welcome-card')}));
  }finally{await ctx.close()}
  ok('Welcome stays behind you: Play from Welcome then reload opens Play, and Back past the first lesson shows the skill map',play==='play'&&back.page==='home'&&!back.welcome,JSON.stringify({play,back}));
});
fixes.set(26,async({p,url,ok})=>{
  const bad=[];
  for(const [w,h] of [[414,700],[390,660],[320,568]]){
    await p.setViewportSize({width:w,height:h});await p.goto(url);
    const r=await p.evaluate(()=>[...document.querySelectorAll('.welcome-picks button')].map(b=>{
      const range=document.createRange();range.selectNodeContents(b);const text=range.getBoundingClientRect().width,box=b.getBoundingClientRect(),hit=getComputedStyle(b,'::after');
      return {name:b.textContent,fits:box.width>=text+8,pill:box.height<40,tap:hit.content!=='none'&&parseFloat(hit.height)>=44}}));
    r.filter(c=>!(c.fits&&c.pill&&c.tap)).forEach(c=>bad.push({size:w+'x'+h,...c}));
  }
  ok('Welcome scene chips stay small pills with their whole name, and are thumb-sized to tap',!bad.length,JSON.stringify(bad));
});
fixes.set(27,async({p,url,ok})=>{
  const out=[];
  for(const [w,h,min] of [[414,710,230],[390,700,230],[390,660,220],[375,667,220],[320,568,138]]){
    await p.setViewportSize({width:w,height:h});await p.goto(url);
    out.push(await p.evaluate(([w,h,min])=>{const b=document.querySelector('.welcome-board').getBoundingClientRect(),a=document.querySelector('.welcome-actions').getBoundingClientRect();
      return {size:w+'x'+h,board:Math.round(b.width),buttons:Math.round(a.bottom),ok:b.width>=min&&a.bottom<=innerHeight}},[w,h,min]));
  }
  ok('Welcome board is as big as the height allows on short phones, with both buttons on the first screen',out.every(o=>o.ok),JSON.stringify(out));
});
fixes.set(28,async({p,click,open,ok})=>{
  await open();await click('lesson:0');await click('stage:apply');
  const r=await p.evaluate(()=>{
    const ps=pool(S.SCAN,'apply'),next=()=>!!document.querySelector('#app [data-a="apply-next"]');
    markApplied(S.SCAN,ps[0]);solve.done=true;render();const first=next();
    action('apply-next');const second={idx:solve.idx,done:!!solve.done};
    markApplied(S.SCAN,ps[1]);solve.done=true;render();
    return {first,second,last:next(),stillDone:!!solve.done,idx:solve.idx};
  });
  ok('Use it: Next goes to the unsolved puzzle, and once every puzzle is solved there is no Next back to a blank one',r.first&&r.second.idx===1&&!r.second.done&&!r.last&&r.stillDone,JSON.stringify(r));
});
fixes.set(29,async({p,open,ok})=>{
  const out=[];
  await open();
  for(const [w,h] of [[414,710],[320,568]]){
    await p.setViewportSize({width:w,height:h});await p.evaluate(()=>render());
    out.push(await p.evaluate(w=>{const cards=[...document.querySelectorAll('.skill')];const hs=new Set(cards.map(b=>Math.round(b.getBoundingClientRect().height)));
      return {w,heights:[...hs],subs:document.querySelectorAll('.skill small').length}},w));
  }
  ok('Skill map cards: no descriptions, one height at 414 and 320',out.every(o=>o.heights.length===1&&o.subs===0),JSON.stringify(out));
});
fixes.set(30,async({p,click,open,ok})=>{
  await p.setViewportSize({width:414,height:710});await open();await click('lesson:0');await click('stage:drill');
  const r=await p.evaluate(()=>{const n=document.querySelector('.qbar-main .button').getBoundingClientRect(),b=document.querySelector('.qbar-back').getBoundingClientRect();return {right:innerWidth-n.right,bottom:innerHeight-n.bottom,left:b.left}});
  ok('Phone question bar keeps its buttons clear of rounded screen corners (18px sides, 18px or more below)',r.right>=18&&r.bottom>=18&&r.left>=18,JSON.stringify(r));
});
