export async function checkAccessibility(browser,url,ok){
  for(const width of [390,320]){
    const ctx=await browser.newContext({viewport:{width,height:width===390?844:568},hasTouch:true,reducedMotion:'reduce'});
    const p=await ctx.newPage();
    const act=(...actions)=>p.evaluate(actions=>actions.forEach(action),actions);
    const bad=[];
    async function measure(screen){
      const small=await p.evaluate(()=>[...document.querySelectorAll('button,a[href]')].flatMap(el=>{
        // Board cells follow the grid. Decorative, non-interactive chips are absent from the selector.
        if(el.matches('.board [data-cell]')||!el.checkVisibility())return [];
        // Nine 44px keys cannot fit across either phone. Keep the intended one-row pad and check key height.
        const padKey=el.matches('.pad button[data-a^="pad:"]');
        // A small pill can take a bigger invisible tap area (::after): measure that when it's larger.
        const box=el.getBoundingClientRect(),hit=getComputedStyle(el,'::after'),hitOn=hit.content!=='none'&&hit.position==='absolute';
        const width=Math.max(box.width,hitOn?parseFloat(hit.width)||0:0),height=Math.max(box.height,hitOn?parseFloat(hit.height)||0:0);
        return (padKey||width>=44)&&height>=44?[]:[(el.getAttribute('aria-label')||el.dataset.a||el.textContent.trim())+' '+width.toFixed(1)+'×'+height.toFixed(1)];
      }));
      if(small.length)bad.push(screen+': '+small.join(', '));
    }
    await p.goto(url);
    await p.waitForSelector('.wl-hi');
    await measure('Welcome');
    await act('onboard-go');await act('welcome-skip');await measure('Today');
    await act('learn','level:1','level:2','level:3');await measure('Learn');
    await act('lesson:9');await p.waitForSelector('.tut-controls');await measure('Watch');
    await act('stage:drill');await measure('Warm-up');
    await act('warm-done');
    await p.evaluate(()=>{
      const task=buildDrillTask(S.XWING,'find','drill',0,'drill');
      task.qi=session.i;session.task=task;render();
    });
    await measure('Practice');
    await p.locator('.board [tabindex="0"]').focus();
    await p.keyboard.press('ArrowRight');
    const arrowStayedOnBoard=await p.evaluate(()=>document.activeElement.matches('.board [tabindex="0"]'));
    await p.keyboard.press('Tab');
    const tabReachedBar=await p.evaluate(()=>document.activeElement.matches('.qbar button'));
    const length=await p.evaluate(()=>history.length);
    await act('reveal','next');await measure('Practice with previous question');
    await p.locator('.qbar-back').press('Enter');
    const previousQuestion=await p.evaluate(length=>__sg.page==='lesson'&&session.view===0&&history.length===length,length);
    await p.goBack();
    // vision 2: the lesson was opened from Learn, so Back lands there (was the skill map)
    const backToMap=await p.evaluate(()=>__sg.page==='learn');
    ok('Question bar keyboard navigation and browser Back at '+width+'px',arrowStayedOnBoard&&tabReachedBar&&previousQuestion&&backToMap);
    await act('lesson:1','stage:apply');await measure('Use it notes question');
    await act('lesson:9','stage:apply');await measure('Use it');
    await act('solve-hint');await measure('Use it (hint)');
    await act('stage:spot');await measure('Spot');
    await p.evaluate(()=>{progress.lessons[9].mastered=progress.lessons[7].mastered=true});await act('home','keep');await measure('Keep sharp');
    await act('play');await measure('Play setup');
    await act('play-start');await measure('Play game');
    await p.evaluate(()=>{
      const i=available(game).find(m=>m.put).put[0];
      clickCell(i);action('pad:'+game.solution[i]);
    });
    await measure('Play with a placed digit');
    await p.evaluate(()=>{game.hint=2;render()});
    await measure('Play with the longest hint label');
    await p.evaluate(()=>{game.hint=0;render()});
    await act('play-sheet');await measure('New puzzle');
    // phones: a hint puts up the coach line; its words (More) open the Coach sheet (HANDOFF 3.13 #1)
    await act('play-close','hint');await measure('Play with the coach line');
    await act('play-coach-more');await measure('Coach');
    await act('play-close');await measure('Play with hint');
    await p.evaluate(()=>{
      progress.prefs.marks=true;game.hint=2;render();
    });
    await measure('Play with marks');
    await p.evaluate(()=>{
      editGame(d=>{d.b=[...game.solution]});render();
    });
    await measure('Play results');
    await act('play-hide-done');await measure('Solved board');
    await act('settings');await measure('Settings');
    await act('about');await measure('About');
    await act('settings-main','backup');await measure('Backup');
    ok('tap targets ≥44×44 at '+width+'px',!bad.length,bad.join(' | '));
    await ctx.close();
  }

  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const p=await ctx.newPage();
  p.setDefaultTimeout(5000);
  const click=a=>p.locator('[data-a="'+a+'"]:visible').first().click();
  const act=(...actions)=>p.evaluate(actions=>actions.forEach(action),actions);
  const open=async()=>{
    await p.goto('about:blank');
    await p.goto(url);
    await p.waitForFunction(()=>window.__sg&&document.querySelector('#header button'));
  };
  await open();
  await click('onboard-go');await click('welcome-skip');await click('lesson:0');await act('stage:drill');
  const board=p.locator('#app .board');
  async function keyboard(name){
    const selected=board.locator('[data-cell][tabindex="0"]');
    const n=await board.locator('[data-cell]').evaluateAll(cells=>cells.filter(c=>c.tabIndex===0).length);
    if(n!==1){ok(name+' has one board tab stop with arrows and Tab exit',false,'tab stops: '+n);return}
    await selected.focus();
    const i=Number(await selected.getAttribute('data-cell'));
    await p.keyboard.press('ArrowRight');
    const moved=await p.evaluate(()=>document.activeElement.dataset.cell);
    const stops=await board.locator('[data-cell]').evaluateAll(cells=>cells.filter(c=>c.tabIndex===0).length);
    const next=await selected.getAttribute('data-cell');
    await p.keyboard.press('Tab');
    const left=await p.evaluate(()=>!document.activeElement.closest('.board'));
    ok(name+' has one board tab stop with arrows and Tab exit',stops===1&&Number(moved)===(i+1)%81&&next===moved&&left,JSON.stringify({i,moved,stops,next,left}));
  }
  await keyboard('Warm-up');await act('lesson:9','stage:drill','warm-done');
  await p.evaluate(()=>{
    const task=buildDrillTask(9,'find','drill',0,'drill');
    task.qi=session.i;session.task=task;render();
  });
  await keyboard('Practice');
  const pick=board.locator('[data-cell]:not([aria-disabled="true"])').first();
  await pick.press('Enter');
  ok('Practice announces a picked square',await board.locator('[aria-current="true"]').count()===1);
  await act('stage:apply');await keyboard('Use it');
  await act('stage:spot');await keyboard('Spot');
  await p.evaluate(()=>{progress.lessons[9].mastered=progress.lessons[7].mastered=true});await act('home','keep');await keyboard('Keep sharp');
  await act('play','play-start');await keyboard('Play');
  const label=()=>p.locator('[data-a="play-pause"]').getAttribute('aria-label');
  await p.evaluate(()=>{game.elapsed=151000;render()});
  const time=await label();
  await p.waitForTimeout(1200);
  ok('Play pause exposes time with a stable accessible name',/^Pause, 0?2:31$/.test(time)&&await label()===time,time);

  const inert=()=>p.evaluate(()=>['#app','#header'].every(s=>document.querySelector(s).inert));
  for(const [name,opener,closer,dialog] of [
    ['Settings','settings','settings-close','.settings-sheet'],
    ['New puzzle','play-sheet','play-close','.play-sheet'],
    ['Coach',['hint','play-coach-more'],'play-close','.play-coach-sheet'],
    ['Results',null,'play-hide-done','.play-finish']
  ]){
    if(opener)await act(...[opener].flat());
    else await p.evaluate(()=>{editGame(d=>{d.b=[...game.solution]});render()});
    const visible=await p.locator(dialog).isVisible();
    const background=await inert();
    const usable=await p.locator(dialog).evaluate(el=>!el.closest('[inert]'));
    await act(closer);
    ok(name+' makes the background inert and restores it on close',visible&&background&&usable&&!await inert());
  }

  async function backTo(expected){
    await p.goBack({waitUntil:'domcontentloaded'});
    return p.evaluate(expected=>window.__sg?.page===expected,expected).catch(()=>false);
  }
  for(const [name,stage] of [['Watch','learn'],['Practice','drill'],['Use it','apply']]){
    await open();
    await p.evaluate(()=>{localStorage.removeItem('stillgrid-training')});await p.reload();
    // vision 2: skills open from Learn (X-Wing's level is a card on a fresh save)
    await click('onboard-go');await click('welcome-skip');await click('learn');await click('level:2');await click('lesson:9');await act('stage:'+stage);
    ok('Browser Back from '+name+' returns to Learn',await backTo('learn'));
  }
  await open();
  if(await p.locator('[data-a="onboard-go"]').count()){await click('onboard-go');await click('welcome-skip')};
  await click('settings');await click('about');
  // the screen under Settings is wherever the reload opened (Learn, after the Back checks above)
  const under=await p.evaluate(()=>__sg.page);
  const settingsBack=await backTo(under)&&await p.locator('.settings-sheet').isVisible()&&await p.locator('#settings-title').innerText()==='Settings';
  ok('Browser Back from a Settings sub-view returns to Settings',settingsBack);
  ok('Browser Back closes Settings on the same screen',settingsBack&&await backTo(under)&&!await p.locator('.settings-sheet').isVisible());
  if(settingsBack){
    await click('settings');await click('about');await click('settings-main');await click('backup');
    await p.goBack();
    await p.locator('#settings-title:text-is("Settings")').waitFor();
    await p.goBack();
    await p.locator('.settings-sheet').waitFor({state:'hidden'});
    // vision 2: Settings closes on the screen it opened over (Learn here), not always Home
    ok('Browser Back skips a Settings sub-view dismissed with its in-app Back button',
      await p.evaluate(under=>window.__sg?.page===under,under));
  }
  await open();
  if(await p.locator('[data-a="onboard-go"]').count()){await click('onboard-go');await click('welcome-skip')};
  await act('home');await click('play');await click('play-start');await click('play-sheet');
  ok('Browser Back closes New puzzle on the Play screen',await backTo('play')&&!await p.locator('.play-sheet').isVisible());
  ok('Browser Back from Play returns to where it opened',await backTo('home'));
  await p.goForward();
  const reopened=await p.evaluate(()=>window.__sg?.page==='play'&&!!game);
  await p.goForward();
  ok('Browser Forward reopens Play without stale sheets',reopened&&await p.evaluate(()=>window.__sg?.page==='play'&&!document.querySelector('.play-sheet')));
  await open();
  ok('Browser Back from the first screen leaves the site',!await backTo('home')&&p.url()==='about:blank');
  await open();
  if(await p.locator('[data-a="onboard-go"]').count()){await click('onboard-go');await click('welcome-skip')};
  await act('home','lesson:9','stage:drill','warm-done');
  const historyBefore=await p.evaluate(()=>history.length);
  await p.evaluate(()=>{revealTask(__sg.task());render();action('next')});
  const historyAfter=await p.evaluate(()=>history.length);
  ok('Answering a question creates no history entry',historyBefore===historyAfter&&await backTo('home'));

  await open();
  if(await p.locator('[data-a="onboard-go"]').count()){await click('onboard-go');await click('welcome-skip')};
  await act('home');
  await click('lesson:9');
  // vision 2: phone lesson screens have no top bar; the lesson's back button leads to Learn and its tab bar to Play
  await click('learn');
  await click('play');
  const other=await ctx.newPage();
  await other.goto(url);
  await p.waitForSelector('.tabcover-card');
  const coverInert=await inert();
  const stillOnPlay=await backTo('play');
  ok('Another-tab cover makes the background inert and ignores popstate',
    coverInert&&stillOnPlay&&await p.locator('.tabcover-card').isVisible()&&await inert());
  const covered=await p.locator('.tabcover-card').isVisible();
  if(covered){
    await click('use-this-tab');
    await p.waitForSelector('.tabcover-card',{state:'hidden'});
  }
  ok('Taking over clears the another-tab cover and restores interaction',covered&&!await inert());
  await ctx.close();
}
