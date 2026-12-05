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
