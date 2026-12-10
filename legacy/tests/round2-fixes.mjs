import {widenText} from './wide-text.mjs';
const fixes=new Map();
fixes.set(109,async({p,open,ok})=>{
  await p.setViewportSize({width:320,height:568});await open();
  const states=await p.evaluate(()=>{
    openLesson(S.POINTING,'apply');
    markApplied(S.POINTING,solve.p);solve.done=true;render();
    const fit=()=>{
      const el=document.querySelector('.path-count'),r=el.getBoundingClientRect();
      return {width:document.documentElement.scrollWidth,end:r.right,text:el.textContent};
    };
    const out=[fit()];for(const stage of ['spot','learn','drill']){action('stage:'+stage);out.push(fit())}
    return out;
  });
  ok('B9 Saved puzzle count fits at 320px on Solved, Spot, Watch, and Practice',states.every(s=>s.width<=320&&s.end<=320&&s.text==='1 of 3'),JSON.stringify(states));
});
fixes.set(110,async({p,open,ok})=>{
  await p.setViewportSize({width:320,height:568});await open();
  const states=await p.evaluate(()=>{
    action('set-theme:dark');
    openLesson(S.XWING,'spot');render();
    // vision 2 (Round 5): the level sits in the header under the title ("X-Wing · level 1") and the streak in the
    // tilted flame ("2 in a row"); the dots stay with the question
    const visible=el=>el&&el.offsetWidth>1&&getComputedStyle(el).clipPath==='none'&&getComputedStyle(el).display!=='none';
    const read=()=>[...document.querySelectorAll('#app .ls-spot-head .ls-sub, #app .ls-spot-head .ls-flame')].filter(visible).map(e=>e.textContent.trim());
    const first=read(),dotsAtStart=document.querySelectorAll('.spot-dot').length;
    const color=null,ink=null;
    for(let i=0;i<8;i++){
      currentTask().x.move.key.forEach(clickCell);action('check');action('spot-next');
    }
    return {first,top:read(),dotsAtStart,color,ink,dots:document.querySelectorAll('.spot-dot').length};
  });
  ok('B10 Top-level Spot practice keeps Level 3 and the streak visible at 320px',states.top.some(s=>/level 3$/.test(s))&&states.top.some(s=>s.includes('2 in a row'))&&states.dots===0,JSON.stringify(states));
  ok('D24 Spot practice shows Level 1 alongside the dots',states.first.some(s=>/level 1$/.test(s))&&states.dotsAtStart===3,JSON.stringify(states));
});
fixes.set(210,async({p,open,ok})=>{
  await p.setViewportSize({width:320,height:568});await open();
  const r=await p.evaluate(()=>{
    openLesson(S.SCAN,'drill');action('warm-done');
    while(session.task){session.task.state='right';action('next')}
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    // every sticker cluster that shows (at 320 only the star one does), with 4px to spare, so text that sets wider (Linux CI) still clears
    const badge=rect('.summary-card .eyebrow'),title=rect('.summary-card h2'),arts=[...document.querySelectorAll('.summary-card .art-burst')].map(e=>e.getBoundingClientRect()).filter(r=>r.width),art=arts[0];
    const overlaps=(_,b)=>arts.length>0&&arts.some(a=>a.left<b.right+4&&a.right>b.left-4&&a.top<b.bottom&&a.bottom>b.top);
    const review=getComputedStyle(document.querySelector('.summary-look button'));
    const send=getComputedStyle(document.querySelector('.summary-card .feedback-link'));
    return {badge:overlaps(art,badge),title:overlaps(art,title),positions:{art:art.toJSON(),badge:badge.toJSON(),title:title.toJSON()},review:review.paddingLeft,send:send.paddingLeft};
  });
  ok('D10 Clean round art clears both the badge and title',!r.badge&&!r.title,JSON.stringify(r));
  ok('D22 Round summary links start at the same text inset',r.review===r.send,JSON.stringify(r));
});
fixes.set(211,async({p,open,ok})=>{
  await p.setViewportSize({width:402,height:760});await open();
  const r=await p.evaluate(()=>{
    action('play');const button=document.querySelector('.play-setup [data-a="play-start"]'),r=button.getBoundingClientRect();
    return {top:r.top,bottom:r.bottom,height:innerHeight,hit:button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
  });
  ok('D11 The first Play setup shows the whole Start button without scrolling',r.top>=0&&r.bottom<=r.height&&r.hit,JSON.stringify(r));
});
fixes.set(223,async({p,open,ok})=>{
  await p.setViewportSize({width:320,height:568});await open();
  const r=await p.evaluate(()=>{
    openLesson(S.NAKED_SUBSET,'drill');render();
    // vision 2 (Round 5): the header's name is the h1 itself; at 320px this long name takes two lines (never cut off),
    // and Skip warm-up sits under the header, clear of it
    const title=document.querySelector('.lesson-top h1'),rg=document.createRange();rg.selectNodeContents(title);
    const rects=[...rg.getClientRects()].filter(b=>b.width>0),lines=new Set(rects.map(b=>Math.round(b.top))).size;
    const skip=document.querySelector('.warm-skip').getBoundingClientRect(),tb=title.getBoundingClientRect();
    const clear=!(tb.left<skip.right&&skip.left<tb.right&&tb.top<skip.bottom&&skip.top<tb.bottom);
    return {lines,clear,cut:title.scrollWidth>title.clientWidth+1,right:Math.max(...rects.map(b=>b.right)),W:innerWidth,font:getComputedStyle(title).fontSize,skipWidth:skip.width};
  });
  ok('D23 The Naked pairs, triples & quads title fits (two lines at most, nothing cut off) clear of Skip warm-up',r.lines>=1&&r.lines<=2&&r.clear&&!r.cut&&r.right<=r.W,JSON.stringify(r));
});
fixes.set(233,async({p,open,ok})=>{
  await open();
  const results=[];
  for(const width of [402,320]){
    await p.setViewportSize({width,height:760});
    results.push(await p.evaluate(()=>{
      action('play');if(!game)action('play-start');else action('play-resume');
      const measure=()=>[...document.querySelectorAll('#app .pad button[data-a^="pad:"]')].map(el=>{const r=el.getBoundingClientRect();return Math.min(r.width,r.height)});
      const play=measure();openLesson(S.SCAN,'apply');render();return {play,use:measure(),width:document.documentElement.scrollWidth};
    }));
  }
  ok('D33 Every number key in Play and Use it offers a 44px target on phones',results.every((r,i)=>r.width<=[402,320][i]&&r.play.length===9&&r.use.length===9&&[...r.play,...r.use].every(n=>n>=44)),JSON.stringify(results));
  await p.setViewportSize({width:375,height:667});
  const limits=await p.evaluate(()=>{
    action('play');action('play-resume');
    const play=document.documentElement.scrollHeight;
    openLesson(S.POINTING,'apply');render();
    return {play,use:document.querySelector('.use-tools').getBoundingClientRect().bottom};
  });
  ok('D33 The bigger keys leave Play and the Use it tools on the first screen at 375×667',limits.play<=667&&limits.use<=667,JSON.stringify(limits));
});
fixes.set(201,async({p,open,ok})=>{
  await open();
  const samples=await p.evaluate(()=>{
    const contrast=el=>{
      const s=getComputedStyle(el),lum=c=>{
        return c.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
          .reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
      };
      const l=[lum(s.color),lum(s.backgroundColor)].sort((a,b)=>b-a);return (l[0]+.05)/(l[1]+.05);
    };
    action('set-theme:dark');
    const results=[];
    for(const [t,k] of [[S.SCAN,'explain'],[S.TOGETHER,'order']]){
      openLesson(t,'drill');action('warm-done');
      const task=session.task=buildDrillTask(t,k,'drill',0,'drill');render();action('hint');
      const take=()=>Math.min(...[...document.querySelectorAll('.choice')].map(contrast));
      results.push(take());
      if(k==='explain')action('choice:'+task.opts.all.findIndex(o=>!o.right));
      else action('pick:'+logicOrder.find(x=>!movesFor(task.x.b,task.x.m,x).length));
      action('check');results.push(take());action('reveal');results.push(take());
    }
    return results;
  });
  ok('D1 Dark why and technique choices keep 4.5:1 contrast through hint, wrong check, and answer',samples.every(c=>c>=4.5),JSON.stringify(samples));
});
fixes.set(202,async({p,open,ok})=>{
  await p.setViewportSize({width:320,height:568});await open();
  await p.evaluate(()=>{
    openLesson(S.SCAN,'drill');action('warm-done');
    const task=session.task=buildDrillTask(S.SCAN,'explain','drill',0,'drill');render();
    action('reveal');
  });
  await p.evaluate(()=>new Promise(requestAnimationFrame));
  const result=await p.evaluate(()=>{
    const el=document.querySelector('.correct-choice'),r=el.getBoundingClientRect();
    return {visible:r.top>=0&&r.bottom<=dockTop(),hint:document.querySelector('.q-fb').textContent.includes('Look for the tick.')};
  });
  ok('D2 Revealing a why answer brings the ticked choice over the dock',result.visible&&result.hint,JSON.stringify(result));
});
fixes.set(203,async({p,open,ok})=>{
  await open();
  const messages=await p.evaluate(()=>{
    const out=[];
    for(const [t,stage] of [[S.SCAN,'drill'],[S.POINTING,'spot']]){
      openLesson(t,stage);render();
      for(const id of ['hint','reveal']){action('check');action(id);out.push({id,issue:currentTask().issue,visible:!!document.querySelector('.q-fb .try')})}
    }
    return out;
  });
  ok('D3 Empty Check instructions clear on Hint and Answer in warm-up and Spot',messages.every(x=>!x.issue&&!x.visible),JSON.stringify(messages));
});
fixes.set(204,async({p,open,ok})=>{
  await p.setViewportSize({width:402,height:760});await open();
  await p.evaluate(()=>{openLesson(S.POINTING,'apply');render();for(let i=0;i<3;i++)action('solve-hint')});
  await p.evaluate(()=>new Promise(requestAnimationFrame));
  // phones: the message's words show in the strip docked over the pad (FINAL-DESIGN S7)
  const result=await p.evaluate(()=>{const r=document.querySelector('#app .use-dock-msg,.use-hint-message,.practice-response .notice').getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:innerHeight}});
  ok('D4 Use it Show me keeps its whole message and bottom margin on screen',result.top>=0&&result.bottom<=result.height-12,JSON.stringify(result));
});
fixes.set(209,async({p,open,ok})=>{
  await open();
  const marks=await p.evaluate(()=>{
    openLesson(S.SCAN,'drill');action('warm-done');
    const task=session.task=buildDrillTask(S.SCAN,'explain','drill',0,'drill');render();
    action('choice:'+task.opts.all.findIndex(o=>!o.right));action('check');action('reveal');
    return [...document.querySelectorAll('.choice:is(.correct-choice,.wrong-choice)')].map(b=>b.querySelector('.radio-mark').textContent).sort();
  });
  ok('D9 Answer choices have both a correct tick and an incorrect cross',marks.join(',')==='✓,✕',JSON.stringify(marks));
});
fixes.set(225,async({p,open,ok})=>{
  await p.setViewportSize({width:402,height:760});await open();
  await p.evaluate(()=>{openLesson(S.SCAN,'drill');render();revealTask(currentTask());action('learn-next');scrollTo(0,0);action('check')});
  await p.evaluate(()=>new Promise(requestAnimationFrame));
  const result=await p.evaluate(()=>({y:scrollY,issue:!!document.querySelector('.q-fb .try')}));
  ok('D25 Checking an empty answer shows the instruction without scrolling',result.issue&&result.y===0,JSON.stringify(result));
});
fixes.set(102,async({p,open,ok})=>{
  await open();
  for(const [width,height] of [[402,760],[320,568]]){
    await p.setViewportSize({width,height});
    const result=await p.evaluate(()=>{
      action('play');action('play-pick:2');
      progress.play.n[2]=2;action('play-start');
      for(let i=0;i<18*4+3;i++)action('hint');
      // phones: the coach talks on its line above the board (HANDOFF 3.13 #1), so nothing covers the board: the
      // erasures are on screen and the line's Do it can be tapped
      const visible=game.marks.red.map(id=>{
        const cell=document.querySelector('#app .play-board [data-cell="'+id.split(':')[0]+'"]'),r=cell.getBoundingClientRect();
        return r.top>=0&&r.bottom<=innerHeight&&cell.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      });
      const button=document.querySelector('#app .pcl-go'),r=button.getBoundingClientRect();
      const doIt=r.bottom<=innerHeight&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&button.getAttribute('aria-label')==='Do it';
      return {step:game.data.log.length,red:game.marks.red,visible,doIt};
    });
    ok('B2 The Coach exposes both erasures on '+width+'×'+height+' while Show me is up (coach line), and Do it is in reach',result.step===18&&result.red?.length===2&&result.visible.every(Boolean)&&result.doIt,JSON.stringify(result));
  }
});
fixes.set(106,async({p,click,open,ok})=>{
  await open();
  await p.evaluate(()=>{action('play');action('play-start');for(let i=0;i<3;i++)action('hint')});
  const playHint=()=>p.evaluate(()=>({text:game.message,marks:game.marks,count:playHintCount(game),rung:game.hint}));
  const before=await playHint();await p.reload();await click('play-resume');
  const reading=await p.locator('[data-a="play-coach"]').count();
  const after=await playHint();
  ok('B6 Play reload restores Show me, its marks, and Read the hint without counting it again',reading===1&&before.text&&JSON.stringify(before)===JSON.stringify(after),JSON.stringify({reading,before,after}));
  await p.evaluate(()=>{openLesson(S.POINTING,'apply');render();for(let i=0;i<3;i++)action('solve-hint')});
  const useHint=()=>p.evaluate(()=>({message:solve.msg,move:solve.shown,count:solve.hints,rung:solve.hint}));
  const useBefore=await useHint();await p.reload();const useAfter=await useHint();
  ok('B6 Use it reload restores Show me, its marks, and the original count',useBefore.message&&JSON.stringify(useBefore)===JSON.stringify(useAfter),JSON.stringify({useBefore,useAfter}));
});
fixes.set(107,async({p,open,ok})=>{
  await open();
  await p.evaluate(()=>{openLesson(S.NOTES,'apply');render();action('hint');action('hint')});
  await p.reload();
  const before=await p.evaluate(()=>({rung:solve.multi.hint,count:solve.multi.hints,text:document.querySelector('.hint-note')?.textContent}));
  await p.evaluate(()=>action('hint'));
  const after=await p.evaluate(()=>solve.multi.hints);
  ok('B7 Full notes keeps Where? and counts the same ladder only once',before.rung===2&&before.count===1&&before.text?.includes('Hint 2 of 2')&&after===1,JSON.stringify({before,after}));
});
fixes.set(108,async({p,open,ok})=>{
  await p.clock.install();
  await open();
  await p.clock.runFor(100);
  await p.evaluate(()=>{action('play');action('play-start')});
  for(let i=0;i<6;i++){
    await p.clock.runFor(700);await p.evaluate(()=>action('play-pause'));
    await p.clock.runFor(300);await p.evaluate(()=>action('play-resume'));
  }
  await p.evaluate(()=>action('play-pause'));
  const elapsed=await p.evaluate(()=>game.elapsed);
  await p.evaluate(()=>{action('play-resume');action('play-sheet')});
  await p.clock.runFor(2000);
  await p.keyboard.press('Escape');
  await p.clock.runFor(700);
  const after=await p.evaluate(()=>{action('play-pause');return game.elapsed});
  ok('B8 Subsecond solving intervals count, while pauses and the New puzzle sheet do not',elapsed>=4100&&elapsed<=4450&&after-elapsed>=650&&after-elapsed<=850,JSON.stringify({elapsed,after}));
});
fixes.set(103,async({p,open,ok})=>{
  await open();
  await p.evaluate(()=>{openLesson(S.SCAN,'drill');action('warm-done');while(session.task){revealTask(session.task);action('next')}});
  await p.reload();
  const results=await p.locator('.summary-card').count();
  await p.evaluate(()=>{action('drill-view');action('drill-fwd')});
  await p.reload();
  const review=await p.evaluate(()=>session.view===1&&currentTask()===session.hist[1]);
  await p.evaluate(()=>{while(session.view!=null)action('drill-fwd');document.querySelector('.summary-actions button:last-child')?.click();
    if(session.task?.kind!=='explain'){
      session.task=buildDrillTask(S.SCAN,'explain','drill',0,'drill');render()
    }
    action('choice:'+currentTask().opts.all.findIndex(o=>!o.right));action('check')});
  const before=await p.evaluate(()=>({fb:currentTask().fb,choice:currentTask().choice,tries:currentTask().tries}));
  await p.reload();
  const after=await p.evaluate(()=>({fb:currentTask().fb,choice:currentTask().choice,tries:currentTask().tries}));
  ok('B3 Practice keeps results, review position, and an open question’s correction',results===1&&review&&before.fb&&JSON.stringify(before)===JSON.stringify(after),JSON.stringify({results,review,before,after}));
});
fixes.set(104,async({p,open,ok})=>{
  await open();
  const got=await p.evaluate(()=>{
    openLesson(S.SCAN,'drill');render();
    currentTask().x.move.key.forEach(clickCell);action('check');action('learn-next');
    const i=currentTask().x.move.key[0];clickCell(i);action('learn-back');
    const right=currentTask().state;action('learn-next');
    return {right,picked:currentTask().sel.has(i)};
  });
  ok('B4 Back keeps the checked warm-up answer and Next keeps later taps',got.right==='right'&&got.picked,JSON.stringify(got));
});
fixes.set(105,async({p,open,ok})=>{
  await open();
  for(const mixed of [false,true]){
    await p.evaluate(mixed=>{
      if(mixed){progress.lessons[S.POINTING].mastered=true;progress.lessons[S.XWING].mastered=true;action('keep')}
      else{openLesson(S.POINTING,'spot');render()}
      const t=currentTask(),i=cells.find(i=>boardView(t).clickable?.has(i)&&!t.x.move.key.includes(i));
      clickCell(i);action('check');
    },mixed);
    const read=()=>p.evaluate(()=>{const t=currentTask();return {sel:[...t.sel],fb:t.fb?.text,tries:t.tries,spent:spotOf(t.t).spent}});
    const before=await read();await p.reload();const after=await read();
    ok('B5 '+(mixed?'Keep sharp':'Spot practice')+' keeps open picks, correction, and attempt status',before.fb&&before.sel.length&&JSON.stringify(before)===JSON.stringify(after),JSON.stringify({before,after}));
  }
});
export async function checkRound2Fixes(browser,url,ok,only){
  for(const [id,test] of fixes){
    if(only&&only!==id)continue;
    const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
    try{
      const p=await ctx.newPage();p.setDefaultTimeout(4000);
      const click=async a=>{
        // vision 2: a skill opens from Learn, in its level (a card until it's opened) when it isn't on screen already
        const m=/^lesson:(\d+)$/.exec(a);
        if(m&&!await p.locator('[data-a="'+a+'"]:visible').count()){
          if(!await p.evaluate(()=>page==='learn'))await p.locator('[data-a="learn"]:visible').first().click();
          if(!await p.locator('[data-a="'+a+'"]:visible').count()){const g=await p.evaluate(t=>GROUPS.findIndex(x=>x[2].includes(t)),+m[1]);await p.locator('[data-a="level:'+g+'"]:visible').click()}
        }
        // vision 2 (Round 5): on phone lesson screens the top bar (Settings, Play...) steps aside for the lesson header,
        // and on short phones the stage pills step aside on question screens (3.10): run the action the button would
        if(!await p.locator('[data-a="'+a+'"]:visible').count()&&await p.evaluate(a=>/^stage:/.test(a)&&!!document.querySelector('#app .ls-pills')||getComputedStyle(document.querySelector('header.top')).display==='none'&&!!document.querySelector('header.top [data-a="'+a+'"]'),a)){await p.evaluate(a=>{action(a);render()},a);return}
        await p.locator('[data-a="'+a+'"]:visible').first().click()};
      const open=async()=>{await p.goto(url);await click('onboard-go');await click('welcome-skip')};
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
  // the board keeps 90% of the width (28px squares at 320), and the page scrolls a little rather than shrink it:
  // scrolled to the end, the board is clear of the pinned bar
  const initial=await p.evaluate(()=>{
    scrollTo(0,document.documentElement.scrollHeight);
    const board=document.querySelector('.board').getBoundingClientRect(),bar=document.querySelector('.qbar').getBoundingClientRect();
    const out={board:board.bottom,bar:bar.top,cell:document.querySelector('.board .cell').getBoundingClientRect().width};scrollTo(0,0);return out;
  });
  await p.addStyleTag({content:'.qbar {padding-bottom:46px !important}'});
  await p.locator('.board [data-cell="0"]').focus();
  for(let i=0;i<8;i++)await p.keyboard.press('ArrowDown');
  const cursor=await p.evaluate(()=>({cell:document.activeElement.dataset.cell,bottom:document.activeElement.getBoundingClientRect().bottom,bar:document.querySelector('.qbar').getBoundingClientRect().top}));
  ok('320px warm-up keeps 28px squares, ends clear of the pinned bar once scrolled, and keeps arrow focus above a safe-area bar',initial.board<=initial.bar+1&&initial.cell>=28&&cursor.cell==='72'&&cursor.bottom<=cursor.bar,JSON.stringify({initial,cursor}));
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
      await click('onboard-go');await click('welcome-skip');await click('lesson:1');await click('stage:apply');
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
      // vision 2 (Round 5): the stage pills step aside on short screens (3.10), so only the controls on show count
      const controls=[...document.querySelectorAll('.path-step,.qbar button')].filter(b=>b.getClientRects().length).map(b=>{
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
    first.join()==='Hint'&&look==='For the purple square, go through 1 to 9 and drop any digit already in its row, column or box.'&&second.join()==='Where?'&&where.i>=0&&where.outline&&/\(outlined\)\.$/.test(where.text)&&third.join()==='Answer'&&after.filled&&after.others&&after.next!==where.i&&after.hint===0&&after.hints===1&&after.bar.join()==='Hint'&&kept.hints===1&&kept.filled,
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
    // the board keeps 90% of the width; scrolled to the end it clears the bar; the "Builds on" line steps aside on
    // every phone question screen, whatever its height
    fit.push(await p.evaluate(([w,h])=>{const st=document.querySelector('#app .studio.q-screen'),cs=getComputedStyle(st),cw=st.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
      scrollTo(0,document.documentElement.scrollHeight);const board=document.querySelector('.board').getBoundingClientRect(),bar=document.querySelector('.qbar').getBoundingClientRect(),quiet=document.querySelector('.lesson-quiet');scrollTo(0,0);
      return {size:w+'x'+h,share:Math.round(board.width/cw*100),clear:board.bottom<=bar.top+1,builds:!!quiet&&getComputedStyle(quiet).display!=='none'}},[w,h]));
  }
  ok('One short-phone rule: no 700/760 breakpoints; at 390x740, 390x720, 375x667 and 320x568 the board keeps 90% of the width and clears the bar, with "Builds on" aside',
    !stray.length&&fit.every(f=>f.clear&&f.share>=90&&!f.builds),JSON.stringify({stray,fit}));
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
  // vision 2 Round 7: Welcome → Let’s go → I just want to play → Next is Play, and a reload stays in Play
  await p.goto(url);await click('onboard-go');await click('onboard-pick:play');await click('onboard-next');
  await p.reload();
  const play=await p.evaluate(()=>page);
  const ctx=await p.context().browser().newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
  let back;
  try{
    const q=await ctx.newPage();q.setDefaultTimeout(4000);
    await q.goto(url);
    for(const a of ['onboard-go','onboard-next','onboard-done'])await q.locator('[data-a="'+a+'"]:visible').first().click();
    await q.locator('[data-a="stage:drill"]:visible').first().click();
    await q.goBack();await q.goBack();
    back=await q.evaluate(()=>({page,welcome:!!document.querySelector('.wl-page')}));
  }finally{await ctx.close()}
  ok('Welcome stays behind you: Play from Welcome then reload opens Play, and Back past the first lesson shows Today, not Welcome',play==='play'&&back.page==='home'&&!back.welcome,JSON.stringify({play,back}));
});
fixes.set(26,async({p,url,ok})=>{
  // vision 2 Round 7: the Pick a start cards keep their whole words and are thumb-sized on short phones
  const bad=[];
  for(const [w,h] of [[414,700],[390,660],[320,568]]){
    await p.setViewportSize({width:w,height:h});await p.goto(url);await p.evaluate(()=>{localStorage.clear();action('onboard-go')});
    const r=await p.evaluate(()=>[...document.querySelectorAll('.wl-opts .wl-opt')].map(b=>{
      const box=b.getBoundingClientRect(),cut=[...b.querySelectorAll('b,small')].some(t=>t.scrollWidth>t.clientWidth+1);
      return {name:b.textContent,tap:box.height>=44,inside:box.left>=0&&box.right<=innerWidth,cut}}));
    if(r.length!==3)bad.push({size:w+'x'+h,cards:r.length});
    r.filter(c=>!(c.tap&&c.inside&&!c.cut)).forEach(c=>bad.push({size:w+'x'+h,...c}));
  }
  ok('Pick a start cards keep their whole words, sit inside the screen and are thumb-sized to tap',!bad.length,JSON.stringify(bad));
});
fixes.set(27,async({p,url,ok})=>{
  // vision 2 Round 7: on short phones Welcome still shows both buttons on the first screen, with Pip in view
  const out=[];
  for(const [w,h] of [[414,710],[390,700],[390,660],[375,667],[320,568]]){
    await p.setViewportSize({width:w,height:h});await p.goto(url);
    out.push(await p.evaluate(([w,h])=>{const a=document.querySelector('.wl-hi .wl-actions').getBoundingClientRect(),pip=document.querySelector('.wl-pip').getBoundingClientRect();
      return {size:w+'x'+h,buttons:Math.round(a.bottom),pip:Math.round(pip.height),ok:a.bottom<=innerHeight&&pip.top>=0&&pip.height>=60&&document.documentElement.scrollWidth<=innerWidth}},[w,h]));
  }
  ok('Welcome on short phones: both buttons on the first screen, Pip in view, no sideways scroll',out.every(o=>o.ok),JSON.stringify(out));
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
  // vision 2: the skill map is gone; Learn's level cards (path-v2: .lp-level, was .lp-level-card) keep the rule (one height, no descriptions) at 414 and 320
  const out=[];
  await open();await p.evaluate(()=>action('learn'));
  for(const [w,h] of [[414,710],[320,568]]){
    await p.setViewportSize({width:w,height:h});await p.evaluate(()=>render());
    out.push(await p.evaluate(w=>{const cards=[...document.querySelectorAll('#app .lp-level>.lp-fold')];const hs=new Set(cards.map(b=>Math.round(b.getBoundingClientRect().height)));
      return {w,n:cards.length,heights:[...hs],subs:document.querySelectorAll('#app .lp-level>.lp-fold small').length-cards.length}},w));
  }
  ok('Learn level cards: one line under the name, one height at 414 and 320',out.every(o=>o.n>0&&o.heights.length===1&&o.subs===0),JSON.stringify(out));
});
fixes.set(30,async({p,click,open,ok})=>{
  await p.setViewportSize({width:414,height:710});await open();await click('lesson:0');await click('stage:drill');
  const r=await p.evaluate(()=>{const n=document.querySelector('.qbar-main .button').getBoundingClientRect(),b=document.querySelector('.qbar-back').getBoundingClientRect();return {right:innerWidth-n.right,bottom:innerHeight-n.bottom,left:b.left}});
  ok('Phone question bar keeps its buttons clear of rounded screen corners (18px sides, 18px or more below)',r.right>=18&&r.bottom>=18&&r.left>=18,JSON.stringify(r));
});
// The answer panel and docked keys, swept: every lesson's question kinds at four phone heights (Safari and Chrome on
// a 402px iPhone, the SE, the smallest), light and dark. On the question, after a hint and after the answer is shown:
// the keys and the panel are whole on screen, the board and its key end above them (when they fit at all), nothing
// scrolls sideways, no button label is cut, and the end of the page can be scrolled clear of the dock.
fixes.set(31,async({p,open,ok})=>{
  const bad=[];let seen=0;
  await open();
  for(const [w,h] of [[402,760],[402,700],[375,667],[320,568]])for(const theme of ['light','dark']){
    await p.setViewportSize({width:w,height:h});
    const r=await p.evaluate(async([w,h,theme])=>{
      const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      action('set-theme:'+theme);
      const out=[];let n=0;
      const look=(name)=>{
        const bar=document.querySelector('.studio.q-screen>.qbar');if(!bar||getComputedStyle(bar).position!=='fixed')return;
        n++;const why=[];
        const fixedEls=[...document.querySelectorAll('.studio.q-screen :is(.q-keys,.q-fb)')].filter(e=>getComputedStyle(e).position==='fixed');
        for(const e of fixedEls){const x=e.getBoundingClientRect();if(x.top<-1||x.bottom>bar.getBoundingClientRect().top+1)why.push(e.className+' off screen');
          // everything in the tray or panel sits inside its edges, with room (no text against or past a side)
          if([...e.querySelectorAll('*')].some(c=>{const y=c.getBoundingClientRect();return y.width&&(y.left<x.left+8||y.right>x.right-8)}))why.push(e.className+' content at the edge');
          if([...e.querySelectorAll('span,strong,p,b')].some(c=>c.scrollWidth>c.clientWidth+1&&getComputedStyle(c).overflow!=='visible'))why.push(e.className+' text cut');
          // an outlined box holding text keeps space inside its outline (buttons have their own)
          if([...e.querySelectorAll('div,section,p')].some(c=>{const cs=getComputedStyle(c);return parseFloat(cs.borderLeftWidth)>0&&cs.borderLeftStyle!=='none'&&c.textContent.trim()&&(parseFloat(cs.paddingLeft)<6||parseFloat(cs.paddingRight)<6)}))why.push(e.className+' text against an outline')}
        const top=Math.min(bar.getBoundingClientRect().top,...fixedEls.map(e=>e.getBoundingClientRect().top));
        const lg=document.querySelector('.studio.q-screen .practice-board>.legend')??document.querySelector('.studio.q-screen .practice-board>.board-frame');
        const fr=document.querySelector('.studio.q-screen .practice-board>.board-frame').getBoundingClientRect();
        // the board never moves when a panel rises (FINAL-DESIGN M3): over 700px tall the panel fits under it; on
        // shorter phones (3.10) the panel may sit over the board's last rows, within its cap, and the board's top stays
        // shorter phones, or docked keys (3.10), leave less than 120px under the board: there the panel may sit over
        // the board's last rows, within its cap (never over the pattern's squares: v2-board.mjs; the page moves only
        // when the panel can't get short enough to clear them). A why question's choices (and an order question's list) are in the page,
        // under the board: the page scrolls to them.
        const fbDock=document.querySelector('.studio.q-screen .q-fb'),docked=fbDock&&getComputedStyle(fbDock).position==='fixed';
        const keysEl=document.querySelector('.studio.q-screen .q-keys'),keysH=keysEl&&getComputedStyle(keysEl).position==='fixed'?keysEl.offsetHeight:0;
        const room=bar.getBoundingClientRect().top-keysH-lg.getBoundingClientRect().bottom-8;
        if(!/ (open|square picked)$/.test(name)&&room>=120&&lg.getBoundingClientRect().bottom>top+1)why.push('board behind the dock');
        // (the room as it was before anything moved; settling back down, once docked keys leave, isn't a jump away)
        const room0=room+(window.__boardTop!=null?fr.top-window.__boardTop:0);
        if(docked&&room0>=120&&!/ (explain|order) /.test(name)&&window.__boardTop!=null&&fr.top<window.__boardTop-.6&&/ (hint|shown)$/.test(name))why.push('board moved '+Math.round(fr.top-window.__boardTop));
        // where the page may move (too little room), the next state is measured from where it moved to
        if(/ open$/.test(name)||room0<120)window.__boardTop=fr.top;
        // after a hint or the answer, the answer itself is on screen without a scroll (docked or in the page)
        const fbEl=document.querySelector('.studio.q-screen .q-fb')??[...document.querySelectorAll('.studio.q-screen .notice')].pop();
        if(/ (hint|shown)$/.test(name)&&fbEl){const x=fbEl.getBoundingClientRect(),docked=getComputedStyle(fbEl).position==='fixed';
          if(x.top<-1||(docked?x.bottom>bar.getBoundingClientRect().top+1:x.bottom>top+1))why.push('answer not on screen')}
        if(document.documentElement.scrollWidth>innerWidth+1)why.push('sideways');
        if([...document.querySelectorAll('.studio.q-screen :is(.qbar,.q-keys,.q-fb) .button')].some(b=>b.scrollWidth>b.clientWidth+1))why.push('label cut');
        const y=scrollY;scrollTo(0,document.documentElement.scrollHeight);
        const last=[...document.querySelectorAll('.studio.q-screen>*:not(.qbar)')].filter(e=>e.offsetHeight&&getComputedStyle(e).position!=='fixed').pop();
        if(last&&last.getBoundingClientRect().bottom>top+1)why.push('page end under the dock');
        scrollTo(0,y);
        if(why.length)out.push(name+': '+why.join(', '));
      };
      for(let t=0;t<T.length;t++)for(const kind of [...new Set([...lessonKinds(t),'explain'])]){
        let task;try{action('lesson:'+t);progress.lessons[t].warm=true;enterStage('drill');task=buildDrillTask(t,kind,'drill',0,'drill');task.qi=session.i;session.task=task;render()}catch{continue}
        const tag=T[t].name+' '+task.kind;
        scrollTo(0,0);look(tag+' open');
        if(task.kind==='place'&&task.x.move?.put){clickCell(task.x.move.put[0]);look(tag+' square picked')}
        if(task.kind==='cut'&&task.x.move?.cut?.length){clickCell(task.x.move.cut[0][0]);look(tag+' square picked')}
        action('hint');await tick();look(tag+' hint');
        action('reveal');await tick();look(tag+' shown');
      }
      return {n,out:out.map(s=>w+'x'+h+' '+theme+' '+s)};
    },[w,h,theme]);
    seen+=r.n;bad.push(...r.out);
  }
  ok('Answer panel and docked keys: whole on screen, board kept in view, nothing cut or sideways, on every question kind ('+seen+' screens)',seen>300&&!bad.length,bad.slice(0,12).join(' | ')+(bad.length>12?' …+'+(bad.length-12):''));
});
// The same, with animations on as on a phone (cards slide in, scrolls are smooth): after a hint and after the answer
// is shown, the answer is on screen and the board ends above it, at the iPhone 18 Pro size.
fixes.set(32,async({p,url,ok})=>{
  // on WebKit, the engine of every iPhone browser (Safari and Chrome alike), when it's installed
  const {webkit}=await import('playwright');
  const wk=await webkit.launch().then(widenText).catch(()=>null);
  const ctx=await (wk??p.context().browser()).newContext({viewport:{width:402,height:760},hasTouch:true,isMobile:true,reducedMotion:'no-preference'});
  const bad=[];let n=0;
  try{
    const q=await ctx.newPage();q.setDefaultTimeout(6000);
    await q.goto(url);await q.locator('[data-a="onboard-go"]:visible').click();await q.locator('[data-a="welcome-skip"]:visible').click();
    for(let t=0;t<22;t++)for(const kind of ['find','cut','place','notes','explain']){
      const made=await q.evaluate(([t,kind])=>{try{if(!lessonKinds(t).includes(kind)&&kind!=='explain')return false;action('lesson:'+t);progress.lessons[t].warm=true;enterStage('drill');const task=buildDrillTask(t,kind,'drill',0,'drill');task.qi=session.i;session.task=task;render();scrollTo(0,0);return true}catch{return false}},[t,kind]);
      if(!made)continue;
      for(const step of ['hint','reveal']){
        await q.evaluate(step=>action(step),step);await q.waitForTimeout(900);n++;
        const why=await q.evaluate(()=>{
          const bar=document.querySelector('.studio.q-screen>.qbar').getBoundingClientRect();
          const fixed=[...document.querySelectorAll('.studio.q-screen :is(.q-keys,.q-fb)')].filter(e=>getComputedStyle(e).position==='fixed');
          const top=Math.min(bar.top,...fixed.map(e=>e.getBoundingClientRect().top));
          const fb=document.querySelector('.studio.q-screen .q-fb')??[...document.querySelectorAll('.studio.q-screen .notice')].pop();
          const out=[];
          if(fb){const x=fb.getBoundingClientRect(),docked=getComputedStyle(fb).position==='fixed';if(x.top<-1||(docked?x.bottom>bar.top+1:x.bottom>top+1))out.push('answer not on screen')}
          const lg=(document.querySelector('.studio.q-screen .practice-board>.legend')??document.querySelector('.studio.q-screen .practice-board>.board-frame')).getBoundingClientRect(),fr=document.querySelector('.studio.q-screen .practice-board>.board-frame').getBoundingClientRect();
          const keys=document.querySelector('.studio.q-screen .q-keys'),kh=keys&&getComputedStyle(keys).position==='fixed'?keys.offsetHeight:0;
          if(bar.top-kh-lg.bottom-8>=120&&lg.bottom>top+1)out.push('board behind the dock');
          return out.join(', ')});
        if(why)bad.push(T_NAME(t)+' '+kind+' '+step+': '+why);
      }
    }
  }finally{await ctx.close();await wk?.close()}
  ok('With animations on (402x760'+(wk?', WebKit':'')+'): after a hint or the answer, the answer is on screen and the board above it ('+n+' screens)',n>60&&!bad.length,bad.slice(0,10).join(' | ')+(bad.length>10?' …+'+(bad.length-10):''));
});
const T_NAME=t=>'skill '+t;
// A mastered lesson opens on its Mastered screen: the lesson's color, its recap, Next skill and the ways back in, each
// going where it says; it stays after a reload; it fits every width; a lesson not yet mastered never opens on it.
fixes.set(33,async({p,open,ok})=>{
  await open();
  const r=await p.evaluate(()=>{
    const t=S.XWING,L=progress.lessons[t];L.learned=L.drilled=L.passed=true;pool(t,'apply').slice(0,applyNeed(t)).forEach(x=>markApplied(t,x));checkMastered(t);save();
    action('home');action('lesson:'+t);
    const c=document.querySelector('#app .mastered-card');
    const ways=[...document.querySelectorAll('#app .mastered-more [data-a]')].map(b=>b.dataset.a);
    const goes=ways.map(a=>{action(a);const st=progress.lessons[t].stage;action('lesson:'+t);return a.split(':')[1]===st});
    action('lesson:'+S.SWORDFISH);const notMastered=progress.lessons[S.SWORDFISH].stage!=='done'&&!document.querySelector('#app .mastered-card');
    action('lesson:'+t);
    return {card:!!c,stage:L.stage,next:c?.querySelector('.mastered-actions [data-a]')?.dataset.a,ways,goes,notMastered,focus:[...c.querySelectorAll('.mastered-board *')].some(e=>e.matches(':focus-visible'))};
  });
  await p.reload();
  const kept=await p.evaluate(()=>!!document.querySelector('#app .mastered-card')&&progress.lessons[S.XWING].stage==='done');
  const fit=[];
  for(const [w,h] of [[320,568],[402,760],[1280,900]]){await p.setViewportSize({width:w,height:h});await p.evaluate(()=>render());
    fit.push(await p.evaluate(w=>{const c=document.querySelector('#app .mastered-card').getBoundingClientRect();return {w,ok:document.documentElement.scrollWidth<=innerWidth&&c.width<=681&&[...document.querySelectorAll('#app .mastered-card .button')].every(b=>b.scrollWidth<=b.clientWidth+1&&b.getBoundingClientRect().height>=44)}},w))}
  ok('A mastered lesson opens on its Mastered screen; its buttons go where they say; it survives a reload and fits every width',
    r.card&&r.stage==='done'&&r.next==='lesson:'+await p.evaluate(()=>nextLesson(S.XWING))&&r.ways.length===4&&r.goes.every(Boolean)&&r.notMastered&&kept&&fit.every(f=>f.ok),JSON.stringify({r,kept,fit}));
});
fixes.set(34,async({p,click,open,ok})=>{
  await open();
  const view=()=>p.evaluate(()=>settingsUi.open?settingsUi.view:'closed');
  const seen=[];
  for(const id of ['about','backup']){
    await p.evaluate(()=>{action('settings');render()});await p.evaluate(id=>{action(id);render()},id);
    seen.push(await view());
    await p.goBack();seen.push(await view());
    await p.goForward();seen.push(await view());
    await p.goBack();await p.goBack();seen.push(await view());
  }
  await p.locator('#header [data-a="play"]').click();await click('play-pick:0');await click('play-start');
  await p.evaluate(()=>{for(let i=0;i<81;i++)if(!game.data.b[i]){clickCell(i);action('pad:'+game.solution[i])}render()});
  const card=[await p.evaluate(()=>playFinishOpen())];
  await p.goBack();card.push(await p.evaluate(()=>playFinishOpen()));
  await p.goForward();card.push(await p.evaluate(()=>playFinishOpen()));
  ok('Forward reopens the dialog Back closed: About, Back up, and the Play results card',
    seen.join()==='about,main,about,closed,backup,main,backup,closed'&&card.join()==='true,false,true',JSON.stringify({seen,card}));
});
