// End-to-end checks with Playwright, at desktop (1280px) and phone (390px) sizes.
//   node tests/e2e.mjs            (all checks)
//   node tests/e2e.mjs --quick    (desktop only)
//   node tests/e2e.mjs --desktop  (full suite at desktop size)
//   node tests/e2e.mjs --phone    (phone only)
//   node tests/e2e.mjs --round1-followup  (focused regression checks)
//   node tests/e2e.mjs --bughunt=N  (one live-site regression check)
// Covers: every lesson x stage opens cleanly (path strip, no sideways scroll); every walkthrough (sections,
// Tip step) and every warm-up step of every lesson; every drill type of every technique (right and wrong,
// with "similar question"); full Learn -> Practice -> Use it paths, mastery through a clean round; Keep sharp;
// Spot practice; Play (the setup view, settings, pad, hints, finish card, the puzzle library), the light
// default, and recovery from stale
// saved progress. Fails on any console error.
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import path from 'node:path';
import fs from 'node:fs';
import {checkAccessibility} from './accessibility.mjs';
import {checkRound2Fixes} from './round2-fixes.mjs';
import {root} from '../tools/engine.mjs';

const url='file://'+path.join(root,'index.html');
const shots=process.env.TEST_SCREENSHOT_DIR||path.join(root,'tests/screenshots');
fs.mkdirSync(shots,{recursive:true});
const quick=process.argv.includes('--quick');
const skipShared=process.argv.includes('--skip-shared'); // The parallel runner assigns shared checks to desktop.
const followupOnly=process.argv.includes('--round1-followup');
const bugHuntOnly=Number(process.argv.find(arg=>arg.startsWith('--bughunt='))?.split('=')[1])||0;
const reviewOnly=process.argv.find(arg=>arg.startsWith('--review='))?.split('=')[1];
const lastOnly=process.argv.find(arg=>arg.startsWith('--last-review='))?.split('=')[1];
const sizes=[['desktop',1280,900],['phone',390,844]];
if(quick||process.argv.includes('--desktop'))sizes.pop();
else if(process.argv.includes('--phone'))sizes.shift();
const results=[];let failed=0;
const ok=(name,cond,detail='')=>{if(!cond)console.log('  FAIL '+name+(detail?' — '+detail:''));results.push((cond?'  ok   ':'  FAIL ')+name+(cond||!detail?'':' — '+detail));if(!cond)failed++;return cond};

const browser=widenText(await chromium.launch());
const accessibilityOnly=process.argv.includes('--accessibility');
const round2Fix=Number(process.argv.find(arg=>arg.startsWith('--round2-fix='))?.split('=')[1])||0;
if(!skipShared&&!round2Fix&&(accessibilityOnly||!quick&&!followupOnly&&!bugHuntOnly&&!reviewOnly&&!lastOnly)){
  await checkAccessibility(browser,url,ok);
  await checkRound2Fixes(browser,url,ok);
}
if(round2Fix)await checkRound2Fixes(browser,url,ok,round2Fix);
for(const [tag,w,h] of accessibilityOnly||round2Fix?[]:sizes){
  console.log('\n== '+tag+' ('+w+'px)');
  const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:tag==='phone'});
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const fresh=async()=>{await page.goto(url);await page.evaluate(()=>{page='home';game=null;localStorage.clear()});await page.goto(url);await page.click('[data-a="onboard-go"]');await page.click('[data-a="welcome-skip"]')};
  const noErrors=(name)=>{ok(name+': no console errors',!errors.length,errors.join(' | '));errors.length=0};
  const q=(js,arg)=>page.evaluate(js,arg);
  const click=async sel=>{
    // vision 2: skills open from Learn (the path, or their level's card): get there when the tile isn't on screen
    const m=/#app \[data-a="lesson:(\d+)"\]/.exec(sel);
    if(m&&!await page.locator(sel).first().isVisible().catch(()=>false)){
      if(!await q(()=>page==='learn'))await page.locator('header [data-a="learn"], #app .ls-back[data-a="learn"]').filter({visible:true}).first().click();
      if(!await page.locator(sel).first().isVisible()){const g=await q(t=>GROUPS.findIndex(x=>x[2].includes(t)),+m[1]);await page.locator('#app [data-a="level:'+g+'"]').click()}
    }
    // vision 2 (Round 5): on phone lesson screens the app's top bar steps aside for the lesson header (back, name,
    // progress); a flow that reaches for a top-bar button there runs the same action the button would
    const hb=/^#?header \[data-a="([^"]+)"\]$/.exec(sel);
    if(hb&&await q(()=>getComputedStyle(document.querySelector('header.top')).display==='none')){await q(a=>{action(a);render()},hb[1]);return}
    // and on short phones the stage pills step aside on question screens (3.10): run the step the pill would open
    const sp=/^#app \.path-strip \[data-a="(stage:\w+)"\]$/.exec(sel);
    if(sp&&await q(()=>{const s=document.querySelector('#app .ls-pills');return !!s&&getComputedStyle(s).display==='none'})){await q(a=>{action(a);render()},sp[1]);return}
    // vision 2: on phones Today and Learn hide the brand (also data-a="home"), so take the first match that shows
    const el=page.locator(sel).filter({visible:true}).first();await el.scrollIntoViewIfNeeded();await el.click()};
  // Intentional rapid navigation uses Enter. The double-tap checks below use pointer input.
  const advance=async sel=>{const el=page.locator(sel).first();await el.scrollIntoViewIfNeeded();await el.press('Enter')};
  const cell=i=>click('#app .board [data-cell="'+i+'"]');
  const pad=n=>click('#app [data-a="pad:'+n+'"]');

  // Step through the hint ladder (Hint, Where?, Show me) until Answer is offered, then reveal.
  const revealAnswer=async()=>{for(let k=0;k<4&&!(await page.locator('#app [data-a="reveal"]').count());k++)await click('#app [data-a="hint"]');await click('#app [data-a="reveal"]')};
  // Reads what the correct answer to the current task is (the test knows the answer, the UI doesn't show it).
  const taskInfo=()=>q(()=>{
    const t=__sg.task();if(!t)return null;const x=t.x;
    const live=x.m?logicOrder.filter(k=>movesFor(x.b,x.m,k).length):[];
    return {kind:t.kind,t:x.t,mode:t.mode,state:t.state,id:x.id,none:x.kind==='none'||!x.move,key:x.move?.key??[],put:x.move?.put??null,cut:x.move?.cut??[],
      notes:x.notes??[],right:t.opts?t.opts.all.findIndex(o=>o.right):-1,cells:t.cells??[],cellNotes:(t.cells??[]).map(i=>values(candidates(x.b)[i])),
      live,fixedCell:t.cell,example:t.example};
  });
  async function answer(info,{wrong=false}={}){
    const {kind,t}=info;
    if(kind==='find'){
      if(wrong){const empty=await q(i=>{const x=__sg.task().x;return cells.find(c=>!x.b[c]&&!x.move.key.includes(c))});await cell(empty)}
      else for(const i of info.key)await cell(i);
    }
    if(kind==='spot'){
      if([1,4,12,13].includes(t)){const has=!info.none,say=wrong?!has:has;await click('#app [data-a="spot-'+(say?'yes':'no')+'"]')}
      else{
        // a Find question: tap its squares (a wrong answer: an empty square that isn't one of them)
        const target=info.put&&[0,2,3].includes(t)?[info.put[0]]:info.key;
        const tap=wrong?[await q(k=>{const x=__sg.task().x;return cells.find(c=>!x.b[c]&&!k.includes(c))},target)]:target;
        for(const i of tap)await cell(i);
        await click('#app [data-a="check"]');
      }
      return q(()=>__sg.task()?.state);
    }
    if(kind==='place'){
      const [i,n]=info.put;
      if(!(info.mode==='learn'&&t!==12&&t!==18))await cell(i);
      await pad(wrong?(await q(([i,n])=>{const x=__sg.task().x;return [1,2,3,4,5,6,7,8,9].find(d=>d!==n&&!x.b[i])},[i,n])):n);
    }
    if(kind==='notes'){
      const want=wrong?info.notes.slice(1):info.notes;
      for(const d of want)await pad(d);
    }
    if(kind==='notesMulti'){
      for(let k=0;k<info.cells.length;k++){await cell(info.cells[k]);for(const d of info.cellNotes[k])await pad(d)}
    }
    if(kind==='cut'){
      const list=wrong?info.cut.slice(0,Math.max(1,info.cut.length-1)):info.cut;
      if(wrong&&info.cut.length===1){
        // erase something that must stay: a note in a pattern square, or any other note
        const keep=await q(()=>{const x=__sg.task().x;const ids=x.move.cut.map(c=>c.join(':'));for(const i of cells)for(const d of values(x.m[i]||0))if(!x.b[i]&&!ids.includes(i+':'+d))return [i,d]});
        await cell(keep[0]);await pad(keep[1]);
      }else for(const [i,d] of list){await cell(i);await pad(d)}
    }
    if(kind==='explain'){
      const n=await q(()=>__sg.task().opts.all.length);
      await click('#app [data-a="choice:'+(wrong?(info.right+1)%n:info.right)+'"]');
    }
    if(kind==='order'){
      const pick=wrong?logicOrderFallback(info.live):info.live[0];
      await click('#app [data-a="pick:'+pick+'"]');
    }
    await click('#app [data-a="check"]');
    return q(()=>__sg.task()?.state??(__sg.solve?.multi?.state));
  }
  // a solved board reads clean: no selection, row/column/box, matching-digit or coach tints
  const tintsOn=sel=>q(sel=>[...document.querySelectorAll(sel+' .cell')].filter(c=>c.matches('.selected,.sel-ring,.peer,.match,.key,.answer,.bad,.miss')).length+document.querySelectorAll(sel+' .scan-overlay rect,'+sel+' .note-stale,'+sel+' .note-hit').length,sel);
  // Send feedback: a link to the Google Form in a new tab, pre-filled with where you are and nothing else
  // (no progress, scores, times, mistakes or backup codes)
  const FORM='https://docs.google.com/forms/d/e/1FAIpQLScVneF-C8BpZHcnEYGkV7kSb5VNGIO1JN8nLvPHqJM3uJ0p-g/viewform';
  const feedbackLink=async(name,sel,place)=>{
    const a=await q(sel=>{const a=document.querySelector(sel);return a&&{href:a.href,target:a.target,rel:a.rel,text:a.innerText.trim(),shown:a.checkVisibility()}},sel);
    if(!ok(name+': has a Send feedback link',!!a&&a.shown&&/^Send feedback/.test(a.text),JSON.stringify(a)))return;
    const u=new URL(a.href),keys=[...u.searchParams.keys()];
    ok(name+': the link opens the form in a new tab, pre-filled with '+place,u.origin+u.pathname===FORM&&a.target==='_blank'&&/noopener/.test(a.rel)&&u.searchParams.get('usp')==='pp_url'&&u.searchParams.get('entry.682176688')===place,a.href);
    const stored=await q(()=>localStorage.getItem('stillgrid-training')||'');
    ok(name+': the link carries only the place, no progress',keys.join()==='usp,entry.682176688'&&!u.hash&&!/\d/.test(place)&&!/GS[01]\./.test(a.href)&&!a.href.includes(stored.slice(0,20)),a.href);
  };
  const logicOrderFallback=live=>[2,3,7,8,5,6,9,14,15,21,16,10,11,20,17].find(k=>!live.includes(k));

  // Solves the open Apply puzzle through the app's own handlers (tap a square, tap a digit), erasing
  // out-of-date notes first, as a careful player would. In the page, so 50-square puzzles stay quick.
  const solveApply=()=>q(()=>{
    for(let g=0;g<3000;g++){
      const s=__sg.solve;if(!s||s.multi||s.empty)return false;if(s.done)return true;
      const stale=staleNotes();
      if(stale.length){action('solve-mode:erase');for(const id of stale){const [i,n]=id.split(':').map(Number);clickCell(i);action('pad:'+n)}continue}
      const mv=solveNextMove();if(!mv)return false;
      if(mv.put){if(s.t!==0)action('solve-mode:place');clickCell(mv.put[0]);action('pad:'+mv.put[1])}
      else{action('solve-mode:erase');for(const [i,n] of mv.cut){clickCell(i);action('pad:'+n)}}
    }
    return false;
  });
  // Solves the open Apply puzzle with nothing but the Hint button (Hint, Where?, Show the logic, Make the move).
  const hintSolve=()=>q(()=>{
    const said=[];
    for(let g=0;g<3000&&!__sg.solve.done;g++){document.querySelector('#app [data-a="solve-hint"]').click();const m=__sg.solve.msg?.text||'';if(!said.includes(m))said.push(m)}
    return {done:__sg.solve.done,said};
  });
  // Practice opens with the warm-up until it's done once; most checks want the round itself
  const skipWarm=l=>q(l=>{for(const k of l==null?T.map((_,k)=>k):[l])__sg.progress().lessons[k].warm=true;save()},l);
  const pathStep=st=>click('#app .path-strip [data-a="stage:'+st+'"]');
  // the walkthrough starts just after the lesson page draws
  const tutReady=l=>page.waitForFunction(l=>typeof tut!=='undefined'&&tut&&tut.t===l,l);
  async function runSession(name,count,opts={}){
    let right=0;
    for(let k=0;k<count;k++){
      const info=await taskInfo();
      if(!info){ok(name+' task '+(k+1)+' exists',false);return right}
      const state=await answer(info,opts);
      if(state==='right')right++;else ok(name+' '+info.kind+' #'+(k+1)+' accepted the right answer',false,'state='+state+' id='+info.id);
      await advance('#app [data-a="next"]');
    }
    return right;
  }

  // ---------- Second review follow-up (node tests/e2e.mjs --last-review=4) ----------
  const lastReview=async (id,run)=>{
    if(followupOnly||bugHuntOnly||reviewOnly||lastOnly&&lastOnly!==id)return;
    await fresh();await run();noErrors('second review '+id);
  };
  await lastReview('4',async()=>{
    await q(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});
      action('play');action('play-start');
      window.handoffWrites=[];
      const setItem=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        if(this===localStorage&&key===STORE)handoffWrites.push(JSON.parse(value).sessions[game.key]?.elapsed);
        return setItem.call(this,key,value);
      };
    });
    await page.waitForFunction(()=>game.elapsed>=900);
    const before=await q(()=>({live:game.elapsed,stored:JSON.parse(localStorage.getItem(STORE)).sessions[game.key].elapsed}));
    const other=await ctx.newPage();
    try{
      await other.goto(url);
      await other.waitForFunction(()=>!!game);
      const incoming=await other.evaluate(()=>({elapsed:game.elapsed,paused:game.paused}));
      await page.waitForFunction(()=>game.paused);
      const outgoing=await q(()=>({elapsed:game.elapsed,writes:handoffWrites}));
      ok('second review 4: a visible Play tab flushes its clock once before handing off',
        before.stored<before.live&&incoming.paused&&incoming.elapsed>=before.live&&incoming.elapsed===outgoing.elapsed&&
        outgoing.writes.length===1&&outgoing.writes[0]===incoming.elapsed,JSON.stringify({before,incoming,outgoing}));
    }finally{await other.close()}
  });
  await lastReview('5',async()=>{
    for(const kind of ['access denied','writes denied']){
      await fresh();
      await q(kind=>{
        const denied=()=>{throw new DOMException('Storage is unavailable','SecurityError')};
        if(kind==='access denied')Object.defineProperty(window,'localStorage',{configurable:true,get:denied});
        else Storage.prototype.setItem=denied;
      },kind);
      await click('#app [data-a="lesson:0"]');await tutReady(0);
      await click('#app [data-a="tut-step:1"]');
      await click('#header [data-a="settings"]');await click('#settings-layer [data-a="backup"]');
      await page.waitForFunction(()=>backup.code.startsWith('GS'));
      const backupFrame=await q(async ()=> (await readBackupCode(backup.code)).lessons[0].watchFrame);
      ok('second review 5: the backup includes unsaved Watch progress when '+kind,backupFrame===1,'frame='+backupFrame);
      const replacement=await q(()=> 'GS0.'+b64(new TextEncoder().encode(JSON.stringify({v:7,welcomed:true,theme:'dark',lessons:{scan:{mastered:true}}}))));
      await page.locator('#restore-input').fill(replacement);await click('#settings-layer [data-a="restore"]');
      await page.waitForFunction(()=>backup.pending||backup.msg);
      if(await page.locator('#settings-layer [data-a="restore-yes"]').isVisible())await click('#settings-layer [data-a="restore-yes"]');
      const result=await q(()=>({message:document.querySelector('.backup-msg.bad')?.textContent,
        page,frame:progress.lessons[0].watchFrame,theme:progress.theme,mastered:progress.lessons[0].mastered}));
      ok('second review 5: failed Restore preserves current progress when '+kind,
        result.message==='Couldn’t save on this device. Your progress wasn’t changed.'&&result.page==='lesson'&&
        result.frame===1&&result.theme==='auto'&&!result.mastered,JSON.stringify(result));
    }
  });
  await lastReview('6',async()=>{
    await page.setViewportSize({width:320,height:568});
    await page.emulateMedia({reducedMotion:'reduce'});
    try{
      await click('#header [data-a="play"]');await click('#app [data-a="play-start"]');
      await page.locator('#app .play-hint-tool').scrollIntoViewIfNeeded();
      // Dispatch at the actual hit point so both clicks and the deliberate dismissal (the sheet's ×)
      // happen in one browser task, within the guard window.
      const result=await q(()=>{
        const hint=document.querySelector('#app .play-hint-tool').getBoundingClientRect();
        const tap=(clientX,clientY)=>{
          const at=document.elementFromPoint(clientX,clientY);
          const hit=at?.closest('[data-a]')?.className;
          at?.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1,clientX,clientY}));
          return hit;
        };
        const x=hint.x+hint.width/2,y=hint.y+hint.height/2;
        tap(x,y);const repeat=tap(x,y);
        // phones: the coach talks on its line in the level row (HANDOFF 3.13 #1) and Hint stays put under the board
        const stayed=!!document.querySelector('#app .pcl-text')&&!playUi.sheet&&game.hint===1;
        const x2=document.querySelector('#app .pcl-x')?.getBoundingClientRect();
        const deliberate=x2&&tap(x2.x+x2.width/2,x2.y+x2.height/2);
        return {repeat,stayed,deliberate,closed:!document.querySelector('#app .pcl-text'),gotIt:!!document.querySelector('.play-coach-ok')};
      });
      ok('second review 6: a repeated Hint tap at 320 neither closes the Coach nor takes its next step',
        result.stayed,JSON.stringify(result));
      ok('second review 6: an immediate deliberate tap on the Coach’s × closes it',
        result.deliberate?.includes('pcl-x')&&result.closed,JSON.stringify(result));
    }finally{await page.emulateMedia({reducedMotion:null});await page.setViewportSize({width:w,height:h})}
  });
  if(lastOnly){await ctx.close();continue}

  // ---------- Review follow-up (node tests/e2e.mjs --review=A) ----------
  const review=async (id,run)=>{
    if(followupOnly||bugHuntOnly||reviewOnly&&reviewOnly!==id)return;
    await fresh();await run();noErrors('review '+id);
  };
  await review('A',async()=>{
    const cover=p=>p.locator('.tabcover-layer');
    const isCovered=p=>cover(p).waitFor({state:'visible',timeout:800}).then(()=>true,()=>false);
    const openPeer=async p=>{await p.goto(url);await p.waitForFunction(()=>!!progress&&tabActive())};
    const takeOver=async p=>{
      if(await isCovered(p))await p.getByRole('button',{name:'Use this tab',exact:true}).click();
      await p.waitForFunction(()=>tabActive());
    };
    const run=(p,code)=>p.evaluate(code=>action(code),code);
    const stored=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('stillgrid-training')));
    const startEasy=p=>p.evaluate(()=>{action('play');action('play-pick:0');action('play-start')});
    const playDigit=(p,slot)=>p.evaluate(slot=>{
      const i=cells.filter(i=>!game.given[i])[slot],n=game.solution[i];
      if(game.paused)action('play-resume');
      clickCell(i);action('pad:'+n);return [i,n];
    },slot);
    const withTwoTabs=async fn=>{
      const other=await ctx.newPage();other.on('pageerror',e=>errors.push(e.message));
      try{await fn(other)}finally{await other.close()}
    };
    const restore=async (p,code)=>{
      await run(p,'settings');await run(p,'backup');
      await p.locator('#restore-input').fill(code);await run(p,'restore');
      await p.waitForFunction(()=>backup.pending||backup.msg.startsWith('Restored'));
    };

    await startEasy(page);
    const first=await playDigit(page,0);
    await withTwoTabs(async other=>{
      await openPeer(other);
      const covered=await isCovered(page);
      ok('review A: the second tab covers the first with an inert header',covered&&await q(()=>
        document.querySelector('.tabcover-layer').textContent.trim()==='Gridschool is open in another tab.Use this tab'&&document.querySelector('header').inert));
      if(covered){await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab')}
      ok('review A: the cover receives and keeps keyboard focus',covered&&await q(()=>document.activeElement.textContent==='Use this tab'));
      await q(()=>{
        window.coverWrites=[];const setItem=Storage.prototype.setItem;
        Storage.prototype.setItem=function(key,value){if(this===localStorage)coverWrites.push(key);return setItem.call(this,key,value)};
        Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});
        playTicks=14;
      });
      const paused=await q(()=>game.paused);
      await page.waitForTimeout(1100);
      const writes=await q(()=>{save();window.dispatchEvent(new Event('pagehide'));return coverWrites});
      ok('review A: a covered Play tab stops the timer and makes zero storage writes',paused&&writes.length===0,JSON.stringify({paused,writes}));
      const second=await playDigit(other,1);
      await takeOver(page);
      const digits=await q(keys=>keys.map(([i])=>game.data.b[i]),[first,second]);
      ok('review A: Use this tab reloads both saved moves in the same puzzle',
        covered&&!(await cover(page).isVisible())&&await isCovered(other)&&digits[0]===first[1]&&digits[1]===second[1],JSON.stringify(digits));
    });

    await fresh();
    await withTwoTabs(async other=>{
      const code=await q(()=>makeBackupCode());
      await openPeer(other);await takeOver(page);
      await startEasy(page);await playDigit(page,0);
      await takeOver(other);await restore(other,code);
      const before=await stored(other),confirm=await other.locator('[data-a="restore-yes"]').isVisible();
      ok('review A: replacing another tab’s Play progress asks for confirmation',confirm&&before.play.n[0]===1&&!!before.sessions['play:0:0']);
      if(confirm)await run(other,'restore-yes');
      await playDigit(page,1);
      const restored=await stored(other);
      ok('review A: a covered tab cannot resurrect a restored-away Play game',
        Object.keys(restored.sessions).length===0&&restored.play.n[0]===0,JSON.stringify(Object.keys(restored.sessions)));
    });

    await fresh();
    await withTwoTabs(async other=>{
      await openPeer(other);await takeOver(page);await startEasy(page);
      await takeOver(other);
      await other.evaluate(()=>{action('play');if(game)action('play-sheet');action('play-pick:1');action('play-start')});
      const p=await stored(other);
      ok('review A: handoffs preserve puzzle starts and pointers for both difficulties',
        p.play.n[0]===1&&p.play.n[1]===1&&p.play.cur[0]===0&&p.play.cur[1]===0&&!!p.sessions['play:0:0']&&!!p.sessions['play:1:0'],JSON.stringify(p.play));
    });

    await fresh();
    await withTwoTabs(async other=>{
      await run(page,'lesson:0');await tutReady(0);
      const code=await q(()=>makeBackupCode());
      await run(page,'tut-play');
      await openPeer(other);
      const watchPaused=await isCovered(page)&&await q(()=>!tut.playing);
      await other.evaluate(()=>{progress.lessons[0].warm=true;action('stage:drill');const s=session;
        s.plan[0]=[0,'find'];s.plan[1]=[0,'find'];s.task=buildDrillTask(0,'find','drill',0,'drill');
        clickCell(s.task.x.move.key[0]);action('check');action('next')});
      await run(page,'tut-step:1');
      const p=await stored(other);
      ok('review A: a covered Watch tab cannot erase a checked Practice attempt',
        watchPaused&&p.lessons.scan.stage==='drill'&&p.lessons.scan.attempts.length===1,JSON.stringify({watchPaused,stage:p.lessons.scan.stage,attempts:p.lessons.scan.attempts.length}));
      await takeOver(page);await restore(page,code);
      if(await page.locator('[data-a="restore-yes"]').isVisible())await run(page,'restore-yes');
      await other.evaluate(()=>{const task=currentTask();if(task)clickCell(task.x.move.key[0])});
      const restored=await stored(page);
      ok('review A: Restore leaves no Practice session for the covered tab to bring back',!restored.sessions['drill:scan:drill']);
    });

    const fallback=await browser.newContext({viewport:{width:w,height:h}});
    try{
      await fallback.addInitScript(()=>Object.defineProperty(window,'BroadcastChannel',{value:undefined}));
      const first=await fallback.newPage(),second=await fallback.newPage();
      await openPeer(first);await openPeer(second);
      const wasCovered=await isCovered(first);
      await takeOver(first);
      ok('review A: storage events hand off ownership without BroadcastChannel',
        wasCovered&&!(await cover(first).isVisible())&&await isCovered(second));
    }finally{await fallback.close()}
  });
  await review('B',async()=>{
    await q(()=>{
      const latest=JSON.parse(localStorage.getItem(STORE));
      latest.lessons.scan.watchFrame=2;
      latest.prefs.timer=false;
      latest.theme='invalid';
      latest.sessions['drill:scan:drill']={marker:true};
      localStorage.setItem(STORE,JSON.stringify(latest));
    });
    await click('#header [data-a="settings"]');
    await click('#settings-layer [data-a="backup"]');
    await page.waitForFunction(()=>backup.code.startsWith('GS'));
    const result=await q(async ()=>{
      const p=await readBackupCode(backup.code);
      return {frame:p.lessons[0].watchFrame,timer:p.prefs.timer,theme:p.theme,sessions:Object.keys(p.sessions)};
    });
    ok('review B: backup sanitizes the latest stored progress and omits unfinished sessions',
      result.frame===2&&!result.timer&&result.theme==='light'&&!result.sessions.length,JSON.stringify(result));
  });
  await review('C',async()=>{
    const result=await q(()=>{
      const exercise=(id,where)=>{
        const button=()=>document.querySelector('#app [data-a="'+id+'"]');
        const r=button().getBoundingClientRect();
        const tap=()=>button().dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1,clientX:r.x+r.width/2,clientY:r.y+r.height/2}));
        tap();const single=where();
        tap();const double=where();
        button()?.click();return {single,double,keyboard:where()};
      };
      progress.lessons[0].warm=true;action('lesson:0');action('stage:drill');
      for(let k=0;k<3;k++){action('reveal');action('next')}
      action('drill-back');
      const history=exercise('drill-back',()=>session.view);
      action('lesson:5');action('stage:drill');action('learn-next');action('learn-next');
      const warm=exercise('learn-back',()=>progress.lessons[5].step);
      return {history,warm};
    });
    ok('review C: Practice Previous moves once and still accepts keyboard activation',
      result.history.single===1&&result.history.double===1&&result.history.keyboard===0,JSON.stringify(result.history));
    ok('review C: warm-up Back moves once and still accepts keyboard activation',
      result.warm.single===2&&result.warm.double===2&&result.warm.keyboard===1,JSON.stringify(result.warm));
  });
  await review('D',async()=>{
    const tapAt=(x,y)=>tag==='phone'?page.touchscreen.tap(x,y):page.mouse.click(x,y);
    const pair=async selector=>{
      const button=page.locator(selector);
      await button.scrollIntoViewIfNeeded();
      const r=await button.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
      await tapAt(x,y);
      const hit=await q(([x,y])=>document.elementFromPoint(x,y)?.closest('[data-a]')?.className,[x,y]);
      await tapAt(x,y);
      return {hit,sheet:await q(()=>playUi.sheet),hint:await q(()=>game?.hint)};
    };
    await page.emulateMedia({reducedMotion:'reduce'});
    try{
      await page.setViewportSize({width:390,height:844});
      await click('#header [data-a="play"]');await click('#app [data-a="play-start"]');
      // the coach line's × hides it; Read the hint brings it back, and a second tap there does no harm
      await q(()=>{action('hint');action('play-coach-hide')});
      const read=await pair('#app [data-a="play-coach"]');
      const lineUp=await q(()=>!!document.querySelector('#app .pcl-text'));
      ok('review D: double-tapping Read the hint leaves the coach line up',
        lineUp&&!read.sheet&&read.hint===1,JSON.stringify({...read,lineUp}));

      await page.setViewportSize({width:320,height:568});
      await q(()=>{if(playUi.sheet)action('play-close');action('play-new')});
      const hint=await pair('#app .play-hint-tool');
      const up=await q(()=>!!document.querySelector('#app .pcl-text'));
      await page.locator('#app .pcl-x').press('Enter');
      ok('review D: the narrow coach line stays up after repeated Hint, doesn’t take the next step, and its × accepts Enter',
        up&&!hint.sheet&&hint.hint===1&&await q(()=>!document.querySelector('#app .pcl-text')),JSON.stringify({...hint,up}));
    }finally{await page.emulateMedia({reducedMotion:null});await page.setViewportSize({width:w,height:h})}
  });
  await review('E',async()=>{
    await page.setViewportSize({width:390,height:844});
    try{
      await click('#header [data-a="play"]');await click('#app [data-a="play-start"]');
      const old=await q(()=>{for(const i of cells)if(!game.data.b[i]){clickCell(i);action('pad:'+game.solution[i])}return game.key});
      await page.locator('.play-finish [data-a="play-new"]').press('Enter');
      const next=await q(()=>({board:game.key,focused:document.activeElement.dataset.a}));
      ok('review E: New puzzle from mobile Results focuses the difficulty button',
        next.board!==old&&next.focused==='play-sheet',JSON.stringify(next));
    }finally{await page.setViewportSize({width:w,height:h})}
  });
  if(reviewOnly){await ctx.close();continue}

  // ---------- Live-site bug hunt ----------
  const bugHunt=async (id,run)=>{
    if(followupOnly||bugHuntOnly&&bugHuntOnly!==id)return;
    await fresh();
    await run();
    noErrors('live bug '+id);
  };
  await bugHunt(1,async()=>{
    await click('#header [data-a="play"]');
    await click('#app [data-a="play-start"]');
    const [i,d]=await q(()=>{const i=game.data.b.findIndex(d=>!d);return [i,game.solution[i]]});
    await cell(i);await pad(d);
    const saved=await q(i=>game.data.b[i],i);
    const other=await ctx.newPage();
    try{
      await other.goto(url);
      await other.locator('[data-a="settings"]').filter({visible:true}).first().click();
      await other.locator('#settings-layer [data-a="pref:timer"]').click();
      await other.locator('#settings-layer .settings-close').click();
      await other.reload();
      await other.locator('#app .play-paused button').click();
      const reloaded=await other.evaluate(i=>({digit:game.data.b[i],timer:progress.prefs.timer}),i);
      ok('live bug 1: Settings in a second tab preserves a saved Play move',
        saved===d&&reloaded.digit===d&&!reloaded.timer,JSON.stringify({saved,expected:d,...reloaded}));
    }finally{await other.close()}
  });
  await bugHunt(2,async()=>{
    await skipWarm(0);
    await click('#app [data-a="lesson:0"]');
    await pathStep('drill');
    for(const kind of ['find','explain']){
      const before=await q(kind=>{
        session.plan[0]=[0,kind];
        session.task=buildDrillTask(0,kind,'drill',0,'drill');
        session.task.qi=0;persistDrill();render();
        return {id:session.task.x.id,square:session.task.x.move.key[0]};
      },kind);
      if(kind==='find')await cell(before.square);
      else await click('#app [data-a="choice:1"]');
      await page.reload();
      const after=await q(({kind,square})=>({id:currentTask()?.x.id,state:currentTask()?.state,
        selected:kind==='find'?document.querySelector('#app .cell.picked')?.dataset.cell===String(square)
          :document.querySelector('#app [data-a="choice:1"]')?.getAttribute('aria-checked')==='true'}),{kind,square:before.square});
      ok('live bug 2: reload keeps an unchecked Practice '+(kind==='find'?'square':'choice'),
        after.id===before.id&&after.state==='open'&&after.selected,JSON.stringify({kind,...after}));
    }
  });
  await bugHunt(3,async()=>{
    const backup=await q(()=>makeBackupCode());
    await skipWarm(0);
    await click('#app [data-a="lesson:0"]');
    await pathStep('drill');
    await q(()=>action('reveal'));
    await advance('#app [data-a="next"]');
    await click('#header [data-a="settings"]');
    await click('#settings-layer [data-a="backup"]');
    await page.locator('#restore-input').fill(backup);
    await click('#settings-layer [data-a="restore"]');
    await click('#settings-layer [data-a="restore-yes"]');
    await click('#settings-layer .settings-close[data-a="settings-close"]');
    await skipWarm(0);
    await click('#app [data-a="lesson:0"]');
    await pathStep('drill');
    const round=await q(()=>({i:session.i,history:session.hist.length,stored:progress.sessions['drill:scan:drill']?.i}));
    ok('live bug 3: Restore replaces the previous Practice round',round.i===0&&round.history===0&&round.stored===0,JSON.stringify(round));
  });
  await bugHunt(5,async()=>{
    await click('#app [data-a="lesson:0"]');
    await tutReady(0);
    await click('#app [data-a="tut-step:1"]');
    const frame=()=>q(()=>({step:document.querySelector('#app .tut-step')?.textContent,
      caption:document.querySelector('#app .tut-text')?.textContent,playing:tut.playing}));
    const before=await frame();
    await page.reload();
    await tutReady(0);
    const after=await frame();
    ok('live bug 5: reload keeps the walkthrough on the displayed frame',
      before.step==='Step 2 of 9'&&after.step===before.step&&after.caption===before.caption&&!after.playing,JSON.stringify({before,after}));
  });
  await bugHunt(6,async()=>{
    await page.setViewportSize({width:390,height:844});
    try{
      await click('#header [data-a="play"]');
      await click('#app [data-a="play-start"]');
      await q(()=>{for(const i of cells)if(!game.data.b[i]){clickCell(i);action('pad:'+game.solution[i])}});
      const inResults=()=>q(()=>!!document.activeElement.closest('.play-finish'));
      ok('live bug 6: the Play results overlay receives focus when it opens',await inResults());
      await page.locator('.play-finish-x').focus();
      await page.keyboard.press('Shift+Tab');
      const wrappedBack=await inResults();
      await page.keyboard.press('Tab');
      ok('live bug 6: Tab and Shift+Tab wrap inside the Play results overlay',
        wrappedBack&&await q(()=>document.activeElement.matches('.play-finish-x')));
      await page.keyboard.press('Escape');
      const dismissed=await q(()=>({visible:document.querySelector('.play-finish')?.checkVisibility(),focused:document.activeElement.dataset.a}));
      ok('live bug 6: Escape dismisses results and focuses See results',!dismissed.visible&&dismissed.focused==='play-show-done',JSON.stringify(dismissed));
    }finally{await page.setViewportSize({width:w,height:h})}
  });
  await bugHunt(7,async()=>{
    await click('#header [data-a="settings"]');
    await click('#settings-layer [data-a="backup"]');
    const input=page.locator('#restore-input');
    await input.fill('invalid code');
    await click('#settings-layer [data-a="restore"]');
    await page.locator('#settings-layer .backup-msg.bad').waitFor();
    await input.press('Escape');
    ok('live bug 7: Escape dismisses Settings from the backup paste box',
      await q(()=>!settingsUi.open&&document.activeElement.matches('#header .settings-btn')));
  });
  await bugHunt(8,async()=>{
    // starts from Light (a new install is Auto, the last choice, now): one arrow right moves to Dark
    await q(()=>{progress.theme='light';save();render()});
    await click('#header [data-a="settings"]');
    const choice=()=>q(()=>{
      const at=document.activeElement,group=at.closest('[role="radiogroup"]');
      return {focused:at.dataset.a,checked:at.getAttribute('aria-checked'),
        tabStops:group?[...group.querySelectorAll('[role="radio"]')].filter(b=>b.tabIndex===0).length:0};
    });
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowRight');
    const dark=await choice();
    ok('live bug 8: Appearance arrows move focus and select Dark',
      dark.focused==='set-theme:dark'&&dark.checked==='true'&&dark.tabStops===1,JSON.stringify(dark));
    await page.locator('#settings-layer [data-a="set-marks:full"]').focus();
    await page.keyboard.press('ArrowUp');
    const marks=await choice();
    ok('live bug 8: Note style arrows wrap to Corner & center and select it',
      marks.focused==='set-marks:marks'&&marks.checked==='true'&&marks.tabStops===1,JSON.stringify(marks));
  });
  await bugHunt(9,async()=>{
    await page.setViewportSize({width:390,height:844});
    try{
      await click('#header [data-a="play"]');
      await click('#app [data-a="play-start"]');
      await page.locator('#app .play-hint-tool').scrollIntoViewIfNeeded();
      const result=await q(()=>{
        const box=document.querySelector('#app .play-hint-tool').getBoundingClientRect();
        const x=box.x+box.width/2,y=box.y+box.height/2;
        const tap=(clientX,clientY)=>{
          const target=document.elementFromPoint(clientX,clientY);
          const hit=target?.closest('[data-a]')?.dataset.a;
          target?.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1,clientX,clientY}));
          return hit;
        };
        // phones: the coach line comes up in the level row (no scrim); a second tap on Hint right away is ignored
        const first=tap(x,y),second=tap(x,y);
        const stayed=!!document.querySelector('#app .pcl-text')&&game.hint===1&&!document.querySelector('.play-coach-sheet');
        return {first,second,stayed};
      });
      ok('live bug 9: a second tap on Hint right after the coach line comes up does nothing more',
        result.first==='hint'&&result.stayed,JSON.stringify(result));
    }finally{await page.setViewportSize({width:w,height:h})}
  });
  await bugHunt(10,async()=>{
    await q(()=>{for(const t of [3,9])progress.lessons[t].mastered=true;
      Object.assign(progress.keep,{id:'hiddensingle',sn:0});save();render()});
    await click('#app [data-a="keep"]');
    await click('#app [data-a="hint"]');
    const hint=()=>q(()=>({id:currentTask().x.id,text:document.querySelector('#app .hint-note')?.textContent,
      button:document.querySelector('#app .qbar-hint')?.textContent}));
    const before=await hint();
    await page.reload();
    const after=await hint();
    const answered=await answer(await taskInfo());
    const streak=await q(()=>progress.keep.streak);
    ok('live bug 10: Keep sharp restores the hint and scores the board as hinted',
      !!before.text&&after.id===before.id&&after.text===before.text&&after.button===before.button&&/^(Where\?|Show me|Answer)$/.test(after.button)&&answered==='right'&&streak===0,
      JSON.stringify({before,after,answered,streak}));
  });
  if(bugHuntOnly){await ctx.close();continue}

  await fresh();
  // ---------- Round 1 follow-up ----------
  {
    // Send the delegated handler two pointer clicks at the same coordinates. Target the
    // second control explicitly so these checks don't depend on the layout after a swap.
    const pointerPair=steps=>q(steps=>{
      let point;
      for(const step of steps){
        if(!step.startsWith('#')){action(step);continue}
        const el=document.querySelector(step);
        if(!el)throw new Error('Missing pointer target: '+step);
        if(!point){const r=el.getBoundingClientRect();point={clientX:r.x+r.width/2,clientY:r.y+r.height/2}}
        el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1,...point}));
      }
    },steps);
    const appButton=a=>'#app [data-a="'+a+'"]';
    const next=appButton('next'),hint=appButton('hint')+','+appButton('reveal'),forward=appButton('drill-fwd');
    const hintWorked=()=>q(()=>__sg.task().hint===1||__sg.task().state==='shown');
    ok('tap guard: the app exposes no off-switch',await q(()=>!('tapGuard' in __sg)));
    const practice=l=>q(l=>{progress.lessons[l].warm=true;action('lesson:'+l);action('stage:drill')},l);

    await practice(9);
    await q(()=>{for(let k=0;k<2;k++){action('reveal');action('next')}action('drill-view')});
    await pointerPair([forward,forward]);
    const history=await q(()=>__sg.session.view);
    ok('tap guard: Practice history Next moves forward only once',history===1,'history index='+history);

    await q(()=>{action('home');action('lesson:0');progress.lessons[0].applyIdx=0;action('stage:apply')});
    const applyIdx=()=>q(()=>__sg.solve.idx);
    const puzzleCount=await q(()=>pool(0,'apply').length);
    const firstPuzzle=()=>q(()=>{action('home');progress.lessons[0].applyIdx=0;action('lesson:0')});
    for(const direction of [1,-1]){
      await firstPuzzle();
      const arrow=appButton('apply-go:'+direction);
      await pointerPair([arrow,arrow]);
      const idx=await applyIdx();
      const expected=(puzzleCount+direction)%puzzleCount;
      ok('tap guard: Use it '+(direction===1?'Next':'Previous')+' arrow changes puzzles only once',idx===expected,'expected index '+expected+', got '+idx);
    }
    await firstPuzzle();
    if(!await solveApply())throw new Error('Could not solve the first Scanning puzzle');
    await pointerPair([appButton('apply-next'),appButton('apply-go:1')]);
    const afterSolved=await applyIdx();
    ok('tap guard: Use it Next puzzle blocks a second tap on the new puzzle',afterSolved===1,'puzzle index='+afterSolved);

    const prepareNext=async ()=>{
      await q(()=>action('home'));
      await page.reload(); // A previous regression scenario may have left a tap pending.
      await practice(9);
      await q(()=>{startSession(9,'drill');action('reveal')});
    };
    await prepareNext();
    await pointerPair([next,'#header [data-a="settings"]']);
    ok('tap guard: tapping Settings near Next still opens it',await q(()=>settingsUi.open));
    await q(()=>{if(settingsUi.open)action('settings-close')});

    await prepareNext();
    await pointerPair([next,'settings','#settings-layer .settings-scrim']);
    ok('tap guard: a Settings scrim tap near Next still closes it',await q(()=>!settingsUi.open));
    await q(()=>{if(settingsUi.open)action('settings-close')});

    await prepareNext();
    await pointerPair([next,'settings','settings-close',hint]);
    ok('tap guard: opening Settings clears a pending tap',await hintWorked(),'the hint or answer stayed hidden');

    await prepareNext();
    await q(()=>{progress.lessons[7].warm=true});
    await pointerPair([next,'home','lesson:7','stage:drill',hint]);
    ok('tap guard: changing screens clears a pending tap',await hintWorked(),'the hint or answer stayed hidden');

    await prepareNext();
    await pointerPair([next,'play','play-start','play-sheet','#play-layer .play-sheet [data-a="play-mode:free"]']);
    ok('tap guard: a Play sheet control near Next still works',await q(()=>playUi.sheet==='level'&&playUi.mode==='free'));
    await prepareNext();
    await pointerPair([next,'play','play-sheet','#play-layer .play-scrim']);
    ok('tap guard: a Play scrim tap near Next still closes it',await q(()=>!playUi.sheet));

    for(const [l,name] of [[5,'naked'],[6,'hidden']]){
      await practice(l);
      const key=await q(l=>{
        const boards=pool(l,'drill');
        for(let k=0;k<boards.length;k++){
          const task=buildDrillTask(l,'find','drill',k,'drill');
          const idle=idleShapes(task.x).find(group=>group.some(i=>!task.x.move.key.includes(i)));
          if(idle){session.task=task;render();return idle}
        }
        return null;
      },l);
      if(!key)throw new Error('No idle '+name+' group found');
      for(const i of key)await cell(i);
      await click(appButton('check'));
      const feedback=await q(()=>({text:document.querySelector('#app .notice.try p')?.textContent,
        marked:document.querySelectorAll('#app .board .cell:is(.bad,.miss,.key,.answer)').length}));
      ok('idle '+name+' group: neutral feedback without square marks',
        feedback.text==='Those squares don’t rule out any notes. Look for a group that does.'&&feedback.marked===0,JSON.stringify(feedback));
    }
    noErrors('Round 1 follow-up');
  }
  if(followupOnly){await ctx.close();continue}

  await fresh();
  // ---------- Home (vision 2: Today and Learn; these replace the skill map checks) ----------
  ok('today: new player sees Up next Scanning with Start; no Keep sharp, no streak chip, no review yet',await q(()=>__sg.page==='home'&&document.querySelector('#app .today-hero-title')?.textContent==='Scanning'&&document.querySelector('#app .today-hero-go')?.innerText==='Start'&&!document.querySelector('#app .today-streak,#app [data-a="keep"],#app .blob,#app .dash-review')&&!/review|mastered|day streak/i.test(document.querySelector('#app').innerText)));
  await click('header [data-a="learn"]');
  ok('learn: Basics is the path; Intermediate, Advanced and Final step wait as cards',await q(()=>document.querySelector('#app .lp-current h2').textContent==='Basics'&&[...document.querySelectorAll('#app .lp-level strong')].map(e=>e.textContent).join()==='Intermediate,Advanced,Final step'));
  // 200% zoom on a phone (about 195px wide): Today's tab bar and gear fit with no sideways scroll; on a lesson the
  // header fits (the brand keeps its logo, the word is for screen readers only)
  if(tag==='phone'){
    await page.setViewportSize({width:195,height:422});await page.waitForTimeout(200);
    const t=await q(()=>{action('home');return {doc:document.documentElement.scrollWidth,gear:Math.round(document.querySelector('.top .settings-btn').getBoundingClientRect().right),bar:Math.round(document.querySelector('.gs-tabbar').getBoundingClientRect().right),left:Math.round(document.querySelector('.gs-tabbar').getBoundingClientRect().left)}});
    ok('today at 200% zoom (195px): the tab bar and gear fit, no sideways scroll',t.doc<=195&&t.gear<=195&&t.bar<=195&&t.left>=0,JSON.stringify(t));
    ok('learn at 200% zoom (195px): no sideways scroll',await q(()=>{action('learn');return document.documentElement.scrollWidth<=195}));
    // vision 2: the brand lives on lesson headers now (Today has none). The board under it is wider than 195px on
    // v2-build already (Round 2's board), so this checks the header itself, not the whole page
    const z=await q(()=>{action('lesson:0');const h=document.querySelector('header.top');return {doc:h.scrollWidth,gear:Math.round(document.querySelector('.top .settings-btn').getBoundingClientRect().right),
      word:document.querySelector('.brand .brand-word').getBoundingClientRect().width,name:document.querySelector('.brand').innerText.trim()||document.querySelector('.brand .brand-word').textContent}});
    ok('lesson at 200% zoom (195px): the header fits, no sideways scroll in it; the brand word is still there for screen readers',z.doc<=195&&z.gear<=195&&z.word<=1&&z.name==='Gridschool',JSON.stringify(z));
    await page.setViewportSize({width:w,height:h});await page.waitForTimeout(200);
    // vision 2 (Round 5): on phone lesson screens the top bar (and its brand) steps aside for the lesson header
    ok('lesson at 390: the top bar steps aside for the lesson header (back, name)',await q(()=>getComputedStyle(document.querySelector('header.top')).display==='none'&&document.querySelector('#app .ls-head .ls-back').getBoundingClientRect().width>=44));
    await q(()=>{action('learn')});
  }
  ok('nav on Learn: Today, Learn and Play',await q(()=>[...document.querySelectorAll('header .nav button')].map(b=>b.textContent).join(',')==='Today,Learn,Play'));
  ok('home: no marketing hero',await q(()=>!/Think in grids/.test(document.body.innerText)));
  for(const g of [1,2,3])await click('#app [data-a="level:'+g+'"]');
  ok('learn: every level open, 22 skills, none started (pale tiles, Scanning ringed as the first), nothing locked',await q(()=>{const sk=[...document.querySelectorAll('#app [data-a^="lesson:"]:not(.lp-next-go)')];return sk.length===22&&new Set(sk.map(b=>b.dataset.a)).size===22&&sk.every(b=>b.querySelector('.lp-tile-new,.lp-tile-now'))&&!document.querySelector('#app .lp-tick')}));
  ok('learn: Advanced is Strong links, X-Wing, Skyscraper, Kite, Empty Rectangle, Coloring, Swordfish, XY-Wing, XYZ-Wing, W-Wing',await q(()=>[...document.querySelectorAll('#lp-open-2 [data-a]')].map(b=>b.dataset.a).join()==='lesson:13,lesson:9,lesson:14,lesson:15,lesson:21,lesson:16,lesson:10,lesson:11,lesson:17,lesson:20'));
  ok('learn: Basics is Scanning, Corner marks, Center marks, Full notes, Elimination, Naked singles, Hidden singles',await q(()=>[...document.querySelectorAll('#app .lp-node-btn')].map(b=>b.dataset.a).join()==='lesson:0,lesson:18,lesson:19,lesson:1,lesson:4,lesson:2,lesson:3'));
  await click('#app [data-a="level:1"]');
  ok('learn: tapping an open level folds it',await q(()=>!document.querySelector('#lp-open-1')&&document.querySelector('#app [data-a="level:1"]').getAttribute('aria-expanded')==='false'));
  await click('#app [data-a="level:1"]');
  ok('learn: tapping again opens it',await q(()=>!!document.querySelector('#lp-open-1')&&document.querySelector('#app [data-a="level:1"]').getAttribute('aria-expanded')==='true'));
  ok('home: nothing locked',await q(()=>!document.querySelector('#app button:disabled')&&!/lock/i.test(document.body.innerText)));
  await click('header [data-a="home"]');
  await page.screenshot({path:`${shots}/${tag}-home.png`,fullPage:true});
  noErrors('home');

  // ---------- "Explain it" options for every board ----------
  const exIssues=await q(()=>{
    const out=[];
    for(let t=0;t<T.length;t++)for(const kind of ['drill','ex'])pool(t,kind).forEach((p,k)=>{
      const x=position(t,p,kind);if(!x.move||t===1&&!x.missing.length||!drillPlanBase(t).includes('explain'))return;
      const o=explainSet(x);const right=o.all.find(a=>a.right),wrong=o.all.filter(a=>!a.right);
      const where=t+'/'+kind+'#'+k;
      // three when there aren't three good wrong ones (round 3)
      if(o.all.length<3||o.all.length>4)out.push(where+': '+o.all.length+' options');
      if(o.all.some(a=>/\bR\d+C\d+\b/.test(a.text))||/\bR\d+C\d+\b/.test(o.q))out.push(where+': coordinates in text');
      const avg=wrong.reduce((a,w)=>a+w.text.length,0)/wrong.length;
      if(right.text.length>avg*1.7||right.text.length<avg*0.55)out.push(where+': right answer length stands out ('+right.text.length+' vs '+Math.round(avg)+')');
      if(wrong.some(w=>!w.why))out.push(where+': a wrong option has no correction');
    });
    return out;
  });
  ok('explain options: 3 or 4 believable options with corrections on every board',!exIssues.length,exIssues.slice(0,8).join('; '));

  // ---------- Every lesson x stage opens ----------
  for(let l=0;l<22;l++)for(const st of ['learn','drill','apply','spot']){
    // Spot practice: naked and hidden singles and the pattern skills only
    if(st==='spot'&&[0,1,4,12,13,18,19].includes(l)){ok(`lesson ${l}: no Spot practice`,await q(l=>!hasSpot(l),l));continue}
    await click('header [data-a="home"]');
    await click('#app [data-a="lesson:'+l+'"]');
    if([13,18,19].includes(l)&&st==='apply'){ok(`lesson ${l}: no Use it step (concept lesson)`,await q(()=>!document.querySelector('#app .path-strip [data-a="stage:apply"]')));continue}
    if(st==='spot')await q(()=>action('stage:spot'));else await pathStep(st);
    // vision 2 (Round 5): stage pills Watch / Practice / Spot / Use it (Spot where the skill has Spot practice), no numbers
    if(st==='learn')ok(`lesson ${l}: stage pills (Watch, Practice${''}, Spot where there is one, Use it where there is one), no stage tabs, no To master chips, no Best level badge`,await q(l=>{const b=[...document.querySelectorAll('#app .path-strip .path-step')];const want=['Watch','Practice',...(hasSpot(l)&&!spotDone(l)?['Spot']:[]),...(hasApply(l)?['Use it']:[])].join(',');return b.map(x=>x.querySelector('.path-step-label').innerText.replace(/\s+/g,' ').trim()).join(',')===want&&b[0].classList.contains('path-on')&&!document.querySelector('#app .trail,#app .stage-tabs,#app .to-master,#app .spot-best')},l));
    const r=await q(()=>({cells:document.querySelectorAll('#app .board .cell').length,coords:/\bR\d+C\d+\b/.test(document.body.innerText),raw:/has only one available position|parallel lines must each place/.test(document.body.innerText),docW:document.documentElement.scrollWidth,W:innerWidth}));
    ok(`lesson ${l} ${st}: board shown`,r.cells===81,'cells='+r.cells);
    ok(`lesson ${l} ${st}: no coordinates or engine text`,!r.coords&&!r.raw);
    ok(`lesson ${l} ${st}: no sideways scroll`,r.docW<=r.W,JSON.stringify(r));
    if(st==='drill')ok(`lesson ${l}: Practice opens with the warm-up, Practice filled on the path`,await q(()=>/^Warm-up · 1 of \d$/i.test(document.querySelector('#app .practice-brief .eyebrow')?.innerText||'')&&document.querySelector('#app .path-strip .path-on')?.dataset.a==='stage:drill'));
  }
  noErrors('all lessons and stages');

  // ---------- Every Learn step of every lesson ----------
  for(let l=0;l<22;l++){
    await click('header [data-a="home"]');await click('#app [data-a="lesson:'+l+'"]');await pathStep('learn');await tutReady(l);
    ok(`learn ${l}: the walkthrough, with no How it works card`,await q(()=>!/How it works|Read more|Try it yourself/i.test(document.body.innerText)&&!!document.querySelector('#app .tut-player .board')&&!document.querySelector('#app .intro-card')));
    ok(`learn ${l}: walkthrough starts paused on step 1 with a Next button`,await q(()=>!!tut&&tut.k===0&&!tut.playing&&!!document.querySelector('#app .tut-controls .tut-next[data-a="tut-step:1"]')&&document.querySelector('#app .tut-controls .tut-back')?.disabled&&!!document.querySelector('#app .tut-controls .tut-play')));
    // single-digit patterns open on a board showing only that digit's notes
    if([7,8,9,10,13,14,15,16,21].includes(l))ok(`learn ${l}: first step shows only the chosen digit's notes`,await q(()=>{const n=String(tut.x.facts?.digit||tut.x.digit);const ns=[...document.querySelectorAll('#app .tut-player .notes span')].map(s=>s.textContent).filter(Boolean);return ns.length>0&&ns.every(d=>d===n)&&tut.frames.some((f,k)=>k>0&&/notes are back/.test(f.cap))}));
    // steps fade the squares outside their focus; the focus squares stay bright
    ok(`learn ${l}: walkthrough steps dim the board outside the focus`,await q(()=>{let seen=0;for(let k=0;k<tut.frames.length;k++){tut.k=k;render();const d=document.querySelectorAll('#app .tut-player .board.dim .cell.dimmed').length;if(!d)continue;if(d>=81||document.querySelector('#app .tut-player .cell.dimmed:is(.key,.answer,.ghost-cell,[class*="role-"])'))return false;seen++}tut.k=0;render();return seen>0}));
    if([5,6,7,8,9,10,11,13,14,15,16,17,20,21].includes(l))ok(`learn ${l}: an "In short" step with color chips is the last step`,await q(()=>{const k=tut.frames.findIndex(f=>f.short);if(k<0||k!==tut.frames.length-1||!/^In short: /.test(tut.frames[k].cap))return false;tut.k=k;render();const chips=document.querySelectorAll('#app .tut-caption .tut-chip').length;const txt=document.querySelector('#app .tut-caption').innerText;tut.k=0;render();return chips>0&&!/[{}]/.test(txt)}));
    ok(`learn ${l}: walkthrough reaches the move`,await q(()=>{clearTimeout(tutTimer);tut.k=tut.frames.length-1;tut.playing=false;render();return !!document.querySelector('#app .tut-player .key,#app .tut-player .ghost-cell,#app .tut-player .note-gone,#app .tut-player .placed,#app .tut-player .note-hit,#app .tut-player [class*="role-"]')}));
    // pattern lessons show the same pattern, board turned 90°, among their extra examples before the Tip: the
    // pattern squares move with it (Strong links shows a box link there instead)
    if([5,6,7,8,9,10,11,14,15,16,17,20,21].includes(l))ok(`learn ${l}: an extra example turns the board and keeps the pattern`,await q(()=>{
      const f=tut.frames.findIndex(x=>x.rot);if(f<0||f>tut.frames.findIndex(x=>x.tip))return false;
      const base=tut.frames.findLastIndex((x,k)=>k<f&&!x.aside&&!x.conn);
      const before=(tut.k=base,render(),[...document.querySelectorAll('#app .tut-player .cell.key,#app .tut-player .cell[class*="role-"]')].map(c=>+c.dataset.cell));
      tut.k=f;render();
      const after=[...document.querySelectorAll('#app .tut-player .cell.key,#app .tut-player .cell[class*="role-"]')].map(c=>+c.dataset.cell);
      const turned=before.map(i=>(i%9)*9+(8-Math.floor(i/9))).sort((a,b)=>a-b);
      return before.length>0&&JSON.stringify(turned)===JSON.stringify(after.sort((a,b)=>a-b))&&/turned on its side/.test(document.querySelector('#app .tut-caption').innerText);
    }));
    ok(`learn ${l}: every walkthrough step has a caption`,await q(()=>tut.frames.every(f=>f.cap&&f.cap.length>10)));
    if([5,6,7,8,9,10,11,13,14,15,16,17,20,21].includes(l))ok(`learn ${l}: a "why" step pencils in digits and an "If … were" step shows what breaks`,await q(()=>{let g=false,w=false;for(let k=0;k<tut.frames.length;k++){const f=tut.frames[k];if(!f.why)continue;tut.k=k;render();const n=document.querySelectorAll('#app .tut-player .ghost-digit').length;if(n&&!/\bwere\b/.test(f.cap))g=true;if(f.breaks&&/^If\b[^.]*\bwere\b/.test(f.cap)&&document.querySelector('#app .tut-player :is(.note-hit,.ghost-whatif)'))w=true}tut.k=0;render();return g&&w}));
    if([5,6,7,8,9,10,11,14,15,16,17,20,21].includes(l))ok(`learn ${l}: a look-alike that erases nothing comes after the erase, shares no square with the pattern, shows its area and circles its digits, and the next step puts the pattern back`,await q(()=>{const k=tut.frames.findIndex(f=>f.alike);if(!alikeShape(tut.x))return k<0;if(k<0)return false;const cap=tut.frames[k].cap,poof=tut.frames.slice(0,k).findLastIndex(f=>/^Poof!/.test(f.cap)),order=poof>=0&&tut.frames.slice(poof+1,k).every(f=>f.other||!f.aside&&k-poof<=2||/^Same with/.test(f.cap))&&tut.frames.slice(k+1).every(f=>f.conn||f.rot||f.tip||f.short)&&tut.frames.at(-1).short;tut.k=k;render();const P=document.querySelector('#app .tut-player'),mv=tut.x.move;const near=P.querySelectorAll('.cell.near-miss').length,dim=P.querySelectorAll('.cell.near-miss.dimmed').length,circled=P.querySelectorAll('.cell.near-miss .note-focus').length,area=P.querySelectorAll('.scan-overlay rect,.cell.shade').length,shared=[...mv.key,...mv.cut.map(c=>c[0])].some(i=>P.querySelector('[data-cell="'+i+'"]').classList.contains('near-miss'));tut.k=k+1;render();const back=!document.querySelector('#app .tut-player .near-miss,#app .tut-player .ghost-digit');tut.k=0;render();return near>0&&!dim&&circled>0&&(area>0||/no empty square sees/.test(cap))&&!shared&&order&&back&&/^Careful: these squares make .+ too\b/.test(cap)||JSON.stringify({k,cap,order,near,dim,circled,area,shared,back})}).then(r=>r===true||(console.log('    '+r),false)));
    if(l===17)ok('learn 17: walkthrough tries the pivot as x, y and z, each ending in z',await q(()=>{const [px,py,z]=tut.x.facts.xyz;const c=tut.frames.map(f=>f.cap);return c.some(t=>t.startsWith('If the pivot is '+px)&&t.endsWith(z+'.'))&&c.some(t=>t.startsWith('If the pivot is '+py)&&t.endsWith(z+'.'))&&c.some(t=>t.includes('if the pivot is '+z))}));
    if(l===20)ok('learn 20: the wings are blue, then the strong link joining them is gold',await q(()=>{tut.k=0;render();const w=document.querySelectorAll('#app .tut-player .cell.role-bwing').length;tut.k=2;render();const r=w===2&&document.querySelectorAll('#app .tut-player .cell.role-link').length===2&&!!document.querySelector('#app .tut-player .link-line.link-chain');tut.k=0;render();return r}));
    if(l===21)ok('learn 21: the box shape comes first (box squares blue, the empty rectangle shaded), then the strong link (purple), then the erase',await q(()=>{const F=tut.frames,at=re=>F.findIndex(f=>re.test(f.cap));const shape=at(/empty rectangle \(shaded\)/),either=at(/^The box needs/),link=at(/strong link \(purple\)/),wh=F.findIndex(f=>f.breaks),er=at(/erase zone/);tut.k=shape;render();const ok1=document.querySelectorAll('#app .tut-player .cell.role-boxn').length>=2&&document.querySelectorAll('#app .tut-player .cell.shade').length>=1;tut.k=link;render();const ok2=document.querySelectorAll('#app .tut-player .cell.role-link').length===2;tut.k=0;render();return ok1&&ok2&&0<shape&&shape<either&&either<link&&link<wh&&wh<er&&F.some(f=>f.alike&&/^Careful:/.test(f.cap))}));
    if(l===11||l===17)ok(`learn ${l}: pivot is gold and the wings are blue`,await q(()=>{tut.k=1;render();return document.querySelectorAll('#app .tut-player .cell.role-pivot').length===1&&document.querySelectorAll('#app .tut-player .cell.role-bwing').length===2}));
    // every step: no box tint or row/column highlight on the dimmed board, chips glued to their word,
    // captions at most four lines, singular wording when one square loses a note, play button label matches its tooltip
    ok(`learn ${l}: walkthrough steps read cleanly`,await q(()=>{const bad=[];
      for(let k=0;k<tut.frames.length;k++){tut.k=k;render();const P=document.querySelector('#app .tut-player'),txt=P.querySelector('.tut-text');
        if(P.querySelector('.cell.bx,.cell.peer,.cell.match'))bad.push(k+': tint');
        if([...txt.querySelectorAll('.tut-chip')].some(c=>!c.parentElement.matches('.tut-nw')||!c.nextSibling))bad.push(k+': loose chip');
        if(Math.round(txt.getBoundingClientRect().height/parseFloat(getComputedStyle(txt).lineHeight))>4)bad.push(k+': long');
        if(/\bcentre\b/i.test(txt.innerText))bad.push(k+': centre');
        const hit=new Set([...P.querySelectorAll('.note-hit')].map(n=>n.closest('.cell').dataset.cell));
        if(hit.size===1&&/\b(These squares|these \d notes|Its other notes)\b/.test(txt.innerText))bad.push(k+': plural for one');
        const b=P.querySelector('.tut-play');if(b.title!==b.getAttribute('aria-label'))bad.push(k+': play label');
        if(k===tut.frames.length-1&&!b.querySelector('.tut-replay-icon'))bad.push(k+': replay icon');}
      tut.k=0;render();return bad.length?bad.join(', '):true}).then(r=>r===true||(console.log('    '+r),false)));
    // captions keep room for the longest one, so Back/Next stay put on every step
    ok(`learn ${l}: walkthrough controls don't move between steps`,await q(()=>{const still=document.head.appendChild(Object.assign(document.createElement('style'),{textContent:'*{animation:none!important;transition:none!important}'}));const tops=new Set();for(let k=0;k<tut.frames.length;k++){tut.k=k;render();tops.add(Math.round(document.querySelector('#app .tut-controls').getBoundingClientRect().top-document.querySelector('#app .tut-caption').getBoundingClientRect().top))}tut.k=0;render();still.remove();return tops.size===1}));
    if(l===2)ok('learn 2: points at the one note, says “With only one note left, N is the only thing that fits.”, places it, then Careful (two notes) and In short',await q(()=>{const F=tut.frames,n=tut.x.move.put[1],at=re=>F.findIndex(f=>re.test(f.cap));
      const one=at(/just one note left/),fits=at(new RegExp('^With only one note left, '+n+' is the only thing that fits\\.$')),put=at(/goes here!$/),care=F.findIndex(f=>f.alike&&/^Careful: this square has two notes/.test(f.cap)),sh=F.findIndex(f=>f.short);
      return 0<one&&one<fits&&fits<put&&put<care&&care<sh&&F.slice(0,sh).filter(f=>f.sec==='careful').length===1&&/^In short: /.test(F[sh].cap)}));
    if(l===2)ok('learn 2: the row, column and box step keeps all three in focus',await q(()=>{const k=tut.frames.findIndex(f=>/row, column and box/.test(f.cap));tut.k=k;render();const i=tut.x.move.put[0];const dimmed=unitsOfCell(i).flatMap(u=>units[u]).filter(j=>document.querySelector('#app .tut-player [data-cell="'+j+'"]').classList.contains('dimmed'));tut.k=0;render();return k>0&&!dimmed.length}));
    if(l===12)ok('learn 12: the pivot and wings named in a step are marked gold and blue',await q(()=>{let seen=0;for(let k=0;k<tut.frames.length;k++){tut.k=k;render();const c=tut.frames[k].cap;if(/pivot/.test(c)){seen++;if(document.querySelectorAll('#app .tut-player .cell.role-pivot').length!==1)return false}if(/wing/.test(c)&&document.querySelectorAll('#app .tut-player .cell.role-bwing').length!==2)return false}tut.k=0;render();return seen>0}));
    // sections: labeled buttons (no step dots), by one rule; tapping one goes to its first step
    const sec=await q(l=>{
      const F=tut.frames,groups=tutSections(F),want=['what','why','careful','more','tip','short'];
      const order=groups.map(g=>g.sec).every((s,k,a)=>!k||want.indexOf(s)>want.indexOf(a[k-1]));
      const bar=[...document.querySelectorAll('#app .tsec')];
      const labels=bar.map(b=>getComputedStyle(b.querySelector('.tsec-label-long')).display!=='none'?b.querySelector('.tsec-label-long').textContent:b.querySelector('.tsec-label-short').textContent);
      const dots=bar.reduce((a,b)=>a+b.querySelectorAll('.tsec-dots i').length,0);
      const tip=F.findIndex(f=>f.tip),short=F.findIndex(f=>f.short);
      return {n:groups.length,order,labels,dots,len:F.length,secs:groups.map(g=>g.sec),tipOk:tip>=0&&F[tip].cap===T[l].tip&&(short>=0?tip===short-1:tip===F.length-1),
        alike:F.filter(f=>f.alike).every(f=>f.sec==='careful'),why:F.filter(f=>f.why).every(f=>f.sec==='why')};
    },l);
    ok(`learn ${l}: steps grouped in sections (${sec.secs.join(', ')}), labels only, no step dots`,sec.n>=2&&sec.order&&sec.dots===0&&sec.labels.length===sec.n&&sec.alike&&sec.why&&sec.secs[0]==='what',JSON.stringify(sec));
    ok(`learn ${l}: the tip is its own step, before In short (or last)`,sec.tipOk,JSON.stringify(sec));
    if([5,6,7,8,9,10,11,13,14,15,16,17,20,21].includes(l))ok(`learn ${l}: What it is, Why it works, Tip and In short sections`,['what','why','tip','short'].every(x=>sec.secs.includes(x)),sec.secs.join());
    // vision 2 (Round 5): Watch's sections sit in one row under the caption card on phones and in the laptop's
    // right column alike, so both show the short names (the full name stays in each button's label)
    ok(`learn ${l}: section labels abbreviated, one row`,sec.labels[0]==='What',sec.labels.join());
    const jumps=await q(()=>{const out=[];const bar=()=>[...document.querySelectorAll('#app .tsec')];for(let g=bar().length-1;g>=0;g--){bar()[g].click();const groups=tutSections(tut.frames);out.push(tut.k===groups[g].ks[0]&&bar()[g].classList.contains('tsec-on')&&bar()[g].getAttribute('aria-current')==='step')}tut.k=0;render();return out});
    ok(`learn ${l}: tapping a section jumps to its first step`,jumps.length>=2&&jumps.every(Boolean),JSON.stringify(jumps));
    ok(`learn ${l}: every section button is on show`,await q(()=>[...document.querySelectorAll('#app .tsec')].every(b=>{const r=b.getBoundingClientRect();return b.offsetParent&&r.width>20&&r.height>20&&b.querySelector('.tsec-name').getBoundingClientRect().width>10})));
    ok(`learn ${l}: the Tip step has a Tip sticker instead of a step number`,await q(()=>{const k=tut.frames.findIndex(f=>f.tip);tut.k=k;render();const c=document.querySelector('#app .tut-caption');const r=!!c.querySelector('.tut-tipmark')&&/^tip$/i.test(c.querySelector('.tut-tipmark').innerText)&&!/\d+\/\d+/.test(c.innerText)&&document.querySelector('#app .tsec-on')?.classList.contains('tsec-tip');tut.k=0;render();return r}));
    if(l===9)await page.screenshot({path:`${shots}/${tag}-lesson-intro.png`,fullPage:true});
    await q(()=>{tut.k=tut.frames.length-1;render()});
    // vision 2 (Round 5): the chip reads "Step 1 of N" (was "1/N")
    ok(`learn ${l}: the caption keeps its step chip (Step 1 of ${await q(()=>tut.frames.length)} on the first step)`,await q(()=>{const k=tut.k;tut.k=0;render();const c=document.querySelector('#app .tut-caption .tut-step')?.innerText.trim()==='Step 1 of '+tut.frames.length;tut.k=k;render();return c}));
    ok(`learn ${l}: the last step's button is Next: Practice, and Watch gets its tick`,await q(()=>document.querySelector('#app .tut-next')?.innerText.trim()==='Next: Practice'&&document.querySelector('#app .tut-next').dataset.a==='stage:drill'));
    await q(()=>action('tut-step:0'));
    ok(`learn ${l}: reaching the last step ticks Watch on the path`,await q(l=>__sg.progress().lessons[l].learned&&document.querySelector('#app .path-strip [data-a="stage:learn"]').classList.contains('path-done'),l));
    await click('#app .tut-next');
    ok(`learn ${l}: Next: Practice opens the warm-up`,await q(()=>__sg.task()?.mode==='learn'&&/^Warm-up · 1 of/i.test(document.querySelector('#app .practice-brief .eyebrow')?.innerText||'')));
    let steps=0;
    for(;steps<12;steps++){
      const info=await taskInfo();
      if(!info)break;
      // first step: try a wrong answer and make sure the correction is specific and highlighted
      if(steps===0&&!['explain','order'].includes(info.kind)){
        await answer(info,{wrong:true});
        const fb=await q(()=>({st:__sg.task().state,text:document.querySelector('#app .notice.try')?.innerText||'',marks:document.querySelectorAll('#app .cell.bad,#app .cell.miss,#app .note-wrong,#app .note-hit,#app .cell.key').length}));
        ok(`learn ${l}: wrong answer gets a gentle correction`,fb.st==='open'&&fb.text.length>20,JSON.stringify(fb));
        if(l===0&&tag==='phone')await page.screenshot({path:`${shots}/${tag}-lesson-correction.png`,fullPage:false});
        // reset the input by rebuilding the step (without the answer saved for it)
        await q(()=>{delete progress.sessions['warm:'+IDS[warmup.t]];buildLearnTask()});await q(()=>render());
      }
      const st=await answer(await taskInfo());
      ok(`learn ${l} step ${steps+1} (${info.kind}): right answer accepted`,st==='right','state='+st);
      if(l===5&&steps===1)await page.screenshot({path:`${shots}/${tag}-lesson-step.png`,fullPage:true});
      const last=await q(()=>!!document.querySelector('#app .button[data-a="warm-done"]:not(.ghost)'));
      if(last)break;
      if(steps===1)ok(`learn ${l}: Back sits on the left of Next`,await q(()=>{const b=document.querySelector('#app [data-a="learn-back"]')?.getBoundingClientRect(),n=document.querySelector('#app [data-a="learn-next"]')?.getBoundingClientRect();return !!b&&!!n&&b.right<=n.left+1}));
      await advance('#app [data-a="learn-next"]');
    }
    ok(`learn ${l}: a short warm-up that ends with Start the round`,steps<6&&await q(()=>!!document.querySelector('#app .button[data-a="warm-done"]:not(.ghost)')&&!document.querySelector('#app .warm-skip')),'steps='+steps);
  }
  // hints in a warm-up step go through four tiers without getting stuck
  await click('header [data-a="home"]');await click('#app [data-a="lesson:9"]');await pathStep('drill');
  await q(()=>{__sg.progress().lessons[9].step=1;delete progress.sessions['warm:'+IDS[9]];buildLearnTask();render()});
  {const titles=[];for(let k=0;k<4&&await page.locator('#app [data-a="hint"]').count();k++){await click('#app [data-a="hint"]');titles.push(await q(()=>document.querySelector('#app .hint-note strong')?.textContent.replace(/\s+/g,' ').trim()))}
  const M=await q(()=>maxHint(__sg.task()));
  ok('learn hints: each hint is titled by the real ladder (Hint 1 of N …), then the gold bulb in the bar says Answer',titles.length===M&&titles.every((x,k)=>x===(M>1?'Hint '+(k+1)+' of '+M:'Hint'))&&await q(()=>!document.querySelector('#app [data-a="hint"]')&&/^Answer$/.test(document.querySelector('#app .qbar-mid .qbar-hint[data-a="reveal"]')?.innerText.trim()||'')),JSON.stringify(titles))}
  await click('#app [data-a="reveal"]');
  ok('learn hints: Answer shows the move (the blue panel, titled Here it is)',await q(()=>__sg.task().state==='shown'&&/Here it is/.test(document.body.innerText)));
  // Skip warm-up: a small link at the top right, outside the question card, that goes straight to the round
  ok('warm-up: Skip warm-up is a quiet link in the header, not a button in the card',await q(()=>{const a=document.querySelector('#app .warm-skip[data-a="warm-done"]');return !!a&&!a.classList.contains('button')&&!!a.closest('.lesson-top')&&!document.querySelector('#app .task-card [data-a="warm-done"],#app .practice-response .button[data-a="warm-done"]')&&a.innerText.trim()==='Skip warm-up'}));
  await click('#app .warm-skip');
  ok('warm-up: Skip warm-up starts the round',await q(()=>__sg.task()?.mode==='drill'&&__sg.progress().lessons[9].warm&&/^Practice · 1 of 6$/i.test(document.querySelector('#app .practice-brief .eyebrow')?.innerText||'')));
  noErrors('learn steps');

  // ---------- Round 3 lessons: the rule of sudoku, the choosing, one strong-link style, role colors ----------
  {
    const openLearn=async l=>{await click('header [data-a="home"]');await click('#app [data-a="lesson:'+l+'"]');await pathStep('learn');await tutReady(l)};
    await openLearn(0);
    ok('scanning: the first step states the rule of sudoku, on one of the digit’s squares with its row, column and box marked, then the mission',await q(()=>{const F=tut.frames,n=tut.x.digit;tut.k=0;render();const P=document.querySelector('#app .tut-player');
      const key=[...P.querySelectorAll('.cell.key')].map(c=>+c.dataset.cell),r=key.length===1&&tut.x.b[key[0]]===n&&P.querySelectorAll('.scan-overlay rect').length===3&&P.querySelectorAll('.cell.shade').length>0;
      tut.k=0;render();return r&&/^Every area \(a row, column or box\) holds 1 to 9, once each\. So an? \d rules out the rest of its row, column and box\.$/.test(F[0].cap)&&/^Mission: /.test(F[1].cap)&&!F.some(f=>/\bline\b/.test(f.cap))}));
    await openLearn(12);
    const ch=await q(()=>{const F=tut.frames,x=tut.x,mv=x.move,at=t=>logicOrder.indexOf(t),out={caps:[],marked:0,engine:true,order:true,yes:-1};
      const asked={Pointing:[S.POINTING,S.BOXLINE],Pairs:[S.NAKED_SUBSET,S.HIDDEN_SUBSET],'X-Wing':[S.XWING]};
      F.forEach((f,k)=>{const m=/^(Pointing|Pairs|X-Wing)\? .* No\.$/.exec(f.cap);if(!m)return;out.caps.push(m[1]);
        if(asked[m[1]].some(t=>movesFor(x.b,x.m,t).length||at(t)>=at(mv.t)))out.engine=false;
        tut.k=k;render();if(document.querySelectorAll('#app .tut-player .cell.near-miss').length)out.marked++});
      out.yes=F.findIndex(f=>/\? Yes\. Look closely at /.test(f.cap));
      out.order=out.caps.join()==='Pointing,Pairs,X-Wing'.split(',').slice(0,out.caps.length).join()&&F.findIndex(f=>/ No\.$/.test(f.cap))>F.findIndex(f=>/^No singles are left/.test(f.cap))&&out.yes>F.findLastIndex(f=>/ No\.$/.test(f.cap));
      tut.k=0;render();return out});
    ok('putting it together: before the move, Pointing? Pairs? X-Wing? each answered No in order, true by the engine, each on a marked shape, then “Yes”',ch.caps.length>=2&&ch.engine&&ch.order&&ch.marked===ch.caps.length&&ch.yes>0,JSON.stringify(ch));
    // one strong-link style: every link on every lesson board is the same ink line, and the key says Strong link(s)
    const links=[];
    for(const l of [13,14,15,16,20,21,9]){await openLearn(l);
      links.push(await q(l=>{const seen=new Set(),keys=new Set();let n=0;for(let k=0;k<tut.frames.length;k++){tut.k=k;render();
        document.querySelectorAll('#app .tut-player .scan-overlay line.link-line').forEach(e=>{n++;seen.add(e.getAttribute('class')+' '+getComputedStyle(e).stroke)});
}
        tut.k=0;render();
        // walkthrough boards draw no key: the key a Practice board of the same pattern draws
        const x=position(l,pool(l,'drill')[0],'drill'),f=x.facts,v=blankView(x.b,x.m);
        if(l===14)skyRoles(v,f.sky,f.digit);else if(l===15)kiteRoles(v,f.kite,f.digit);else if(l===16)colourRoles(v,f.colour,f.digit);else if(l===20)wwRoles(v,f.ww);else if(l===21)erRoles(v,f.er,f.digit);else v.chains=[[...x.move.key.slice(0,2),f.digit]];
        const box=document.createElement('div');box.innerHTML=boardHtml(v);box.querySelectorAll('.legend span').forEach(s=>{if(s.querySelector('.chainline')||/^Strong links?$/.test(s.textContent.trim()))keys.add(s.textContent.trim());if(/^(Walls|Strings)$/.test(s.textContent.trim()))keys.add('bad:'+s.textContent.trim())});
        return {l,n,seen:[...seen],keys:[...keys]}},l))}
    ok('strong links: one line style in Strong links, Skyscraper, Kite, Coloring, W-Wing, Empty Rectangle and X-Wing, keyed Strong link(s), never Walls or Strings',links.every(r=>r.n>0)&&new Set(links.flatMap(r=>r.seen)).size===1&&links.every(r=>r.keys.length&&r.keys.every(k=>/^Strong links?$/.test(k))),JSON.stringify(links));
    // vision 2 (3.5): the Skyscraper roof is a purple bar along the top of the square; the Kite's free ends are solid purple; in both themes
    for(const theme of ['light','dark']){
      await q(t=>{progress.theme=t;save();render()},theme);
      const roles=[];
      for(const [l,role] of [[14,'roof'],[15,'end']]){await openLearn(l);
        roles.push(await q(role=>{const still=document.head.appendChild(Object.assign(document.createElement('style'),{textContent:'*{animation:none!important;transition:none!important}'}));const k=tut.frames.findIndex(f=>/\((a bar along the top|solid purple)\)\.$/.test(f.cap));tut.k=k;render();const c=document.querySelector('#app .tut-player .cell.role-'+role);
          const cs=c&&getComputedStyle(c),rgb=c&&(role==='roof'?cs.boxShadow:cs.backgroundColor).match(/[\d.]+/g).map(Number),bar=role!=='roof'||/inset/.test(cs.boxShadow)&&/ 5px/.test(cs.boxShadow);tut.k=0;render();still.remove();return {role,k,rgb,purple:!!rgb&&bar&&rgb[2]>rgb[1]&&rgb[0]>rgb[1]}},role))}
      ok('skyscraper roof (a bar along the top) and kite free ends (solid): purple in '+theme+', and the caption says so',roles.every(r=>r.k>0&&r.purple),JSON.stringify(roles));
    }
    await q(()=>{progress.theme='light';save();render()});
    // Coloring's Careful step: the look-alike chain in blue and orange, the squares that see both in a gray hatch
    await openLearn(16);
    ok('coloring: the Careful step colors the look-alike chain blue and orange and hatches the squares that see both',await q(()=>{const k=tut.frames.findIndex(f=>f.alike);tut.k=k;render();const P=document.querySelector('#app .tut-player');
      const near=[...P.querySelectorAll('.cell.near-miss')],r=near.length>1&&near.every(c=>/role-c(blue|orange)/.test(c.className))&&P.querySelectorAll('.cell.near-miss.role-cblue').length>0&&P.querySelectorAll('.cell.near-miss.role-corange').length>0&&[...P.querySelectorAll('.cell.shade')].every(c=>c.classList.contains('shade-hatch'));tut.k=0;render();return r}));
    noErrors('round 3 lessons');
  }

  // ---------- Opening a walkthrough on a laptop screen: board, caption and Next all fit without scrolling ----------
  if(tag==='desktop'){
    for(const [vw,vh] of [[1280,800],[1440,900]]){
      await page.setViewportSize({width:vw,height:vh});
      for(const l of [2,9,15]){
        await click('header [data-a="home"]');await click('#app [data-a="lesson:'+l+'"]');await pathStep('learn');await tutReady(l);await page.waitForTimeout(100);
        await q(()=>scrollTo(0,0));
        const m=await q(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();return {board:r('#app .tut-screen .board'),cap:r('#app .tut-caption'),next:r('#app .tut-next'),h:innerHeight}});
        ok(`walkthrough ${l} at ${vw}x${vh}: board, caption and Next on screen when it opens`,m.board.bottom<=m.h&&m.cap.bottom<=m.h&&m.next.bottom<=m.h&&m.board.height>=380,JSON.stringify(m));
        ok(`walkthrough ${l} at ${vw}x${vh}: the sections sit beside the board, on screen`,await q(()=>{const b=document.querySelector('#app .tut-screen').getBoundingClientRect(),s=document.querySelector('#app .tsec-bar').getBoundingClientRect();return s.left>=b.right&&s.bottom<=innerHeight&&s.top<b.bottom}));
      }
    }
    await page.setViewportSize({width:w,height:h});
  }

  // ---------- Every drill type of every technique (desktop: also wrong answers + similar question) ----------
  await skipWarm();
  for(let l=0;l<22;l++){
    await click('header [data-a="home"]');await click('#app [data-a="lesson:'+l+'"]');await pathStep('drill');
    const kinds=new Set();
    for(let k=0;k<6;k++){
      const info=await taskInfo();kinds.add(info.kind+(info.kind==='spot'?(info.none?'-':'+'):''));
      if(info.kind==='spot'&&![1,4,12,13].includes(l))ok(`drill ${l}: the Find question has its pattern, says Find, and has no No button`,!info.none&&await q(()=>/^Find /.test(document.querySelector('#app .spot-card .task-title')?.innerText||'')&&!document.querySelector('#app [data-a="spot-no"]')&&!document.querySelector('#app [data-a="spot-yes"]')&&!/tap No|If there is/.test(document.querySelector('#app .studio')?.innerText||'')));
      if(info.kind==='explain'){
        const v=await q(()=>({ghost:!!document.querySelector('#app .ghost-cell'),marked:document.querySelectorAll('#app .note-hit,#app .note-missing,#app .note-focus,#app .marks-new').length,link:!!document.querySelector('#app .link-line')&&document.querySelectorAll('#app .cell.key').length===2,q:document.querySelector('#app .explain-question')?.innerText,n:document.querySelectorAll('#app .radio-choices .choice').length}));
        ok(`drill ${l} explain: shows the specific move`,v.ghost||v.marked>0||v.link,JSON.stringify(v));
        ok(`drill ${l} explain: three or four options`,v.n===3||v.n===4,'n='+v.n);
        if(l===0)await page.screenshot({path:`${shots}/${tag}-drill-explain.png`,fullPage:true});
      }
      if(k===0&&tag==='desktop'){
        const before=info.id;
        const st=await answer(info,{wrong:true});
        const tries=await q(()=>__sg.task().tries);
        const yesNo=info.kind==='spot'&&[1,4,12,13].includes(l);
        ok(`drill ${l} ${info.kind}: wrong answer is not accepted`,yesNo?st==='wrong':st==='open'&&tries===1,'state='+st);
        if(!yesNo)ok(`drill ${l} ${info.kind}: wrong answer does not give the answer away`,await q(()=>{
          // an explain correction may point at other squares ("Look here"), never at the answer square
          const task=__sg.task(),x=task.x,ans=new Set(x.move?.put&&[0,2,3].includes(x.t)?[x.move.put[0]]:x.move?.key||[]);
          return !document.querySelector('#app .note-miss')&&![...document.querySelectorAll('#app .cell.miss')].some(c=>task.kind!=='explain'||ans.has(+c.dataset.cell))}));
        // (a naked or hidden group pick is judged as a whole, in words: no square is marked right or wrong)
        ok(`drill ${l}: wrong answer gets a specific hint`,await q(([k,l])=>document.querySelector('#app .notice.try')?.innerText.length>20&&(!['find'].includes(k)||[5,6,13].includes(l)||document.querySelectorAll('#app .cell.bad').length>0),[info.kind,l]));
        if(!(await page.locator('#app [data-a="retry"]').count())){ok(`drill ${l} ${info.kind}: wrong answer offers one help button, not the answer`,await q(()=>!document.querySelector('#app [data-a="retry"]')&&document.querySelectorAll('#app .practice-response .button').length<=2));await revealAnswer()}
        await advance('#app [data-a="retry"]');
        const again=await taskInfo();
        ok(`drill ${l}: "Try another" gives a new board of the same type`,again.id!==before&&again.kind===info.kind,before+' -> '+again.id);
        const st2=await answer(again);ok(`drill ${l} ${again.kind} (similar): right answer accepted`,st2==='right');
        await advance('#app [data-a="next"]');continue;
      }
      const st=await answer(info);
      ok(`drill ${l} ${info.kind}${info.kind==='spot'?(info.none?' (no move)':' (move)'):''}: right answer accepted`,st==='right','state='+st+' '+info.id);
      if(l===5&&k===1)await page.screenshot({path:`${shots}/${tag}-drill-cut.png`,fullPage:true});
      await advance('#app [data-a="next"]');
    }
    ok(`drill ${l}: covered ${[...kinds].join(', ')}`,kinds.size>=(l===12?2:3));
    ok(`drill ${l}: round end shown, Practice ticked only for a clean round`,await q(l=>{const L=__sg.progress().lessons[l];return !!document.querySelector('#app .summary-card')&&/Round done|Clean round!/.test(document.body.innerText)&&L.drilled&&document.querySelector('#app .path-strip [data-a="stage:drill"]').classList.contains('path-done')===!!(L.passed||L.mastered)},l));
  }
  noErrors('drills');
  ok('drill rounds: order and yes/no answers change from round to round',await q(()=>{
    const plans=Array.from({length:40},(_,i)=>drillPlan(1,1000+i*977).join());
    const yes=plans.map(p=>p.split(',').filter(k=>k==='spot+').length);
    return new Set(plans).size>10&&new Set(yes).size===3&&plans.every(p=>p.split(',').length===6);
  }));
  ok('drill rounds: every round of a Find skill has six questions, one Find question with its pattern (Scanning two), no "none" question',await q(()=>{
    for(let t=0;t<T.length;t++){if(!spotTaps(t)||!drillPlanBase(t).some(k=>k.startsWith('spot')))continue; // (Corner and Center marks have no Find it question)
      for(let i=0;i<20;i++){const p=drillPlan(t,1000+i*977);if(p.length!==6||p.filter(k=>k==='spot+').length!==(t===S.SCAN?2:1)||p.includes('spot-')||p.includes('spot'))return false}}
    return true}));
  ok('drill rounds: no round has more than two Find questions (find or Find it), Scanning three, every skill, many seeds',await q(()=>{
    for(let t=0;t<T.length;t++)for(let i=0;i<60;i++){const p=drillPlan(t,1000+i*977);if(p.length!==6||p.filter(k=>findLike(t,k)).length>maxFinds(t))return false}
    return true}));
  // Round 3 (#23): no round asks the same question four times
  ok('drill rounds: Scanning is three Find and three why; Strong links two Find a strong link, two yes-or-no "strong link?" and two why; Putting it together four What’s next and no why',await q(()=>{
    const count=(p,k)=>p.filter(c=>c===k||c.startsWith(k)&&k==='spot').length;
    for(let i=0;i<30;i++){const sc=drillPlan(S.SCAN,1000+i*977),sl=drillPlan(S.STRONG,1000+i*977),pt=drillPlan(S.TOGETHER,1000+i*977);
      if(count(sc,'find')+count(sc,'spot')!==3||count(sc,'explain')!==3)return false;
      if(count(sl,'find')!==2||count(sl,'spot')!==2||count(sl,'explain')!==2||spotTaps(S.STRONG))return false;
      if(count(pt,'order')!==4||count(pt,'explain')||count(pt,'spot')!==2)return false}
    // "Find a strong link on 7": any area's link on that digit is right; the question names no area and the board outlines none
    for(const p of pool(S.STRONG,'drill')){const x=position(S.STRONG,p,'drill'),task=newTask('find',x,'drill');
      if(!/^Find a strong link on \d and tap its two squares\.$/.test(promptFor(task).text)||boardView(task).outline.length)return false;
      for(const L of strongLinks(x.b,x.m,x.digit)){const x2=position(S.STRONG,p,'drill'),t2=newTask('find',x2,'drill');L.cells.forEach(i=>t2.sel.add(i));if(!checkTask(t2))return false}}
    // "Do the 7 notes in the 3rd row make a strong link?": yes on two notes, no on three
    for(const [pk,want] of [['drill',true],['none',false]])for(const p of pool(S.STRONG,pk)){const x=position(S.STRONG,p,pk),n=units[x.unit].filter(i=>!x.b[i]&&x.m[i]&bit(x.digit)).length;
      if(n!==(want?2:3)||!!x.move!==want)return false;const task=newTask('spot',x,'drill');task.yes=want?1:0;if(!checkTask(task)||!/make a strong link\?$/.test(promptFor(task).text))return false}
    return true}));
  ok('group hints: the first hint names the same size as the question (pair, triple, quad)',await q(()=>{
    for(const t of [5,6])for(const pk of ['drill','ex'])for(const p of pool(t,pk)){const x=position(t,p,pk);if(!x.move)continue;
      const k=x.move.key.length;
      for(const kind of ['spot','find']){const task=newTask(kind,x,'drill');task.hint=1;const h=hintText(task);
        const any=(kind==='spot'||kind==='find')&&findInstances(x).length>1;
        if(any?h!==LOOK[t]:!h.includes(numWord(k)+' squares')||k!==2&&/\btwo (squares|digits)\b/.test(h))return false}}
    return true}));
  ok('X-Wing and Swordfish hints: the first hint says rows or columns to match the pattern on the board',await q(()=>{const bad=[];
    for(const t of [9,10])for(const pk of ['drill','ex'])pool(t,pk).forEach((p,k)=>{const x=position(t,p,pk);if(!x.move)return;
      const bk=x.facts.shape.baseKind,other=bk==='row'?'column':'row';
      for(const [kind,mode] of [['spot','drill'],['find','drill'],['find','learn']]){const task=newTask(kind,x,mode);task.hint=1;const h=hintText(task);
        // a warm-up that names the digit names the rows or columns themselves
        const named=namedLook(task)!==null;if((named?!h.includes(bk+'s')||h.includes(other+'s'):!h.includes(bk+'s where')||h.includes(other+'s where'))||h.includes('(or '))bad.push(t+'/'+pk+'#'+k+' '+bk+': '+h)}});
    return bad.length?bad.slice(0,3).join(' | '):true}).then(r=>r===true||(console.log('    '+r),false)));
  ok('naked and hidden group Find: a wrong pick is judged on its own squares, never on the hidden answer',await q(()=>{const bad=[];
    for(const t of [5,6])for(const pk of ['drill','ex'])pool(t,pk).forEach((p,k)=>{const x0=position(t,p,pk);if(!x0.move)return;
      const key=x0.move.key,empty=cells.filter(i=>!x0.b[i]),where=t+'/'+pk+'#'+k;
      // two squares that share no row, column or box; two squares of one row that aren't a group
      const apart=empty.flatMap(i=>empty.filter(j=>j>i&&!commonUnits([i,j]).length).map(j=>[i,j])).find(s=>s.some(i=>!key.includes(i)));
      const inRow=empty.flatMap(i=>empty.filter(j=>j>i&&row(i)===row(j)).map(j=>[i,j])).find(s=>s.some(i=>!key.includes(i))&&size(x0.m[s[0]]|x0.m[s[1]])>2);
      for(const [pick,re] of [[apart,/^Your two squares aren’t in one row, column or box\./],[inRow,t===5?/^Your two squares hold (three|four|five|six|seven|eight|nine) digits: /:/^In the [\w-]+ row, (only the [\d ,and]+ ha(s|ve) no other place than your two squares|every digit in your two squares has another place too)\./]]){
        if(!pick)continue;
        const x=position(t,p,pk),task=newTask('find',x,'drill');pick.forEach(i=>task.sel.add(i));checkTask(task);const txt=task.fb?.text||'';
        const named=(txt.replace(/^In the [\w-]+ row, /,'').match(/\d/g)||[]).map(Number),mine=values(pick.reduce((a,i)=>a|x0.m[i],0));
        if(task.state==='right'||!re.test(txt)||/can also be|rest of the group/.test(txt)||named.some(d=>!mine.includes(d))||task.fb.marks.bad?.length)bad.push(where+' ['+pick+']: '+txt);
      }});
    return bad.length?bad.slice(0,3).join(' | '):true}).then(r=>r===true||(console.log('    '+r),false)));
  ok('Find questions: one square of a group, or an unfinished pick of the answer, gets a plain reply that doesn’t confirm the picks or give the size',await q(()=>{const bad=[];
    const reply=(t,p,pk,pick)=>{const x=position(t,p,pk),task=newTask('find',x,'drill');pick.forEach(i=>task.sel.add(i));checkTask(task);return {txt:task.fb?.text||'',marks:task.fb?.marks||{},state:task.state,k:x.move.key.length}};
    for(const t of [5,6,9,10,13,14,15,11,17,18,20,21])for(const p of pool(t,'drill')){const x=position(t,p,'drill');if(!x.move)continue;const key=x.move.key;
      if(t===5||t===6){const r=reply(t,p,'drill',[cells.find(i=>!x.b[i]&&!key.includes(i))]);if(r.txt!=='A group needs at least two squares.'||r.marks.bad?.length)bad.push(t+' one square: '+r.txt)}
      // all but one of the answer's squares: nothing says they're right, or how many squares the answer has
      const part=reply(t,p,'drill',key.slice(0,key.length-1)),group=t===5||t===6;
      if(part.state==='right'||/right track|pattern has|found|more square/i.test(part.txt)||!group&&/\b(one|two|three|four|five|six)\b/.test(part.txt)||part.marks.bad?.length||part.marks.key?.length)bad.push(t+' unfinished: '+part.txt);
    }
    return bad.length?bad.slice(0,4).join(' | '):true}).then(r=>r===true||(console.log('    '+r),false)));
  // Round 3: why questions (#24, #25, #26), What's next (#28), the notes question (#27)
  ok('why questions: one Hint before Answer, which outlines the area to look at; the button says Hint',await q(()=>{const bad=[];
    for(let t=0;t<T.length;t++){if(!drillPlanBase(t).includes('explain'))continue;
      for(const pk of ['drill','ex'])pool(t,pk).forEach((p,k)=>{const x=position(t,p,pk);if(!x.move||t===S.NOTES&&!x.missing.length)return;const task=newTask('explain',x,'drill');
        const r=hintRungs(task);if(r.join()!=='why'){bad.push(t+'/'+pk+k+' rungs '+r);return}
        const v0=boardView(task,{noHints:true});task.hint=1;const v=boardView(task),txt=hintText(task);
        if(!txt||!(v.outline.length>v0.outline.length||[S.SCAN,S.CORNER,S.STRONG].includes(t)))bad.push(t+'/'+pk+k+' hint '+txt)})}
    const T0=newTask('explain',position(0,pool(0,'drill')[0],'drill'),'drill');return bad.length?bad.slice(0,3).join(' | '):taskHintBtn(T0).includes('<span>Hint</span>')}).then(r=>r===true||(console.log('    '+r),false)));
  ok('why questions: no throwaway wrong options, and every wrong reply says what’s wrong (no bare one-liners)',await q(()=>{const bad=[],junk=/biggest|smallest|the one in the middle|next to each other|least nearby|closest to|first empty square|point at this square|already placed in one of them|have the most notes|appear only once/i,vague=/^(That gold square could end up as a different digit\.|That wing might not be the \d\.|A wing isn’t the only place the \d can be\.|The \d might be in another gold square\.|The shape alone rules nothing out\.|Nothing here says .*)$/;
    for(let t=0;t<T.length;t++){if(!drillPlanBase(t).includes('explain'))continue;
      for(const pk of ['drill','ex'])pool(t,pk).forEach((p,k)=>{const x=position(t,p,pk);if(!x.move||t===S.NOTES&&!x.missing.length)return;
        for(const o of explainSet(x).all){if(o.right)continue;if(junk.test(o.text))bad.push(t+': '+o.text);if(vague.test(o.why)||o.why.length<25)bad.push(t+': '+o.why)}})}
    return bad.length?bad.slice(0,4).join(' | '):true}).then(r=>r===true||(console.log('    '+r),false)));
  ok('What’s next: options under Singles, Intermediate and Advanced; a wrong pick says what to check next and never names the answer',await q(()=>{const bad=[];
    const x0=position(S.TOGETHER,pool(S.TOGETHER,'drill')[0],'drill'),t0=newTask('order',x0,'drill'),h=choicesHtml(t0);
    if(!/Singles<\/p>.*Intermediate<\/p>.*Advanced<\/p>/.test(h)||(h.match(/data-a="pick:/g)||[]).length!==15)bad.push('grouping');
    for(const p of pool(S.TOGETHER,'drill')){const x=position(S.TOGETHER,p,'drill'),ans=skillName(x.answer,'article').replace(/^an? /,'').toLowerCase();
      for(const k of logicOrder){if(k===x.answer)continue;const task=newTask('order',x,'drill');task.pick=k;checkTask(task);const txt=task.fb.text;
        if(task.state==='right'||!/Next|Keep going|works|top to bottom/.test(txt)||txt.toLowerCase().includes(ans)||/Try another/.test(txt))bad.push(k+'/'+x.answer+': '+txt)}}
    return bad.length?bad.slice(0,3).join(' | '):true}).then(r=>r===true||(console.log('    '+r),false)));
  ok('Do the notes need fixing: either answer marks the note on the board (dashed if missing, red with its area if wrong), no Answer in the key',await q(()=>{const bad=[];
    pool(S.NOTES,'drill').forEach((p,k)=>{const x=position(S.NOTES,p,'drill');for(const yes of [0,1]){const task=newTask('spot',x,'drill');task.yes=yes;checkTask(task);
      const ok=checkTask(task),v=boardView(task),id=x.cell+':'+x.wrongNote,extra=x.shownNotes.includes(x.wrongNote);
      if(ok!==!!yes||v.answer.size||(extra?!v.red.has(id)||!v.outline.length:!v.missingNotes.has(id))||!task.fb.text.includes(x.wrongNote))bad.push(k+' yes='+yes+': '+task.fb.text)}});
    return bad.length?bad.slice(0,3).join(' | '):true}).then(r=>r===true||(console.log('    '+r),false)));
  ok('no "no move" boards except where a yes-or-no question uses them (Full notes, Elimination, Putting it together, Strong links)',await q(()=>T.every((_,t)=>[1,4,12,13].includes(t)?pool(t,'none').length>=4:!pool(t,'none').length)));
  ok('explain: every board has three or four different options, and the right one is worded more than one way',await q(()=>{
    for(const t of [0,2,3,4,5,6,9,11,14,15,17,20,21]){const seen=new Set();
      for(const pp of pool(t,'drill')){const x=position(t,pp,'drill');const o=explainSet(x),n=new Set(o.all.map(a=>a.text)).size;if(n!==o.all.length||n<3||n>4)return false;seen.add(o.all.find(a=>a.right).text.replace(/\d/g,'#').slice(0,20))}
      if(seen.size<2)return false}
    return true}));
  // a Find question with nothing tapped: the nudge names how many squares, "square" for a one-square skill
  const tapWords=await q(()=>{const out={};for(const t of [0,2,3,5,9,11,13]){const x=position(t,pool(t,'drill')[0],'drill');const tk=newTask('spot',x,'drill');check(tk);out[t]=tk.issue}return out});
  ok('Find questions: Check with nothing tapped says "Tap its square first" on single-square skills, the right count elsewhere',tapWords[0]==='Tap its square first.'&&tapWords[2]==='Tap its square first.'&&tapWords[3]==='Tap its square first.'&&tapWords[5]==='Tap its squares first.'&&tapWords[9]==='Tap its four squares first.'&&tapWords[11]==='Tap its three squares first.'&&tapWords[13]==='Tap its two squares first.',JSON.stringify(tapWords));
  // the Find line: "the" (every board has exactly one), the group's size, plain words
  const findLines=await q(()=>{const out={};for(const t of [0,2,3,5,6,7,8,9,10,11,14,15,16,17,20,21]){out[t]=pool(t,'drill').map(p=>{const x=position(t,p,'drill');return promptFor(newTask('spot',x,'drill')).text})}return out});
  ok('Find questions: "Find the …", groups never named by size ("Find the naked pair, triple or quad"), never "Is there"',Object.entries(findLines).every(([t,L])=>L.every(s=>/^Find (the|where) /.test(s)&&!/Is there|\?/.test(s)))&&findLines[9].every(s=>s==='Find the X-Wing')&&findLines[2].every(s=>s==='Find the naked single')&&findLines[6].every(s=>s==='Find the hidden pair, triple or quad')&&findLines[5].every(s=>s==='Find the naked pair, triple or quad')&&findLines[7].every(s=>/^Find the pointing (pair|triple)$/.test(s))&&findLines[16].every(s=>s==='Find the Simple Coloring chain')&&findLines[0].every(s=>/^Find where \d goes in the [\w-]+ (row|column|box)$/.test(s)),JSON.stringify(Object.fromEntries(Object.entries(findLines).map(([t,L])=>[t,L[0]]))));
  // a board with several instances: "Find a …", and any of them is right (the one tapped becomes the answer)
  const two=await q(()=>{
    for(const u of [2,3,4,0])for(const p of pool(u,'apply')){
      const x=position(2,{b:p.b,d:p.d||''},'drill');if(!x.move||findInstances(x).length<2)continue;
      const line=promptFor(newTask('spot',x,'drill')).text,other=findInstances(x).find(m=>m.put[0]!==x.move.put[0]);
      const tk=newTask('spot',x,'drill');tk.sel.add(other.put[0]);const ok=checkTask(tk);
      const x2=position(2,{b:p.b,d:p.d||''},'drill'),tk2=newTask('spot',x2,'drill');tk2.sel.add(x2.move.put[0]);const ok2=checkTask(tk2);
      const x3=position(2,{b:p.b,d:p.d||''},'drill'),tk3=newTask('spot',x3,'drill');tk3.sel.add(cells.find(i=>!x3.b[i]&&size(x3.m[i])>1));const bad=checkTask(tk3);
      return {n:findInstances(x).length,line,ok,ok2,bad,moved:x.move.put[0]===other.put[0],why:tk.fb.text};
    }
    return null;
  });
  ok('Find questions: with several instances it says "Find a naked single" and takes any of them (the one tapped becomes the answer)',!!two&&two.line==='Find a naked single'&&two.ok&&two.ok2&&!two.bad&&two.moved,JSON.stringify(two));
  ok('why-questions on singles show the square’s notes, not the answer',await q(()=>{
    for(const t of [2,3]){const x=position(t,pool(t,'drill')[0],'drill');const task=newTask('explain',x,'drill');const v=boardView(task);
      if(v.ghost||!v.m[x.move.put[0]]||!v.hiNotes?.has(x.move.put.join(':')))return false}
    return true}));

  // ---------- Hints are never blank and never give away a yes/no or the technique ----------
  const hintIssues=await q(()=>{
    const out=[];
    for(let t=0;t<T.length;t++)for(const pk of ['drill','none','ex'])pool(t,pk).forEach((p,k)=>{
      const x=position(t,p,pk);
      const kinds=[...(pk!=='none'||!spotTaps(t)?['spot']:[]),...(x.move?drillPlanBase(t).filter(c=>!c.startsWith('spot')):[])];
      for(const kind of new Set(kinds)){
        if(kind==='explain'&&t===1&&!x.missing.length)continue;
        const task=newTask(kind,x,'drill');
        const rungs=hintRungs(task);
        if(kind==='spot'){const want=!x.move||!spotTaps(t)?['look']:['look',...(rungs.includes('area')?['area']:[]),...(findTarget(t,x.move).length>1?['one']:[])];
          if(rungs.join()!==want.join())out.push(t+'/'+pk+'#'+k+': spot hints should be what to look for, the outlined area, then one marked square (yes-or-no boards: only the first) — got '+rungs.join())}
        // the last hint marks one square of the pattern, never the whole answer (and never on a one-square answer)
        if(rungs.includes('one')){task.hint=rungs.length;const v=boardView(task),v0=boardView(task,{noHints:true});
          const added=[...v.key,...v.miss].filter(i=>!v0.key.has(i)&&!v0.miss.has(i));const i=hintCell(task);
          if(added.length!==1||added[0]!==i)out.push(t+'/'+pk+'#'+k+' '+kind+': the last hint should mark one square, marks '+added.join());
          const ans=['find','spot'].includes(kind)?findTarget(t,x.move):kind==='place'?[x.move.put?.[0]]:['cut','explain'].includes(kind)?[...new Set(x.move.cut.map(c=>c[0]))]:x.move.key;
          if(ans.length<2)out.push(t+'/'+pk+'#'+k+' '+kind+': the marked square is the whole answer')}
        for(let h=1;h<=maxHint(task);h++){task.hint=h;if(!hintText(task).trim())out.push(t+'/'+pk+'#'+k+' '+kind+': hint '+h+' is blank')}
        if(kind==='spot'){task.hint=1;const look=namedLook(task)??(GROUP_LOOK[t]&&x.move&&findInstances(x).length<2?GROUP_LOOK[t](x.move.key.length):(t===9||t===10)&&x.move?fishLook(t,x.facts.shape.baseKind):LOOK[t]);if(hintText(task)!==look)out.push(t+'/'+pk+'#'+k+': spot hint depends on more than the skill (and a group’s size, or an X-Wing or Swordfish’s rows or columns, or the digit and area its question names)')}
        if(kind==='order'){task.hint=1;const lab=techLabel(x.move);if(lab&&hintText(task).toLowerCase().includes(lab.toLowerCase()))out.push(t+'/'+pk+'#'+k+': order hint names the answer')}
      }
    });
    // writing notes in Apply has no move to point at
    for(const p of pool(1,'apply')){const b=readBoard(p.b);const task=newTask('notesMulti',{t:1,p,kind:'apply',b,m:emptyNotes(),cells:units[18+p.x].filter(i=>!b[i]),id:'x'},'apply');
      for(let h=1;h<=maxHint(task);h++){task.hint=h;if(!hintText(task).trim())out.push('apply notes: hint '+h+' is blank')}}
    return out;
  });
  ok('hints: never blank, the last hint marks one square of the pattern (never the answer), yes-or-no Spot boards stop at what to look for, order hints don’t name the technique',!hintIssues.length,hintIssues.slice(0,6).join('; '));
  ok('order questions start without a hint',await q(()=>{
    const saved=progress.lessons[12].attempts;progress.lessons[12].attempts=[];
    try{for(let i=0;i<2;i++){const task=makeDrillTask(12,'order',{used:new Set(),seed:5+i,i,retries:0,mode:'drill'});if(task.hint)return false}return true}
    finally{progress.lessons[12].attempts=saved}
  }));
  // ---------- "a 8" / "a X-Wing" style slips anywhere in prompts, options, feedback and hints ----------
  const articleIssues=await q(()=>{
    const out=[],bad=/\ba (8|11|18)\b|\ba (X-|XY|XYZ)|\ba (elimination|eight)\b|\ban [0-79]\b|\ban (naked|hidden|pointing|box|Swordfish|Skyscraper|Two-String|Simple|strong)/;
    const look=(where,s)=>{if(s&&bad.test(s))out.push(where+': '+s.match(bad)[0]+' in “'+s.slice(0,80)+'”')};
    LOOK.forEach((s,t)=>look('LOOK '+t,s));
    for(let t=0;t<T.length;t++)for(const pk of ['drill','none','ex'])pool(t,pk).forEach((p,k)=>{
      const x=position(t,p,pk),where=t+'/'+pk+'#'+k;
      const kinds=[...(pk!=='none'||!spotTaps(t)?['spot']:[]),...(x.move?drillPlanBase(t).filter(c=>!c.startsWith('spot')):[])];
      for(const kind of new Set(kinds))for(const e of [0,1,2]){
        if(kind==='explain'&&t===1&&!x.missing.length)continue;
        const task=newTask(kind,x,pk==='ex'?'learn':'drill',{example:e});
        const pr=promptFor(task);look(where+' prompt',pr.title+' '+pr.text);
        for(let h=1;h<=maxHint(task);h++){task.hint=h;look(where+' hint',hintText(task))}
        if(task.opts)for(const o of task.opts.all)look(where+' option',o.text+' '+(o.why||''));
      }
      look(where+' why',x.facts?.why);
      if((!x.move||pk==='none')&&!spotTaps(t))look(where+' none',noMoveText(x));
      if(x.move&&x.m)for(const i of cells.filter(i=>!x.b[i]).slice(0,12))look(where+' wrong square',whyNotCell(x,i).text);
      if(x.move?.cut?.length)for(const i of cells.filter(i=>x.m?.[i]).slice(0,6))for(const d of values(x.m[i]))look(where+' keep',whyKeepNote(x,i,d).text);
    });
    return out;
  });
  ok('text: “a”/“an” right before digits and technique names',!articleIssues.length,articleIssues.slice(0,6).join('; '));
  // ---------- Patterns that erase nothing: the pick is a real shape, so say so ----------
  const idleBoards=await q(()=>{
    const r={};
    for(const t of [7,9]){const k=pool(t,'drill').findIndex((p,j)=>j<pool(t,'drill').length-1&&idleShapes(position(t,p,'drill')).length);r[t]=k}
    return r;
  });
  for(const t of [7,9]){
    const k=idleBoards[t];
    if(!ok(`idle pattern ${t}: a drill board has a shape that erases nothing`,k>=0))continue;
    await fresh();await skipWarm();await click('#app [data-a="lesson:'+t+'"]');await pathStep('drill');
    const key=await q(([t,k])=>{const x=position(t,pool(t,'drill')[k],'drill');session.task=buildDrillTask(t,'find','drill',k,'drill');render();return idleShapes(x)[0]},[t,k]);
    for(const i of key)await cell(i);
    await click('#app [data-a="check"]');
    const fb=await q(()=>document.querySelector('#app .notice.try')?.innerText||'');
    ok(`idle pattern ${t}: tapping it says it doesn’t erase anything`,/do make an? .*, but it doesn’t erase anything here\. Find one that does\./.test(fb),fb);
    ok(`idle pattern ${t}: the find prompt asks for one that erases a note`,await q(()=>/lets you erase a note/.test(document.querySelector('#app .task-card')?.innerText||'')));
    ok(`idle pattern ${t}: the right squares stay hidden`,await q(()=>!document.querySelector('#app .cell.miss')&&!document.querySelector('#app .cell.answer')));
  }
  if(idleBoards[7]>=0){
    await fresh();await skipWarm();await click('#app [data-a="lesson:7"]');await pathStep('drill');
    const key=await q(k=>{const x=position(7,pool(7,'drill')[k],'drill');session.task=buildDrillTask(7,'spot+','drill',k,'drill');render();return idleShapes(x)[0]},idleBoards[7]);
    ok('idle pattern Find: the question is a plain "Find the pointing pair/triple", with Check and no No',await q(()=>/^Find the pointing (pair|triple)$/.test(document.querySelector('#app .task-card .task-title')?.innerText||'')&&!document.querySelector('#app [data-a="spot-no"]')&&!!document.querySelector('#app [data-a="check"]')));
    await click('#app [data-a="hint"]');
    ok('idle pattern Find: the first hint is titled Hint 1 of 3 and says what to look for, then the bulb says Where?',await q(()=>/^Hint 1 of 3(?!\d)/.test((document.querySelector('#app .hint-note')?.textContent||'').replace(/\s+/g,' ').trim())&&(e=>e&&[...e.childNodes].filter(n=>n.nodeName!=='KBD').map(n=>n.textContent).join('').trim())(document.querySelector('#app [data-a="hint"]'))==='Where?'));
    await click('#app [data-a="hint"]');
    ok('idle pattern Find: the second hint outlines where to look, then the bulb says Show me',await q(()=>__sg.task().hint===2&&/^Hint 2 of 3(?!\d)/.test((document.querySelector('#app .hint-note')?.textContent||'').replace(/\s+/g,' ').trim())&&/outlined/.test((document.querySelector('#app .hint-note')?.textContent||'').replace(/\s+/g,' ').trim())&&(e=>e&&[...e.childNodes].filter(n=>n.nodeName!=='KBD').map(n=>n.textContent).join('').trim())(document.querySelector('#app [data-a="hint"]'))==='Show me'));
    await click('#app [data-a="hint"]');
    ok('idle pattern Find: hint 3 marks one square of the pattern (gold), the bulb becomes Answer, Check stays',await q(()=>{const T_=__sg.task(),i=hintCell(T_);const gold=[...document.querySelectorAll('#app .board .cell.key')].map(c=>+c.dataset.cell);
      return T_.hint===3&&/^Hint 3 of 3(?!\d)/.test((document.querySelector('#app .hint-note')?.textContent||'').replace(/\s+/g,' ').trim())&&gold.length===1&&gold[0]===i&&findTarget(T_.x.t,T_.x.move).includes(i)&&!document.querySelector('#app [data-a="hint"]')&&(e=>e&&[...e.childNodes].filter(n=>n.nodeName!=='KBD').map(n=>n.textContent).join('').trim())(document.querySelector('#app [data-a="reveal"]'))==='Answer'&&!!document.querySelector('#app [data-a="check"]')}));
    for(const i of key)await cell(i);await click('#app [data-a="check"]');
    const r=await q(()=>({fb:document.querySelector('#app .notice.try')?.innerText||'',st:__sg.task().state,tries:__sg.task().tries,bad:document.querySelectorAll('#app .cell.bad').length}));
    ok('idle pattern Find: tapping the look-alike says it erases nothing, and you can look again',/do make an? .*, but it doesn’t erase anything here\. Find one that does\./.test(r.fb)&&r.st==='open'&&r.tries===1&&r.bad>0,JSON.stringify(r));
  }
  noErrors('hints, articles and idle patterns');

  // ---------- Drill hints: where to look, a wrong pick names the red square, the answer only on request ----------
  {
    await fresh();
    await click('#app [data-a="lesson:7"]');await pathStep('drill');await advance('#app .warm-skip');
    let info=await taskInfo();
    ok('drill hints: a round starts with no hint showing (the warm-up gave the help)',await q(()=>!document.querySelector('#app .hint-note')&&__sg.task().hint===0));
    for(let k=0;k<6&&info.kind!=='find';k++){await answer(info);await advance('#app [data-a="next"]');info=await taskInfo()}
    if(info.kind==='find'){
      await answer(info,{wrong:true});
      const fb=await q(()=>document.querySelector('#app .notice.try')?.innerText||'');
      ok('drill hints: wrong pick names the red square',/red/.test(fb),fb);
      ok('drill hints: wrong pick is marked red and the answer stays hidden',await q(()=>!!document.querySelector('#app .cell.bad')&&!document.querySelector('#app .cell.miss')));
      await click('#app [data-a="hint"]');
      ok('drill hints: Hint shows where to look',await q(()=>!!document.querySelector('#app .hint-note')));
      await revealAnswer();
      ok('drill hints: the revealed answer is not shown as an error',await q(()=>!!document.querySelector('#app .notice.shown')&&!document.querySelector('#app .notice.try')));
      ok('drill hints: Answer reveals the squares (one way: the answer color)',await q(()=>__sg.task().state==='shown'&&!!document.querySelector('#app .cell.answer')&&!document.querySelector('#app .cell.miss')));
      await advance('#app [data-a="next"]');
      ok('drill hints: can move on after revealing (the next question, or the round’s end when it was the last)',await q(()=>__sg.task()?.state==='open'||!!document.querySelector('#app .summary-card')));
    }else ok('drill hints: found a find question',false);
    noErrors('drill hints');
  }
  // ---------- A quick double tap on Next (two taps 60ms apart): the second tap doesn't answer the new question ----------
  {
    await fresh();
    await q(()=>{window.__taps=[];
      const snap=t=>t&&JSON.stringify({s:t.state,sel:[...t.sel],c:t.cell,d:t.digit,n:[...t.notes],x:[...t.cuts],ch:t.choice,y:t.yes,p:t.pick,h:t.hint,tr:t.tries,nb:t.notesBy?Object.values(t.notesBy).map(s=>[...s]):0});
      window.__snap=()=>snap(__sg.task());
      // before each click is handled: what it lands on and the question as it was
      addEventListener('click',e=>{const h=e.target.closest('[data-a],[data-cell]');__taps.push({pre:__snap(),hit:h?(h.dataset.a||'cell:'+h.dataset.cell):null})},true)});
    const tapAt=(x,y)=>tag==='phone'?page.touchscreen.tap(x,y):page.mouse.click(x,y);
    const answerHit=/^(choice|pick|pad|spot-yes|spot-no|check|hint|reveal|cell):/;
    let hits=0;const bad=[];
    const doubleTap=async(where,next)=>{
      const b=page.locator('#app [data-a="'+next+'"]').first();if(!await b.count())return false;
      await b.scrollIntoViewIfNeeded();const r=await b.boundingBox();
      await page.waitForTimeout(400);await q(()=>__taps.length=0);
      await tapAt(r.x+r.width/2,r.y+r.height/2);await page.waitForTimeout(60);await tapAt(r.x+r.width/2,r.y+r.height/2);await page.waitForTimeout(150);
      const o=await q(()=>({taps:__taps.map(t=>t.hit),pre:__taps[1]?.pre,now:__snap(),state:__sg.task()?.state}));
      if(answerHit.test(o.taps[1]+':'))hits++;
      // a second tap on something that takes no click (a disabled Check) changes nothing, so there's no snapshot to compare
      if(o.taps[0]!==next||(o.pre??o.now)!==o.now||o.state!=='open')bad.push(where+' '+JSON.stringify(o));
      return true;
    };
    // Practice: a round of Naked singles (choices and the pad), and Hidden singles
    for(const l of [2,3]){
      await q(l=>{progress.lessons[l].warm=true;save();action('lesson:'+l);action('stage:drill')},l);
      for(let k=0;k<5;k++){await q(()=>{if(__sg.task()?.state==='open')action('reveal')});if(!await doubleTap('practice '+l+' #'+(k+1),'next'))break}
    }
    // the warm-up's Next
    await q(()=>{const L=progress.lessons[5];L.warm=false;L.step=1;save();action('lesson:5');action('stage:drill')});
    for(let k=0;k<4;k++){await q(()=>{if(__sg.task()?.state==='open')action('reveal')});if(!await doubleTap('warm-up #'+(k+1),'learn-next'))break}
    // Spot practice's Next board
    await q(()=>{action('lesson:9');action('stage:spot')});
    for(let k=0;k<4;k++){await q(()=>{if(__sg.task()?.state==='open')action('reveal')});if(!await doubleTap('spot #'+(k+1),'spot-next'))break}
    ok('double tap on Next: the second tap lands on the new question at least once (the check reproduces it)',hits>0,'hits='+hits);
    ok('double tap on Next: the new question is left as it was (no answer, square, digit or hint picked)',!bad.length,bad.join(' | '));
    // only a pointer tap near the Next spot is held back: a tap elsewhere, or a key, goes through straight away
    await q(()=>{action('lesson:9');action('stage:spot');if(__sg.task()?.state==='open')action('reveal')});
    {await q(()=>scrollTo(0,0));await page.waitForTimeout(400);const b=page.locator('#app [data-a="spot-next"]').first();await b.scrollIntoViewIfNeeded();const r=await b.boundingBox(),x0=r.x+r.width/2,y0=r.y+r.height/2;
     await q(()=>__taps.length=0);const t0=Date.now();await tapAt(x0,y0);
     const far=await q(([x0,y0])=>{let best=null,d0=0;for(const c of document.querySelectorAll('#app .board [data-cell]')){const r=c.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,d=Math.hypot(x-x0,y-y0);if(r.top>=0&&r.bottom<=innerHeight&&c.getAttribute('aria-disabled')!=='true'&&!c.matches('.given')&&d>d0){d0=d;best={i:+c.dataset.cell,x,y,d}}}return best},[x0,y0]);
     await tapAt(far.x,far.y);const dt=Date.now()-t0;
     ok('double tap guard: a tap far from Next right after it still counts',dt<350&&far.d>48&&await q(i=>__sg.task().sel.has(i),far.i),JSON.stringify({dt,far}));}
    await page.waitForTimeout(400);
    await q(()=>{progress.lessons[7].warm=true;save();action('lesson:7');action('stage:drill');if(__sg.task()?.state==='open')action('reveal')});
    {const b=page.locator('#app [data-a="next"]').first();await b.scrollIntoViewIfNeeded();const r=await b.boundingBox();const t0=Date.now();
     await tapAt(r.x+r.width/2,r.y+r.height/2);await page.focus('#app :is([data-a="hint"],[data-a="reveal"])');await page.keyboard.press('Enter');const dt=Date.now()-t0;
     ok('double tap guard: Enter on Hint (or Show me the answer) right after Next still counts (keyboard clicks always go through)',dt<350&&await q(()=>__sg.task().hint===1||__sg.task().state==='shown'),'dt='+dt);}
    await q(()=>{progress.lessons[8].warm=true;save();action('lesson:8');action('stage:drill')});
    await page.focus('#app :is([data-a="hint"],[data-a="reveal"])');await page.keyboard.press('Enter');
    ok('double tap guard: Enter on Hint (or Show me the answer) just after opening a round counts',await q(()=>__sg.task().hint===1||__sg.task().state==='shown'));
    noErrors('double tap');
  }
  // ---------- Drills resume where you left off, and you can look back at answered questions ----------
  {
    await fresh();
    const label=()=>q(()=>document.querySelector('#app .eyebrow')?.textContent||'');
    await skipWarm(6);await click('#app [data-a="lesson:6"]');await pathStep('drill');
    for(let k=0;k<2;k++){await answer(await taskInfo());await advance('#app [data-a="next"]')}
    const cur=(await taskInfo()).id;
    ok('drill resume: on question 3',/3 of 6/.test(await label()),await label());
    await click('header [data-a="home"]');await click('#app [data-a="lesson:6"]');
    ok('drill resume: leaving and coming back keeps the same question',(await taskInfo()).id===cur&&/3 of 6/.test(await label()),await label());
    await advance('#app [data-a="drill-back"]');
    ok('drill look back: Previous shows question 2 as answered',/2 of 6 · Looking back/.test(await label())&&(await taskInfo()).state==='right',await label());
    ok('drill look back: Previous sits on the left, Next on the right',await q(()=>{const b=document.querySelector('#app [data-a="drill-back"]').getBoundingClientRect(),f=document.querySelector('#app [data-a="drill-fwd"]').getBoundingClientRect();return b.right<=f.left}),await q(()=>[...document.querySelectorAll('#app .actions button')].map(e=>{const r=e.getBoundingClientRect();return e.dataset.a+':'+Math.round(r.left)+'-'+Math.round(r.right)+'@'+Math.round(r.top)}).join(' ')));
    await advance('#app [data-a="drill-back"]');
    ok('drill look back: question 1, Previous disabled',/1 of 6/.test(await label())&&await q(()=>document.querySelector('#app [data-a="drill-back"]').disabled));
    await advance('#app [data-a="drill-fwd"]');await advance('#app [data-a="drill-fwd"]');
    ok('drill look back: Next returns to the live question',(await taskInfo()).id===cur&&!/Looking back/.test(await label()));
    await page.reload();
    ok('reload: comes back to the lesson and stage you were on (no skill map)',await q(()=>__sg.page==='lesson'&&__sg.lesson===6&&__sg.progress().lessons[6].stage==='drill'));
    ok('drill resume: survives a page reload',(await taskInfo()).id===cur&&/3 of 6/.test(await label()),await label());
    for(let k=0;k<4;k++){await answer(await taskInfo());await advance('#app [data-a="next"]')}
    ok('drill resume: finishing shows the round end',await q(()=>!!document.querySelector('#app .summary-card')));
    await click('#app [data-a="drill-view"]');
    ok('drill look back: from the summary',/1 of 6 · Looking back/.test(await label()));
    await click('header [data-a="home"]');await click('#app [data-a="lesson:6"]');
    ok('drill resume: a finished drill keeps the answer in review when you come back',/1 of 6 · Looking back/.test(await label())&&(await taskInfo())?.state==='right',await label());
    for(let k=0;k<6;k++)await advance('#app [data-a="drill-fwd"]');
    await click('#app .summary-card [data-a="drill-again"]');
    ok('drill resume: Another round opens a fresh question 1',/1 of 6/.test(await label())&&!/Looking back/.test(await label())&&(await taskInfo())?.state==='open',await label());
    ok('no arrows in button labels',await q(()=>![...document.querySelectorAll('button')].some(b=>/[→←]/.test(b.innerText))));
    noErrors('drill resume');
  }

  // ---------- Full learning path: walkthrough, warm-up, a clean round, Use it puzzles, mastered ----------
  // vision 2 (Round 5): the stage pills add Spot between Practice and Use it; mastery is still Watch, Practice, Use it
  const ticks=()=>q(()=>[...document.querySelectorAll('#app .path-strip .path-step:not([data-a="stage:spot"])')].map(b=>b.classList.contains('path-done')?1:0).join(''));
  for(const l of [0,5,6,9,14,15,16,17,20,21]){
    await fresh();
    await click('#app [data-a="lesson:'+l+'"]');await tutReady(l);
    await q(()=>action('tut-go:'+(tut.frames.length-1)));
    await click('#app .tut-next');
    let quadDone=false;
    for(let s=0;s<12;s++){const info=await taskInfo();if(!info)break;
      if((l===5||l===6)&&info.kind==='find'&&info.key.length===4){
        ok(`path ${l}: the quad example names the quad`,await q(()=>/This one is a quad/.test(document.querySelector('#app .task-card')?.innerText||'')));
      }
      await answer(info);if((l===5||l===6)&&info.key.length===4&&['find','cut'].includes(info.kind)&&(await taskInfo())?.state==='right')quadDone=true;if(await q(()=>!!document.querySelector('#app .button[data-a="warm-done"]:not(.ghost)')))break;await advance('#app [data-a="learn-next"]')}
    if(l===5||l===6)ok(`path ${l}: the quad example is answered right`,quadDone);
    ok(`path ${l}: after the walkthrough and warm-up, Watch is ticked`,await ticks()==='100');
    await advance('#app .button[data-a="warm-done"]:not(.ghost)');
    if(l===5||l===6){
      // the first drill question is a "find": swap in a quad board
      await q(l=>{const k=pool(l,'drill').findIndex(p=>position(l,p,'drill').move?.key.length===4),t=buildDrillTask(l,'find','drill',k,session.mode);t.qi=session.task.qi;session.task=t;render()},l);
      const qi=await taskInfo();
      ok(`path ${l}: drill question on a quad board`,qi.kind==='find'&&qi.key.length===4,JSON.stringify(qi.key));
    }
    const r=await runSession('path '+l+' drill',6);
    ok(`path ${l}: drills 6/6`,r===6,'right='+r);
    ok(`path ${l}: a clean round counts toward mastery (passed), Practice ticked, Next: Use it first`,await q(l=>{const L=__sg.progress().lessons[l],c=document.querySelector('#app .summary-card');return L.passed&&!L.mastered&&/Clean round!/.test(c.innerText)&&/It counts toward mastering/.test(c.innerText)&&c.querySelector('.button').dataset.a==='stage:apply'&&c.querySelector('.button').innerText==='Next: Use it'},l)&&await ticks()==='110');
    if(l===9&&tag==='phone')await page.screenshot({path:`${shots}/${tag}-round-clean.png`,fullPage:true});
    if(l===9)await feedbackLink(`path ${l}: the round end card`,'#app .summary-card .feedback-link','X-Wing: Practice');
    await click('#app .summary-card .button[data-a="stage:apply"]');
    const solved=await solveApply(l);
    // skills with 5 Use it puzzles need 3 solved as well as a clean round; the basics need 1. Use it ticks only once
    // it has all it needs, and counts them on the way
    const need=await q(l=>applyNeed(l),l);
    const useStep=()=>q(()=>document.querySelector('#app .path-strip [data-a="stage:apply"]').innerText.replace(/\s+/g,' ').trim());
    // vision 2 (Round 5): the pills carry no step numbers ("Use it 1 of 3", was "3 Use it 1 of 3")
    if(need===3)ok(`path ${l}: one of three solved: Use it says 1 of 3 and has no tick yet`,solved&&await ticks()==='110'&&/^Use it 1 of 3$/.test(await useStep()),await useStep());
    else ok(`path ${l}: Use it puzzle solved, Use it ticked, no count`,solved&&await ticks()==='111'&&!/of/.test(await useStep()));
    if(l===5)await page.screenshot({path:`${shots}/${tag}-apply-done.png`,fullPage:true});
    if(l===5)ok(`path ${l}: solved, the mode switch, pad and tidy tip go; the Solved card (sticker title, three stats) sits right under the board; Spot practice on one line`,await q(()=>{
      const c=document.querySelector('#app .use-solved'),b=document.querySelector('#app .board-frame').getBoundingClientRect(),x=c?.querySelector('.spot-link'),r=document.createRange();if(!c||!x)return false;r.selectNodeContents(x);
      // on a phone the puzzle arrows sit between the board and the card
      const nav=document.querySelector('#app .board-wrap>.apply-nav')?.getBoundingClientRect(),cr=c.getBoundingClientRect(),below=innerWidth<781?cr.top>=b.bottom&&cr.top-(nav?nav.bottom:b.bottom)<40:cr.left>=b.right;
      return !document.querySelector('#app .practice-board .pad,#app .mode-switch,#app .apply-tidy')&&c.querySelector('.use-solved-title').innerText==='Solved!'&&c.querySelectorAll('.use-stat').length===3&&/wrong digits?/.test(c.innerText)&&/Spot practice/.test(x.innerText)&&r.getClientRects().length===1&&below}));
    if(l===5)ok(`path ${l}: the solved board drops its selection and tints`,await tintsOn('#app .practice-board')===0&&await q(()=>__sg.solve.sel===-1&&!__sg.solve.msg));
    if(need===3){
      ok(`path ${l}: one puzzle solved says two more to go, with Next puzzle first and Spot practice`,await q(()=>{const r=document.querySelector('#app .use-solved');return /Solve two more to master/.test(r.innerText)&&r.querySelector('.button')?.dataset.a==='apply-next'&&!!r.querySelector('.spot-link[data-a="stage:spot"]')&&/1 of 3\s*solved/.test(r.innerText)&&!/of 5/.test(r.innerText)}));
      for(let k=0;k<2;k++){await advance('#app .use-solved [data-a="apply-next"]');ok(`path ${l}: Use it puzzle ${k+2} solved`,await solveApply());if(k===0)ok(`path ${l}: 2 of 3 is not mastered yet, Use it says 2 of 3`,await q(l=>!__sg.progress().lessons[l].mastered,l)&&/2 of 3$/.test(await useStep()))}
    }
    // just mastered: Next goes to the Mastered screen first (FINAL-CODEX M1), which has the Next skill button
    ok(`path ${l}: mastered, and the done card is short: Skill mastered, Next (to Mastered) first`,await q(l=>__sg.progress().lessons[l].mastered&&document.querySelector('#app .use-solved-sub')?.innerText.trim()==='Skill mastered.'&&document.querySelector('#app .use-solved .button')?.dataset.a==='stage:done',l));
    await feedbackLink(`path ${l}: the Use it done card`,'#app .use-solved .feedback-link',(await q(l=>T[l].name,l))+': Use it (solved)');
    if(need===3)ok(`path ${l}: mastered, the card counts every puzzle (3 of 5 solved)`,await q(()=>/3 of 5\s*solved/.test(document.querySelector('#app .use-solved').innerText)));
    ok(`path ${l}: every path step ticked, and no Mastered chip under the title`,await ticks()==='111'&&await q(()=>!/Mastered/.test(document.querySelector('#app .lesson-top').innerText)&&!document.querySelector('#app .mastered-mark')));
    await click('header [data-a="home"]');
    // vision 2: the skill's tile on Learn (was the skill map's status slot)
    ok(`path ${l}: on Learn its tile is learned, with one tick, and says so to screen readers; no Keep sharp button on it`,await q(l=>{const tileOf=l=>{action('learn');if(!document.querySelector('#app [data-a="lesson:'+l+'"]'))action('level:'+GROUPS.findIndex(x=>x[2].includes(l)));return document.querySelector('#app [data-a="lesson:'+l+'"]')};const b=tileOf(l);return !!b&&b.querySelectorAll('.lp-tile-done .lp-tick').length===1&&/\(learned\)/.test(b.querySelector('.sr').textContent)&&!b.querySelector('[data-a="keep"]')},l));
  }
  // a round with a hint doesn't count; a clean round before Use it doesn't master it; three puzzles then do
  await fresh();await skipWarm(11);await click('#app [data-a="lesson:11"]');await pathStep('drill');
  await click('#app [data-a="hint"]');
  await runSession('xy drill with a hint',6);
  ok('a round with a hint: Round done, not counted, the hinted answer is not right first time, and it says why',await q(()=>{const L=__sg.progress().lessons[11],c=document.querySelector('#app .summary-card').innerText;return !L.passed&&L.drilled&&/Round done/.test(c)&&/^5 of 6 right first time$/i.test(document.querySelector('#app .summary-card .eyebrow').innerText)&&/You used a hint, so this one doesn’t count\. Try a round without\./.test(c)&&!/Get 5 of 6/.test(c)&&document.querySelector('#app .summary-card .button').innerText==='Next: Use it'}),await q(()=>document.querySelector('#app .summary-card').innerText));
  if(tag==='phone')await page.screenshot({path:`${shots}/${tag}-round-not-clean.png`,fullPage:true});
  await click('#app .summary-card .button[data-a="drill-again"]');
  await runSession('xy clean round',6);
  ok('a clean round before Use it: passed, not mastered, Next: Use it',await q(()=>{const L=__sg.progress().lessons[11];return L.passed&&!L.mastered&&/Clean round!/.test(document.body.innerText)&&document.querySelector('#app .summary-card .button')?.dataset.a==='stage:apply'}));
  await click('#app .button[data-a="stage:apply"]');
  for(let k=0;k<3;k++){ok('xy: Use it puzzle '+(k+1)+' solved',await solveApply());if(k<2){ok('xy: not mastered after '+(k+1)+' of 3, three ticks only once mastered',await q(()=>!__sg.progress().lessons[11].mastered)&&await ticks()==='110');await advance('#app .use-solved [data-a="apply-next"]')}}
  ok('solving 3 Use it puzzles after a clean round masters the skill',await q(()=>__sg.progress().lessons[11].mastered&&__sg.progress().lessons[11].applyDone.length===3));
  await click('header [data-a="home"]');await click('#app [data-a="lesson:11"]');
  // vision 2 (Round 5): Mastered fills the screen (no header or pills); its quiet links lead back into the lesson
  ok('a mastered skill opens on its Mastered screen, with the ways back in (Spot practice, Use it)',await q(()=>__sg.page==='lesson'&&__sg.lesson===11&&__sg.progress().lessons[11].stage==='done'&&!!document.querySelector('#app .mastered-card [data-a="stage:spot"]')&&!!document.querySelector('#app .mastered-card [data-a="stage:apply"]')&&!document.querySelector('#app .path-strip')));
  await click('#app .mastered-card [data-a="stage:apply"]');
  ok('a mastered skill: Mastered still opens Use it',await q(()=>__sg.progress().lessons[11].stage==='apply'&&!!__sg.solve));
  // a clean round on a skill whose Use it puzzles are done masters it there and then
  await fresh();await skipWarm(7);await q(()=>{const L=__sg.progress().lessons[7];L.applyDone=pool(7,'apply').slice(0,3).map(applyKey);save()});
  await click('#app [data-a="lesson:7"]');await pathStep('drill');await runSession('pointing clean',6);
  ok('clean round with Use it done: Skill mastered, Next (to Mastered) first',await q(()=>{const c=document.querySelector('#app .summary-card');return __sg.progress().lessons[7].mastered&&/Clean round!\s*Skill mastered\./.test(c.innerText)&&c.querySelector('.button').dataset.a==='stage:done'}));
  // Strong links has no Use it puzzle: a clean round masters it, and Next skill goes to X-Wing
  await fresh();await skipWarm(13);await click('#app [data-a="lesson:13"]');await pathStep('drill');
  const sm=await runSession('strong drill',6);
  ok('strong links: a clean round marks it Mastered without Use it',sm===6&&await q(()=>__sg.progress().lessons[13].mastered&&/Clean round!/.test(document.body.innerText)&&!document.querySelector('#app .summary-card [data-a="stage:apply"]')));
  ok('strong links: Next opens Mastered, whose Next skill is X-Wing',await q(()=>{action(document.querySelector('#app .summary-card .button')?.dataset.a);return !!document.querySelector('#app .mastered-card')&&document.querySelector('#app .ls-m-next')?.dataset.a==='lesson:9'}));
  await q(()=>action('home'));
  ok('strong links: its tile on Learn has the tick',await q(()=>{const tileOf=l=>{action('learn');if(!document.querySelector('#app [data-a="lesson:'+l+'"]'))action('level:'+GROUPS.findIndex(x=>x[2].includes(l)));return document.querySelector('#app [data-a="lesson:'+l+'"]')};return !!tileOf(13)?.querySelector('.lp-tile-done .lp-tick')}));

  ok('no "mastery round" anywhere on the page',await q(()=>!/mastery round|Take the mastery|Mastery check/i.test(document.body.innerText)));
  noErrors('learning paths');

  // ---------- Keep sharp: mixed Spot practice from finished skills ----------
  {
    await fresh();
    ok('keep sharp: hidden until a lesson is finished',await q(()=>!document.querySelector('#app [data-a="keep"]')));
    // finish X-Wing by its path (walkthrough, a round, a puzzle) and Pointing by mastery
    await q(()=>{const P=__sg.progress(),X=P.lessons[9];Object.assign(X,{learned:true,drilled:true,warm:true,seen:true,applyDone:[applyKey(pool(9,'apply')[0])]});X.attempts=[{ok:true,time:Date.now()}];save();render()});
    ok('keep sharp: still hidden with one finished skill (no mix yet)',await q(()=>lessonFinished(9)&&!document.querySelector('#app [data-a="keep"]')));
    await q(()=>{const Pt=__sg.progress().lessons[7];Object.assign(Pt,{mastered:true,passed:true,seen:true});save();render()});
    // vision 2: a row in Today's three, under Up next (was a card under Continue)
    ok('keep sharp: a row in Today’s three once two skills are finished, under Up next, with its own icon',await q(()=>{const c=document.querySelector('#app .today-task[data-a="keep"]'),hero=document.querySelector('#app .today-hero');if(!c)return false;const icon=c.querySelector('.today-task-tile svg').innerHTML;return c.querySelector('strong').textContent==='Keep sharp'&&c.querySelector('small').textContent==='Mixed boards from finished skills'&&!ICON.some(i=>icon.includes(i))&&c.getBoundingClientRect().top>=hero.getBoundingClientRect().bottom}));
    await page.screenshot({path:`${shots}/${tag}-home-keep.png`,fullPage:true});
    await click('#app .today-task[data-a="keep"]');
    const deal=[];
    for(let k=0;k<6;k++){
      const b=await q(()=>({t:__sg.task().t,page:__sg.page,q:document.querySelector('#app .spot-card .task-title')?.innerText,no:!!document.querySelector('#app [data-a="spot-no"]'),mv:!!__sg.task().x.move,pill:document.querySelector('#app .ls-keep-head .ls-sub')?.innerText,lv:__sg.progress().lessons[__sg.task().t].spot?.level??1}));deal.push(b);
      await q(()=>{const x=__sg.task().x,mv=x.move;for(const i of (mv.put&&[2,3].includes(x.t)?[mv.put[0]]:mv.key))clickCell(i);action('check')});
      if(k<5)await q(()=>action('spot-next'));
    }
    ok('keep sharp: every board has its pattern',deal.every(d=>d.mv),JSON.stringify(deal.map(d=>d.mv)));
    ok('keep sharp: boards from at least two finished skills, never the same skill twice in a row',new Set(deal.map(d=>d.t)).size>=2&&deal.every(d=>[7,9].includes(d.t))&&deal.every((d,k)=>!k||d.t!==deal[k-1].t),JSON.stringify(deal.map(d=>d.t)));
    // vision 2 (Round 5): Keep sharp's header names the skill and its level under the title ("X-Wing · level 2")
    ok('keep sharp: each prompt names its skill, the header its level',deal.every(d=>d.page==='keep'&&(d.t===9?/^Find the X-Wing$/:/^Find the pointing (pair|triple)$/).test(d.q)&&!d.no&&new RegExp('^'+(d.t===9?'X-Wing':'Pointing pairs & triples')+' · Level \\d$','i').test(d.pill)),JSON.stringify(deal.map(d=>[d.q,d.pill])));
    const kp=await q(()=>({...__sg.progress().keep,shown:document.querySelector('#app .keep-streak b')?.innerText,x:__sg.progress().lessons[9].spot,p:__sg.progress().lessons[7].spot}));
    ok('keep sharp: one shared streak, and each skill moves on through its own stream and streak',kp.streak===6&&kp.shown==='6'&&kp.x.n+kp.p.n===5&&(kp.x.streak+kp.p.streak>=4||kp.x.level+kp.p.level>2),JSON.stringify(kp));
    if(tag==='phone'||true)await page.screenshot({path:`${shots}/${tag}-keep.png`,fullPage:true});
    await page.reload();
    ok('reload: Keep sharp opens again',await q(()=>__sg.page==='keep'));
    ok('keep sharp: after a reload the same board comes back answered, streak kept',await q(k=>{const K=__sg.progress().keep;return __sg.page==='keep'&&K.n===k.n&&K.id===k.id&&K.streak===6&&__sg.task().state==='right'&&!!document.querySelector('#app [data-a="spot-next"]')},kp));
    await q(()=>action('spot-next'));
    const wr=await q(()=>{const x=__sg.task().x,k=(x.move.put&&[2,3].includes(x.t)?[x.move.put[0]]:x.move.key);clickCell(cells.find(c=>!x.b[c]&&!k.includes(c)));action('check');return {st:__sg.task().state,K:__sg.progress().keep.streak,txt:document.querySelector('#app .practice-response').innerText}});
    const wr2=await q(()=>{const t=__sg.task(),x=t.x,k=(x.move.put&&[2,3].includes(x.t)?[x.move.put[0]]:x.move.key);t.sel.clear();for(const i of k)clickCell(i);action('check');return {st:__sg.task().state,K:__sg.progress().keep.streak,txt:document.querySelector('#app .practice-response').innerText}});
    ok('keep sharp: a wrong square starts the shared streak again, and the board stays open to look again; found, it says so',wr.K===0&&wr.st==='open'&&/^Not quite\b/.test(wr.txt)&&wr2.st==='right'&&wr2.K===0&&/streak starts again/.test(wr2.txt)&&!/stay on level/i.test(wr2.txt),JSON.stringify([wr,wr2]));
    ok('keep sharp: the streak sticker hides at 0, and takes no room when it shows',await q(()=>{if(document.querySelector('#app .keep-streak'))return false;const card=document.querySelector('#app .spot-card'),h=card.getBoundingClientRect().height;__sg.progress().keep.streak=3;render();const st=document.querySelector('#app .keep-streak'),h2=card.getBoundingClientRect().height,ok=!!st&&/3 in a row/.test(st.innerText)&&getComputedStyle(st).position==='absolute'&&Math.abs(h-h2)<1;__sg.progress().keep.streak=0;render();return ok}));
    ok('keep sharp: no sideways scroll',await q(()=>document.documentElement.scrollWidth<=innerWidth));
    // a level up in the mix is one quiet line, with no card and no Stay
    await q(()=>action('spot-next'));
    const lv=await q(()=>{const t=__sg.task().t,S=__sg.progress().lessons[t].spot;S.level=1;S.streak=2;S.spent=-1;render();const x=__sg.task().x,mv=x.move;for(const i of mv.key)clickCell(i);action('check');
      return {t,name:T[t].name,up:!!document.querySelector('#app .spot-up'),stay:!!document.querySelector('#app [data-a="spot-stay"]'),next:!!document.querySelector('#app .qbar-main [data-a="spot-next"]'),txt:document.querySelector('#app .practice-response').innerText,level:S.level}});
    ok('keep sharp: a level up is a quiet line ("X-Wing: up to level 2"), no card, no Stay',!lv.up&&!lv.stay&&lv.next&&lv.txt.includes(lv.name+': up to level 2')&&lv.level===2,JSON.stringify(lv));
    if(tag==='desktop')await page.screenshot({path:`${shots}/${tag}-keep-level.png`,fullPage:true});
    // the first Keep sharp board is never the board just seen in Spot practice, and the other way round
    await q(()=>{action('lesson:9');action('stage:spot')});
    const ex=await q(()=>({src:spotRun.board.src,n:__sg.progress().lessons[9].spot.n}));
    await q(()=>{const K=__sg.progress().keep;K.id='xwing';K.sn=__sg.progress().lessons[9].spot.n;delete K.ans;action('home');action('keep')});
    const kb=await q(()=>({t:spotRun.t,src:spotRun.board.src,n:__sg.progress().lessons[9].spot.n}));
    ok('keep sharp: opens on a new X-Wing board, not the one just seen in Spot practice',kb.t===9&&kb.src!==ex.src&&kb.n===ex.n+1,JSON.stringify([ex,kb]));
    await q(()=>{action('lesson:9');action('stage:spot')});
    const ex2=await q(()=>({src:spotRun.board.src,n:__sg.progress().lessons[9].spot.n}));
    ok('spot practice: opens on a new board, not the one just seen in Keep sharp',ex2.src!==kb.src&&ex2.n===kb.n+1,JSON.stringify([kb,ex2]));
    noErrors('keep sharp');
  }

  // ---------- Apply for every technique can be solved ----------
  for(let l=0;l<22;l++){if([13,18,19].includes(l))continue; // Strong links, Corner and Center marks (13, 18, 19) have no Apply puzzle
    await click('header [data-a="home"]');await click('#app [data-a="lesson:'+l+'"]');await click('#app [data-a="stage:apply"]');
    const e=await q(()=>__sg.solve?.empty?0:__sg.solve?.multi?__sg.solve.multi.cells.length:__sg.solve.b.filter(n=>!n).length);
    if(l===1){const st=await answer(await taskInfo());ok('apply 1: notes accepted',st==='right');continue}
    const n=await q(l=>pool(l,'apply').length,l);
    if(n===5)ok(`apply ${l}: a real puzzle (${e} empty)`,e>=35&&e<=55);else ok(`apply ${l}: short position (${e} empty)`,e>=10&&e<=20);
    ok(`apply ${l}: solvable with the taught technique`,await solveApply());
  }
  noErrors('apply');

  // ---------- Today's review is part of Keep sharp: due skills, the due line, attempts from its answers ----------
  {
    await fresh();
    const day=86400000;
    // three finished skills: X-Wing answered right a day ago (fresh), Pointing missed last time, Naked singles a week ago
    await q(day=>{const P=__sg.progress(),now=Date.now();for(const k of [2,7,9])Object.assign(P.lessons[k],{mastered:true,passed:true,learned:true,drilled:true,seen:true});
      P.lessons[9].attempts=[{ok:true,time:now-day/2}];P.lessons[7].attempts=[{ok:false,time:now-day/2}];P.lessons[2].attempts=[{ok:true,time:now-8*day}];save();render()},day);
    ok('due: no review card, page or actions anywhere',await q(()=>!document.querySelector('#app .dash-review,#app [data-a^="review"],#app [data-a^="weak"]')&&typeof reviewHtml==='undefined'&&typeof REVIEW_LEN==='undefined'));
    ok('due: the due skills are the finished Spot skills that need another look',await q(()=>JSON.stringify(dueTechs())===JSON.stringify([2,7])));
    ok('due: Keep sharp’s row names the skills that are due',await q(()=>document.querySelector('#app .today-task[data-a="keep"] small')?.textContent==='Due: Naked singles, Pointing pairs & triples'));
    ok('due: Today’s rows are one height',await q(()=>{const h=new Set([...document.querySelectorAll('#app .today-task')].map(b=>Math.round(b.getBoundingClientRect().height)));return h.size===1}));
    ok('due: a due skill is dealt three times as often, never twice in a row',await q(()=>{const n={};let prev=-1,twice=false;for(let k=0;k<3000;k++){const t=keepDeal(k,prev);if(t===prev)twice=true;n[t]=(n[t]||0)+1;prev=t}
      const w={};for(const t of [2,7,9])w[t]=0;for(let k=0;k<3000;k++)w[keepDeal(k,-1)]++;return !twice&&w[2]>w[9]*2.2&&w[7]>w[9]*2.2}));
    await click('#app .today-task[data-a="keep"]');
    // answer boards right first time until Naked singles and Pointing are fresh again
    const done=await q(()=>{for(let g=0;g<40&&dueTechs().length;g++){const x=__sg.task().x,mv=x.move;for(const i of (mv.put&&[2,3].includes(x.t)?[mv.put[0]]:mv.key))clickCell(i);action('check');action('spot-next')}return {due:dueTechs(),n:[2,7,9].map(t=>__sg.progress().lessons[t].attempts.length)}});
    ok('due: Keep sharp answers go into the attempts, and right first time makes a skill fresh',!done.due.length&&done.n.some(n=>n>1),JSON.stringify(done));
    ok('due: no end screen: Keep sharp just goes on',await q(()=>__sg.page==='keep'&&!!__sg.task()&&!/complete|caught up/i.test(document.body.innerText)));
    await click('header [data-a="home"]');
    ok('due: nothing due, so no due line',await q(()=>document.querySelector('#app .today-task[data-a="keep"] small').textContent==='Mixed boards from finished skills'));
    // a hint, or a miss, counts as not right first time, and only once per board
    await click('#app .today-task[data-a="keep"]');
    const miss=await q(()=>{const t=__sg.task().t,A=__sg.progress().lessons[t].attempts,n=A.length;action('hint');const x=__sg.task().x,mv=x.move;for(const i of (mv.put&&[2,3].includes(x.t)?[mv.put[0]]:mv.key))clickCell(i);action('check');return {added:A.length-n,ok:A.at(-1).ok,due:isDue(t)}});
    ok('due: a board answered after a hint adds one attempt, not right first time, and the skill is due again',miss.added===1&&!miss.ok&&miss.due,JSON.stringify(miss));
    noErrors('keep sharp due');
  }

  // ---------- Play: the setup view, the bar, settings, the pad, hints, the finish card, the puzzle library ----------
  await click('header [data-a="play"]');
  // nothing open: the Play tab shows the setup view, and no puzzle or clock starts until Start
  const setup=await q(()=>{const s=document.querySelector('#app .play-setup'),t=s?.innerText||'';return {shown:!!s,game:game===null,board:!!document.querySelector('#app .board'),clock:!!document.querySelector('#app .play-timer,#app .play-pause'),
    has:['How','With a coach','On my own','Difficulty','Easy','Singles only','Medium','Needs pointing, box/line, pairs, triples or quads','Hard','Needs Skyscraper, Kite, Coloring, Swordfish or Empty Rectangle','Expert','Needs XY-Wing, XYZ-Wing or W-Wing','In Play','Show timer','Show mistakes','Auto-notes','Start Easy puzzle'].every(x=>t.toLowerCase().includes(x.toLowerCase())),
    tabs:document.querySelector('header [data-a="play"]').classList.contains('current'),sessions:Object.keys(__sg.progress().sessions).filter(k=>k.startsWith('play:')).length}});
  ok('play tab, nothing open: the setup view (how, the four difficulties with what each needs, In Play, Start), no board and no clock',setup.shown&&setup.game&&!setup.board&&!setup.clock&&setup.has&&setup.tabs&&setup.sessions===0,JSON.stringify(setup));
  const fitsAt=async(W,H)=>{await page.setViewportSize({width:W,height:H});await page.waitForTimeout(400);const r=await q(()=>({doc:document.documentElement.scrollHeight,w:document.documentElement.scrollWidth,H:innerHeight,W:innerWidth,go:Math.round(document.querySelector('#app .play-setup .play-primary').getBoundingClientRect().bottom)}));await page.setViewportSize({width:w,height:h});return r};
  // laptops: one screen, no scrolling. Phones: the tab bar takes the foot (as on Today and Learn), so the page may scroll
  // a little (In Play's switches), but Start is on screen above the tab bar's strip when it opens
  {const f=tag==='desktop'?await fitsAt(1280,800):await fitsAt(390,844);
   if(tag==='desktop')ok('setup view: fits 1280x800 without scrolling, Start on screen',f.doc<=f.H&&f.w<=f.W&&f.go<=f.H,JSON.stringify(f));
   else ok('setup view: at 390x844 Start is on screen above the tab bar when it opens, no sideways scroll',f.w<=f.W&&f.go<=f.H-104,JSON.stringify(f))}
  ok('setup view: at '+(tag==='desktop'?'1280x800':'390x844')+' the Start footer sits in the card as before (not stuck)',await q(()=>getComputedStyle(document.querySelector('#app .play-setup .play-sheet-foot')).position==='static'));
  if(tag==='phone'){
    // an iPhone SE (375x667): the setup scrolls, but Start stays on screen, stuck to the bottom on the paper with a thin rule
    await page.setViewportSize({width:375,height:667});await page.waitForTimeout(300);
    const se=[];for(const y of [0,99999]){await q(y=>scrollTo(0,y),y);await page.waitForTimeout(150);se.push(await q(()=>{const f=document.querySelector('#app .play-setup .play-sheet-foot'),cs=getComputedStyle(f),go=document.querySelector('#app .play-setup .play-primary').getBoundingClientRect();
      return {pos:cs.position,bg:cs.backgroundColor===getComputedStyle(document.querySelector('#app .play-setup')).backgroundColor,rule:parseFloat(cs.borderTopWidth),top:Math.round(go.top),bottom:Math.round(go.bottom),H:innerHeight,w:document.documentElement.scrollWidth,
        lv:Math.round(document.querySelector('#app .play-lv').getBoundingClientRect().height),needs:getComputedStyle(document.querySelector('#app .play-lv-text small')).fontSize,rows:[...document.querySelectorAll('#app .play-prefs .settings-row')].map(r=>Math.round(r.getBoundingClientRect().height))}}))}
    ok('setup at 375x667: Start is on screen above the tab bar at the top and the bottom of the scroll, in a sticky paper footer with a thin rule',se.every(r=>r.pos==='sticky'&&r.bg&&r.rule>0&&r.rule<=1.5&&r.top>=0&&r.bottom<=r.H-104&&r.w<=375),JSON.stringify(se));
    ok('setup at 375x667: tighter difficulty rows, Needs at 13px, In Play rows 44px',se[0].lv<=52&&se[0].needs==='13px'&&se[0].rows.every(h=>h===44),JSON.stringify(se[0]));
    await q(()=>scrollTo(0,0));await page.setViewportSize({width:w,height:h});
  }
  // its In Play switches are the Settings ones, kept in sync both ways
  await click('#app .play-setup [data-a="pref:auto"]');
  await click('header [data-a="settings"]');
  ok('setup view: an In Play switch is the same setting as in Settings',await q(()=>__sg.progress().prefs.auto===true&&document.querySelector('.settings-sheet [data-a="pref:auto"]').getAttribute('aria-checked')==='true'));
  await click('.settings-sheet [data-a="pref:auto"]');await click('.settings-sheet [data-a="settings-close"]');
  ok('setup view: and back, from Settings',await q(()=>__sg.progress().prefs.auto===false&&document.querySelector('#app .play-setup [data-a="pref:auto"]').getAttribute('aria-checked')==='false'));
  // choices made here don't start anything; Start does, with the clock from zero
  await click('#app .play-setup [data-a="play-pick:2"]');await click('#app .play-setup [data-a="play-mode:free"]');
  ok('setup view: picking a difficulty and a mode changes the Start button only',await q(()=>/Start Hard puzzle/.test(document.querySelector('#app .play-setup .play-primary').innerText)&&game===null&&__sg.progress().play.level===0&&__sg.progress().play.mode==='coach'));
  await page.waitForTimeout(1200);
  ok('setup view: no puzzle is saved before Start',await q(()=>game===null&&!Object.keys(__sg.progress().sessions).some(k=>k.startsWith('play:'))));
  await click('#app .play-setup [data-a="play-pick:0"]');await click('#app .play-setup [data-a="play-mode:coach"]');
  await click('#app .play-setup [data-a="play-start"]');
  ok('setup view: Start opens the Easy puzzle with a coach, clock running from 0:00',await q(()=>!!game&&game.L===0&&game.mode==='coach'&&!game.paused&&game.elapsed<1500&&!document.querySelector('#app .play-setup')&&!!document.querySelector('#app .play-timer')));
  const clockStarted=await page.waitForFunction(()=>game.elapsed>=900,null,{timeout:2500}).then(()=>true,()=>false);
  ok('setup view: the clock runs once started',clockStarted);
  ok('play: the bar has the difficulty chip, what it needs and the timer, and no old title or Options',await q(()=>/Easy/.test(document.querySelector('#app .play-level')?.innerText||'')&&document.querySelector('#app .play-needs')?.innerText==='Singles only'&&!!document.querySelector('#app .play-timer')&&!document.querySelector('#app .play-head,#app .play-settings,#app [data-a="play-opts"],#app h1.page-title')));
  ok('play: one way to a new puzzle, the difficulty chip (no New puzzle button)',await q(()=>!document.querySelector('#app .play-bar .play-new')&&![...document.querySelectorAll('#app .play-bar button')].some(b=>/New puzzle/.test(b.innerText))&&document.querySelector('#app .play-level').getAttribute('data-a')==='play-sheet'));
  ok('play: Auto by default, light on a light device',await q(()=>__sg.progress().theme==='auto'&&document.documentElement.dataset.theme==='light'));
  // one settings sheet, from the gear in the header (no theme button there any more)
  ok('header: a gear for settings, no dark mode toggle',await q(()=>!!document.querySelector('header .settings-btn[data-a="settings"]')&&!document.querySelector('header [data-a="theme"]')));
  await click('header [data-a="settings"]');
  await page.waitForTimeout(450);
  const sheet=await q(()=>{const s=document.querySelector('.settings-sheet'),r=s?.getBoundingClientRect(),h=document.querySelector('header .wrap').getBoundingClientRect(),t=s?.innerText||'';
    return {open:!!s,light:document.querySelector('.settings-sheet [data-a="set-theme:auto"]')?.getAttribute('aria-checked')==='true',
      groups:[...s.querySelectorAll('h3')].map(e=>e.textContent).join(),
      has:['Appearance','Light','Dark','Auto','Text size','Color-blind shapes','Sounds','Motion','Show timer','Show mistakes','Auto-notes','Highlight matching digits','Highlight row, column and box','Back up or move progress','Start over','Why I made this'].every(x=>t.toLowerCase().includes(x.toLowerCase())),
      android:/Android/.test(t),bottom:r&&Math.round(r.bottom),top:r&&Math.round(r.top),right:r&&Math.round(r.right),hb:Math.round(h.bottom),hr:Math.round(h.right),H:innerHeight,focus:document.activeElement?.classList.contains('settings-close')}});
  ok('settings: the header gear opens the sheet, with Auto chosen (a new install) and every setting listed',sheet.open&&sheet.light&&sheet.has&&!sheet.android&&sheet.focus,JSON.stringify(sheet));
  ok('settings: the Play settings are one group, In Play (vision 2 groups: Appearance, Sound and motion, In Play, Progress, About)',sheet.groups==='Appearance,Sound and motion,In Play,Progress,About',sheet.groups);
  await feedbackLink('settings','.settings-sheet a.feedback-row','Play: Easy');
  ok('settings: the last group, About, is Why I made this, then Send feedback',await q(()=>{const g=[...document.querySelectorAll('.settings-sheet .settings-group')].at(-1),rows=[...g.querySelectorAll('.settings-row')];return rows.length===2&&rows[1].matches('a.feedback-row')&&!!rows[1].querySelector('.feedback-out')&&rows[0].matches('button.about-row')&&/Why I made this/.test(rows[0].innerText)}));
  ok('settings: About opens the maker’s note, with LinkedIn in a new tab, and Back returns',await q(()=>{document.querySelector('.settings-sheet .about-row').click();const sh=document.querySelector('.settings-sheet'),a=sh.querySelector('a.about-link');const fine=/Hi, I’m Davelle\./.test(sh.innerText)&&/addicted to getting good at sudoku/.test(sh.innerText)&&a?.href==='https://www.linkedin.com/in/davelleat/'&&a.target==='_blank'&&/noopener/.test(a.rel)&&document.activeElement?.matches('.settings-back');sh.querySelector('.settings-back').click();return fine&&!!document.querySelector('.settings-sheet .about-row')}));
  if(tag==='desktop')ok('settings on a laptop: the phone’s column, centered beside the rail, inside the window (vision 2, 3.11)',sheet.top>=0&&sheet.bottom<=sheet.H&&sheet.right>sheet.hr+200,JSON.stringify(sheet));
  else ok('settings on phone: a bottom sheet',Math.abs(sheet.bottom-sheet.H)<=1,JSON.stringify(sheet));
  // phones: the × and the back button stay at one height across Settings, Back up and About (at 390 and 320 wide)
  if(tag==='phone')for(const [vw,vh] of [[390,844],[320,568]]){
    await page.setViewportSize({width:vw,height:vh});await page.waitForTimeout(200);
    const xs=await q(async()=>{const at=()=>{document.getAnimations().forEach(a=>{if(a.effect?.getComputedTiming().endTime!==Infinity)a.finish()});const sh=document.querySelector('.settings-sheet'),b=sh.querySelector('.settings-back');
      return {x:Math.round(sh.querySelector('[data-a="settings-close"]').getBoundingClientRect().top),back:b?Math.round(b.getBoundingClientRect().top):null}};
      action('settings-main');const main=at();action('backup');await new Promise(r=>setTimeout(r,100));const backup=at();action('settings-main');const again=at();action('about');const about=at();action('settings-main');return {main,backup,again,about}});
    const spare=await q(async()=>{action('backup');await new Promise(r=>setTimeout(r,100));const h=document.querySelector('.settings-head h2'),r=document.createRange();r.selectNodeContents(h);const w=h.getBoundingClientRect().width-r.getBoundingClientRect().width;action('settings-main');return Math.round(w)});
    ok('settings on phone at '+vw+': the Back up title has room to spare (it never wraps on wider-text systems)',spare>=12,'spare '+spare+'px');
    ok('settings on phone at '+vw+': the × and back button stay at one height in Settings, Back up and About',[xs.backup,xs.again,xs.about].every(v=>v.x===xs.main.x)&&xs.backup.back===xs.main.x&&xs.about.back===xs.main.x,JSON.stringify(xs));
  }
  if(tag==='phone'){await page.setViewportSize({width:w,height:h});await page.waitForTimeout(200)}
  // Tab and Shift+Tab stay inside the sheet
  const trap=async sel=>{const inside=[];for(let k=0;k<24;k++){await page.keyboard.press('Tab');inside.push(await q(s=>!!document.activeElement?.closest(s),sel))}await page.keyboard.press('Shift+Tab');for(let k=0;k<3;k++){await page.keyboard.press('Shift+Tab');inside.push(await q(s=>!!document.activeElement?.closest(s),sel))}return inside.every(Boolean)};
  ok('settings: Tab and Shift+Tab stay inside the sheet',await trap('.settings-sheet'));
  ok('settings: no Haptics row (haptics are off until there is an app), and a wrong digit doesn’t buzz',await q(()=>{const v=navigator.vibrate;let n=0;navigator.vibrate=()=>{n++;return true};settingsLayer._html=null;renderSettings();const gone=!/Haptics/.test(document.querySelector('.settings-sheet').innerText);progress.prefs.haptics=true;playBuzz(70);navigator.vibrate=v;return gone&&n===0}));
  // Motion (vision 2): on by default; off stops animations everywhere and is saved; the phone's reduce-motion setting
  // turns it off (and the switch says so)
  await click('.settings-sheet [data-a="pref:motion"]');
  ok('settings: Motion off is saved and stills the app (no transitions)',await q(()=>progress.prefs.motion===false&&JSON.parse(localStorage.getItem('stillgrid-training')).prefs.motion===false&&document.documentElement.classList.contains('gs-still')&&reducedMotion()&&getComputedStyle(document.querySelector('.settings-sheet .settings-switch')).transitionDuration==='0s'));
  await click('.settings-sheet [data-a="pref:motion"]');
  ok('settings: Motion back on',await q(()=>progress.prefs.motion===true&&!document.documentElement.classList.contains('gs-still')&&!reducedMotion()));
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(80);
  ok('settings: with the phone set to reduce motion, Motion shows off and can’t be turned on',await q(()=>{const r=document.querySelector('.settings-sheet [data-a="pref:motion"]');return !!r&&r.disabled&&r.getAttribute('aria-checked')==='false'&&document.documentElement.classList.contains('gs-still')}));
  await page.emulateMedia({reducedMotion:null});await page.waitForTimeout(80);
  await click('.settings-sheet [data-a="set-theme:dark"]');
  ok('settings: Dark turns the app dark and is saved',await q(()=>document.documentElement.dataset.theme==='dark'&&JSON.parse(localStorage.getItem('stillgrid-training')).theme==='dark'));
  await click('.settings-sheet [data-a="set-theme:light"]');
  await click('.settings-sheet [data-a="pref:timer"]');
  ok('settings: Show timer off hides the timer',await q(()=>!document.querySelector('#app .play-timer')&&__sg.progress().prefs.timer===false));
  await page.keyboard.press('Escape');
  // (phones: Play's own header has the gear while the top bar steps aside: focus goes back to the gear on screen)
  ok('settings: Escape closes the sheet and focus goes back to the gear',await q(()=>!document.querySelector('.settings-sheet')&&document.activeElement?.matches('.settings-btn')&&document.activeElement.checkVisibility()));
  await page.reload();await click('header [data-a="play"]');
  ok('settings: the hidden timer stays hidden after a reload',await q(()=>!document.querySelector('#app .play-timer')&&__sg.progress().prefs.timer===false));
  await click('header [data-a="settings"]');await click('.settings-sheet [data-a="pref:timer"]');await click('.settings-sheet [data-a="settings-close"]');
  ok('settings: the timer comes back',await q(()=>!!document.querySelector('#app .play-timer')));
  // an open puzzle: the Play tab opens it paused, and its clock waits for Resume
  const tp=await q(()=>({paused:game.paused,cover:!!document.querySelector('#app .play-paused')?.checkVisibility(),t:game.elapsed,chip:!!document.querySelector('#app .play-level:enabled')}));
  await page.waitForTimeout(1300);
  ok('play tab, a puzzle open: it opens paused, the clock waits, and the difficulty chip still offers a new puzzle',tp.paused&&tp.cover&&tp.chip&&await q(t=>game.paused&&game.elapsed===t,tp.t),JSON.stringify(tp));
  await click('#app .play-paused [data-a="play-resume"].button');
  await page.waitForTimeout(1300);
  ok('play tab: Resume starts the clock',await q(t=>!game.paused&&game.elapsed>t,tp.t));
  // the clock keeps its time when you leave Play (it used to save only every 15s, so a quick trip lost it)
  await page.waitForTimeout(2600);
  const tLeave=await q(()=>game.elapsed);
  await click('header [data-a="home"]');
  ok('play: leaving Play saves the game with its clock',await q(t=>__sg.progress().sessions[game.key].elapsed>=t,tLeave),JSON.stringify(await q(()=>[game.elapsed,__sg.progress().sessions[game.key].elapsed])));
  await click('header [data-a="play"]');
  ok('play tab: leaving and coming back pauses it again, with the clock where it was and the same game in memory',await q(t=>game.paused&&!!document.querySelector('#app .play-paused')&&game.elapsed>=t&&__sg.progress().sessions[game.key].elapsed===game.elapsed,tLeave)&&await q(()=>{const g=game;action('home');action('play');return game===g}));
  await click('#app .play-paused [data-a="play-resume"].button');
  // Number pad: a 3x3 column beside the desktop board, two rows of 44px keys below it on the phone.
  const padGeo=await q(()=>{const r=s=>document.querySelector('#app '+s).getBoundingClientRect();const b=r('.board-frame'),p=r('.pad'),t=r('.tools'),k=[...document.querySelectorAll('#app .pad button')].map(e=>e.getBoundingClientRect());
    return {right:p.left>=b.right&&p.top>=b.top,below:p.top>=b.bottom,topAligned:Math.abs(t.top-b.top)<=1&&t.bottom<=p.top,above:t.bottom<=p.top,rows:new Set(k.map(e=>Math.round(e.top))).size,minKey:Math.min(...k.map(e=>Math.min(e.width,e.height))),
      tools:[...document.querySelectorAll('#app .play-tools button')].filter(e=>e.offsetParent).map(e=>e.getAttribute('aria-label')||e.innerText.trim()),minTool:Math.min(...[...document.querySelectorAll('#app .play-tools button')].filter(e=>e.offsetParent).map(e=>{const x=e.getBoundingClientRect();return Math.min(x.width,x.height)}))}});
  if(tag==='desktop')ok('play on desktop: number pad is a 3x3 grid (the eraser row under it) right of the board, Notes, Erase, Undo and Redo above it',padGeo.right&&padGeo.above&&padGeo.rows===4&&padGeo.minKey>=44&&padGeo.tools.join()==='Notes,Erase,Undo,Redo'&&padGeo.minTool>=44,JSON.stringify(padGeo));
  else ok('play on phone: number pad below the board; Notes, Erase, Undo, Redo and Hint in one row',padGeo.below&&!padGeo.right&&padGeo.rows===2&&padGeo.minKey>=44&&padGeo.tools.join()==='Notes,Erase,Undo,Redo,Hint'&&padGeo.minTool>=44,JSON.stringify(padGeo));
  if(tag==='phone')ok('play on phone: the coach card is gone, Hint fits on screen without scrolling',await q(()=>{const h=[...document.querySelectorAll('#app [data-a="hint"]')].find(e=>e.offsetParent);return !document.querySelector('#app .play-coach')?.offsetParent&&!!h&&h.getBoundingClientRect().bottom<=innerHeight}));
  if(tag==='desktop'){
    await page.setViewportSize({width:1280,height:800});
    ok('play at 1280x800: everything fits without scrolling',await q(()=>document.documentElement.scrollHeight<=innerHeight&&document.documentElement.scrollWidth<=innerWidth),await q(()=>document.documentElement.scrollHeight+'x'+document.documentElement.scrollWidth));
    await page.setViewportSize({width:w,height:h});
    // Notes, Erase, Undo and Redo: two by two, each wide enough for its icon and word with room to spare
    const tl=await q(()=>[...document.querySelectorAll('#app .play-tools button')].filter(e=>e.offsetParent).map(e=>{const r=e.getBoundingClientRect(),kids=[...e.children].map(c=>c.getBoundingClientRect()).filter(k=>k.width);const l=Math.min(...kids.map(k=>k.left)),rr=Math.max(...kids.map(k=>k.right));return {w:Math.round(r.width),side:Math.round(Math.min(l-r.left,r.right-rr))}}));
    ok('play on desktop: the tool buttons breathe (two by two, at least 12px either side of icon or key and word)',tl.length===4&&tl.every(t=>t.w>=90&&t.side>=12),JSON.stringify(tl));
  }else{
    ok('play on phone: no sideways scrolling',await q(()=>document.documentElement.scrollWidth<=innerWidth));
    // no strip: the board, a quiet line and the pad. Nothing below the board moves, whatever the coach says
    ok('play on phone: no coach strip and no idle words under the board (only the notes tip, until it’s used)',await q(()=>!document.querySelector('#app .play-strip')&&!/Tap a square|Stuck\?/.test(document.querySelector('#app .play-board').innerText)));
    const geo=()=>q(()=>{const r=s=>Math.round(document.querySelector('#app '+s).getBoundingClientRect().top+scrollY);return {line:r('.play-line'),pad:r('.play-board .pad'),tools:r('.play-tools')}});
    const shut=()=>q(()=>{playCloseSheet();render()});
    const seen={empty:await geo()};
    const right=await q(()=>{const g=game,i=cells.find(c=>!g.data.b[c]);clickCell(i);action('pad:'+g.solution[i]);return i});
    seen.placed=await geo();
    const whyRight=await q(()=>/Why is this digit here/.test(document.querySelector('#app .play-line').innerText));
    // phones: the coach talks on its line in the level row (HANDOFF 3.13 #1); its words open the sheet (More)
    const cline=()=>q(()=>{const l=document.querySelector('#app .play-cline');return {up:!!l?.querySelector('.pcl-text'),said:l?.querySelector('.play-sr')?.textContent,msg:game.message,next:l?.querySelector('.pcl-go')?.getAttribute('aria-label')||null,x:!!l?.querySelector('.pcl-x'),sheet:!!document.querySelector('.play-coach-sheet')}});
    await click('#app .play-line [data-a="why"]');
    const why=await cline();
    ok('play on phone: Why is this digit here? puts the reason on the coach line, with only the × (no next step), no sheet',why.up&&why.said===why.msg&&!why.next&&why.x&&!why.sheet,JSON.stringify(why));
    await click('#app .pcl-x');
    await click('#app .play-hint-tool');
    const h1=await cline();
    ok('play on phone: Hint puts the hint on the coach line, with the next step (Where?) right there, no sheet',h1.up&&h1.said===h1.msg&&/^Look for/.test(h1.msg)&&h1.next==='Where?'&&!h1.sheet,JSON.stringify(h1));
    // the words open the sheet: no Got it, the next step the one full-width button
    await click('#app .pcl-msg');
    const acts=await q(()=>{const s=document.querySelector('.play-coach-sheet'),b=[...s.querySelectorAll('.play-coach-acts .button')],t=s.querySelector('.play-coach-text').getBoundingClientRect();
      return {n:b.length,gotIt:!!s.querySelector('.play-coach-ok')||/Got it/.test(s.innerText),w:Math.round(b[0]?.getBoundingClientRect().width),text:Math.round(t.width),whole:s.querySelector('.play-coach-text').innerText===game.message}});
    ok('play on phone: the coach line\'s words open the Coach sheet: all of them, no Got it, the next step full width',acts.whole&&acts.n===1&&!acts.gotIt&&acts.w>=acts.text-1,JSON.stringify(acts));
    await shut();seen.hint1=await geo();
    await q(()=>{action('hint');action('hint')});
    const h3=await cline();
    ok('play on phone: Show me\'s next step on the line is Do it, no sheet of its own',h3.up&&h3.next==='Do it'&&!h3.sheet,JSON.stringify(h3));
    await click('#app .pcl-msg');
    const h3s=await q(()=>{const s=document.querySelector('.play-coach-sheet'),t=s?.querySelector('.play-coach-text');return {open:!!s,whole:!!t&&t.innerText===game.message&&t.scrollHeight<=t.clientHeight+1,legend:!!s?.querySelector('.legend'),next:s?.querySelector('[data-a="hint"]')?.innerText.trim()}});
    ok('play on phone: Show me reads whole in the sheet from the line, with the board key and Do it',h3s.open&&h3s.whole&&h3s.legend&&h3s.next==='Do it',JSON.stringify(h3s));
    await advance('.play-coach-sheet .play-close');
    ok('play on phone: closing the sheet keeps the coach’s marks on the board and its line up',await q(()=>!document.querySelector('.play-sheet')&&document.querySelectorAll('#app .play-board .cell.key,#app .play-board .scan-overlay rect').length>0&&!!document.querySelector('#app .pcl-text')));
    seen.hint3=await geo();
    const wrong=await q(()=>{const g=game,m=candidates(g.data.b),i=cells.find(c=>!g.data.b[c]&&values(m[c]).length>1);clickCell(i);action('pad:'+values(m[i]).find(n=>n!==g.solution[i]));return i});
    seen.wrong=await geo();
    const whyWrong=await q(()=>/Why is this digit here/.test(document.querySelector('#app .play-line').innerText));
    ok('play on phone: the line, pad and tools stay put (empty, digit placed, hint 1, hint 3, wrong digit)',Object.values(seen).every(x=>JSON.stringify(x)===JSON.stringify(seen.empty)),JSON.stringify(seen));
    ok('play on phone: "Why is this digit here?" for a right digit, not for a wrong one',whyRight&&!whyWrong);
    await q(()=>action('undo'));
    await page.setViewportSize({width:375,height:667});
    const se=await q(()=>({doc:document.documentElement.scrollHeight,H:innerHeight,tools:Math.round(document.querySelector('#app .play-tools').getBoundingClientRect().bottom),w:document.documentElement.scrollWidth}));
    ok('play at 375x667: board, line, pad and tools fit without scrolling',se.doc<=se.H&&se.tools<=se.H&&se.w<=375,JSON.stringify(se));
    await page.setViewportSize({width:w,height:h});
  }
  // laptop: the coach's words come under Hint, so a second click in the same place still lands on Hint
  if(tag==='desktop'){
    const still=await q(()=>{if(game.data.finished||game.mode!=='coach')return null;game.hint=0;game.shown=null;game.marks={};game.message='';render();const top=()=>Math.round(document.querySelector('#app .play-coach [data-a="hint"]').getBoundingClientRect().top);
      const a=top();action('hint');const b=top(),said=!!document.querySelector('#app .play-coach .play-coach-msg');action('hint');const c=top();return {a,b,c,said}});
    ok('coach card on desktop: Hint stays put when the coach’s message appears',!!still&&still.said&&still.a===still.b&&still.b===still.c,JSON.stringify(still));
  }
  // hints never get stuck (the coach talks in the side card on desktop, on its line in the level row on phones)
  let stuck=false;
  for(let k=0;k<60;k++){
    await click(await q(()=>document.querySelector('.play-sheet [data-a="hint"]')?'.play-sheet [data-a="hint"]':'#app :is(.play-hint-tool,.pcoach-go):visible'));
    // the coach's own words (the laptop card's resting line, Stuck? I can point you…, is not a message)
    const msg=await q(()=>game.message||'');
    if(/stuck|can’t find|doesn’t add up|hidden a possibility/i.test(msg)){stuck=msg;break}
    if(await q(()=>!!game.data.finished))break;
  }
  ok('free play: coach hints run without getting stuck',!stuck,stuck);
  await q(()=>{playCloseSheet();render()});
  // vision 2 (Round 6): the coach's words first, then the sun next-step button under them, as in the still
  if(tag==='desktop')ok('coach card on desktop: the message straight on the card above the next-step button, no how-to line',await q(()=>{const c=document.querySelector('#app .play-coach');if(!c)return !!game.data.finished;const m=c.querySelector('.play-coach-msg'),b=c.querySelector('[data-a="hint"]');
    return !c.querySelector('.notice')&&!/Tap a square/.test(c.innerText)&&!!m&&m.getBoundingClientRect().bottom<=b.getBoundingClientRect().top}));
  if(tag==='phone')ok('play on phone: a hint shows on the coach line, not in a sheet',await q(()=>{if(game.data.finished)return true;game.hint=0;game.shown=null;game.message='';game.marks={};render();action('hint');const l=document.querySelector('#app .play-cline');const r=!document.querySelector('.play-coach-sheet')&&!!game.message&&l?.querySelector('.play-sr')?.textContent===game.message&&!document.querySelector('#app .play-strip');action('play-coach-hide');return r}));
  // the New puzzle sheet: mode, four difficulties saying what each needs
  await click('#app .play-level');
  const lvSheet=await q(()=>({open:!!document.querySelector('.play-sheet[role="dialog"]'),text:document.querySelector('.play-sheet')?.innerText||''}));
  ok('new puzzle sheet: mode and the four difficulties with what each needs',lvSheet.open&&['With a coach','On my own','Easy','Singles only','Medium','Needs pointing, box/line, pairs, triples or quads','Hard','Needs Skyscraper, Kite, Coloring, Swordfish or Empty Rectangle','Expert','Needs XY-Wing, XYZ-Wing or W-Wing'].every(x=>lvSheet.text.includes(x)),lvSheet.text);
  await click('.play-sheet [data-a="play-pick:1"]');
  ok('new puzzle sheet: picking another difficulty says Start Medium puzzle, with no small print',await q(()=>/Start Medium puzzle/.test(document.querySelector('.play-sheet .play-primary')?.innerText)&&!document.querySelector('.play-sheet .play-note')&&!/saved|replaces/.test(document.querySelector('.play-sheet').innerText)));
  ok('new puzzle sheet: Tab and Shift+Tab stay inside the sheet',await trap('.play-sheet'));
  // the timer stops while the sheet is open
  const t0=await q(()=>game.elapsed);await page.waitForTimeout(2300);
  ok('new puzzle sheet: the timer stops while it’s open',await q(t=>game.elapsed===t,t0));
  // the mode is for the next new puzzle: picking it and closing leaves the open puzzle as it was
  await click('.play-sheet [data-a="play-mode:free"]');await click('.play-sheet [data-a="play-close"]');
  ok('new puzzle sheet: a mode picked but not started leaves the open puzzle coached',await q(()=>game.mode==='coach'&&__sg.progress().play.mode==='coach'&&[...document.querySelectorAll('#app [data-a="hint"]')].some(e=>e.offsetParent)));
  await click('#app .play-level');
  ok('new puzzle sheet: the open puzzle’s difficulty: the button says Replace my Easy puzzle',await q(()=>document.querySelector('.play-sheet .play-primary')?.innerText.trim()==='Replace my Easy puzzle'&&!document.querySelector('.play-sheet .play-note')&&document.querySelector('.play-sheet [data-a="play-mode:coach"]').getAttribute('aria-checked')==='true'));
  const easy0=await q(()=>game.key);
  await click('.play-sheet [data-a="play-start"]');
  ok('new puzzle: the next Easy puzzle, a new board',await q(k=>!document.querySelector('.play-sheet')&&game.key!==k&&game.L===0&&game.s===1&&game.data.b.every((n,i)=>n===game.given[i]),easy0));
  // the coach's marks win over the selection: no row, column or box tint while they show
  const quiet=await q(()=>{const i=cells.find(c=>!game.data.b[c]);clickCell(i);const before=document.querySelectorAll('#app .play-board .cell.peer').length;action('hint');action('hint');
    const r={before,after:document.querySelectorAll('#app .play-board .cell.peer').length,ring:!!document.querySelector('#app .play-board [data-cell="'+i+'"].sel-ring'),marks:document.querySelectorAll('#app .play-board .cell.key,#app .play-board .scan-overlay rect').length+(game.marks.outline?.length||0)};
    action('undo');game.hint=0;game.shown=null;game.message='';game.marks={};playUi.sheet=null;render();return r});
  ok('hints: while the coach’s marks show, the selection’s row, column and box tints step aside',quiet.before>0&&quiet.after===0&&quiet.ring&&quiet.marks>0,JSON.stringify(quiet));
  // a wrong digit with Show mistakes on: red and a little shake, then the coach points it out
  const wrongCell=await q(()=>{const g=game,m=candidates(g.data.b);const i=cells.find(c=>!g.data.b[c]&&values(m[c]).length>1);return [i,values(m[i]).find(n=>n!==g.solution[i])]});
  await cell(wrongCell[0]);await pad(wrongCell[1]);
  ok('play: a wrong digit turns red and shakes',await q(i=>{const c=document.querySelector('#app .play-board [data-cell="'+i+'"]');return c.classList.contains('bad')&&c.classList.contains('play-shake')&&game.data.mistakes===1},wrongCell[0]));
  await click('#app [data-a="hint"]:visible');
  ok('free play: wrong digit is pointed out by the coach',await q(()=>/isn’t right/.test(document.body.innerText)&&!!document.querySelector('#app .cell.bad')));
  await q(()=>{playCloseSheet();render()});
  await click('#app [data-a="undo"]');
  // a digit with all nine placed grays out (dashed, switched off, no counts)
  const full=await q(()=>{const g=game,d=[1,2,3,4,5,6,7,8,9].find(n=>g.data.b.filter(x=>x===n).length<9);for(const i of cells)if(!g.data.b[i]&&g.solution[i]===d){clickCell(i);action('pad:'+d)}
    const k=document.querySelector('#app [data-a="pad:'+d+'"]'),cs=getComputedStyle(k);return {d,disabled:k.disabled,cls:k.classList.contains('pad-full'),text:k.textContent,dashed:cs.borderStyle==='dashed',shadow:cs.boxShadow==='none'}});
  ok('pad: a digit with all nine placed is switched off but keeps its look (vision 2: no dimming, no dashes), with no count',full.disabled&&full.cls&&full.text===String(full.d)&&!full.dashed&&!full.shadow,JSON.stringify(full));
  // its digit still reads: at least 3:1 against its key, in light and dark
  const ratio=await q(d=>{const k=document.querySelector('#app [data-a="pad:'+d+'"]'),out={};const lum=c=>{const v=c.match(/[\d.]+/g).map(Number),[r,g,b]=(c.startsWith('color(')?v.slice(0,3):v.slice(0,3).map(x=>x/255)).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
    for(const th of ['light','dark']){document.documentElement.dataset.theme=th;const cs=getComputedStyle(k),a=lum(cs.color),b=lum(cs.backgroundColor);out[th]=+((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toFixed(2)}render();return out},full.d);
  ok('pad: a finished digit is at least 3:1 against its key in light and dark',ratio.light>=3&&ratio.dark>=3,JSON.stringify(ratio));
  // press and hold a digit: a note, without switching to Notes
  ok('pad: the notes tip shows on the first puzzle'+(tag==='desktop'?' (desktop: press N, with N and ⌫ on Notes and Erase)':' (press and hold, under the board)'),await q(t=>{game.selected=-1;game.message='';render();const caps=['note-mode','erase'].map(a=>document.querySelector('#app [data-a="'+a+'"] .play-kbd')).map(k=>k?.offsetParent?k.textContent:'').join();
    const tip=[...document.querySelectorAll('#app .play-line-tip span')].filter(e=>e.offsetParent).map(e=>e.innerText).join();
    return !/Keys:/.test(document.querySelector('#app .play-board').innerText)&&(t==='desktop'?tip==='Tip: press N to switch to notes.'&&caps==='N,⌫':tip==='Tip: press and hold a digit to add a note.'&&caps===',')},tag));
  const hold=await q(()=>{const g=game,i=cells.find(c=>!g.data.b[c]&&values(candidates(g.data.b)[c]).some(d=>!(g.data.notes[c]&bit(d))&&g.data.b.filter(x=>x===d).length<9));const d=values(candidates(g.data.b)[i]).find(d=>!(g.data.notes[i]&bit(d))&&g.data.b.filter(x=>x===d).length<9);return [i,d]});
  await cell(hold[0]);
  await page.locator('#app [data-a="pad:'+hold[1]+'"]').hover();await page.mouse.down();await page.waitForTimeout(600);await page.mouse.up();
  ok('pad: press and hold a digit adds it as a note, stays in digit mode',await q(([i,d])=>!game.data.b[i]&&!!(game.data.notes[i]&bit(d))&&!game.noteMode&&__sg.progress().play.tip===true&&!document.querySelector('#app .play-line-tip'),hold));
  await pad(hold[1]);
  ok('pad: a plain tap still places the digit',await q(([i,d])=>game.data.b[i]===d,hold));
  await click('#app [data-a="undo"]');await click('#app [data-a="redo"]');
  ok('tools: Undo then Redo puts the digit back',await q(([i,d])=>game.data.b[i]===d,hold));
  // ---------- retap, Undo and the wrong-digit count, Erase, matching digits on note entry, keys, Show me notes, the toast ----------
  await q(()=>{game.selected=-1;game.noteMode=false;game.hint=0;game.shown=null;game.marks={};game.message='';playUi.sheet=null;render()});
  {const r=await q(()=>{const g=game,i=cells.find(c=>!g.data.b[c]);clickCell(i);action('pad:'+g.solution[i]);const placed=g.data.b[i]===g.solution[i];action('pad:'+g.solution[i]);const cleared=!g.data.b[i];action('undo');return {placed,cleared,back:g.data.b[i]===g.solution[i]}});
   ok('play: tapping the digit a square holds clears it, and Undo brings it back',r.placed&&r.cleared&&r.back,JSON.stringify(r))}
  ok('play: Undo doesn’t wipe the wrong-digit count',await q(()=>{const g=game,m=candidates(g.data.b),i=cells.find(c=>!g.data.b[c]&&values(m[c]).length>1);const before=g.data.mistakes;clickCell(i);action('pad:'+values(m[i]).find(n=>n!==g.solution[i]));const after=g.data.mistakes;action('undo');return after===before+1&&g.data.mistakes===before+1&&!g.data.b[i]&&__sg.progress().sessions[g.key].data.mistakes===before+1}));
  ok('play: Erase looks off on an empty square and a given, is on with notes, and clears them',await q(()=>{const g=game,i=cells.find(c=>!g.data.b[c]&&!g.data.notes[c]),gi=cells.find(c=>g.given[c]),off=()=>document.querySelector('#app [data-a="erase"]').disabled;
    clickCell(i);const empty=off();clickCell(gi);const given=off();clickCell(i);action('note-mode');action('pad:'+values(candidates(g.data.b)[i])[0]);action('note-mode');const on=!off();action('erase');return empty&&given&&on&&!g.data.notes[i]&&off()}));
  ok('play: writing a note lights up every placed copy of that digit, and only that digit',await q(()=>{const g=game,c=candidates(g.data.b),i=cells.find(x=>!g.data.b[x]&&values(c[x]).some(d=>g.data.b.includes(d)));const d=values(c[i]).find(d=>g.data.b.includes(d));
    clickCell(i);action('note-mode');action('pad:'+d);const lit=[...document.querySelectorAll('#app .play-board .cell.match')].map(e=>+e.dataset.cell),want=cells.filter(x=>g.data.b[x]===d);action('note-mode');action('undo');
    return lit.length===want.length&&want.every(x=>lit.includes(x))}));
  // Notes: the pencil and its word, solid yellow when on; lit pad keys yellow with dark ink, readable in both themes
  {const n=await q(t=>{const g=game,i=cells.find(c=>!g.data.b[c]&&values(candidates(g.data.b)[c]).length>1);clickCell(i);action('note-mode');const d=values(candidates(g.data.b)[i])[0];action('pad:'+d);
    const probe=document.body.appendChild(document.createElement('i'));probe.style.background='var(--c2)';
    const still=document.head.appendChild(document.createElement('style'));still.textContent='*{transition:none!important}';
    const lum=c=>{const v=c.match(/[\d.]+/g).map(Number),[r,gg,b]=v.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*r+.7152*gg+.0722*b};
    const out={};for(const th of ['light','dark']){document.documentElement.dataset.theme=th;const k=getComputedStyle(document.querySelector('#app .play-board .pad [data-a="pad:'+d+'"]')),nb=getComputedStyle(document.querySelector('#app [data-a="note-mode"]'));probe.style.color='var(--blue-fill)';const blue=getComputedStyle(probe).color;const a=lum(k.color),b=lum(k.backgroundColor);
      out[th]={ratio:+((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toFixed(2),keyYellow:k.backgroundColor===getComputedStyle(probe).backgroundColor,notesBlue:nb.backgroundColor===blue&&nb.color==='rgb(255, 255, 255)'}}
    probe.remove();still.remove();const word=document.querySelector('#app [data-a="note-mode"] .play-notes-word').offsetParent!==null;action('pad:'+d);action('note-mode');render();return {...out,word}},tag);
   ok('play: Notes on is blue with white words (vision 2), and lit pad keys are yellow with dark ink (4.5:1) in light and dark',['light','dark'].every(t=>n[t].ratio>=4.5&&n[t].keyYellow&&n[t].notesBlue),JSON.stringify(n));
   ok('play: Notes shows its word '+(tag==='phone'?'under the pencil on phones':'beside its key on desktop'),n.word)}
  // Notes on: the whole pad changes; every unlit key looks like a note (paper, smaller gray digit, dashed gray border,
  // flat) and the lit keys stay solid yellow. Notes off, the pad is as it was.
  {const n=await q(()=>{const g=game,i=cells.find(c=>!g.data.b[c]&&values(candidates(g.data.b)[c]).length>1);clickCell(i);const d=values(candidates(g.data.b)[i])[0];
    const still=document.head.appendChild(document.createElement('style'));still.textContent='*{transition:none!important}';
    const col=v=>{const e=document.body.appendChild(document.createElement('i'));e.style.color=v;const c=getComputedStyle(e).color;e.remove();return c};
    const padEl=()=>document.querySelector('#app .play-board .pad'),key=k=>getComputedStyle(padEl().querySelector('[data-a="pad:'+k+'"]'));
    const u=digits.find(k=>k!==d&&!padEl().querySelector('[data-a="pad:'+k+'"]').disabled);
    const was=document.documentElement.dataset.theme,out={};
    for(const th of ['light','dark']){document.documentElement.dataset.theme=th;
      const off=key(u),offSize=parseFloat(off.fontSize),offClass=padEl().classList.contains('pad-notes-on'),offStyle=off.borderTopStyle,offShadow=off.boxShadow;
      action('note-mode');action('pad:'+d);
      const k=key(u),lit=key(d),size=parseFloat(k.fontSize)/offSize;
      out[th]={offClass,offStyle,offShadow:offShadow!=='none',on:padEl().classList.contains('pad-notes-on'),dashed:k.borderTopStyle==='dashed',size:+size.toFixed(2),weight:k.fontWeight,flat:k.boxShadow==='none',
        gray:k.color===col('var(--bd-mine)'),paper:k.backgroundColor===col('var(--surface)'),border:k.borderTopStyle==='none'||parseFloat(k.borderTopWidth)===0,
        litYellow:lit.backgroundColor===col('var(--c2)')&&lit.boxShadow!=='none'};
      action('pad:'+d);action('note-mode');out[th].offAgain=!padEl().classList.contains('pad-notes-on')&&key(u).borderTopStyle===offStyle&&parseFloat(key(u).fontSize)===offSize}
    document.documentElement.dataset.theme=was;still.remove();render();return out});
   ok('play: Notes on puts pad-notes-on on the pad, and off takes it away',['light','dark'].every(t=>!n[t].offClass&&n[t].on&&n[t].offAgain),JSON.stringify(n));
   ok('play: Notes on, unlit keys look like notes (vision 2: a smaller digit in your blue, no border), lit keys stay yellow, in light and dark',
     ['light','dark'].every(t=>{const x=n[t];return x.offShadow&&!x.dashed&&x.size>=.6&&x.size<=.78&&x.gray&&x.paper&&x.border&&x.litYellow}),JSON.stringify(n))}
  {// hover looks only on devices that hover: every rule with :hover in app.css sits inside @media(hover:hover)
   const css=fs.readFileSync(path.join(root,'css/app.css'),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');const stack=[],loose=[];let from=0,n=0;
   for(let k=0;k<css.length;k++){const c=css[k];if(c==='{'){const pre=css.slice(from,k).trim();stack.push(pre);if(!pre.startsWith('@')&&pre.includes(':hover')){n++;if(!stack.some(s=>/^@media.*hover:\s*hover/.test(s)))loose.push(pre)}from=k+1}else if(c==='}'){stack.pop();from=k+1}else if(c===';')from=k+1}
   ok('app-wide: every hover look is inside @media (hover:hover), so a tapped button never keeps it',n>20&&!loose.length,n+' '+loose.join(' | '))}
  {const i=await q(()=>{game.selected=-1;render();return cells.find(c=>!game.data.b[c])});
   await cell(i);await page.keyboard.press(String(await q(i=>game.solution[i],i)));
   await page.keyboard.press('Control+z');const u1=await q(i=>!game.data.b[i],i);
   await page.keyboard.press('Meta+Shift+z');const r1=await q(i=>game.data.b[i]===game.solution[i],i);
   await page.keyboard.press('Meta+z');
   ok('play: Ctrl+Z and Cmd+Z undo, Shift+Cmd+Z redoes',u1&&r1&&await q(i=>!game.data.b[i],i))}
  ok('play, full notes: Show me fills notes only in the move’s squares, keeps your own notes elsewhere, and (notes not all written) words the reason by digits',await q(()=>{const g=game;
    const own0=cells.filter(c=>!g.data.b[c]).slice(0,4);for(const j of own0)g.data.notes[j]=bit(values(candidates(g.data.b)[j])[0]);
    g.hint=0;g.shown=null;g.marks={};giveHint();giveHint();giveHint();render();
    const mv=g.shown,mc=new Set([...mv.key,...mv.cut.map(c=>c[0]),...(mv.put?[mv.put[0]]:[])]);
    const shown=[...document.querySelectorAll('#app .play-board .notes')].map(n=>+n.closest('.cell').dataset.cell),own=own0.filter(c=>!mc.has(c));
    const r=own.length>0&&shown.every(c=>mc.has(c)||own.includes(c))&&own.every(c=>shown.includes(c))&&!/\bnotes?\b/i.test(g.message);
    for(const j of own0)g.data.notes[j]=0;g.hint=0;g.shown=null;g.marks={};g.message='';playUi.sheet=null;render();return r}));
  ok('play: with auto-notes on, erasing a note it can’t prove shows a short note that floats (nothing moves)',await q(()=>{const g=game;progress.prefs.auto=true;render();const i=cells.find(c=>!g.data.b[c]&&values(logicalNotes(g)[c]).length>1);clickCell(i);g.noteMode=true;
    const top=Math.round(document.querySelector('#app .play-board .pad').getBoundingClientRect().top);action('pad:'+g.solution[i]);const t=document.querySelector('#app .play-toast');
    const r=!!t&&t.innerText==='No pattern rules that note out yet.'&&Math.round(document.querySelector('#app .play-board .pad').getBoundingClientRect().top)===top&&!game.message;g.noteMode=false;progress.prefs.auto=false;render();return r}));
  await page.waitForTimeout(4100);
  ok('play: the short note fades away by itself',await q(()=>!document.querySelector('#app .play-toast')));
  // ---------- review fixes: the toast under the board, the clock with the coach, the coach sheet, stale note lights, Hint looks, shortcuts, focus ----------
  const calm=()=>q(()=>{scrollTo(0,0);game.selected=-1;game.noteMode=false;game.hint=0;game.shown=null;game.marks={};game.message='';playUi.sheet=null;playToastState.value=null;progress.prefs.auto=false;render()});
  await calm();
  for(const w of tag==='phone'?[320,375,390]:[0]){
    if(w)await page.setViewportSize({width:w,height:w===390?844:667});
    // phones: Play's compact header (polish 3) stands in for the top bar; it must fit the same way
    if(w===320&&await q(()=>document.documentElement.classList.contains('gs-playhead'))){const hd=await q(()=>{const bar=document.querySelector('#app .play-bar'),gear=document.querySelector('#app .play-bar .ph-gear').getBoundingClientRect();
      return {doc:document.documentElement.scrollWidth,inner:Math.round(bar.getBoundingClientRect().right),items:['.ph-back','.play-level','.ph-gear','.play-pause'].map(s=>Math.round(bar.querySelector(s).getBoundingClientRect().right)),set:Math.round(gear.width)}});
      ok('Play header at 320: back, the difficulty, Settings and pause all fit (no sideways scroll)',hd.doc===320&&hd.items.every(r=>r<=hd.inner+1)&&hd.set>=44,JSON.stringify(hd))}
    else if(w===320){const hd=await q(()=>{const wr=document.querySelector('.top .wrap'),cs=getComputedStyle(wr),inner=wr.getBoundingClientRect().right-parseFloat(cs.borderRightWidth)-parseFloat(cs.paddingRight);
      return {doc:document.documentElement.scrollWidth,inner:Math.round(inner),items:['.brand','.nav','.top .settings-btn'].map(s=>Math.round(document.querySelector(s).getBoundingClientRect().right)),set:Math.round(document.querySelector('.top .settings-btn').getBoundingClientRect().width)}});
      ok('header at 320: the brand, Learn/Play and Settings all fit (no sideways scroll)',hd.doc===320&&hd.items.every(r=>r<=hd.inner+1)&&hd.set>=40,JSON.stringify(hd))}
    const t=await q(()=>{const g=game;progress.prefs.auto=true;render();const i=cells.find(c=>!g.data.b[c]&&values(logicalNotes(g)[c]).length>1);clickCell(i);g.noteMode=true;action('pad:'+g.solution[i]);
      const el=document.querySelector('#app .play-toast'),r=el.getBoundingClientRect(),b=document.querySelector('#app .play-board .board').getBoundingClientRect(),cs=getComputedStyle(el);
      const out={text:el.innerText,top:Math.round(r.top),boardBottom:Math.round(b.bottom),lines:Math.round((el.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom))/parseFloat(cs.lineHeight))};
      g.noteMode=false;progress.prefs.auto=false;playToastState.value=null;render();return out});
    ok('play'+(w?' at '+w:'')+': the auto-notes note is one short line'+(w?', under the board (never over it)':''),t.text==='No pattern rules that note out yet.'&&(!w||t.top>=t.boardBottom&&t.lines===1),JSON.stringify(t));
    // every tool shows its word (Notes and Redo too, like Erase and Undo), inside its button, even the long Show me
    const tw=await q(()=>{const fit=()=>[...document.querySelectorAll('#app .play-tools .play-tool')].filter(e=>e.offsetParent).map(e=>{const s=e.querySelector('span'),r=e.getBoundingClientRect(),sr=s&&s.offsetParent?s.getBoundingClientRect():null;
      return {word:sr?s.innerText:'',fits:!!sr&&sr.left>=r.left+2&&sr.right<=r.right-2}});
      const a=fit(),h=game.hint;game.hint=2;render();const b=fit();game.hint=h;render();return {a,b}});
    ok('play'+(w?' at '+w:'')+': every tool shows its word (Notes and Redo too) and it fits, even Show me',['Notes','Erase','Undo','Redo'].every(x=>tw.a.some(t=>t.word===x))&&[...tw.a,...tw.b].every(t=>t.fits),JSON.stringify(tw));
  }
  if(tag==='phone'){
    await page.setViewportSize({width:195,height:422});await page.waitForTimeout(200);
    const z=await q(()=>({doc:document.documentElement.scrollWidth,gear:Math.round([...document.querySelectorAll('.settings-btn')].find(b=>b.checkVisibility()).getBoundingClientRect().right)}));
    ok('play at 200% zoom (195px): the header and the game fit, no sideways scroll',z.doc<=195&&z.gear<=195,JSON.stringify(z));
  }
  if(tag==='phone')await page.setViewportSize({width:390,height:844});
  await calm();
  // the clock runs while the coach talks (on a phone: its line, and the Coach sheet from More); the New puzzle sheet
  // still stops it
  {await q(()=>{action('hint');if(playPhone()&&game.message)action('play-coach-more')});const a=await q(()=>game.elapsed);await page.waitForTimeout(1600);
   ok('play: the clock keeps running while the coach talks'+(tag==='phone'?' (Coach sheet open)':''),await q(([a,ph])=>game.elapsed>a&&(!ph||!!document.querySelector('.play-coach-sheet')),[a,tag==='phone']))}
  if(tag==='phone'){
    const sh=await q(()=>({line:document.querySelector('#app .play-line').innerText,scrim:getComputedStyle(document.querySelector('.play-scrim')).backgroundColor}));
    ok('play on phone: while the sheet shows the hint, the line under the board doesn’t offer it again',!/Read the hint/.test(sh.line),sh.line);
    ok('play on phone: nothing dims the board behind the Coach sheet',sh.scrim==='rgba(0, 0, 0, 0)',sh.scrim);
    // a short phone: the squares the coach means scroll up above the sheet
    await calm();await page.setViewportSize({width:375,height:667});
    const low=await q(()=>{const g=game;for(let k=0;k<200&&!g.data.finished;k++){giveHint();const M=g.marks||{},at=[...(M.key||[]),...(M.answer||[])];if(g.hint>=3&&at.length&&Math.max(...at.map(i=>i/9|0))>=7){playCoachOpen();action('play-coach-more');return at}}return null});
    await page.waitForTimeout(800);
    const rv=low&&await q(at=>{const s=document.querySelector('.play-coach-sheet').getBoundingClientRect(),R=at.map(i=>document.querySelector('#app .play-board [data-cell="'+i+'"]').getBoundingClientRect());return {sheetTop:Math.round(s.top),bottom:Math.round(Math.max(...R.map(r=>r.bottom))),top:Math.round(Math.min(...R.map(r=>r.top))),y:scrollY}},low);
    // (with Play's compact header the board sits 74px higher: the squares can already be clear without a scroll)
    ok('play on a short phone (375×667): the coach’s squares sit above the Coach sheet (scrolled up if needed)',!!rv&&rv.bottom<=rv.sheetTop&&rv.top>=0,JSON.stringify(rv));
    // widening to a laptop closes the phone sheet (the card takes over)
    await page.setViewportSize({width:1280,height:800});await page.waitForTimeout(150);
    ok('play: widening to a laptop closes the Coach sheet',await q(()=>playUi.sheet!=='coach'&&!document.querySelector('.play-coach-sheet')));
    await page.setViewportSize({width:390,height:844});await calm();
    // focus goes back to what opened the sheet (the coach line's words); Read the hint puts focus on the line's words
    await click('#app .play-hint-tool');await click('#app .pcl-msg');await advance('.play-coach-sheet .play-close');
    const f1=await q(()=>document.activeElement?.matches('#app .pcl-msg'));
    await click('#app .pcl-x');await click('#app .play-line [data-a="play-coach"]');
    const f2=await q(()=>document.activeElement?.matches('#app .pcl-msg'));
    ok('play on phone: closing the Coach sheet hands focus back to the coach line, and Read the hint focuses the line',f1&&f2,JSON.stringify({f1,f2}));
    await calm();
  }
  ok('play: the note-entry match light goes when another square is picked, and on Undo',await q(()=>{const g=game,c=candidates(g.data.b),e=cells.filter(x=>!g.data.b[x]&&values(c[x]).some(d=>g.data.b.includes(d)));
    const lit=()=>!!document.querySelector('#app .play-board .cell.match'),d=values(c[e[0]]).find(d=>g.data.b.includes(d));
    clickCell(e[0]);g.noteMode=true;action('pad:'+d);const a=lit();clickCell(e[1]);clickCell(e[0]);const b=!g.hi&&!lit();
    action('pad:'+d);const c2=lit();action('undo');const u=!g.hi&&!lit();g.noteMode=false;render();return a&&b&&c2&&u}));
  {const e=await q(()=>{const g=game,c=candidates(g.data.b),i=cells.find(x=>!g.data.b[x]&&x%9<8&&values(c[x]).some(d=>g.data.b.includes(d)));clickCell(i);g.noteMode=true;action('pad:'+values(c[i]).find(d=>g.data.b.includes(d)));g.noteMode=false;render();return i});
   await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowLeft');
   ok('play: arrow keys to another square clear the note-entry match light',await q(i=>game.selected===i&&!game.hi&&!document.querySelector('#app .play-board .cell.match'),e));
   await q(()=>{action('undo')})}
  // phones: the Hint tool is paper with a yellow bulb. Laptops (vision 2, Round 6): Hint lives on the blue coach card
  // as a sun button with an ink bulb (HANDOFF 3.7 Coach card)
  ok('play: the Hint button is paper with a yellow bulb on phones, a sun button with an ink bulb on the laptop coach card',await q(tag=>{const b=[...document.querySelectorAll('#app [data-a="hint"]')].find(e=>e.offsetParent),pr=document.body.appendChild(document.createElement('i'));pr.style.color='var(--c2)';const y=getComputedStyle(pr).color;pr.style.color='var(--sun)';const sun=getComputedStyle(pr).color;pr.remove();
    if(!b)return false;const svg=getComputedStyle(b.querySelector('svg'));
    return tag==='desktop'?b.closest('.play-coach')&&getComputedStyle(b).backgroundColor===sun&&svg.stroke===getComputedStyle(b).color:getComputedStyle(b).backgroundColor!==y&&svg.fill===y},tag));
  ok('play: Undo shows its key hint (vision 2, 3.11), Redo none, their shortcuts in both tooltips',await q(()=>{const u=document.querySelector('#app [data-a="undo"]'),r=document.querySelector('#app [data-a="redo"]');
    return !!u.querySelector('kbd.v2-kbd')&&!r.querySelector('kbd')&&/^Undo \((⌘Z|Ctrl\+Z)\)$/.test(u.title)&&/^Redo \((⇧⌘Z|Ctrl\+Y)\)$/.test(r.title)}));
  {const i=await q(()=>{game.selected=-1;render();return cells.find(c=>!game.data.b[c])});
   await cell(i);await page.keyboard.press(String(await q(i=>game.solution[i],i)));await page.keyboard.press('Control+z');
   await page.keyboard.press('Meta+y');const m=await q(i=>!game.data.b[i],i);
   await page.keyboard.press('Control+y');
   ok('play: Ctrl+Y redoes; Cmd+Y is left to the browser',m&&await q(i=>game.data.b[i]===game.solution[i],i));
   await q(()=>action('undo'))}
  await calm();
  // finish (vision 2, Round 6): the whole window, Nice solve!, the time, hints and wrong digits in one line, and What you
  // used: one chip per technique from the solve log, with how often
  const solveAll=()=>q(()=>{const g=game;const left=cells.filter(i=>g.data.b[i]!==g.solution[i]);for(const i of left.slice(0,-1)){clickCell(i);action('pad:'+g.solution[i])}return left.at(-1)});
  let last=await solveAll();
  await cell(last);await pad(await q(i=>game.solution[i],last));
  const fin=await q(()=>{const f=document.querySelector('.play-finish');return {shown:!!f&&f.checkVisibility(),text:f?.innerText||'',chips:[...document.querySelectorAll('.play-techs li')].map(e=>e.innerText.replace(/\s+/g,' ').trim()),sub:f?.querySelector('.play-finish-sub')?.innerText||'',
    want:playUsed(game).map(([n,,k])=>pfinName(n,k)+' '+k),fixed:getComputedStyle(f).position}});
  ok('finish: Nice solve!, one line with the time, hints and wrong digits, and What you used chips from the solve log (with counts)',fin.shown&&/Nice solve!/.test(fin.text)&&/^\d\d:\d\d, .*hints?, .*wrong digits?\.$/.test(fin.sub)&&/What you used/i.test(fin.text)&&!/This puzzle needs|Techniques used/.test(fin.text)&&fin.chips.length>0&&JSON.stringify(fin.chips)===JSON.stringify(fin.want)&&/New Easy puzzle/.test(fin.text),JSON.stringify(fin));
  ok('finish: the solved board keeps no selection or coach tints',await q(()=>game.selected===-1)&&await tintsOn('#app .play-board')===0,String(await tintsOn('#app .play-board')));
  await feedbackLink('finish card','.play-finish .feedback-link','Play: Easy (solved)');
  ok('finish card: one button, New Easy puzzle (no Change difficulty)',await q(()=>[...document.querySelectorAll('.play-finish .button')].map(b=>b.innerText.trim()).join()==='New Easy puzzle'&&!/Change difficulty/.test(document.querySelector('.play-finish').innerText)));
  ok('finish: Undo and Redo are off, and Undo can’t un-solve the puzzle',await q(()=>{const u=document.querySelector('#app [data-a="undo"]'),r=document.querySelector('#app [data-a="redo"]');const n=__sg.progress().sessions[game.key].data.finished;action('undo');return u.disabled&&r.disabled&&!!game.data.finished&&game.data.finished===n}));
  // the finish fills the window on every width (phones scroll above New puzzle, which stays in view at its foot)
  if(tag==='phone')for(const [vw,vh] of [[390,844],[375,667],[320,568]]){
    await page.setViewportSize({width:vw,height:vh});await page.waitForTimeout(250);
    const lo=await q(()=>{const f=document.querySelector('.play-finish').getBoundingClientRect(),n=document.querySelector('.play-finish .play-primary').getBoundingClientRect();
      // a 568px-tall phone: New puzzle follows What you used, one scroll down (design fix S10)
      let btn=n.top>=0&&n.bottom<=innerHeight;const fin=document.querySelector('.play-finish');
      if(!btn&&innerHeight<=600){fin.scrollTop=fin.scrollHeight;const m=document.querySelector('.play-finish .play-primary').getBoundingClientRect();btn=m.top>=0&&m.bottom<=innerHeight;fin.scrollTop=0}
      return {top:Math.round(f.top),bottom:Math.round(f.bottom),W:Math.round(f.width),H:innerHeight,btn}});
    ok('finish on phone at '+vw+'x'+vh+': fills the window, New puzzle in view (at 568 tall, one scroll down)',lo.top===0&&lo.bottom===lo.H&&lo.W===vw&&lo.btn,JSON.stringify(lo));
  }
  if(tag==='phone'){await page.setViewportSize({width:w,height:h});await page.waitForTimeout(250)}
  ok('finish: covers the window ('+tag+'), no coach card under it',fin.fixed==='fixed'&&!(await q(()=>!!document.querySelector('#app .play-coach'))));
  await click('.play-finish-x');
  ok('finish: closing it shows the board, with a way back ('+tag+')',await q(()=>!document.querySelector('.play-finish')?.checkVisibility()&&/See results/.test(document.querySelector('#app .play-line')?.innerText||'')));
  await click('#app [data-a="play-show-done"]');
  // On my own: no hints anywhere, and the finish card shows only time and wrong digits
  await click('.play-finish-x');
  await click('#app .play-level');
  await click('.play-sheet [data-a="play-mode:free"]');
  await click('.play-sheet [data-a="play-start"]');
  ok('on my own: no Hint button and no coach',await q(()=>![...document.querySelectorAll('#app [data-a="hint"]')].some(e=>e.offsetParent)&&!document.querySelector('#app .play-coach')));
  ok('on my own: the game keeps its mode',await q(()=>game.mode==='free'&&__sg.progress().sessions[game.key].mode==='free'));
  if(tag==='desktop'){
    const mid=await q(()=>{const b=document.querySelector('#app .play-board .board-frame').getBoundingClientRect(),p=document.querySelector('#app .play-board .pad').getBoundingClientRect(),bar=document.querySelector('#app .play-bar').getBoundingClientRect(),W=document.documentElement.clientWidth;
      return {left:Math.round(b.left),right:Math.round(W-p.right),barLeft:Math.round(bar.left),barRight:Math.round(W-bar.right)}});
    ok('on my own on desktop: two panes (vision 2): the board on the left, the bar and pad lined up in the column on the right',mid.left>=90&&mid.barLeft>mid.left+400&&Math.abs(mid.barRight-mid.right)<=2,JSON.stringify(mid));
  }
  // picking With a coach in the sheet mid-game changes nothing until a new puzzle starts
  await click('#app .play-level');await click('.play-sheet [data-a="play-mode:coach"]');await click('.play-sheet [data-a="play-close"]');
  last=await solveAll();await cell(last);await pad(await q(i=>game.solution[i],last));
  ok('on my own: the finish card shows only the time and wrong digits (no hints, no techniques), and says on your own',await q(()=>{const f=document.querySelector('.play-finish');return !!f&&game.mode==='free'&&/wrong digit/.test(f.querySelector('.play-finish-sub').innerText)&&!/hint/i.test(f.innerText)&&/on your own/.test(f.innerText)&&!document.querySelector('.play-techs')&&!/Techniques|What you used/i.test(f.innerText)}));
  await click('.play-finish-x');
  await click('#app .play-level');await click('.play-sheet [data-a="play-close"]');
  // every difficulty: a new puzzle is the next one not played yet, shuffled, and its solve needs that difficulty's hardest technique
  const LEVEL_OF={2:0,3:0,5:1,6:1,7:1,8:1,9:2,10:2,14:2,15:2,21:2,16:2,11:3,20:3,17:3};
  for(const L of [1,2,3,0]){
    await click('#app .play-level');await click('.play-sheet [data-a="play-pick:'+L+'"]');
    if(L===1)await click('.play-sheet [data-a="play-mode:coach"]');
    await click('.play-sheet [data-a="play-start"]');
    const r=await q(L=>{const g=game,tr=trace(g.given);let h=2;for(const s of tr.steps)if(techRank[s.t]>techRank[h]||techRank[s.t]===techRank[h]&&logicOrder.indexOf(s.t)>logicOrder.indexOf(h))h=s.t;
      const [p,hardest]=playLibrary[['easy','medium','hard','expert'][L]][g.s%40];return {L:g.L,s:g.s,done:tr.done,h,hardest,shuffled:g.given.join('')!==p,givens:g.given.filter(Boolean).length===[...p].filter(c=>c!=='0').length,sol:solutions(g.given,2).length}},L);
    ok(`new ${['Easy','Medium','Hard','Expert'][L]} puzzle: shuffled, one solution, and the solve needs its hardest technique (${r.hardest})`,r.L===L&&r.done&&r.h===r.hardest&&LEVEL_OF[r.h]===L&&r.shuffled&&r.givens&&r.sol===1,JSON.stringify(r));
  }
  // a difficulty's open puzzle waits: going back offers to continue it
  const hardKey=await q(()=>`play:2:${__sg.progress().play.cur[2]}`);
  await click('#app .play-level');await click('.play-sheet [data-a="play-pick:2"]');
  ok('new puzzle sheet: an unfinished Hard puzzle can be continued',await q(()=>/Continue Hard puzzle/.test(document.querySelector('.play-sheet .play-primary')?.innerText||'')&&!!document.querySelector('.play-sheet [data-a="play-start"]')));
  ok('new puzzle sheet: the way to a new Hard puzzle says Replace my Hard puzzle',await q(()=>document.querySelector('.play-sheet [data-a="play-start"]')?.innerText.trim()==='Replace my Hard puzzle'&&!document.querySelector('.play-sheet .play-note')));
  await click('.play-sheet [data-a="play-go"]');
  ok('continue: the same Hard puzzle comes back',await q(k=>game.key===k,hardKey));
  await cell(await q(()=>cells.find(i=>!game.data.b[i])));await pad(await q(()=>game.solution[cells.find(i=>!game.data.b[i])]));
  const before=await q(()=>({key:game.key,b:game.data.b.join('')}));
  await page.reload();
  ok('reload: comes back to Play (no skill map), the puzzle paused',await q(()=>__sg.page==='play'&&!!game&&game.paused));
  await click('header [data-a="play"]');
  ok('reload: the open puzzle and its digits are still there',await q(x=>game.key===x.key&&game.data.b.join('')===x.b&&game.L===2,before));
  await click('#app .play-paused [data-a="play-resume"].button');
  // pause: tap the clock. The board is covered and its digits hidden, the pad and tools are off, the clock stops.
  const spot=()=>q(()=>{const r=s=>{const x=document.querySelector('#app '+s).getBoundingClientRect();return [Math.round(x.top+scrollY),Math.round(x.left),Math.round(x.width),Math.round(x.height)].join()};return {board:r('.board-frame'),pad:r('.play-board .pad'),tools:r('.play-tools'),bar:r('.play-bar')}});
  const run=await spot();
  ok('pause: the clock is a Pause button',await q(()=>{const b=document.querySelector('#app .play-timer');return b?.tagName==='BUTTON'&&/^Pause, \d+:\d{2}$/.test(b.getAttribute('aria-label'))}));
  await click('#app .play-pause');
  const ps=await q(()=>({paused:game.paused,cover:!!document.querySelector('#app .play-paused')?.checkVisibility(),title:document.querySelector('#app .play-paused')?.innerText||'',digits:[...document.querySelectorAll('#app .board .cell')].filter(c=>c.textContent.trim()).length,
    pad:[...document.querySelectorAll('#app .play-board .pad button')].every(b=>b.disabled),tools:[...document.querySelectorAll('#app .play-tools button')].every(b=>b.disabled),label:document.querySelector('#app .play-pause').getAttribute('aria-label'),t:game.elapsed}));
  ok('pause: Paused covers the board, no digits or notes show, the pad and tools are off, the chip says Resume',ps.paused&&ps.cover&&/Paused/.test(ps.title)&&/Resume/.test(ps.title)&&ps.digits===0&&ps.pad&&ps.tools&&/^Resume, \d+:\d{2}$/.test(ps.label),JSON.stringify(ps));
  ok('pause: nothing moves',JSON.stringify(await spot())===JSON.stringify(run),JSON.stringify([run,await spot()]));
  await q(()=>action('pad:5'));await page.keyboard.press('5');
  await page.waitForTimeout(2300);
  ok('pause: the clock stops and the board takes no digits',await q(([t,b])=>game.elapsed===t&&game.data.b.join('')===b,[ps.t,before.b]));
  ok('pause: pausing saves the game, clock included',await q(t=>{const q=__sg.progress().sessions[game.key];return q.paused===true&&q.elapsed===t},ps.t));
  await page.reload();await click('header [data-a="play"]');
  ok('pause: after a reload the clock is where it stopped',await q(t=>game.elapsed===t,ps.t));
  ok('pause: a paused game is still paused after a reload',await q(()=>game.paused&&!!document.querySelector('#app .play-paused')));
  await page.keyboard.press('Escape');
  ok('pause: Escape resumes',await q(()=>!game.paused&&!document.querySelector('#app .play-paused')));
  await click('#app .play-pause');await click('#app .play-paused [data-a="play-resume"].button');
  ok('pause: Resume carries on, focus back on the clock',await q(()=>!game.paused&&document.activeElement?.matches('#app .play-pause')));
  await page.waitForTimeout(2200);
  {const tr=await q(()=>game.elapsed);await page.reload();await click('header [data-a="play"]');
   ok('reload while the clock runs: the time so far is kept (saved as the page goes)',await q(t=>game.elapsed>=t,tr),JSON.stringify([tr,await q(()=>game.elapsed)]));
   await click('#app .play-paused [data-a="play-resume"].button')}
  await click('#app .play-pause');await page.mouse.click(...await q(()=>{const r=document.querySelector('#app .play-paused').getBoundingClientRect();return [r.left+20,r.top+20]}));
  ok('pause: tapping the cover resumes',await q(()=>!game.paused));
  await click('#app .play-pause');await click('#app .play-pause');
  ok('pause: tapping the clock again resumes',await q(()=>!game.paused&&!document.querySelector('#app .play-paused')));
  await q(()=>{progress.prefs.timer=false;render()});
  ok('pause: with the timer hidden, a small pause button takes its place',await q(()=>!document.querySelector('#app .play-timer')&&/^Pause, \d+:\d{2}$/.test(document.querySelector('#app .play-pause-solo')?.getAttribute('aria-label'))));
  await q(()=>{progress.prefs.timer=true;save();render()});
  // a game saved before modes were kept per game: coached if it used a hint, otherwise the mode in use
  const legacy=async(hints,mode)=>{await q(([hints,mode])=>{const raw=JSON.parse(localStorage.getItem('stillgrid-training')),k=game.key;delete raw.sessions[k].mode;raw.sessions[k].data.hints=hints?[{t:2,tier:1}]:[];raw.play.mode=mode;localStorage.setItem('stillgrid-training',JSON.stringify(raw));game=null},[hints,mode]);await page.reload();await click('header [data-a="play"]');return q(()=>game.mode)};
  ok('old saves: a game with hints is coached, one without takes the mode in use',await legacy(true,'free')==='coach'&&await legacy(false,'free')==='free');
  noErrors('free play');

  // ---------- Corner and center marks: the two lessons, and Play's Note style ----------
  ok('marks lessons: Pointing builds on Corner marks, Naked pairs on Center marks, both marks lessons on Scanning',await q(()=>T[7].builds.includes(18)&&T[5].builds.includes(19)&&T[18].builds.join()==='0'&&T[19].builds.join()==='0'&&T[1].builds.join()==='0'));
  ok('marks lessons: the Pointing and Naked pairs walkthroughs each say where you’ve seen it',await q(()=>{const c=t=>{const x=position(t,pool(t,'drill').at(-1),'drill');return tutFrames(t,x).filter(f=>f.conn).map(f=>f.cap).join(' ')};return /You’ve seen this with corner marks/.test(c(7))&&/You’ve seen this with center marks/.test(c(5))}));
  await click('header [data-a="home"]');await click('#app [data-a="lesson:7"]');
  // vision 2 (Round 5): the quiet Builds on line sits under the pills on Watch only
  await q(()=>{if(__sg.progress().lessons[7].stage!=='learn'){action('stage:learn');render()}});
  ok('marks lessons: Pointing’s Builds on line links Corner marks',await q(()=>!!document.querySelector('#app .lesson-quiet [data-a="lesson:18"]')&&/Builds on .*Corner marks/.test(document.querySelector('#app .lesson-quiet').innerText)));
  for(const [l,shape] of [[18,'.marks-corner'],[19,'.marks-center']]){
    await click('header [data-a="home"]');await click('#app [data-a="lesson:'+l+'"]');await pathStep('learn');await tutReady(l);
    const w=await q(([l,shape])=>{const seen={write:false,cut:false,ghost:false,careful:false,preview:false,rows:true};
      for(let k=0;k<tut.frames.length;k++){tut.k=k;render();const P=document.querySelector('#app .tut-player'),f=tut.frames[k];
        if(P.querySelector(shape+' .marks-new'))seen.write=true;
        if(P.querySelector('.marks-cut'))seen.cut=true;
        if(P.querySelector('.ghost-cell')&&f.sec==='why')seen.ghost=true;
        if(f.alike&&/^(Back to before [^.]*\. )?Careful:/.test(f.cap))seen.careful=true;
        if(f.conn&&/builds on this/.test(f.cap))seen.preview=true;
        if(/\bR\d|C\d\b|row \d|column \d/.test(f.cap))seen.rows=false}
      tut.k=0;render();return seen},[l,shape]);
    ok(`learn ${l}: the walkthrough writes the marks (purple), rules one out (red), places the last one, has a Careful step and a preview of the next skill; rows and columns in words`,Object.values(w).every(Boolean),JSON.stringify(w));
  }
  // every question type, right and wrong: a wrong answer names the red square or the blocker and never the answer
  const marksQ=async(t,kind)=>{await q(([t,kind])=>{progress.lessons[t].warm=true;action('home');action('lesson:'+t);action('stage:drill');session.task=buildDrillTask(t,kind,'drill',2,'drill');session.task.qi=session.i;render()},[t,kind]);return taskInfo()};
  {let I=await marksQ(18,'find');
   const out=await q(()=>{const x=__sg.task().x;return units[x.unit].find(i=>!x.b[i]&&!x.move.key.includes(i))});
   if(out!=null){await cell(out);await click('#app [data-a="check"]');
    ok('corner Find, wrong square: names the red square and the purple digit that blocks it, and no answer squares',await q(()=>{const t=document.querySelector('#app .feedback')?.innerText||document.body.innerText;return /The red square can’t be \d: the .+ already has an? \d \(purple\)/.test(t)&&!!document.querySelector('#app .cell.bad')&&!document.querySelector('#app .cell.miss,#app .cell.answer')&&__sg.task().state==='open'}));
    await cell(out)}
   for(const i of I.key)await cell(i);await click('#app [data-a="check"]');
   ok('corner Find, right: the spots get corner marks',await q(()=>__sg.task().state==='right'&&__sg.task().x.move.key.every(i=>document.querySelector('#app .board [data-cell="'+i+'"] .marks-corner .marks-new'))));}
  {let I=await marksQ(18,'place');
   const cut=await q(()=>__sg.task().x.cutAt[0]);
   await cell(cut);await pad(I.put[1]);await click('#app [data-a="check"]');
   ok('corner place, the ruled-out mark: names the red square and the new digit (purple)',await q(()=>/The red square can’t be \d now: the new \d \(purple\) shares its (row|column)/.test(document.body.innerText)&&!!document.querySelector('#app .cell.bad')&&!document.querySelector('#app .cell.miss,#app .cell.answer')));
   await cell(I.put[0]);await pad(I.put[1]);await click('#app [data-a="check"]');
   ok('corner place, right: the digit goes in and the ruled-out mark is red',await q(()=>__sg.task().state==='right'&&!!document.querySelector('#app .marks-cut')));}
  {let I=await marksQ(19,'notes');
   const bad=await q(()=>{const x=__sg.task().x;return [1,2,3,4,5,6,7,8,9].find(d=>!x.notes.includes(d))});
   for(const d of [...I.notes.slice(1),bad])await pad(d);await click('#app [data-a="check"]');
   const fb=await q(n=>{const t=document.body.innerText;return {blocker:/\d is out: the .+ already has an? \d \(purple\)/.test(t),more:/One more digit fits/.test(t),named:new RegExp('\\b'+n+'\\b(?! \\(purple\\))').test(document.querySelector('#app .notice,#app .feedback')?.innerText.replace(/^[^\n]*\n/,'')||''),ring:!!document.querySelector('#app .marks-bad')}},I.notes[0]);
   ok('center marks, a wrong digit and a missing one: the wrong one names its blocker, the missing one is only counted',fb.blocker&&fb.more&&fb.ring,JSON.stringify(fb));
   await pad(bad);await pad(I.notes[0]);await click('#app [data-a="check"]');
   ok('center marks, right: the marks show in the middle of the square',await q(()=>__sg.task().state==='right'&&document.querySelectorAll('#app .board [data-cell="'+__sg.task().x.cell+'"] .marks-center b').length===__sg.task().x.notes.length));}
  {let I=await marksQ(19,'place');
   const gone=await q(()=>__sg.task().x.land[0][1]);
   await cell(I.put[0]);await pad(gone);await click('#app [data-a="check"]');
   ok('center place, the ruled-out digit: says what rules it out, not the answer',await q(n=>/\d is out now: .+ has an? \d \(purple\)/.test(document.body.innerText)&&__sg.task().state==='open'&&!document.querySelector('#app .cell.answer'),I.put[1]));
   await pad(I.put[1]);await click('#app [data-a="check"]');
   ok('center place, right',await q(()=>__sg.task().state==='right'));}
  ok('marks questions: two or three wordings each, no "Is there" questions, rows and columns in words',await q(()=>{for(const [t,ks] of [[18,['find','place']],[19,['notes','place']]])for(const k of ks){const seen=new Set();
    for(const p of pool(t,'drill')){const x=position(t,p,'drill'),tx=promptFor(newTask(k,x,'drill')).text;if(/Is there|\bR\d|row \d|column \d/.test(tx))return false;seen.add(tx.replace(/\d|the [\w-]+ (box|row|column)/g,'#').slice(0,24))}
    if(seen.size<2)return false}return true}));
  ok('marks lessons: no Use it puzzles and no Spot practice; mastered by a clean Practice round',await q(()=>[18,19].every(t=>!hasApply(t)&&!hasSpot(t)&&!SPOT_SKILLS.includes(t))));

  // Play: Note style
  const reloadPlay=async()=>{await page.reload();await click('header [data-a="play"]');await q(()=>{game.paused=false;render()})};
  await click('header [data-a="play"]');
  await q(()=>{if(!game){playUi.pick=0;startGame(true)}game.paused=false;game.selected=-1;render()});
  const toolsBox=()=>q(()=>{const r=document.querySelector('#app .play-tools').getBoundingClientRect(),p=document.querySelector('#app .play-board .pad').getBoundingClientRect();return {h:Math.round(r.height),pad:Math.round(p.top)}});
  const toolsBefore=await toolsBox();
  await click('header [data-a="settings"]');
  ok('settings: Note style, Full notes by default',await q(()=>document.querySelector('.settings-sheet .marks-seg [data-a="set-marks:full"]')?.getAttribute('aria-checked')==='true'&&!__sg.progress().prefs.marks));
  await click('.settings-sheet [data-a="set-marks:marks"]');
  ok('settings: Corner & center turns Auto-notes off, with a line saying why',await q(()=>{const r=document.querySelector('.settings-sheet [data-a="pref:auto"]');return __sg.progress().prefs.marks&&r.disabled&&/Works with full notes/.test(r.innerText)}));
  ok('settings: a locked Auto-notes shows off, and keeps the saved choice for full notes',await q(()=>{progress.prefs.auto=true;render();const off=document.querySelector('.settings-sheet [data-a="pref:auto"]').getAttribute('aria-checked')==='false';const kept=progress.prefs.auto===true;progress.prefs.auto=false;render();return off&&kept}));
  await click('.settings-sheet [data-a="settings-close"]');
  const toolsAfter=await toolsBox();
  // On phones each half needs a 44px hit area. The pad stays in place above the taller tools.
  ok('play, marks style: Corner and Center split the Notes slot and the pad stays put',await q(()=>!document.querySelector('#app [data-a="note-mode"]')&&document.querySelectorAll('#app .marks-split .marks-half').length===2)&&toolsAfter.pad===toolsBefore.pad&&toolsAfter.h===toolsBefore.h,JSON.stringify([toolsBefore,toolsAfter]));
  const halvesFit=()=>q(()=>[...document.querySelectorAll('#app .marks-half')].every(b=>{const s=b.querySelector('span');return s.scrollWidth<=s.clientWidth+1&&s.innerText.length===6&&!b.querySelector('svg')}));
  ok('play, marks style: each half is just its label, and it fits',await halvesFit());
  if(tag==='phone'){await page.setViewportSize({width:320,height:640});await page.waitForTimeout(250);ok('play, marks style: Corner and Center still fit at 320px',await halvesFit());await page.setViewportSize({width:w,height:h});await page.waitForTimeout(250)}
  // phones: Corner and Center side by side, the pair across two slots of the tool row; big enough to tap at 390 and
  // 320, with the hint at its longest word (Show me) too
  if(tag==='phone'){
    const pair=()=>q(()=>{const sz=()=>{const H=[...document.querySelectorAll('#app .marks-half')].map(e=>e.getBoundingClientRect()),S=document.querySelector('#app .marks-split').getBoundingClientRect(),E=document.querySelector('#app [data-a="erase"]').getBoundingClientRect();
      return {side:Math.abs(H[0].top-H[1].top)<1&&H[1].left>=H[0].right-1,w:Math.min(S.width/2,...H.map(h=>h.width+2.5)),h:Math.round(S.height),wide:S.width>E.width*1.6}};
      const a=sz(),h=game.hint,c=game.mode;game.mode='coach';game.hint=2;render();const b=sz();game.hint=h;game.mode=c;render();return [a,b]});
    for(const [vw,vh,minW,minH] of [[390,844,48,44],[320,568,41,44]]){
      await page.setViewportSize({width:vw,height:vh});await page.waitForTimeout(250);
      const p=await pair();
      ok('play, marks style at '+vw+': Corner and Center side by side across two slots, each at least '+minW+'x'+minH,p.every(x=>x.side&&x.wide&&x.w>=minW&&x.h>=minH),JSON.stringify(p));
      ok('play, marks style at '+vw+': the labels fit',await halvesFit());
    }
    await page.setViewportSize({width:w,height:h});await page.waitForTimeout(250);
  }
  const P2=await q(()=>{const b=game.data.b,c=candidates(b),i=cells.find(i=>!b[i]&&values(c[i]).length>=2);const n=game.solution[i];const j=peers[i].find(j=>!b[j]&&c[j]&bit(n));return {i,j,n,o:values(c[i]).find(d=>d!==n)}});
  await cell(P2.j);await click('#app [data-a="mark-mode:corner"]');await pad(P2.n);
  await click('#app [data-a="mark-mode:center"]');await cell(P2.i);await pad(P2.n);await pad(P2.o);
  ok('play: corner and center marks go in and show on the board',await q(P=>(game.data.corner[P.j]&bit(P.n))&&(game.data.center[P.i]===(bit(P.n)|bit(P.o)))&&!!document.querySelector('#app .board [data-cell="'+P.j+'"] .marks-corner')&&document.querySelectorAll('#app .board [data-cell="'+P.i+'"] .marks-center b').length===2,P2));
  await click('#app [data-a="mark-mode:center"]');
  ok('play: tapping the half that’s on turns it off',await q(()=>game.markMode===null&&!document.querySelector('#app .marks-half.on')));
  await page.keyboard.press('c');ok('play: C is corner marks',await q(()=>game.markMode==='corner'));
  await page.keyboard.press('n');ok('play: N is center marks',await q(()=>game.markMode==='center'));
  {const padOn=()=>q(()=>document.querySelector('#app .play-board .pad').classList.contains('pad-notes-on'));
   const center=await padOn();await page.keyboard.press('c');const corner=await padOn();
   const looks=await q(()=>{const st=document.head.appendChild(document.createElement('style'));st.textContent='*{transition:none!important}';const k=[...document.querySelectorAll('#app .play-board .pad button:not(.on):not(.pad-full):not(.pad-clear)')][0],e=document.body.appendChild(document.createElement('i'));e.style.color='var(--bd-mine)';const c=getComputedStyle(e).color;e.remove();const r=!!k&&getComputedStyle(k).color===c;st.remove();return r});
   await page.keyboard.press('c');const none=await padOn();await page.keyboard.press('n');
   ok('play, marks style: Corner or Center on gives the pad the notes look (pad-notes-on), both off takes it away',center&&corner&&looks&&!none,JSON.stringify({center,corner,looks,none}))}
  await page.keyboard.press('n');
  await q(()=>{const k=document.head.appendChild(document.createElement('style'));k.textContent='.play-kbd{display:inline-grid!important}'});
  ok('play: the keys show as caps on the halves',await q(()=>[...document.querySelectorAll('#app .marks-half kbd')].map(k=>k.textContent).join()==='C,N'));
  await reloadPlay();
  ok('play: a reload keeps the marks',await q(P=>(game.data.corner[P.j]&bit(P.n))&&game.data.center[P.i]===(bit(P.n)|bit(P.o)),P2));
  await cell(P2.i);await pad(P2.n);
  ok('play: placing a digit clears its square’s marks and takes that digit out of the marks around it',await q(P=>game.data.b[P.i]===P.n&&!game.data.center[P.i]&&!(game.data.corner[P.j]&bit(P.n)),P2));
  await click('#app [data-a="undo"]');
  ok('play: Undo brings the marks back',await q(P=>!game.data.b[P.i]&&game.data.center[P.i]===(bit(P.n)|bit(P.o))&&(game.data.corner[P.j]&bit(P.n)),P2));
  await click('#app [data-a="erase"]');
  ok('play: Erase clears the square’s marks',await q(P=>!game.data.center[P.i]&&!game.data.corner[P.i],P2));
  await click('#app [data-a="undo"]');
  await q(P=>{game.selected=P.j;game.markMode=null;game.lastMark='center';playHoldDigit(P.o)},P2);
  ok('play: press and hold a digit adds a mark of the kind used last (center)',await q(P=>(game.data.center[P.j]&bit(P.o))&&!game.data.b[P.j]&&game.markMode===null,P2));
  ok('play: with no step to show, the coach doesn’t talk about your notes',await q(()=>{const a=window.available;window.available=()=>[];game.shown=null;game.hint=0;giveHint();window.available=a;const m=game.message;game.message='';render();return m&&!/notes/i.test(m)}));
  // Show the logic: the move's squares get their notes, the player's marks everywhere else stay
  {const h=await q(()=>{game.hint=0;game.shown=null;game.marks={};giveHint();giveHint();giveHint();render();
     const mv=game.shown,mc=new Set([...mv.key,...mv.cut.map(c=>c[0]),...(mv.put?[mv.put[0]]:[])]);
     const marked=cells.filter(i=>!game.data.b[i]&&(game.data.corner[i]||game.data.center[i])&&!mc.has(i));
     const r={hint:game.hint,kept:marked.length>0&&marked.every(i=>document.querySelector('#app .board [data-cell="'+i+'"] .marks')),onlyMove:[...document.querySelectorAll('#app .board .notes')].every(n=>mc.has(+n.closest('.cell').dataset.cell)),msg:game.message};
     game.hint=0;game.shown=null;game.marks={};game.message='';render();return r});
   ok('play, marks style: Show the logic keeps your marks, shows notes only in the move’s squares, and doesn’t talk about notes',h.hint===3&&h.kept&&h.onlyMove&&!/\bnotes?\b/i.test(h.msg),JSON.stringify(h))}
  // lots of marks in one square stay inside it
  {const o=await q(P=>{const k=cells.find(i=>!game.data.b[i]&&i!==P.i&&i!==P.j);const keep=[game.data.corner[k],game.data.center[k]];
     const check=()=>{render();const c=document.querySelector('#app .board [data-cell="'+k+'"]').getBoundingClientRect(),bs=[...document.querySelectorAll('#app .board [data-cell="'+k+'"] .marks b')].map(b=>b.getBoundingClientRect());
       const inside=bs.every(r=>r.left>=c.left-0.5&&r.right<=c.right+0.5&&r.top>=c.top-0.5&&r.bottom<=c.bottom+0.5);
       const clash=bs.some((r,x)=>bs.some((q,y)=>x<y&&r.left<q.right-1&&q.left<r.right-1&&r.top<q.bottom-1&&q.top<r.bottom-1));return inside&&!clash};
     game.data.center[k]=maskOf([2,3,4,5,6,7]);game.data.corner[k]=0;const six=check();
     game.data.corner[k]=maskOf([1,2,3,4,5,6,7]);game.data.center[k]=maskOf([8,9]);const both=check();game.data.corner[k]=maskOf(digits);game.data.center[k]=0;const nine=check();
     game.data.corner[k]=keep[0];game.data.center[k]=keep[1];render();return {six,both,nine}},P2);
   ok('play, marks style: six center marks, or seven corner marks with center marks, or all nine corner marks stay inside the square without overlapping',o.six&&o.both&&o.nine,JSON.stringify(o))}
  // switching back keeps both sets of marks; the board shows full notes again
  await q(()=>action('set-marks:full'));
  ok('play, back to Full notes: Notes is back, the marks are kept but not shown',await q(P=>!!document.querySelector('#app [data-a="note-mode"]')&&!document.querySelector('#app .marks')&&game.data.center[P.i]===(bit(P.n)|bit(P.o)),P2));
  await q(()=>action('set-marks:marks'));
  ok('play, Corner & center again: the same marks are back on the board',await q(P=>document.querySelectorAll('#app .board [data-cell="'+P.i+'"] .marks-center b').length===2,P2));
  // a game saved before marks existed opens with none
  // (saved from the game in memory, as the page saves it again on the way out)
  await q(()=>{for(const d of [game.data,...game.undo,...game.redo]){delete d.corner;delete d.center}persistGame()});
  await reloadPlay();
  ok('play: an old save without marks loads, with empty marks, and Undo still works',await q(()=>game.data.corner.length===81&&game.data.corner.every(x=>x===0)&&game.data.center.every(x=>x===0)&&game.undo.every(u=>Array.isArray(u.corner))));
  await click('header [data-a="settings"]');await click('.settings-sheet [data-a="set-marks:full"]');await click('.settings-sheet [data-a="settings-close"]');
  // Erase on an empty square: clears its notes, but leaves it alone while auto-notes is on
  {const e=await q(()=>{const i=cells.find(i=>!game.data.b[i]);game.selected=i;game.data.notes[i]=bit(1)|bit(2);const u=game.undo.length;
     progress.prefs.auto=true;action('erase');const autoKept=game.data.notes[i]===(bit(1)|bit(2))&&game.undo.length===u;
     progress.prefs.auto=false;action('erase');const cleared=!game.data.notes[i];return {autoKept,cleared}});
   ok('play: Erase clears an empty square’s notes, and does nothing to it while auto-notes is on',e.autoKept&&e.cleared,JSON.stringify(e))}
  noErrors('corner and center marks');

  // ---------- Apply: notes you tidy yourself, the out-of-date nudge, switching puzzles, hints ----------
  await fresh();
  const openApply=async l=>{await click('header [data-a="home"]');await click('#app [data-a="lesson:'+l+'"]');await pathStep('apply')};
  // erase notes the coach would erase until the next move places a digit, then return that move
  // play the coach's moves until a single is open whose digit still has notes around it, then return it
  const nextPut=()=>q(()=>{
    for(let g=0;g<80;g++){
      const s=__sg.solve,m=solveNotesClean();
      const put=[2,3].flatMap(k=>movesFor(s.b,m,k)).map(mv=>mv.put).find(([i,n])=>peers[i].some(j=>!s.b[j]&&s.m[j]&bit(n)));
      if(put)return put;
      const mv=solveNextMove();if(!mv)return null;
      if(mv.put)solvePlace(...mv.put);else for(const [i,n] of mv.cut)solveErase(i,n);
      for(const id of staleNotes()){const [i,n]=id.split(':').map(Number);solveErase(i,n)}
      render();
    }
    return null;
  });
  const notesOf=(n,cellsList)=>q(([n,cs])=>cs.filter(j=>__sg.solve.m[j]&bit(n)).length,[n,cellsList]);
  // Elimination comes before the singles, so from Hidden singles on you tidy notes yourself
  for(const [l,tidies] of [[3,false],[4,false],[9,false]]){
    await openApply(l);
    const [i,n]=await nextPut();
    const ps=await q(i=>peers[i].filter(j=>!__sg.solve.b[j]),i);
    const before=await notesOf(n,ps);
    if(l!==0)await q(()=>action('solve-mode:place'));
    await cell(i);await pad(n);
    const after=await notesOf(n,ps);
    ok(`apply ${l}: placing a digit ${tidies?'tidies':'leaves'} the ${n} notes around it`,await q(([i,n])=>__sg.solve.b[i]===n,[i,n])&&before>0&&(tidies?after===0:after===before),'before='+before+' after='+after);
  }
  // from Elimination on: Hint first says which notes are out of date and outlines them, without erasing anything
  const staleBefore=await q(()=>staleNotes().length);
  await click('#app [data-a="solve-hint"]');
  // either the general nudge (every old note outlined), or, when the next hint needs some of them gone, just those
  const first=await q(()=>({text:document.querySelector('#app .practice-response .notice')?.innerText||'',shown:document.querySelectorAll('#app .board .note-stale').length,marked:__sg.solve.msg?.marks?.stale?.length??0,stale:staleNotes().length,legend:document.querySelector('#app .legend')?.innerText||''}));
  const blocked=/next step needs them gone/.test(first.text);
  ok('apply 9: Hint points out out-of-date notes first and outlines them',first.stale===staleBefore&&/Out of date/.test(first.legend)&&(blocked?/^Some notes are out of date, and the next step needs them gone\. The purple [\ds, and]+ (is|are) placed, so the outlined [\d, and]+ notes? can go\.$/.test(first.text)&&first.shown===first.marked&&first.marked>0:/^Some notes are out of date\. The purple \d is placed, so the outlined \d+s? in its (row|column|box)/.test(first.text)&&first.shown===staleBefore),JSON.stringify(first));
  ok('apply 9: no "tidy for me" button',await q(()=>![...document.querySelectorAll('#app button')].some(b=>/tidy|for me/i.test(b.innerText))));
  if(blocked){
    await click('#app [data-a="solve-hint"]');
    ok('apply 9: asking again before erasing them says the same, and erases nothing',await q(([t,n])=>(document.querySelector('#app .practice-response .notice')?.innerText||'')===t&&staleNotes().length===n&&__sg.solve.hint===0,[first.text,staleBefore]));
    await q(()=>{action('solve-mode:erase');for(const id of __sg.solve.msg.marks.stale){const [i,n]=id.split(':').map(Number);clickCell(i);action('pad:'+n)}action('solve-mode:place')});
  }
  await click('#app [data-a="solve-hint"]');
  ok('apply 9: asking again carries on with the hint',await q(()=>/^(Look for|Singles have run out)/.test(document.querySelector('#app .practice-response .notice')?.innerText||'')&&__sg.solve.hint===1));
  // placing a digit that only looked possible because of an old note: caught, explained, notes outlined
  const old=await q(()=>staleNotes().map(id=>id.split(':').map(Number)).find(([j,n])=>__sg.solve.sol[j]!==n));
  const mistakes=await q(()=>__sg.solve.mistakes);
  await cell(old[0]);await pad(old[1]);
  ok('apply 9: placing a digit from an out-of-date note is caught and explained',await q(([j,n,m])=>!__sg.solve.b[j]&&__sg.solve.mistakes===m+1&&new RegExp(n+' can’t go there: there’s already an? '+n+' in its (row|column|box) \\(purple\\), so that note was out of date').test(document.querySelector('#app .practice-response .notice')?.innerText||'')&&!!document.querySelector('#app .board .cell.bad')&&document.querySelectorAll('#app .board .note-stale').length>0,[...old,mistakes]));
  await page.screenshot({path:`${shots}/${tag}-apply-stale.png`,fullPage:true});
  // puzzle switcher: Puzzle 1 of 5, next and back, unfinished puzzles keep their place (also after a reload)
  const left=await q(()=>__sg.solve.b.filter(n=>!n).length);
  ok('apply 9: Puzzle 1 of 5 sits between the two arrows, then five dots, the first current',await q(()=>{const [a,c,b]=['[data-a="apply-go:-1"]','.apply-count','[data-a="apply-go:1"]'].map(s=>document.querySelector('#app .apply-nav '+s).getBoundingClientRect());return a.right<=c.left&&c.right<=b.left&&/ solved$/.test(document.querySelector('#app .apply-dots').getAttribute('aria-label'))&&!/Puzzle 1 of 5/.test(document.querySelector('#app .practice-brief').innerText)&&[...document.querySelectorAll('#app .apply-dot')].findIndex(d=>d.classList.contains('current'))===1-1&&document.querySelector('#app .apply-count')?.innerText.trim()==='Puzzle 1 of 5'&&document.querySelectorAll('#app .apply-dot').length===5&&!!document.querySelector('#app .apply-dot.current')}));
  await advance('#app [data-a="apply-go:1"]');
  ok('apply 9: next shows Puzzle 2 of 5, a fresh board',await q(()=>[...document.querySelectorAll('#app .apply-dot')].findIndex(d=>d.classList.contains('current'))===2-1&&document.querySelector('#app .apply-count')?.innerText.trim()==='Puzzle 2 of 5'&&__sg.solve.idx===1&&__sg.solve.b.every((n,i)=>n===__sg.solve.given[i])));
  await advance('#app [data-a="apply-go:-1"]');
  ok('apply 9: back on puzzle 1, your digits are still there',await q(l=>[...document.querySelectorAll('#app .apply-dot')].findIndex(d=>d.classList.contains('current'))===1-1&&document.querySelector('#app .apply-count')?.innerText.trim()==='Puzzle 1 of 5'&&__sg.solve.b.filter(n=>!n).length===l,left));
  await advance('#app [data-a="apply-go:-1"]');
  ok('apply 9: previous from puzzle 1 wraps to puzzle 5',await q(()=>[...document.querySelectorAll('#app .apply-dot')].findIndex(d=>d.classList.contains('current'))===5-1&&document.querySelector('#app .apply-count')?.innerText.trim()==='Puzzle 5 of 5'));
  await advance('#app [data-a="apply-go:1"]');
  await page.reload();await openApply(9);
  ok('apply 9: after a reload puzzle 1 still has your digits and notes',await q(l=>__sg.solve.idx===0&&__sg.solve.b.filter(n=>!n).length===l&&staleNotes().length>0,left));
  await click('#app [data-a="apply-reset"]');
  ok('apply 9: Start over clears that puzzle',await q(()=>__sg.solve.b.every((n,i)=>n===__sg.solve.given[i])&&!Object.keys(__sg.progress().sessions).some(k=>k.startsWith('apply:xwing:'))));
  // Hint all the way: the coach names the skill needed at each point, earlier ones included, and finishes the puzzle
  for(const l of [9,16]){
    await openApply(l);
    const r=await hintSolve();
    ok(`apply ${l}: Hint and Make the move finish a whole puzzle`,r.done&&await q(l=>(__sg.progress().lessons[l].applyDone||[]).includes(applyKey(__sg.solve.p)),l));
    ok(`apply ${l}: hints name the skills the puzzle needs, this one and others`,r.said.some(m=>/^Singles have run out\. Look for an? (X-Wing|Simple Coloring chain)\.$/.test(m))&&r.said.some(m=>/^Singles have run out\. Look for an? (pointing|naked|hidden|box\/line|X-Wing|Skyscraper).*(from an earlier lesson|its own lesson later on)\.$/.test(m)),r.said.filter(m=>/Singles/.test(m)).join(' | '));
    ok(`apply ${l}: Make the move erases the notes its digit makes out of date, so the coach never asks about them`,!r.said.some(m=>/out of date/.test(m))&&r.said.some(m=>/^Done: .* The \d notes in its (row|column|box)( and (column|box)|, column and box)? are erased too\.$/.test(m)),r.said.filter(m=>/out of date|erased too/.test(m)).slice(0,3).join(' | '));
    ok(`apply ${l}: solving one shows the first dot green, Use it says 1 of 3 (no tick yet) and two more to go`,await q(()=>{const u=document.querySelector('#app .path-strip [data-a="stage:apply"]');return document.querySelectorAll('#app .apply-dot.solved').length===1&&!u.classList.contains('path-done')&&/1 of 3/.test(u.innerText)&&/Solve two more to master/.test(document.querySelector('#app .use-solved')?.innerText||'')}));
    ok(`apply ${l}: the Solved card agrees: 1 of 3 solved`,await q(()=>/1 of 3\s*solved/.test(document.querySelector('#app .use-solved')?.innerText||'')));
    ok(`apply ${l}: solved by Make the move, the board keeps no hint or selection tints`,await tintsOn('#app .practice-board')===0,String(await tintsOn('#app .practice-board')));
  }
  // a short phone (375x667): once solved, the card's Next puzzle and Spot practice scroll into view
  if(tag==='phone'){
    await page.setViewportSize({width:375,height:667});
    await openApply(10);await q(()=>scrollTo(0,0));
    const fitW=await q(()=>Math.round(document.querySelector('#app .board-frame').getBoundingClientRect().width));
    ok('apply at 375x667: solved, the board keeps its size (no jump)',await solveApply()&&await q(w=>Math.round(document.querySelector('#app .board-frame').getBoundingClientRect().width)===w&&w<345,fitW),String(fitW));
    // (a solved puzzle isn't kept, so opening it again starts it fresh)
    await openApply(10);await q(()=>scrollTo(0,0));
    ok('apply at 375x667: solved, Next puzzle and Spot practice come into view',await solveApply()&&await page.waitForFunction(()=>{const a=document.querySelector('#app .use-solved [data-a="apply-next"]')?.getBoundingClientRect(),b=document.querySelector('#app .use-solved .spot-link')?.getBoundingClientRect();const c=document.querySelector('#app .use-solved').getBoundingClientRect();return a&&b&&a.top>=0&&b.bottom<=innerHeight&&a.bottom<=innerHeight&&c.bottom<=innerHeight},null,{timeout:3000}).then(()=>true,()=>false),
      JSON.stringify(await q(()=>({y:scrollY,H:innerHeight,next:document.querySelector('#app .use-solved [data-a="apply-next"]')?.getBoundingClientRect().bottom}))));
    await page.setViewportSize({width:w,height:h});
  }
  ok('apply hints: no coordinates or arrows',await q(()=>!/\bR\d+C\d+\b|[→←]/.test(document.body.innerText)));
  // Hints describe the board you see: with singles placed and old notes left in, a hint never says "only one note"
  // (or "the only square with a 1 note") while the square or area shows more. Notes it relies on are pointed out first.
  await openApply(11);await click('#app [data-a="apply-reset"]');
  await q(()=>{for(let k=0;k<14;k++){const mv=solveNextMove();if(mv.put){action('solve-mode:place');clickCell(mv.put[0]);action('pad:'+mv.put[1])}else{action('solve-mode:erase');for(const [i,n] of mv.cut){clickCell(i);action('pad:'+n)}action('solve-mode:place')}}});
  const claims=await q(()=>{
    const bad=[];let blocks=0,steps=0,shot=null;
    for(let g=0;g<600&&!__sg.solve.done;g++){
      document.querySelector('#app [data-a="solve-hint"]').click();
      const s=__sg.solve,m=s.msg?.text||'',mv=s.shown;
      if(/next step needs them gone/.test(m)){
        blocks++;
        if(!s.msg.marks.stale.length||!s.msg.marks.stale.every(id=>staleNotes().includes(id)))bad.push('outlined a note that is not out of date');
        if(document.querySelectorAll('#app .board .note-stale').length!==s.msg.marks.stale.length)bad.push('outline count');
        // a player erases them, though not straight away every time, to check the hint waits
        if(g%3===0){action('solve-mode:erase');for(const id of s.msg.marks.stale){const [i,n]=id.split(':').map(Number);clickCell(i);action('pad:'+n)}action('solve-mode:place')}
        continue;
      }
      if(!mv||s.hint!==3)continue;
      steps++;
      if(mv.t===2&&size(s.m[mv.put[0]])!==1)bad.push(m+' | square shows '+values(s.m[mv.put[0]]).join(''));
      if(mv.t===3){const u=s.msg.marks.outline[0],n=mv.put[1];if(units[u].filter(j=>!s.b[j]&&s.m[j]&bit(n)).length!==1)bad.push(m+' | area shows more '+n+'s')}
      if(/only one note/.test(m)&&size(s.m[mv.put?.[0]]??0)!==1)bad.push(m);
    }
    return {bad,blocks,steps,done:__sg.solve.done};
  });
  ok('apply 11 with old notes left in: hints never claim fewer notes than the board shows, and point out the old ones first',!claims.bad.length&&claims.blocks>0&&claims.steps>3,JSON.stringify(claims).slice(0,400));
  // Apply keyboard: arrows move, N turns Notes on and off (a tap then erases a note), Backspace turns Notes on
  await openApply(9);
  const kb0=await q(()=>cells.find(j=>!__sg.solve.b[j]&&col(j)<8&&row(j)<8));await cell(kb0);
  await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowDown');
  const kb1=await q(()=>({sel:__sg.solve.sel,mode:__sg.solve.mode}));
  await page.keyboard.press('n');const kb2=await q(()=>__sg.solve.mode);
  await page.keyboard.press('n');const kb3=await q(()=>__sg.solve.mode);
  await page.keyboard.press('Backspace');const kb4=await q(()=>__sg.solve.mode);
  ok('apply keyboard: arrows move the selection, N turns Notes on and off, Backspace turns Notes on',kb1.sel===(kb0+10)%81&&kb1.mode==='place'&&kb2==='erase'&&kb3==='place'&&kb4==='erase',JSON.stringify([kb0,kb1,kb2,kb3,kb4]));
  await q(()=>action('solve-mode:place'));
  // Apply layout: no sideways scroll; on a 1280x800 laptop the board and pad (and drill boards) fit on screen
  const applyGeo=()=>q(()=>{
    const r=s=>document.querySelector(s)?.getBoundingClientRect(),y=scrollY;
    const e=r('#app .practice-brief .eyebrow'),brief=r('#app .practice-brief'),path=r('#app .path-strip');
    const dots=[...document.querySelectorAll('#app .apply-dot')].map(d=>d.getBoundingClientRect());
    return {docW:document.documentElement.scrollWidth,W:innerWidth,H:innerHeight,board:r('#app .board-frame').bottom+y,pad:(r('#app .board-wrap>.pad,#app .board-wrap>.use-dock>.pad')?.bottom??0)+y,tools:(r('#app .board-wrap>.use-tools,#app .board-wrap>.use-dock>.use-tools')?.bottom??0)+y,
      pill:Math.round(e.height),dotsIn:(f=>dots.length>0&&(innerWidth>=900?new Set(dots.map(d=>Math.round(d.top))).size===1&&dots.every(d=>d.left>=f.right&&d.bottom<=innerHeight):dots.every(d=>d.top>=f.bottom&&d.right<=f.right+2&&d.left>=f.left-2)))(r('#app .board-frame')),pathOneRow:!!path&&path.height<60,wide:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,4).map(e=>e.tagName+'.'+e.className)};
  });
  if(tag==='desktop'){
    for(const [w,h] of [[900,800],[1280,800],[1440,900]]){
      await page.setViewportSize({width:w,height:h});await openApply(9);
      const g=await applyGeo();
      ok(`apply at ${w}x${h}: no sideways scroll, the pill on one line, the puzzle dots on one row in the column (vision 2), the path on one row`,g.docW<=g.W&&g.pill<36&&g.dotsIn&&g.pathOneRow,JSON.stringify(g));
      if(h===800&&w===1280){
        ok('apply at 1280x800: board and pad fit on screen',g.board<=g.H&&g.pad<=g.H,JSON.stringify(g));
        await pathStep('drill');
        const d=await q(()=>({b:document.querySelector('#app .board-frame').getBoundingClientRect().bottom+scrollY,H:innerHeight,docW:document.documentElement.scrollWidth}));
        ok('drill at 1280x800: board fits on screen, no sideways scroll',d.b<=d.H&&d.docW<=1280,JSON.stringify(d));
      }
    }
    await page.setViewportSize({width:w,height:h});
  }else{
    await openApply(9);await q(()=>scrollTo(0,0));const g=await applyGeo();
    ok(`apply at ${w}px: no sideways scroll, the pill on one line, the puzzle dots under the board, the path on one row`,g.docW<=g.W&&g.pill<36&&g.dotsIn&&g.pathOneRow,JSON.stringify(g));
    ok(`apply at ${w}px: the whole board, the pad and the tool row are on the first screen`,g.board<=g.H&&g.pad<=g.H&&g.tools<=g.H&&g.tools>g.pad,JSON.stringify(g));
    await page.setViewportSize({width:375,height:667});await openApply(9);await q(()=>scrollTo(0,0));
    ok('apply at 375x667: the whole board, the pad and the tool row are on the first screen',await q(()=>document.querySelector('#app .use-tools').getBoundingClientRect().bottom<=innerHeight&&document.querySelector('#app .board-frame').getBoundingClientRect().bottom<=innerHeight));
    // the board gives way only in one upright column, by 15% at most and never below 280px (then the page scrolls),
    // and only a change of width re-fits it (a phone's address bar changes the height while you scroll)
    const bw=()=>q(()=>Math.round(document.querySelector('#app .board-frame').getBoundingClientRect().width));
    const w667=await bw();await page.setViewportSize({width:375,height:560});await page.waitForTimeout(250);
    ok('apply: a height-only resize leaves the fitted board alone',await bw()===w667,w667+' / '+await bw());
    await page.setViewportSize({width:320,height:568});await page.waitForTimeout(250);
    const sm=await q(()=>{const f=document.querySelector('#app .board-frame'),w=f.getBoundingClientRect().width;f.style.width='';const full=f.getBoundingClientRect().width;useFit();return {w,full}});
    ok('apply at 320x568: the board shrinks by 15% at most and stays at least 280px wide; the page scrolls for the rest',sm.w>=280&&sm.w>=sm.full*.85-1,JSON.stringify(sm));
    for(const [W,H] of [[820,640],[667,375]]){await page.setViewportSize({width:W,height:H});await page.waitForTimeout(250);
      ok(`apply at ${W}x${H}: not one upright column, so the board isn't fitted`,await q(()=>document.querySelector('#app .board-frame').style.width===''))}
    await page.setViewportSize({width:w,height:h});
  }
  noErrors('apply notes and hints');

  // ---------- Spot practice ----------
  {
    const spotInfo=()=>q(()=>{const t=__sg.task(),x=t.x,mv=x.move;return {mode:t.mode,state:t.state,tries:t.tries,none:!mv,key:mv?(mv.put&&[2,3].includes(x.t)?[mv.put[0]]:mv.key):[],spot:{...__sg.progress().lessons[__sg.lesson].spot}}});
    const spotRight=async()=>{const i=await spotInfo();for(const c of i.key)await cell(c);await click('#app [data-a="check"]');return spotInfo()};
    // a wrong answer: one empty square that isn't part of the pattern
    const spotWrong=async()=>{const i=await spotInfo();const c=await q(k=>{const x=__sg.task().x;return cells.find(c=>!x.b[c]&&!k.includes(c))},i.key);await cell(c);await click('#app [data-a="check"]');return spotInfo()};
    await fresh();await click('#app [data-a="lesson:9"]');
    ok('spot: X-Wing has Spot practice, reached from a solved Use it puzzle by that name',await q(()=>hasSpot(9)&&applyNext(9).includes('data-a="stage:spot"')&&/>Spot practice</.test(applyNext(9))&&!/Extra/.test(applyNext(9))));
    await q(()=>action('stage:spot'));
    // vision 2 (Round 5): Spot practice keeps the stage pills, Spot filled as the current one
    ok('spot: Spot practice shows the stage pills with Spot filled',await q(()=>document.querySelectorAll('#app .path-strip .path-step').length===4&&document.querySelector('#app .path-strip .path-on')?.dataset.a==='stage:spot'));
    const g0=await q(()=>{const r=s=>document.querySelector(s)?.getBoundingClientRect();const tabs=[...document.querySelectorAll('#app .path-strip .path-step')].map(b=>b.getBoundingClientRect());return {docW:document.documentElement.scrollWidth,W:innerWidth,oneRow:tabs.every(t=>Math.abs(t.top-tabs[0].top)<2),tall:[...document.querySelectorAll('#app .path-strip .path-step')].every(b=>{const a=getComputedStyle(b,'::after');return b.getBoundingClientRect().height-parseFloat(a.top)-parseFloat(a.bottom)>=44}),pill:document.querySelector('#app .ls-spot-head .ls-sub')?.innerText,mode:__sg.task()?.mode,cells:document.querySelectorAll('#app .board .cell').length,targets:[...document.querySelectorAll('#app .practice-response .button')].every(b=>b.getBoundingClientRect().height>=44)}});
    // vision 2 (Round 5): the level sits in the header ("X-Wing · level 1"); the 28px pills have a 44px tap round them
    ok('spot: a board with the level in the header, pills on one row with 44px taps, no sideways scroll, 44px buttons',g0.mode==='spot'&&g0.cells===81&&/^X-Wing · level 1$/i.test(g0.pill)&&g0.oneRow&&g0.tall&&g0.docW<=g0.W&&g0.targets,JSON.stringify(g0));
    // three right in a row moves up a level, with the level-up card
    // the board and the question card stay put when you answer (the prompt stays)
    const spotGeo=()=>q(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();return {board:r('#app .board-frame').top+scrollY,brief:r('#app .practice-brief').height}});
    const geoA=await spotGeo();
    let i;for(let k=0;k<3;k++){i=await spotRight();if(k===0){const geoB=await spotGeo();ok('spot: answering doesn’t move the board or resize the question card',Math.abs(geoA.board-geoB.board)<=2&&Math.abs(geoA.brief-geoB.brief)<=2,JSON.stringify([geoA,geoB]))}if(k<2){ok('spot: right answer '+(k+1)+' counts',i.state==='right'&&i.spot.streak===k+1&&i.spot.level===1,JSON.stringify(i.spot));await advance('#app [data-a="spot-next"]')}}
    ok('spot: three right in a row moves up to level 2 and shows the level-up card',i.spot.level===2&&i.spot.best===2&&i.spot.streak===0&&await q(()=>/Level up!/.test(document.querySelector('#app .spot-up')?.innerText||'')&&!!document.querySelector('#app [data-a="spot-stay"]')),JSON.stringify(i.spot));
    ok('spot: the level-up card comes after the answer, which says what the outlines are',await q(()=>{const a=document.querySelector('#app .spot-answer');return /^Right!/.test(a?.querySelector('.practice-response')?.innerText||'')&&a.lastElementChild.classList.contains('spot-up')&&/every digit’s notes/.test(a.lastElementChild.innerText)}));
    // the chips and tabs sit in the same place on every tab, and the best level shows after the tabs
    const tabTops=[];for(const st of ['learn','drill','apply','spot']){if(st==='spot')await q(()=>action('stage:spot'));else await pathStep(st);tabTops.push(await q(()=>Math.round(document.querySelector('#app .path-strip').getBoundingClientRect().top+scrollY)))}
    ok('spot: the path doesn’t move between Watch, Practice, Use it and Spot practice',new Set(tabTops).size===1,tabTops.join(','));
    ok('spot: no Best level badge',await q(()=>!document.querySelector('#app .spot-best')));
    // reload while the level-up card shows: the answered board and the card come back, so nothing counts twice
    await page.reload();
    ok('reload: back on X-Wing’s Spot practice',await q(()=>__sg.page==='lesson'&&__sg.lesson===9&&__sg.progress().lessons[9].stage==='spot'));
    ok('spot: reload on the level-up card shows the answered board and the card again',await q(()=>__sg.task().state==='right'&&!!document.querySelector('#app .spot-up')&&/^X-Wing · level 1$/i.test(document.querySelector('#app .ls-spot-head .ls-sub')?.innerText)&&__sg.progress().lessons[9].spot.level===2));
    await click('#app [data-a="spot-stay"]');
    ok('spot: "Stay on level 1" keeps you on level 1 (best stays 2)',await q(()=>{const s=__sg.progress().lessons[9].spot;return s.level===1&&s.best===2&&!document.querySelector('#app .spot-up')}));
    await q(()=>{__sg.progress().lessons[9].spot.level=2});
    await advance('#app [data-a="spot-next"]');
    ok('spot: level 2 shows all notes',await q(()=>/^X-Wing · level 2$/i.test(document.querySelector('#app .ls-spot-head .ls-sub')?.innerText)&&__sg.task().x.m.filter(v=>v&&(v&(v-1))).length>3));
    i=await spotRight();
    ok('spot: a right answer at level 2 starts a streak',i.spot.streak===1&&i.spot.level===2,JSON.stringify(i.spot));
    await advance('#app [data-a="spot-next"]');
    // vision 2 (Round 5): Spot practice gives no help: Skip in place of Hint
    ok('spot: no No; the bar holds back (resting), Skip, Check',await q(()=>!document.querySelector('#app [data-a="spot-no"]')&&!document.querySelector('#app [data-a="hint"]')&&[...document.querySelectorAll('#app .qbar .button')].map(b=>b.innerText.trim()||(b.disabled?'off':'on')).join()==='off,Skip,Check'));
    ok('spot: the tap-and-Check line shows on the first three boards only, then stays gone',await q(()=>{const H=__sg.progress().how;return H.spot===3&&!/then Check/.test(document.querySelector('#app .spot-card').innerText)&&/^Find the X-Wing$/.test(document.querySelector('#app .spot-card .task-title').innerText)}));
    // a wrong answer resets the streak, never the level
    i=await spotRight();await advance('#app [data-a="spot-next"]');
    i=await spotWrong();
    ok('spot: a wrong square says why, resets the streak, keeps the level, and the board stays open to look again',i.state==='open'&&i.tries===1&&i.spot.streak===0&&i.spot.level===2&&await q(()=>/^Not quite\b/.test(document.querySelector('#app .practice-response')?.innerText||'')&&document.querySelectorAll('#app .cell.bad').length>0),JSON.stringify(i));
    i=await q(()=>{const x=__sg.task().x;__sg.task().sel.clear();render();return 0});
    i=await spotRight();
    ok('spot: then right on the second try: answered, doesn’t count, the streak starts again',i.state==='right'&&i.spot.streak===0&&await q(()=>/starts again/.test(document.querySelector('#app .practice-response')?.innerText||'')),JSON.stringify(i));
    await advance('#app [data-a="spot-next"]');
    // vision 2 (Round 5): no hint on Spot practice; Skip moves on (the streak starts again) and the next board counts
    i=await spotRight();await advance('#app [data-a="spot-next"]');
    const skipN=await q(()=>__sg.progress().lessons[9].spot.n);
    await click('#app [data-a="spot-skip"]');
    ok('spot: Skip opens a fresh board and the streak starts again',await q(n=>{const S=__sg.progress().lessons[9].spot;return S.n===n+1&&S.streak===0&&__sg.task().state==='open'},skipN));
    i=await spotRight();
    ok('spot: the board after a Skip counts',i.state==='right'&&i.spot.streak===1,JSON.stringify(i.spot));
    // every board has its pattern: forty boards on, none without one
    ok('spot: forty boards on, every one has its pattern and asks "Find the X-Wing"',await q(()=>{const S=__sg.progress().lessons[9].spot,keep=JSON.parse(JSON.stringify(S));let good=true;for(let n=S.n;n<S.n+40;n++){const B=spotBoard(catalog,9,S.level,n,'');if(!B.move||'none' in B)good=false}return good&&/^Find the X-Wing$/.test(document.querySelector('#app .spot-card .task-title').innerText)}));
    // saved across reload
    const before=await q(()=>({...__sg.progress().lessons[9].spot}));
    await page.reload();
    const after=await q(()=>({stage:__sg.progress().lessons[9].stage,spot:__sg.progress().lessons[9].spot,mode:__sg.task()?.mode,pill:document.querySelector('#app .ls-spot-head .ls-sub')?.innerText}));
    ok('spot: level and streak saved across reload; the lesson opens on Spot practice',after.mode==='spot'&&after.stage==='spot'&&after.spot.level===before.level&&after.spot.streak===before.streak&&after.spot.best===2&&/^X-Wing · level 2$/i.test(after.pill),JSON.stringify([before,after]));
    ok('spot: a board answered before a reload comes back answered, with Next board',await q(()=>__sg.task().state==='right'&&/^Right!/.test(document.querySelector('#app .practice-response')?.innerText||'')&&!!document.querySelector('#app [data-a="spot-next"]')&&!document.querySelector('#app [data-a="spot-no"]')));
    await advance('#app [data-a="spot-next"]');i=await spotRight();
    ok('spot: the board after it counts as usual',i.state==='right'&&i.spot.ans.counted&&(i.spot.streak===before.streak+1||i.spot.level===before.level+1),JSON.stringify([before,i.spot]));
    ok('spot: the best level is still saved',await q(()=>__sg.progress().lessons[9].spot.best>=2));
    ok('spot: practice doesn’t count toward mastery, but each board’s first answer goes into the attempts (once)',await q(()=>{const L=__sg.progress().lessons[9];return !L.passed&&!L.mastered&&L.attempts.length>=5&&L.attempts.length<=L.spot.n+1&&L.spot.logged===L.spot.n}));
    // saves from before every board had its pattern: an answered "no pattern" board (or a "No") is skipped
    for(const [what,ans] of [['a "No"',{yes:0,sel:[],st:'right'}],['a wrong answer',{yes:1,sel:[0],st:'wrong'}]]){
      const was=await q(a=>{const S=__sg.progress().lessons[9].spot;S.ans={n:S.n,lv:S.level,hint:0,tries:0,counted:false,broke:false,up:0,...a};save();return {n:S.n,streak:S.streak}},ans);
      await page.reload();
      const now=await q(()=>({n:__sg.progress().lessons[9].spot.n,state:__sg.task().state,ans:!!__sg.progress().lessons[9].spot.ans,move:!!__sg.task().x.move,streak:__sg.progress().lessons[9].spot.streak}));
      ok(`spot: a board saved answered with ${what} (from before) is skipped: the next board opens, unanswered, streak kept`,now.n===was.n+1&&now.state==='open'&&!now.ans&&now.move&&now.streak===was.streak,JSON.stringify([was,now]));
    }
    {
      const n=await q(()=>{const S=__sg.progress().lessons[9].spot;for(let n=S.n;n<S.n+40;n++)if(spotBoard(catalog,9,S.level,n,'').wasNone)return n;return -1});
      const was=await q(n=>{const S=__sg.progress().lessons[9].spot;S.n=n;S.prev='';S.ans={n,lv:S.level,yes:1,sel:[3],st:'right',hint:0,tries:0,counted:true,broke:false,up:0};save();return S.n},n);
      await page.reload();
      const now=await q(()=>({n:__sg.progress().lessons[9].spot.n,state:__sg.task().state}));
      ok('spot: an answer saved on a board that had no pattern is skipped too',n>=0&&now.n===was+1&&now.state==='open',JSON.stringify([n,was,now]));
    }
    if(tag==='desktop'){
      await page.setViewportSize({width:1280,height:800});await q(()=>action('stage:spot'));
      const d=await q(()=>{const r=s=>document.querySelector(s).getBoundingClientRect().bottom+scrollY;return {board:r('#app .board-frame'),brief:r('#app .practice-brief'),resp:r('#app .practice-response'),H:innerHeight,docW:document.documentElement.scrollWidth,side:document.querySelector('#app .practice-brief').getBoundingClientRect().left>document.querySelector('#app .board-frame').getBoundingClientRect().right}});
      ok('spot at 1280x800: board left, card right, all on screen, no sideways scroll',d.side&&d.board<=d.H&&d.brief<=d.H&&d.resp<=d.H&&d.docW<=1280,JSON.stringify(d));
      await page.setViewportSize({width:w,height:h});
    }
    // level-up copy says what changes for each skill
    const copy=await q(()=>SPOT_SKILLS.map(t=>[t,spotOneDigit(t),spotUpText(t,2),spotUpText(t,3),spotLevelName(t,2)]));
    ok('spot: level-up copy fits each skill (one-digit skills get every digit’s notes, the others more of the game)',copy.every(([t,one,two,three,name])=>(one?/every digit’s notes/.test(two)&&name==='all notes':!/every digit|all the notes/.test(two)&&/mid-game/.test(two)&&name==='mid-game')&&/earlier in the game/.test(three)),JSON.stringify(copy));
    ok('spot: top level streak text',await q(()=>{const S=__sg.progress().lessons[__sg.lesson].spot,keep={...S},up=spotRun.up;spotRun.up=0;S.level=3;S.streak=1;const a=spotStreakHtml();S.streak=0;const b=spotStreakHtml();Object.assign(S,keep);spotRun.up=up;return /Top level\. 1 right so far\./.test(a)&&/Top level\. Keep spotting\./.test(b)}));
    // hidden singles and an XY-Wing board open and answer cleanly too
    for(const l of [3,11,16]){await click('header [data-a="home"]');await click('#app [data-a="lesson:'+l+'"]');await q(()=>action('stage:spot'));i=await spotRight();ok(`spot ${l}: answered right`,i.state==='right'&&i.spot.streak===1,JSON.stringify(i))}
    // a level-1 board with one digit's notes: Where to look names that digit
    // vision 2 (Round 5): Spot practice gives no help, so a level-1 board (one digit's notes) has Skip, no Hint
    await click('header [data-a="home"]');await click('#app [data-a="lesson:7"]');await q(()=>action('stage:spot'));
    ok('spot: a level-1 board shows one digit\'s notes, with Skip and no Hint',await q(()=>__sg.task().only>0&&!document.querySelector('#app [data-a="hint"]')&&!!document.querySelector('#app [data-a="spot-skip"]')));
  }
  noErrors('spot practice');

  // ---------- Lessons round: why-wrong texts, no repeated boards, one-tap Find, Use it guesses, naked singles' Spot end ----------
  if(tag==='desktop'){
    await fresh();
    // a wrong Why answer says only why that pick fails: never the right reason, in any of its wordings
    const whyLeaks=await q(()=>{
      const out=[],norm=s=>s.toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9' ]+/g,' ').replace(/\s+/g,' ').trim().replace(/\b\d(st|nd|rd|th)\b/g,'N').replace(/N(?: (?:and )?N)+/g,'N');
      const shingles=(s,n=6)=>{const w=norm(s).split(' '),o=new Set();for(let k=0;k+n<=w.length;k++)o.add(w.slice(k,k+n).join(' '));return o};
      for(let t=0;t<T.length;t++)for(const pk of ['drill','ex'])pool(t,pk).forEach((p,k)=>{
        const x=position(t,p,pk);if(!x.move&&t!==1)return;if(t===1&&!x.missing?.length)return;
        let set;try{set=explainSet(x)}catch(e){return}
        // every wording of the right answer (the wording is picked per board, so try a few ids)
        const rights=new Set();for(let r=0;r<12;r++){const o=explainSet({...x,id:x.id+'~'+r}).all.find(o=>o.right);if(o)rights.add(o.text)}
        const R=[...rights].map(s=>({s,n:norm(s),sh:shingles(s)}));
        // every wrong option in the pool (the three shown are picked per board)
        const wrongs=new Map();for(const S of [set,...Array.from({length:12},(_,r)=>explainSet({...x,id:x.id+'~'+r}))])for(const o of S.all)if(!o.right&&o.why)wrongs.set(o.why,o);
        for(const o of wrongs.values()){// area names don't count as a shared reason ("the 2nd, 3rd and 9th rows" only says where)
          const w=norm(o.why),sh=shingles(o.why);
          const hit=R.find(r=>w.includes(r.n)||[...sh].some(g=>r.sh.has(g)));
          if(hit)out.push(T[t].name+' '+pk+'#'+k+': “'+o.why+'” repeats “'+hit.s+'”')}
      });
      return out});
    ok('why-questions: a wrong answer’s text says only why that pick fails, never the right reason (no six words in a row from any wording of it)',!whyLeaks.length,whyLeaks.slice(0,4).join(' | '));
    // no board comes back inside a round, wrong answers and their "similar question" included: 25 rounds of every skill
    const rounds=await q(()=>{
      const realNow=Date.now;let n=0,dup=[];
      try{for(const t of ORDER)for(let r=0;r<25;r++){
        Date.now=()=>realNow()+r*7919+t*13;startSession(t,'audit');n++;const seen=[];
        for(let k=0;k<6&&session.task;k++){seen.push(session.task.x.b.join(''));if(k%3===1){session.task.state='wrong';sessionNext(true);seen.push(session.task.x.b.join(''))}session.task.state='right';sessionNext()}
        if(new Set(seen).size!==seen.length)dup.push(T[t].name+' #'+r)}}
      finally{Date.now=realNow;session.task=null}
      return {n,dup}});
    ok(`practice rounds: no board shows twice in a round (${rounds.n} rounds, similar questions included)`,rounds.n>=500&&!rounds.dup.length,rounds.dup.slice(0,5).join(', '));
    // a one-square Find question: a new tap replaces the pick instead of adding to it
    await skipWarm(3);await click('#app [data-a="lesson:3"]');await pathStep('drill');
    const one=await q(()=>{const k=pool(3,'drill').findIndex(p=>{const x=position(3,p,'drill');return x.move&&findTarget(3,x.move).length===1});session.task=buildDrillTask(3,'find','drill',k,'drill');render();
      const x=__sg.task().x;return {ok:findOne(__sg.task()),cs:cells.filter(c=>!x.b[c]).slice(0,2)}});
    await cell(one.cs[0]);await cell(one.cs[1]);
    ok('one-square Find: the second tap replaces the first pick',one.ok&&await q(c=>{const s=__sg.task().sel;return s.size===1&&s.has(c)},one.cs[1]),JSON.stringify(one));
    // Use it: the right digit goes in, however it was found; any other digit is a mistake, as in Play (counted, red,
    // not placed), with the board's reason when it has one
    await click('header [data-a="home"]');await click('#app [data-a="lesson:9"]');await pathStep('apply');
    const guess=await q(()=>{const s=__sg.solve,mv=solveNextMove(),skip=new Set(mv?.put?[mv.put[0]]:[]),m=solveNotesClean();
      return cells.find(j=>!s.b[j]&&!skip.has(j)&&size(m[j])>2&&size(s.m[j])>2)});
    // as in Play, the pad is live before a square is picked, and a tap with nothing to do does nothing
    const idle=await q(()=>{const s=__sg.solve,ks=[...document.querySelectorAll('#app .use-board .pad button')];return {sel:s.sel,live:ks.length===9&&ks.every(k=>!k.disabled),b:s.b.join('')}});
    await pad(5);
    ok('Use it: the pad is live with no square picked, and a tap then does nothing',idle.sel<0&&idle.live&&await q(b=>__sg.solve.b.join('')===b&&!__sg.solve.msg&&!document.querySelector('#app .use-toast'),idle.b),JSON.stringify(idle));
    const wrongD=await q(i=>{const s=__sg.solve;return values(solveNotesClean()[i]).find(d=>d!==s.sol[i])},guess);
    await cell(guess);await pad(wrongD);
    ok('Use it: a wrong digit that still looks possible is a mistake: not placed, counted, the square red, “That’s not this square’s digit.”',await q(i=>{const s=__sg.solve;return !s.b[i]&&s.mistakes===1&&document.querySelector('#app .practice-response .notice.try')?.innerText.trim()==='That’s not this square’s digit.'&&document.querySelector('#app .use-board [data-cell="'+i+'"]').classList.contains('bad')&&!document.querySelector('#app .use-toast')},guess));
    ok('Use it: no “can’t prove” words anywhere in the app',await q(()=>!/can’t prove|rule that one out|only erases notes you can prove/.test([solvePlace,solveErase,solveHint,action,enter].map(String).join(''))));
    // Notes on (Play's Notes tool): the square's notes light up on the pad, and every key stays live, as in Play
    await click('#app .use-tools [data-a="note-mode"]');await page.waitForTimeout(300);
    ok('Use it: the Notes tool turns on (blue, labeled plain Notes), the pad lights exactly the square’s notes, and every key stays live',await q(i=>{const s=__sg.solve,b=document.querySelector('#app .use-tools [data-a="note-mode"]'),on=[...document.querySelectorAll('#app .use-board .pad button.on')].map(k=>+k.innerText),en=[...document.querySelectorAll('#app .use-board .pad button:enabled')].map(k=>+k.innerText);
      const pr=document.body.appendChild(document.createElement('i'));pr.style.color='var(--c2)';const y=getComputedStyle(pr).color;pr.remove();const k=document.querySelector('#app .use-board .pad button.on');
      return s.mode==='erase'&&b.getAttribute('aria-pressed')==='true'&&b.getAttribute('aria-label')==='Notes'&&b.classList.contains('on')&&getComputedStyle(b).backgroundColor===(e=>{e.style.color='var(--blue-fill)';const c=getComputedStyle(e).color;e.remove();return c})(document.body.appendChild(document.createElement('i')))&&on.join()===values(s.m[i]).join()&&en.join()===digits.join()&&!!k&&getComputedStyle(k).backgroundColor===y},guess));
    ok('Use it: Notes on puts pad-notes-on on the pad; unlit keys look like notes (a smaller digit in your blue) in light and dark',await q(()=>{const p=document.querySelector('#app .use-board .pad'),u=p.querySelector('button:not(.on)'),l=p.querySelector('button.on');if(!p.classList.contains('pad-notes-on')||!u||!l)return false;
      const was=document.documentElement.dataset.theme,still=document.head.appendChild(document.createElement('style'));still.textContent='*{transition:none!important}';
      const col=v=>{const e=document.body.appendChild(document.createElement('i'));e.style.color=v;const c=getComputedStyle(e).color;e.remove();return c};
      const r=['light','dark'].every(th=>{document.documentElement.dataset.theme=th;const a=getComputedStyle(u),b=getComputedStyle(l),f=parseFloat(a.fontSize)/parseFloat(b.fontSize);
        return a.color===col('var(--bd-mine)')&&f>=.6&&f<=.78&&b.backgroundColor===col('var(--c2)')});
      document.documentElement.dataset.theme=was;still.remove();return r}));
    // any note can be erased, a wrong one or the square's answer; an erased answer comes back with the next hint
    const eraseTry=await q(i=>{const s=__sg.solve,ds=values(s.m[i]);return {right:s.sol[i],wrong:ds.find(d=>d!==s.sol[i])}},guess);
    for(const d of [eraseTry.wrong,eraseTry.right]){await cell(guess);await pad(d);
      ok(`Use it: Notes on, erasing a note no technique rules out yet (${d===eraseTry.right?'the square’s answer':'a wrong one'}) is allowed, no message, nothing counted`,await q(([i,d])=>{const s=__sg.solve;return !(s.m[i]&bit(d))&&!s.msg&&s.mistakes===1&&!document.querySelector('#app .use-toast')},[guess,d]))}
    const hintsBefore=await q(()=>__sg.solve.hints);
    await click('#app .use-tools [data-a="solve-hint"]');
    ok('Use it: after the answer note is erased, Hint puts it back first (red square, one hint) so the coach reads a sound board',await q(([i,h])=>{const s=__sg.solve;return !!(s.m[i]&bit(s.sol[i]))&&s.hints===h+1&&s.hint===0&&/was that square’s answer \(red\)\. It’s back now\./.test(document.querySelector('#app .practice-response .notice')?.innerText||'')&&document.querySelector('#app .use-board [data-cell="'+i+'"]').classList.contains('bad')},[guess,hintsBefore]));
    // a reload keeps the board with the answer note it erased gone (an old save's proof list is ignored)
    await q(i=>{const s=__sg.solve;s.m[i]&=~bit(s.sol[i]);persistApply();const o=progress.sessions[s.key];o.cuts=['0:1'];save()},guess);
    await page.reload();await page.waitForFunction(()=>__sg.solve&&!__sg.solve.multi);
    ok('Use it: a reload keeps a board whose answer note was erased (it isn’t thrown away), and its mistakes',await q(i=>{const s=__sg.solve;return !s.b[i]&&!(s.m[i]&bit(s.sol[i]))&&s.mistakes===1&&!('provenCuts' in s)},guess));
    // the right digit goes in even with no technique forcing it yet (and with its note erased), nothing counted
    const forced=await q(i=>{const s=__sg.solve,m=solveNotesClean();return [S.NAKED_SINGLE,S.HIDDEN_SINGLE,S.SCAN].some(k=>movesFor(s.b,m,k).some(mv=>mv.put?.[0]===i))},guess);
    await cell(guess);await pad(await q(i=>__sg.solve.sol[i],guess));
    ok('Use it: a right digit no single forces yet is placed, no message, no mistake',!forced&&await q(i=>{const s=__sg.solve;return s.b[i]===s.sol[i]&&!s.msg&&s.mistakes===1},guess),'forced:'+forced);
    await q(()=>{__sg.solve.mode='erase';render()});
    // Notes on, a digit that isn't one of the square's notes: Use it starts with every possible note, so it was already
    // ruled out. It says so (by the pad, and on the card), and nothing on the board changes or counts.
    {const mi=await q(()=>{const s=__sg.solve,i=cells.find(j=>!s.b[j]&&size(s.m[j])>1&&size(s.m[j])<9);return {i,d:digits.find(d=>!(s.m[i]&bit(d))),b:s.b.join(),m:s.m.join(),mistakes:s.mistakes,hints:s.hints}});
     await cell(mi.i);await pad(mi.d);
     ok('Use it: Notes on, a tapped digit that isn’t a note says “That one’s already ruled out.” and changes nothing, uncounted',await q(P=>{const s=__sg.solve,t=document.querySelector('#app .use-tools>.use-toast');
       return s.b.join()===P.b&&s.m.join()===P.m&&s.mistakes===P.mistakes&&s.hints===P.hints&&s.mode==='erase'&&!!t&&t.innerText.trim()==='That one’s already ruled out.'&&document.querySelector('#app .practice-response .notice')?.innerText.trim()==='That one’s already ruled out.'},mi),JSON.stringify(mi))}
    await click('#app .use-tools [data-a="note-mode"]');
    // a digit placed with the pad, then (Notes on) a tap on a note it proves out erases it, and press and hold a digit
    // with Notes off erases that note too (as in Play, the hold gives the other mode)
    // (the coach's moves are played until a single is open whose digit has notes in two or more squares around it)
    const prep=await q(()=>{const s=__sg.solve;
      for(let g=0;g<80;g++){
        for(const id of staleNotes()){const [i,n]=id.split(':').map(Number);solveErase(i,n)}
        const m=solveNotesClean(),put=[2,3].flatMap(k=>movesFor(s.b,m,k)).map(mv=>mv.put).find(([i,n])=>peers[i].filter(j=>!s.b[j]&&s.m[j]&bit(n)).length>=2);
        if(put){render();return put}
        const mv=solveNextMove();if(!mv)return null;
        if(mv.put)solvePlace(...mv.put);else for(const [i,n] of mv.cut)solveErase(i,n);
      }
      return null});
    if(prep){await cell(prep[0]);await pad(prep[1])}
    ok('Use it: with Notes off a proven digit tapped on the pad is placed',!!prep&&await q(([i,n])=>__sg.solve.b[i]===n,prep),JSON.stringify(prep));
    const proven=await q(()=>staleNotes().map(id=>id.split(':').map(Number)));
    if(ok('Use it: the placed digit leaves notes to erase',proven.length>0,JSON.stringify(proven))){
      const [pi,pd]=proven[0];
      await cell(pi);await click('#app .use-tools [data-a="note-mode"]');await pad(pd);
      ok('Use it: Notes on, a tap on a note a placed digit rules out erases it, no message',await q(([i,d])=>!(__sg.solve.m[i]&bit(d))&&!__sg.solve.msg&&!document.querySelector('#app .practice-response .notice.try'),[pi,pd]));
      await click('#app .use-tools [data-a="note-mode"]');
      const nx=await q(()=>staleNotes().map(id=>id.split(':').map(Number))[0]);
      if(nx){
        await cell(nx[0]);
        const k=await page.locator('#app .use-board [data-a="pad:'+nx[1]+'"]').boundingBox();
        await page.mouse.move(k.x+k.width/2,k.y+k.height/2);await page.mouse.down();await page.waitForTimeout(550);await page.mouse.up();await page.waitForTimeout(100);
        ok('Use it: press and hold a digit (Notes off) erases that note, and the digit isn’t placed',await q(([i,d])=>!(__sg.solve.m[i]&bit(d))&&!__sg.solve.b[i]&&__sg.solve.mode==='place',nx),JSON.stringify(nx));
      }
    }
    // a press and hold on a digit that isn't one of the square's notes (Notes off) does nothing: no change, flash or buzz
    {const hc=await q(()=>{const s=__sg.solve;progress.prefs.haptics=true;window.__buzz=0;navigator.vibrate=()=>{window.__buzz++;return true};const i=cells.find(j=>!s.b[j]&&size(s.m[j])<9);return [i,digits.find(d=>!(s.m[i]&bit(d)))]});
      await cell(hc[0]);const m0=await q(i=>__sg.solve.m[i],hc[0]);
      const k=await page.locator('#app .use-board [data-a="pad:'+hc[1]+'"]').boundingBox();
      await page.mouse.move(k.x+k.width/2,k.y+k.height/2);await page.mouse.down();await page.waitForTimeout(480);
      const held=await q(()=>!!document.querySelector('#app .use-board .play-held'));await page.mouse.up();await page.waitForTimeout(80);
      ok('Use it: a hold on a digit that isn’t one of the square’s notes does nothing, with no buzz or flash',!held&&await q(([i,d,m])=>!__sg.solve.b[i]&&__sg.solve.m[i]===m&&window.__buzz===0,[...hc,m0]),JSON.stringify(hc))}
    ok('Use it: Notes off again, no keys lit and no pad-notes-on',await q(()=>__sg.solve.mode==='place'&&!document.querySelector('#app .use-board .pad button.on')&&!document.querySelector('#app .use-board .pad.pad-notes-on')&&document.querySelector('#app .use-tools [data-a="note-mode"]').getAttribute('aria-pressed')==='false'));
    // the other notes that digit ruled out go too, so the next hint isn't an out-of-date nudge
    await q(()=>{for(const id of staleNotes()){const [i,n]=id.split(':').map(Number);solveErase(i,n)}render()});
    // one hint per move: Hint, Where?, Show me and Do it count once
    const h0=await q(()=>__sg.solve.hints);
    const rowAt=()=>q(()=>{const r=s=>{const e=document.querySelector(s).getBoundingClientRect();return [Math.round(e.top+scrollY),Math.round(e.left),Math.round(e.width)].join()};return [r('#app .use-board>.pad'),r('#app .use-tools'),r('#app [data-a="solve-hint"]'),r('#app .use-board>.board-frame')].join('|')});
    await page.mouse.move(1,1);await page.waitForTimeout(250);const at0=await rowAt();
    const labels=[];for(let k=0;k<4;k++){labels.push(await q(()=>document.querySelector('#app [data-a="solve-hint"]')?.innerText.trim()));await click('#app [data-a="solve-hint"]')}
    const h1=await q(()=>__sg.solve.hints);
    ok('Use it: a counted hint is saved straight away (a reload mid-hint keeps it)',await q(n=>__sg.progress().sessions[__sg.solve.key]?.hints===n,h1));
    await page.mouse.move(1,1);await page.waitForTimeout(250);const at1=await rowAt();
    ok('Use it: running the hint ladder moves nothing: the board, pad, tool row and Hint stay put (the board key goes on the message card)',at0===at1&&await q(()=>!document.querySelector('#app .use-board>.legend')),at0+' / '+at1);
    ok('Use it: the hint button steps Hint, Where?, Show me, Do it, and the whole move counts as one hint',labels.join()==='Hint,Where?,Show me,Do it'&&h1===h0+1,JSON.stringify({labels,h0,h1}));
    await click('#app [data-a="solve-hint"]');
    ok('Use it: the next move’s first hint counts as the second',await q(n=>__sg.solve.hints===n+2,h0));
    ok('Use it: Start over is a quiet link on the card, and Hint is Play’s Hint tool in the tool row (paper, yellow bulb)',await q(()=>{const r=document.querySelector('#app [data-a="apply-reset"]'),h=document.querySelectorAll('#app [data-a="solve-hint"]');const pr=document.body.appendChild(document.createElement('i'));pr.style.color='var(--c2)';const y=getComputedStyle(pr).color;pr.remove();
      return r&&!r.classList.contains('button')&&r.classList.contains('apply-restart')&&!!r.closest('.practice-response')&&h.length===1&&!!h[0].closest('.use-tools.play-tools')&&h[0].matches('.button.secondary.play-tool.play-hint-btn')&&getComputedStyle(h[0].querySelector('svg')).fill===y}));
    // Use it: every puzzle runs to the end on the coach's path, with a move's erases in several orders (first, last and
    // middle out), straight away or after its hints: no proven step is ever refused
    // one skill per call, with saving switched off while it runs (each step would write the whole save)
    const coach={runs:0,out:[]};
    for(let t=0;t<22;t++){const r=await q(t=>{
      const out=[],saved=JSON.stringify(progress),realSave=window.save;let runs=0;window.save=()=>{};
      try{const n=pool(t,'apply').length;if(!n||t===1)return {runs,out};
        for(let k=0;k<n;k++)for(const order of [0,1,2])for(const hinted of [false,true]){
          if(hinted&&order)continue;
          progress.lessons[t].applyIdx=k;startApply(t,true);const s=solve;if(!s||s.empty||s.multi)continue;runs++;
          let guard=0;const where=T[t].name+' #'+(k+1)+' order '+order+(hinted?' after hints':'');
          while(!s.done&&guard++<400){
            const mv=solveNextMove();if(!mv){out.push(where+': the coach finds no move');break}
            if(hinted){solveHint();if(s.msg&&!s.shown){staleNotes().forEach(id=>{const [i,d]=id.split(':').map(Number);solveErase(i,d)});continue}solveHint()}
            if(mv.put){solvePlace(mv.put[0],mv.put[1]);if(s.b[mv.put[0]]!==mv.put[1]){out.push(where+': placing '+mv.put[1]+' ('+techLabel(mv)+') was refused: '+(s.msg?.text||''));break}}
            const cuts=mv.cut.slice();if(order===1)cuts.reverse();if(order===2)cuts.sort((a,b)=>(a[0]*7+a[1])%5-(b[0]*7+b[1])%5);
            for(const [i,d] of cuts){if(s.b[i]||!(s.m[i]&bit(d)))continue;solveErase(i,d);if(s.m[i]&bit(d)){out.push(where+': erasing the '+d+' in square '+i+' ('+techLabel(mv)+') was refused');guard=999;break}}
          }
          if(!s.done&&guard<999)out.push(where+': not solved');
        }}
      finally{window.save=realSave;Object.assign(progress,JSON.parse(saved));save()}
      return {runs,out}},t);coach.runs+=r.runs;coach.out.push(...r.out)}
    ok(`Use it: every puzzle solves on the coach's path, erases in any order, with or without hints (${coach.runs} runs)`,coach.runs>40&&!coach.out.length,coach.out.slice(0,4).join(' | '));
    // a short phone (375x667): every Practice question's board and every Use it board fits on the first screen, light and
    // dark. A question's action bar is pinned to the bottom, so its board has to end above the bar (the board gives
    // way a little to fit, never below 240px), and the bar is whole on the screen with Check in it.
    await page.setViewportSize({width:375,height:667});
    for(const th of ['light','dark']){
      const fit=await q(th=>{progress.theme=th;save();render();const over=[];let n=0,small=999;
        for(const t of ORDER){progress.lessons[t].warm=true;save();action('lesson:'+t);action('stage:drill');
          // every board of the skill's Practice pool, as each kind of question it can be
          const kinds=[...new Set(drillPlanBase(t))];
          pool(t,'drill').forEach((pp,k)=>{for(const kind of kinds){try{session.task=buildDrillTask(t,kind,'drill',k,'drill')}catch(e){continue}if(!session.task)continue;render();scrollTo(0,0);
            const f=document.querySelector('#app .board-frame'),y=f.getBoundingClientRect().bottom,bar=document.querySelector('#app .qbar').getBoundingClientRect(),main=document.querySelector('#app .qbar-main .button').getBoundingClientRect();n++;small=Math.min(small,f.offsetWidth);
            if(y>bar.top||bar.bottom>innerHeight||main.bottom>innerHeight||main.top<bar.top)over.push(T[t].name+' '+kind+'#'+k+' board '+Math.round(y)+' bar '+Math.round(bar.top))}});
          action('stage:apply');scrollTo(0,0);const y=Math.max(...['.board-frame','.use-tools'].map(s=>document.querySelector('#app '+s)?.getBoundingClientRect().bottom||0));if(y>innerHeight)over.push(T[t].name+' Use it '+Math.round(y))}
        progress.theme='light';save();render();return {n,over,small}},th);
      ok(`375x667 ${th}: every Practice question (${fit.n}) has its whole board above the action bar, and every Use it board (with its pad and tool row) fits on the first screen`,fit.n>=900&&!fit.over.length&&fit.small>=240,'smallest board '+fit.small+'; '+fit.over.slice(0,5).join(', '));
    }
    // the action bar on every question screen: on a phone pinned to the bottom, one row that never wraps, the main
    // button (Check, Next...) whole on the screen; back, then Hint (or Try another), then the main action, everywhere
    for(const [bw,bh] of [[320,568],[375,667],[390,844]]){
      await page.setViewportSize({width:bw,height:bh});await page.waitForTimeout(100);
      const bars=await q(()=>{const out=[],bad=[];
        const look=name=>{render();scrollTo(0,0);const bar=document.querySelector('#app .qbar');if(!bar){bad.push(name+': no bar');return}
          const r=bar.getBoundingClientRect(),kids=[...bar.querySelectorAll('.button')],rs=kids.map(b=>b.getBoundingClientRect());
          const back=bar.firstElementChild,main=bar.querySelector('.qbar-main .button'),mid=bar.querySelector('.qbar-mid .button');
          const why=[];
          if(getComputedStyle(bar).position!=='fixed'||Math.abs(r.bottom-innerHeight)>1||r.left!==0||Math.abs(r.right-innerWidth)>1)why.push('not pinned');
          if(rs.some(x=>Math.abs(x.top-rs[0].top)>1))why.push('wraps');
          if(kids.some(b=>b.scrollWidth>b.clientWidth+1))why.push('label cut');
          if(!main||main.getBoundingClientRect().bottom>innerHeight||main.getBoundingClientRect().top<0)why.push('main off screen');
          if(!back.matches('.qbar-back')||back.getAttribute('aria-label')?.length<5)why.push('no back first');
          const order=[back,mid,main].filter(Boolean).map(b=>b.getBoundingClientRect().left);if(order.some((x,k)=>k&&x<=order[k-1]))why.push('order');
          if(Math.abs(rs[rs.length-1].right-(innerWidth-parseFloat(getComputedStyle(bar).paddingRight)))>2)why.push('main not rightmost');
          out.push(name+': '+kids.map(b=>b.innerText.trim()||'‹').join(' | '));if(why.length)bad.push(name+': '+why.join(', '))};
        for(const t of [S.SCAN,S.NOTES,S.NAKED_SINGLE,S.ELIM,S.HIDDEN_SUBSET,S.CORNER,S.CENTER,S.XWING,S.TOGETHER]){
          progress.lessons[t].warm=true;save();action('lesson:'+t);action('stage:drill');
          for(const kind of [...new Set(drillPlanBase(t))]){let task;try{task=session.task=buildDrillTask(t,kind,'drill',0,'drill')}catch(e){continue}
            look(T[t].name+' '+kind);
            task.hint=maxHint(task);look(T[t].name+' '+kind+' at Answer');task.hint=0;
            revealTask(task);task.tries=1;look(T[t].name+' '+kind+' shown after a miss');}
        }
        // the last question: See results; looking back: Results
        session.i=session.plan.length-1;look('last question shown');session.i=0;
        sessionNext();session.view=0;look('looking back');session.view=null;
        // the warm-up, first and last step
        {const L=progress.lessons[S.KITE];Object.assign(L,{warm:false,drilled:false,passed:false,mastered:false,attempts:[],step:1});delete progress.sessions[drillKey(S.KITE,'drill')];delete liveDrills[drillKey(S.KITE,'drill')];save();action('lesson:'+S.KITE);action('stage:drill');look('warm-up step 1');
          L.step=warmup.steps.length-1;buildLearnTask();revealTask(warmup.task);look('warm-up last step answered');L.warm=true;save()}
        // Spot practice and Keep sharp, open and answered
        progress.lessons[S.XWING].mastered=progress.lessons[S.POINTING].mastered=true;save();
        action('lesson:'+S.XWING);action('stage:spot');look('spot');revealTask(spotRun.task);look('spot answered');
        action('keep');look('keep sharp');
        // Use it's notes puzzle (Check)
        action('lesson:'+S.NOTES);action('stage:apply');look('Use it notes puzzle');
        return {out,bad}});
      ok(`action bar at ${bw}x${bh}: pinned to the bottom, one row, back first and the main button whole on the right, on every question screen (${bars.out.length})`,bars.out.length>=40&&!bars.bad.length,bars.bad.slice(0,6).join(' / '));
      if(bw===390){
        ok('action bar: the words follow the approved set (Check, Next, See results, Results, Start the round, Try another, No | Yes; Hint, Where?, Show me, Answer)',bars.out.every(s=>s.split(': ').slice(1).join(': ').split(' | ').every(w=>['‹','Check','Next','See results','Results','Start the round','Try another','No','Yes','Hint','Where?','Show me','Answer','Back to Learn','Skip'].includes(w))),bars.out.filter(s=>!/: (‹)( \| (Check|Next|See results|Results|Start the round|Try another|No|Yes|Hint|Where\?|Show me|Answer))+$/.test(s)).slice(0,4).join(' / '));
        // the bar never covers a card: the page keeps room under the last one, and a feedback card scrolls clear of it
        ok('action bar: a hint card scrolls clear of the bar, and the page has room under it',await q(()=>{progress.lessons[S.XWING].warm=true;action('lesson:'+S.XWING);action('stage:drill');session.task=buildDrillTask(S.XWING,'find','drill',0,'drill');render();scrollTo(0,document.body.scrollHeight);
          const bar=document.querySelector('#app .qbar').getBoundingClientRect(),last=[...document.querySelectorAll('#app .studio>:not(.qbar)')].filter(e=>e.offsetParent).pop().getBoundingClientRect();return last.bottom<=bar.top}));
        await q(()=>{scrollTo(0,0);action('hint')});await q(()=>showFeedback());await page.waitForTimeout(700);
        ok('action bar: after Hint, its card sits above the bar',await q(()=>{const n=document.querySelector('#app .hint-note').getBoundingClientRect(),bar=document.querySelector('#app .qbar').getBoundingClientRect();return n.bottom<=bar.top+1&&n.top>=0}));
      }
    }
    // the double-tap guard covers the bar: a second tap where Next was lands on Check and is held back; back moves once
    await page.setViewportSize({width:390,height:844});
    {const tapTwice=sel=>q(sel=>{const el=document.querySelector(sel),r=el.getBoundingClientRect(),p={clientX:r.x+r.width/2,clientY:r.y+r.height/2,bubbles:true,cancelable:true,detail:1};
       el.dispatchEvent(new MouseEvent('click',p));document.elementFromPoint(p.clientX,p.clientY).dispatchEvent(new MouseEvent('click',p));},sel);
     await q(()=>{action('home');progress.lessons[S.XWING].warm=true;action('lesson:'+S.XWING);action('stage:drill');startSession(S.XWING,'drill');action('reveal');render()});
     await page.waitForTimeout(400);await tapTwice('#app .qbar-main [data-a="next"]');
     ok('tap guard: Next then a quick second tap on Check (same slot in the bar) only moves on',await q(()=>__sg.session.i===1&&__sg.task().state==='open'&&!__sg.task().issue&&!__sg.task().tries));
     await page.waitForTimeout(400);await q(()=>{action('reveal');action('next');render()});await page.waitForTimeout(400);
     await tapTwice('#app .qbar-back');
     ok('tap guard: a quick double tap on the bar’s back goes back one question',await q(()=>__sg.session.view===1),String(await q(()=>__sg.session.view)));
     await page.waitForTimeout(400);}
    // laptops: the bar sits under the card, not pinned, in the same order; every kind of question keeps one card width
    await page.setViewportSize({width:1440,height:900});
    {const lap=await q(()=>{const seen=new Set(),bad=[];progress.lessons[S.XWING].warm=true;action('lesson:'+S.XWING);action('stage:drill');
       for(const kind of [...new Set(drillPlanBase(S.XWING))]){session.task=buildDrillTask(S.XWING,kind,'drill',0,'drill');render();scrollTo(0,0);
         const c=document.querySelector('#app .practice-brief').getBoundingClientRect(),bar=document.querySelector('#app .qbar'),r=bar.getBoundingClientRect(),resp=document.querySelector('#app .practice-response').getBoundingClientRect();
         seen.add(Math.round(c.left)+':'+Math.round(c.width));
         if(getComputedStyle(bar).position==='fixed'||r.top<c.bottom||r.left!==c.left||[...bar.querySelectorAll('.button')].some((b,k,a)=>Math.abs(b.getBoundingClientRect().top-a[0].getBoundingClientRect().top)>1))bad.push(kind)}
       return {seen:[...seen],bad}});
     ok('laptop: the action bar sits under the card in one row, and every kind of question has the same card place and width',lap.seen.length===1&&!lap.bad.length,JSON.stringify(lap));}
    await page.setViewportSize({width:w,height:h});
    // naked singles: Spot practice ends after two right, with the way back to the skill map, and leaves Keep sharp
    await fresh();
    await q(()=>{for(const t of [0,1,2,3,7])__sg.progress().lessons[t].mastered=true;save();render()});
    ok('naked singles: on Keep sharp before their Spot practice ends',await q(()=>keepSkills().includes(2)));
    // vision 2 (Round 5): the level sits under Spot practice's title; naked singles (two boards, no levels) shows none
    ok('naked singles: the Spot practice header shows no level',await q(()=>{action('lesson:2');action('stage:spot');const e=document.querySelector('#app .ls-spot-head .ls-sub')?.innerText.trim();action('home');return /^Naked singles$/.test(e)}));
    ok('Spot practice dots: filled purple, like the question line’s tap dashes (vision 2)',await q(()=>{action('lesson:2');action('stage:spot');__sg.progress().lessons[2].spot.got=1;render();const d=document.querySelector('#app .spot-card .spot-dot-on');const c=d&&getComputedStyle(d).backgroundColor,card=getComputedStyle(document.querySelector('#app .spot-card')).backgroundColor;__sg.progress().lessons[2].spot.got=0;action('home');const e=document.body.appendChild(document.createElement('i'));e.style.color='var(--bd-key)';const k=getComputedStyle(e).color;e.remove();return !!c&&c!==card&&c===k}));
    await click('#app [data-a="lesson:2"]');await q(()=>action('stage:spot'));
    const nsRight=async()=>{const p=await q(()=>__sg.task().x.move.put[0]);await cell(p);await click('#app [data-a="check"]')};
    await nsRight();
    ok('naked singles: one right, the card counts toward two, and Next board',await q(()=>/1 right\. 1 more and you’re done\./.test(document.querySelector('#app .spot-card')?.innerText||'')&&!!document.querySelector('#app [data-a="spot-next"]')&&!document.querySelector('#app .spot-enough')));
    await advance('#app [data-a="spot-next"]');await nsRight();
    // vision 2: the bar's way out goes to Learn now (was Back to skill map)
    ok('naked singles: two right shows “You’ve got this one” with Back to Learn in the bar, and no Next',await q(()=>{const c=document.querySelector('#app .spot-enough');return !!c&&/You’ve got this one/.test(c.innerText)&&!c.querySelector('.button')&&document.querySelector('#app .qbar-main .button')?.dataset.a==='learn'&&!document.querySelector('#app [data-a="spot-next"]')}));
    ok('naked singles: they leave Keep sharp',await q(()=>!keepSkills().includes(2)&&keepSkills().includes(3)));
    await page.reload();await q(()=>action('lesson:2'));await q(()=>action('stage:spot'));
    ok('naked singles: after a reload, Spot practice still shows the card (no new board) and Keep sharp still leaves them out',await q(()=>!!document.querySelector('#app .spot-enough')&&!document.querySelector('#app [data-a="spot-next"]')&&__sg.progress().lessons[2].spot.got===2&&!keepSkills().includes(2)));
    await click('#app :is(.spot-enough,.qbar-main) [data-a="learn"]');
    ok('naked singles: Back to Learn goes to Learn',await q(()=>__sg.page==='learn'));
    ok('naked singles, mastered and done: Up next on Today is another skill, and the lesson opens on its Mastered screen',await q(()=>{action('home');const c=document.querySelector('#app .today-hero-go')?.dataset.a;action('lesson:2');const m=!!document.querySelector('#app .mastered-card');action('home');return c!=='lesson:2'&&m}),await q(()=>document.querySelector('#app .today-hero-go')?.dataset.a));
    noErrors('lessons round');
  }

  // ---------- Saves from before Apply had 5 puzzles ----------
  await page.evaluate(()=>{page='home';game=null;localStorage.clear();localStorage.setItem('stillgrid-training',JSON.stringify({v:4,welcomed:true,lessons:{elim:{stage:'learn',step:2,seen:true},xwing:{stage:'apply',passed:true,applied:true},hiddensingle:{stage:'apply',passed:true,applied:true,mastered:true},pointing:{stage:'apply',applied:true},swordfish:{stage:'mastery',passed:true}},sessions:{'apply:xwing:zzz':{b:'junk'},['apply:xwing:'+'x']:{b:5,m:'oops'}}}))});
  await page.goto(url);
  await click('#app [data-a="lesson:9"]');
  ok('old save: X-Wing keeps passed (Watch and Practice ticked), its old Apply solve no longer counts, nothing crashes',await q(()=>{const L=__sg.progress().lessons[9];return L.passed&&!L.mastered&&[...document.querySelectorAll('#app .path-strip .path-step:not([data-a="stage:spot"])')].map(b=>b.classList.contains('path-done')?1:0).join('')==='110'&&applySolved(9)===0&&document.querySelectorAll('#app .board .cell').length===81}));
  await click('header [data-a="home"]');await click('#app [data-a="lesson:10"]');
  ok('old save: a lesson saved on the mastery round opens on Practice, with no warm-up',await q(()=>__sg.progress().lessons[10].stage==='drill'&&__sg.task()?.mode==='drill'&&!/mastery/i.test(document.body.innerText)));
  await click('header [data-a="home"]');
  ok('old save: a mastered skill stays mastered',await q(()=>{const tileOf=l=>{action('learn');if(!document.querySelector('#app [data-a="lesson:'+l+'"]'))action('level:'+GROUPS.findIndex(x=>x[2].includes(l)));return document.querySelector('#app [data-a="lesson:'+l+'"]')};return __sg.progress().lessons[3].mastered&&!!tileOf(3)?.querySelector('.lp-tile-done')}));
  await click('#app [data-a="lesson:4"]');
  ok('old save: part-way through the old Learn (Elimination, step 2), Watch is ticked',await q(()=>__sg.progress().lessons[4].learned&&document.querySelector('#app .path-strip [data-a="stage:learn"]').classList.contains('path-done')));
  await pathStep('drill');
  ok('old save: its warm-up starts at 1 of 2',await q(()=>/^Warm-up · 1 of 2$/i.test(document.querySelector('#app .practice-brief .eyebrow')?.innerText||'')),await q(()=>document.querySelector('#app .practice-brief .eyebrow')?.innerText));
  noErrors('old Apply saves');

  // ---------- A save from main with Use it puzzles that round 1 replaced (tests/fixtures/round1-apply-save.json) ----------
  {
    const R=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/round1-apply-save.json'),'utf8'));
    await page.evaluate(s=>{page='home';game=null;localStorage.clear();localStorage.setItem('stillgrid-training',JSON.stringify(s))},R.save);
    await page.goto(url);
    ok('round 1 save: Simple Coloring still has 3 solves and its Use it tick, X-Wing 1 and stays in Keep sharp',await q(()=>applySolved(16)===3&&applyMet(16)&&__sg.progress().lessons[16].mastered&&applySolved(9)===1&&keepSkills().includes(9)&&(()=>{const tileOf=l=>{action('learn');if(!document.querySelector('#app [data-a="lesson:'+l+'"]'))action('level:'+GROUPS.findIndex(x=>x[2].includes(l)));return document.querySelector('#app [data-a="lesson:'+l+'"]')};return !!tileOf(16)?.querySelector('.lp-tile-done')})()));
    // the unfinished Empty Rectangle puzzle was on a retired board: Use it opens the board now in its place, fresh
    await click('#app [data-a="lesson:21"]');
    ok('round 1 save: Empty Rectangle Use it opens puzzle 2 fresh, on the new board, no leftover',await q(()=>{const s=__sg.solve;return s&&s.t===21&&s.idx===1&&s.p.b===pool(21,'apply')[1].b&&s.b.every((n,i)=>n===s.given[i])&&s.mistakes===0&&document.querySelectorAll('#app .board .cell').length===81&&!Object.keys(__sg.progress().sessions).some(k=>k.startsWith('apply:er:nyyluu'))}));
    await click('header [data-a="home"]');await click('#app [data-a="lesson:9"]');
    ok('round 1 save: X-Wing Use it shows puzzle 4 solved',await q(()=>__sg.solve?.t===9&&document.querySelectorAll('#app .apply-dot')[3]?.classList.contains('solved')&&document.querySelectorAll('#app .apply-dot.solved').length===1));
    await click('header [data-a="home"]');await click('#app [data-a="keep"]');
    ok('round 1 save: Keep sharp opens on its board',await q(()=>__sg.page==='keep'&&!!__sg.task()&&document.querySelectorAll('#app .board .cell').length===81));
    await click('header [data-a="home"]');
    noErrors('round 1 save');
  }

  // ---------- A v5 save with plenty of answers: Practice still says how to answer (tap and Check, or No) ----------
  await page.evaluate(()=>{page='home';game=null;localStorage.clear();localStorage.setItem('stillgrid-training',JSON.stringify({v:5,welcomed:true,lessons:{xwing:{stage:'drill',step:1,seen:true,learned:true,warm:true,drilled:true,attempts:[1,2,3,4,5,6,7,8].map(time=>({ok:true,time}))}}}))});
  await page.goto(url);
  ok('v5 save: the Practice how-to count starts at 0, whatever the attempts',await q(()=>__sg.progress().how.drill===0));
  await click('#app [data-a="lesson:9"]');
  const howLine=await q(()=>{for(let k=0;k<7;k++){const t=__sg.task();if(!t)return null;if(t.kind==='spot'&&spotTaps(t.x.t))return {how:!!t.how,text:document.querySelector('#app .studio')?.innerText||''};revealTask(t);action('next')}return null});
  ok('v5 save: the first Practice Find question shows the tap-and-Check line',!!howLine?.how&&/Tap its four squares, then Check\./.test(howLine.text)&&!/tap No/.test(howLine.text),JSON.stringify(howLine).slice(0,200));
  // Practice rounds saved with a "none" question (before every Find question had its pattern)
  {
    const tk=(kind,pk,idx,qi,more={})=>({src:{id:'xwing',kind,pk,idx},qi,retry:false,counted:false,hint:0,state:'open',tries:0,sel:[],cell:-1,digit:0,notes:[],cuts:[],choice:null,yes:null,pick:null,notesBy:null,...more});
    const plan=[['xwing','find'],['xwing','spot-'],['xwing','cut'],['xwing','explain'],['xwing','spot+'],['xwing','find']];
    const base={v:7,welcomed:true,how:{spot:3,keep:3,drill:3},lessons:{xwing:{stage:'drill',step:1,seen:true,learned:true,warm:true}}};
    await page.evaluate(([base,s])=>{page='home';game=null;localStorage.clear();localStorage.setItem('stillgrid-training',JSON.stringify({...base,sessions:{'drill:xwing:drill':s}}))},[base,{plan,i:1,retries:0,seed:5,used:['xwing:drill:0','xwing:none:0'],hist:[tk('find','drill',0,0,{state:'right'})],cur:tk('spot-','none',0,1)}]);
    await page.goto(url);await click('#app [data-a="lesson:9"]');
    const a=await q(()=>{const s=__sg.session;return {i:s.i,hist:s.hist.length,kind:s.task.kind,plan:s.plan.map(p=>p[1]).join(),none:s.task.src.pk,no:!!document.querySelector('#app [data-a="spot-no"]')}});
    ok('old round: a "none" question on screen gives way to a new question in its slot; the rest of the round goes on, a third Find question erasing notes instead',a.i===1&&a.hist===1&&a.kind==='explain'&&a.plan==='find,explain,cut,explain,spot+,cut'&&a.none==='drill'&&!a.no,JSON.stringify(a));
    await page.evaluate(([base,s])=>{page='home';game=null;localStorage.clear();localStorage.setItem('stillgrid-training',JSON.stringify({...base,sessions:{'drill:xwing:drill':s}}))},[base,{plan,i:2,retries:0,seed:5,used:[],hist:[tk('find','drill',0,0,{state:'right'}),tk('spot-','none',0,1,{state:'right',yes:0})],cur:tk('cut','drill',1,2)}]);
    await page.goto(url);await click('#app [data-a="lesson:9"]');
    const b=await q(()=>{const s=__sg.session;return {i:s.i,hist:s.hist.length,plan:s.plan.map(p=>p[1]),kind:s.task.kind}});
    ok('old round: one that already answered a "none" question starts a new round, with no "none" question',b.i===0&&b.hist===0&&b.plan.length===6&&!b.plan.includes('spot-'),JSON.stringify(b));
    noErrors('old rounds with a "none" question');
  }
  noErrors('v5 how-to line');

  // ---------- Stale or broken saved progress ----------
  for(const junk of ['{"stats":[{"attempts":[]}],"days":[]}','not json','{"v":1,"lessons":"oops","theme":"dark"}',JSON.stringify({stats:Array(13).fill({attempts:[{ok:true,time:1}],mastered:true,stage:'apply',step:9})})]){
    await page.evaluate(j=>{page='home';game=null;localStorage.clear();localStorage.setItem('stillgrid-training-v1',j);localStorage.setItem('stillgrid-training',j)},junk);
    await page.goto(url);
    if(await page.locator('[data-a="onboard-go"]').count()){await page.click('[data-a="onboard-go"]');await page.click('[data-a="welcome-skip"]')};
    // vision 2: Today with Up next, and all 22 skills on Learn (was the skill map's 22)
    const r=await q(()=>({hero:!!document.querySelector('#app .today-hero'),skills:(action('learn'),[1,2,3].forEach(g=>action('level:'+g)),document.querySelectorAll('#app [data-a^="lesson:"]:not(.lp-next-go)').length),v:JSON.parse(localStorage.getItem('stillgrid-training')).v}));
    ok('saved data '+junk.slice(0,24)+'…: app recovers',r.hero&&r.skills===22&&r.v===7,JSON.stringify(r));
    await click('#app [data-a="lesson:3"]');
    // vision 2 (Round 5): a mastered skill opens on Mastered, which fills the screen and has no board
    ok('saved data '+junk.slice(0,24)+'…: lesson opens',await q(()=>document.querySelectorAll('#app .board .cell').length===81||!!document.querySelector('#app .ls-mastered .ls-seal')));
  }
  noErrors('storage migration');

  // ---------- Auto by default for a new install (a dark device gets dark); old Match device saves become Light ----------
  {
    const dk=await browser.newContext({viewport:{width:w,height:h},colorScheme:'dark'}),dp=await dk.newPage();
    // the first paint: what the page shows before any script has run
    await dp.route('**/*.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
    await dp.goto(url);
    const first=await dp.evaluate(()=>({theme:document.documentElement.dataset.theme||'',bg:getComputedStyle(document.body).backgroundColor}));
    await dp.unroute('**/*.js');
    await dp.goto(url);
    // vision 2 Round 7: a fresh visit opens Welcome, purple on purpose; the app's own page color is the one under it
    const fresh1=await dp.evaluate(()=>{const r=document.documentElement,wl=r.classList.contains('gs-wl-hi');r.classList.remove('gs-wl-hi');const bg=getComputedStyle(document.body).backgroundColor;r.classList.toggle('gs-wl-hi',wl);return {theme:r.dataset.theme,saved:__sg.progress().theme,bg,welcome:wl}});
    ok('Auto default: on a dark device a new install is dark and saved as Auto (Welcome purple on top; before any script the page is light)',first.theme!=='dark'&&first.bg!==fresh1.bg&&fresh1.welcome&&fresh1.theme==='dark'&&fresh1.saved==='auto',JSON.stringify([first,fresh1]));
    await dp.evaluate(()=>{localStorage.setItem('stillgrid-training',JSON.stringify({v:5,theme:'auto',welcomed:true,lessons:{}}))});await dp.goto(url);
    ok('light default: a v5 save on Match device opens light and is saved as light',await dp.evaluate(()=>document.documentElement.dataset.theme==='light'&&JSON.parse(localStorage.getItem('stillgrid-training')).theme==='light'));
    await dp.evaluate(()=>{localStorage.setItem('stillgrid-training',JSON.stringify({v:5,theme:'dark',welcomed:true,lessons:{}}))});await dp.goto(url);
    ok('light default: a saved Dark stays dark',await dp.evaluate(()=>document.documentElement.dataset.theme==='dark'));
    // the browser bar color: every theme-color meta (one per color scheme) follows the theme shown, not the device
    const bar=()=>dp.evaluate(()=>{if(document.querySelectorAll('meta[name="theme-color"]').length<2){document.head.appendChild(Object.assign(document.createElement('meta'),{name:'theme-color',content:'#f5f3fb',media:'(prefers-color-scheme: light)'}));render()}return [...document.querySelectorAll('meta[name="theme-color"]')].map(m=>m.content)});
    const barDark=await bar();
    await dp.evaluate(()=>{__sg.progress().theme='light';render()});const barLight=await bar();
    ok('theme color: the browser bar is the night background in Dark and paper in Light, on a dark device, in every theme-color tag',barDark.length>=2&&barDark.every(c=>c==='#15122c')&&barLight.every(c=>c==='#f5f3fb'),JSON.stringify([barDark,barLight]));
    await dp.evaluate(()=>{const p=__sg.progress();p.theme='auto';save()});await dp.goto(url);
    ok('light default: Match device chosen now follows the device',await dp.evaluate(()=>__sg.progress().theme==='auto'&&document.documentElement.dataset.theme==='dark'));
    await dk.close();
  }

  // ---------- A laptop screen (1280x800): the lesson fits without scrolling ----------
  if(tag==='desktop'){
    await page.setViewportSize({width:1280,height:800});await fresh();
    for(const l of [9,7]){
      await click('#app [data-a="lesson:'+l+'"]');await pathStep('learn');await tutReady(l);
      const fit=await q(async l=>{const still=document.head.appendChild(Object.assign(document.createElement('style'),{textContent:'*{animation:none!important;transition:none!important}'}));
        const bad=[],chk=w=>{scrollTo(0,0);if(document.documentElement.scrollHeight>innerHeight)bad.push(w+' '+document.documentElement.scrollHeight)};
        for(let k=0;k<tut.frames.length;k++){tut.k=k;render();chk('walkthrough step '+(k+1))}
        action('stage:drill');for(let k=0;k<6&&warmup?.task;k++){chk('warm-up '+k);revealTask(warmup.task);render();chk('warm-up answered '+k);if(__sg.progress().lessons[l].step>=warmup.steps.length-1)break;action('learn-next')}
        action('warm-done');
        for(const kind of drillPlanBase(l).map(k=>k.replace(/[+-]$/,''))){const t=buildDrillTask(l,kind,'drill',0,'drill');t.qi=0;session.task=t;render();chk(kind);revealTask(t);render();chk(kind+' answered')}
        action('stage:apply');render();chk('use it');
        still.remove();return bad},l);
      ok(`laptop 1280x800, lesson ${l}: walkthrough, warm-up, every round question and Use it fit without scrolling`,!fit.length,fit.join(', '));
      await click('header [data-a="home"]');
    }
    await page.setViewportSize({width:w,height:h});
  }
  await ctx.close();
}
await browser.close();
if(!skipShared){
  const guide=fs.readFileSync(path.join(root,'tools/README.md'),'utf8');
  const steps=new Map([...guide.matchAll(/^(\d+)\. `node (tools\/\S+?\.mjs)\b/gm)].map(([,n,script])=>[n,script]));
  const note=guide.split('\n').find(line=>line.startsWith('Not every run needs every step'));
  const play=note?.slice(note.indexOf('Play'));
  const [,update,build]=play?.match(/step (\d+).*step (\d+)/)??[];
  ok('tools README: updating shipped Play points to injection after candidate generation',
    steps.get(update)==='tools/inject-play.mjs'&&steps.get(build)==='tools/build-play.mjs',play);

  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const scripts=[...html.matchAll(/<script src="([^"]+)"/g)].map(([,file])=>fs.readFileSync(path.join(root,file),'utf8'));
  const src=[html,...scripts].join('\n');
  ok('no "Take the mastery round" (or any mastery round button) left in the app',!/Take the mastery round|Try the mastery round again|mastery round'|stage:mastery/.test(src));
}
console.log(results.filter(r=>accessibilityOnly||round2Fix||followupOnly||bugHuntOnly||reviewOnly||lastOnly||r.includes('FAIL')).join('\n'));
console.log('\n'+(results.length-failed)+' passed, '+failed+' failed');
process.exit(failed?1:0);
