// Vision 2, Round 2: the board, its keys, the answer panel, short phones, wide screens and the keyboard.
//   - right and wrong squares carry no tick or cross glyph (color and frame only), in light and dark
//   - number keys show the digit only: no counts
//   - on short phones (375x667, 320x568) the answer panel never covers the pattern squares
//   - laptop (1280x800): rail, the board left and the column right, the panel a card in the column
//   - tablet (768x1024): rail, one column with the board on top and the keys in one row
//   - every key in HANDOFF 3.11's table, in Play and in a lesson
//   - the asked digit's sun badge: ink digit at 4.5:1 or more on every square, solid purple ones included
//   node tests/v2-board.mjs
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import path from 'node:path';
import {root} from '../tools/engine.mjs';

let passed=0,failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));c?passed++:failed++};
const app='file://'+path.join(root,'index.html');
const browser=widenText(await chromium.launch());
const start=async(viewport,o={})=>{
  const ctx=await browser.newContext({viewport,reducedMotion:'reduce',...o});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(app);await page.locator('[data-a="onboard-go"]').click();await page.locator('[data-a="welcome-skip"]').click();
  return {ctx,page,errors};
};
// a Practice question of a skill, opened fresh
const drill=(page,name,kind)=>page.evaluate(([name,kind])=>{const t=T.findIndex(x=>x.name===name);Object.assign(progress.lessons[t],{learned:true,warm:true});save();action('lesson:'+t);action('stage:drill');session.task=buildDrillTask(t,kind,'drill',0,'drill');render();return t},[name,kind]);

// ---------- 1. no glyphs on right and wrong squares; 2. no counts on the keys ----------
for(const theme of ['light','dark']){
  console.log(`\n== glyphs and keys, 402x874 ${theme}`);
  const {ctx,page,errors}=await start({width:402,height:874},{colorScheme:theme,isMobile:true,hasTouch:true});
  await page.evaluate(th=>{progress.theme=th;save();render()},theme);
  const glyphs=sel=>page.evaluate(sel=>[...document.querySelectorAll('#app '+sel)].map(c=>{const a=getComputedStyle(c,'::after');return {n:c.dataset.cell,mask:a.maskImage||a.webkitMaskImage||'none',text:c.textContent,content:a.content}}),sel);
  const noGlyph=list=>list.length>0&&list.every(g=>g.mask==='none'&&!/[✓✕✗✔×]/.test(g.text)&&!/[✓✕✗✔×]/.test(g.content));
  await drill(page,'X-Wing','find');
  await page.evaluate(()=>{session.task.x.move.key.forEach(i=>clickCell(i));action('check')});
  const right=await glyphs('.board .cell.answer');
  ok(`${theme}: right squares have a frame and tint, no tick glyph`,noGlyph(right),JSON.stringify(right.slice(0,2)));
  const frame=await page.evaluate(()=>{const c=document.querySelector('#app .board .cell.answer');const a=getComputedStyle(c,'::after');return {bg:getComputedStyle(c).backgroundColor,shadow:a.boxShadow,ok:getComputedStyle(document.documentElement).getPropertyValue('--bd-ok').trim()}});
  ok(`${theme}: a right square has the mint frame`,/inset/.test(frame.shadow)&&frame.shadow!=='none',JSON.stringify(frame));
  await drill(page,'X-Wing','find');
  await page.evaluate(()=>{const k=session.task.x.move.key,bad=cells.find(i=>!session.task.x.b[i]&&!k.includes(i));clickCell(bad);action('check')});
  const wrong=await glyphs('.board .cell.bad');
  ok(`${theme}: wrong squares have a frame and tint, no cross glyph`,noGlyph(wrong),JSON.stringify(wrong.slice(0,2)));
  // keys: Play, Use it and a Practice question with the number keys
  const keys=async()=>page.evaluate(()=>[...document.querySelectorAll('#app .pad button')].map(b=>({a:b.dataset.a,t:b.textContent.trim(),kids:b.querySelectorAll(':scope>:not(svg)').length})));
  const digitsOnly=k=>k.length>=9&&k.every(x=>x.a.startsWith('pad:')&&x.a!=='pad:0'?x.t===x.a.slice(4)&&x.kids===0:x.t===''||x.t==='×');
  await page.evaluate(()=>{action('play');if(!game)action('play-start')});
  const play=await keys();
  ok(`${theme}: Play's keys show the digit only (no counts), with an eraser as the tenth`,digitsOnly(play)&&play.length===10&&play[9].a==='erase',JSON.stringify(play));
  const rows=await page.evaluate(()=>[...new Set([...document.querySelectorAll('#app .pad button')].map(b=>Math.round(b.getBoundingClientRect().top)))].length);
  ok(`${theme}: Play's keys sit in two rows of five`,rows===2,rows+' rows');
  const h=await page.evaluate(()=>Math.round(document.querySelector('#app .pad button').getBoundingClientRect().height));
  ok(`${theme}: number keys are 52px tall on a phone`,h===52,h+'px');
  // a digit placed nine times: same look, no count
  const full=await page.evaluate(()=>{const n=game.solution[0];for(const i of cells)if(game.solution[i]===n&&!game.data.b[i])game.data.b[i]=n;render();const k=document.querySelector('#app [data-a="pad:'+n+'"]');return {text:k.textContent,op:getComputedStyle(k).opacity,disabled:k.disabled}});
  ok(`${theme}: a finished digit's key keeps its look and shows no count`,full.text.trim().length===1&&full.op==='1',JSON.stringify(full));
  await page.evaluate(()=>{const t=T.findIndex(x=>x.name==='X-Wing');Object.assign(progress.lessons[t],{learned:true,warm:true,drilled:true,passed:true});save();action('lesson:'+t);action('stage:apply')});
  ok(`${theme}: Use it's keys show the digit only`,digitsOnly(await keys()));
  await drill(page,'Hidden singles','place');
  await page.evaluate(()=>clickCell(cells.find(i=>!session.task.x.b[i])));
  const place=await keys();
  ok(`${theme}: a Practice question's keys show the digit only`,digitsOnly(place),JSON.stringify(place));
  ok(`${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}

// ---------- 3. short phones: the answer panel never covers the pattern squares ----------
const PATTERN=[['X-Wing','find'],['Skyscraper','find'],['XY-Wing','find'],['Pointing pairs & triples','find'],['Simple Coloring','find'],['Empty Rectangle','find']];
for(const [w,h] of [[375,667],[320,568]])for(const theme of ['light','dark']){
  console.log(`\n== short phone ${w}x${h} ${theme}`);
  const {ctx,page,errors}=await start({width:w,height:h},{colorScheme:theme,isMobile:true,hasTouch:true});
  await page.evaluate(th=>{progress.theme=th;save();render()},theme);
  for(const [name,kind] of PATTERN)for(const state of ['right','wrong','hint','answer']){
    await drill(page,name,kind);
    await page.evaluate(state=>{const T0=session.task,k=T0.x.move.key;
      if(state==='right'){k.forEach(i=>clickCell(i));action('check')}
      if(state==='wrong'){clickCell(cells.find(i=>!T0.x.b[i]&&!k.includes(i)));action('check')}
      if(state==='hint'){action('hint');action('hint')}
      if(state==='answer')action('reveal');
    },state);
    await page.waitForTimeout(60);
    const m=await page.evaluate(()=>{
      const T0=session.task,fb=document.querySelector('#app .q-fb'),top=dockTop();
      const keys=T0.x.move.key.map(i=>document.querySelector('#app .board [data-cell="'+i+'"]').getBoundingClientRect());
      const st=document.querySelector('#app .studio.q-screen'),cs=getComputedStyle(st),cw=st.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
      const bw=st.querySelector('.board-frame').offsetWidth;
      const fbr=fb?.getBoundingClientRect(),bar=document.querySelector('#app .qbar').getBoundingClientRect();
      return {covered:keys.filter(r=>r.bottom>top+1||r.top<-1).length,n:keys.length,share:bw/cw,panel:fb?Math.round(innerHeight-fbr.top):0,limit:Math.round(innerHeight*.44)+2,side:document.documentElement.scrollWidth>innerWidth};
    });
    ok(`${name} ${state}: the pattern squares stay clear of the panel (${m.n} squares)`,m.covered===0,JSON.stringify(m));
    ok(`${name} ${state}: the panel and bar take at most 44% of the height (vision check: was 40%), the board 90% of the width`,m.panel<=m.limit&&m.share>=.9-1/400&&!m.side,JSON.stringify(m));
  }
  ok('no page errors',!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}

// ---------- 4. wide screens ----------
for(const theme of ['light','dark']){
  console.log(`\n== laptop 1280x800 ${theme}`);
  const {ctx,page,errors}=await start({width:1280,height:800},{colorScheme:theme});
  await page.evaluate(th=>{progress.theme=th;save();render()},theme);
  const layout=()=>page.evaluate(()=>{
    const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {x:Math.round(b.left),y:Math.round(b.top),r:Math.round(b.right),b:Math.round(b.bottom),w:Math.round(b.width),h:Math.round(b.height)}};
    return {rail:r('header.top'),board:r('#app .board-frame'),card:r('#app .task-card'),panel:r('#app .practice-response:not(.practice-response-empty)'),bar:r('#app .qbar'),play:r('#app .play-bar'),coach:r('#app .play-coach'),pad:r('#app .pad'),side:document.documentElement.scrollWidth>innerWidth,vh:innerHeight};
  });
  await drill(page,'X-Wing','find');
  await page.evaluate(()=>{session.task.x.move.key.forEach(i=>clickCell(i));action('check')});
  let L=await layout();
  ok(`${theme}: a left rail (84–96px) replaces the top bar`,L.rail&&L.rail.x===0&&L.rail.w>=84&&L.rail.w<=98&&L.rail.h>=L.vh-1,JSON.stringify(L.rail));
  ok(`${theme}: Practice: the board on the left, as big as the height allows (600–720px, inside the window)`,L.board.x>=L.rail.r&&L.board.w>=600&&L.board.w<=720&&L.board.b<=L.vh,JSON.stringify(L.board));
  ok(`${theme}: Practice: the question, the panel card and the bar sit in a column to the right of the board`,[L.card,L.panel,L.bar].every(x=>x&&x.x>=L.board.r+20&&x.w>=360&&x.w<=470)&&L.card.y<L.panel.y&&L.panel.b<=L.bar.y,JSON.stringify(L));
  ok(`${theme}: no sideways scroll`,!L.side);
  await page.evaluate(()=>{action('play');if(!game)action('play-start');else action('play-resume')});
  L=await layout();
  ok(`${theme}: Play: the board left, the bar, coach and a 3x3 pad in the column`,L.board.w>=600&&L.board.b<=L.vh&&[L.play,L.coach,L.pad].every(x=>x&&x.x>=L.board.r+20)&&L.play.y<L.coach.y&&L.coach.y<L.pad.y,JSON.stringify(L));
  const pad=await page.evaluate(()=>{const ks=[...document.querySelectorAll('#app .pad button[data-a^="pad:"]')];return {rows:new Set(ks.map(k=>Math.round(k.getBoundingClientRect().top))).size,h:Math.round(ks[0].getBoundingClientRect().height)}});
  // 62px keys; 56px on windows under 860px tall, so the column (bar, coach, tools, pad) fits 800px
  ok(`${theme}: Play: the pad is 3x3 with 62px keys (56px under 860px tall)`,pad.rows===3&&pad.h===(page.viewportSize().height<860?56:62),JSON.stringify(pad));
  ok(`${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}
for(const theme of ['light','dark']){
  console.log(`\n== tablet 768x1024 ${theme}`);
  const {ctx,page,errors}=await start({width:768,height:1024},{colorScheme:theme,hasTouch:true});
  await page.evaluate(th=>{progress.theme=th;save();render()},theme);
  await drill(page,'X-Wing','find');
  await page.evaluate(()=>{session.task.x.move.key.forEach(i=>clickCell(i));action('check')});
  const L=await page.evaluate(()=>{const r=s=>document.querySelector(s)?.getBoundingClientRect();const st=document.querySelector('#app .studio');return {rail:r('header.top').width,board:r('#app .board-frame'),card:r('#app .task-card'),panel:r('#app .practice-response'),col:st.getBoundingClientRect().width,side:document.documentElement.scrollWidth>innerWidth,kbd:[...document.querySelectorAll('.v2-kbd')].some(k=>k.offsetWidth>0)}});
  ok(`${theme}: Practice: rail, then one column with the board on top at the column's width`,L.rail>=80&&L.rail<=88&&L.board.width>=L.col*.95&&L.board.bottom<=L.card.top+1&&L.card.bottom<=L.panel.top+1&&!L.side,JSON.stringify(L));
  ok(`${theme}: no key hints on a touch tablet`,!L.kbd);
  await page.evaluate(()=>{action('play');if(!game)action('play-start');else action('play-resume')});
  const P=await page.evaluate(()=>{const ks=[...document.querySelectorAll('#app .pad button')];return {n:ks.length,rows:new Set(ks.map(k=>Math.round(k.getBoundingClientRect().top))).size,board:document.querySelector('#app .board-frame').getBoundingClientRect().width,col:document.querySelector('#app').clientWidth}});
  ok(`${theme}: Play: the keys in one row, the board near the column's width`,P.rows===1&&P.n===10&&P.board>=(P.col-60)*.9,JSON.stringify(P));
  ok(`${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}

// ---------- 5. the keyboard table (3.11), in Play and in a lesson ----------
{
  console.log('\n== keyboard, 1280x800');
  const {ctx,page,errors}=await start({width:1280,height:800});
  const key=k=>page.keyboard.press(k);
  const q=fn=>page.evaluate(fn);
  // Play
  await q(()=>{progress.prefs.marks=false;progress.prefs.auto=false;save();action('play');action('play-pick:0');action('play-mode:coach');action('play-start')});
  const empty=await q(()=>{const i=cells.find(j=>!game.given[j]&&!game.data.b[j]);clickCell(i);document.querySelector('#app .board [data-cell="'+i+'"]').focus();return i});
  const digit=await q(()=>game.solution[game.selected]);
  await key(String(digit));
  ok('Play: 1–9 puts the digit in the selected square',await q(()=>game.data.b[game.selected])===digit);
  await key('Backspace');
  ok('Play: Backspace erases it',await q(()=>game.data.b[game.selected])===0);
  await key('Delete');ok('Play: Delete erases too (nothing left, no error)',await q(()=>game.data.b[game.selected])===0);
  await key(String(digit));await key('Control+z');
  ok('Play: Ctrl+Z undoes',await q(()=>game.data.b[game.selected])===0);
  await key('Control+y');
  ok('Play: Ctrl+Y redoes',await q(()=>game.data.b[game.selected])===digit);
  await key('Control+z');await key('Meta+Shift+z');
  ok('Play: Cmd+Shift+Z redoes',await q(()=>game.data.b[game.selected])===digit);
  await key('Control+z');
  const at=await q(()=>game.selected);
  await key('ArrowRight');ok('Play: → moves the selection',await q(()=>game.selected)===(at+1)%81);
  await key('ArrowDown');ok('Play: ↓ moves the selection a row down',await q(()=>game.selected)===((at+1)%81+9)%81);
  await key('ArrowUp');await key('ArrowLeft');ok('Play: ↑ and ← move it back',await q(()=>game.selected)===at);
  await key('Home');ok('Play: Home goes to the row’s start',await q(()=>game.selected)===at-at%9);
  await key('End');ok('Play: End goes to the row’s end',await q(()=>game.selected)===at-at%9+8);
  await q(()=>clickCell(cells.find(j=>!game.given[j]&&!game.data.b[j])));
  await q(()=>document.body.focus());
  await key('n');ok('Play: N turns Notes on',await q(()=>game.noteMode)===true);
  await key('N');ok('Play: N turns Notes off',await q(()=>game.noteMode)===false);
  await q(()=>{progress.prefs.marks=true;save();render()});
  await key('c');ok('Play (marks style): C picks corner marks',await q(()=>game.markMode)==='corner');
  await key('n');ok('Play (marks style): N picks center marks',await q(()=>game.markMode)==='center');
  await q(()=>{progress.prefs.marks=false;save();game.markMode=null;render()});
  await key('h');ok('Play: H gives a hint (the coach’s first step)',await q(()=>game.hint)>=1);
  await key('h');await key('h');
  const before=await q(()=>({hint:game.hint,word:document.querySelector('#app .play-coach [data-a="hint"],#app .play-tools [data-a="hint"]')?.textContent.trim()}));
  await key('s');
  const after=await q(()=>game.hint);
  ok('Play: S takes "Show me" when the coach offers it',/^Show me/.test(before.word||'')?after>before.hint:true,JSON.stringify({before,after}));
  await key(' ');ok('Play: Space pauses',await q(()=>game.paused)===true);
  await key(' ');ok('Play: Space again carries on',await q(()=>game.paused)===false);
  await key(' ');await key('Escape');ok('Play: Esc carries on from a pause',await q(()=>game.paused)===false);
  await q(()=>action('play-sheet'));await key('Escape');
  ok('Play: Esc closes the open sheet',await q(()=>!playUi.sheet));
  const shortcuts=await q(()=>({notes:document.querySelector('#app [data-a="note-mode"]')?.getAttribute('aria-keyshortcuts'),erase:document.querySelector('#app .play-tools [data-a="erase"]')?.getAttribute('aria-keyshortcuts'),undo:document.querySelector('#app [data-a="undo"]')?.getAttribute('aria-keyshortcuts'),hint:document.querySelector('#app .play-tools [data-a="hint"]')?.getAttribute('aria-keyshortcuts')}));
  ok('Play: the tools keep aria-keyshortcuts (N, Backspace, Ctrl/Cmd+Z, H)',shortcuts.notes==='N'&&/Backspace/.test(shortcuts.erase)&&/Control\+Z/.test(shortcuts.undo)&&shortcuts.hint==='H',JSON.stringify(shortcuts));
  const hints=await q(()=>[...document.querySelectorAll('.v2-kbd')].filter(k=>k.offsetWidth>0).length);
  ok('Play: key hints show on a laptop with a pointer',hints>=2,hints+' shown');
  // a lesson: a Practice question with the number keys, then a Find question
  await drill(page,'Hidden singles','place');
  const cell=await q(()=>{const T0=session.task,i=T0.x.move.put[0];clickCell(i);document.querySelector('#app .board [data-cell="'+i+'"]').focus();return i});
  const d=await q(()=>session.task.x.move.put[1]);
  await key(String(d));ok('lesson: 1–9 answers when the question asks for a digit',await q(()=>session.task.digit)===d);
  await key('ArrowRight');ok('lesson: → moves the board cursor',await q(()=>session.task.cursor)===(cell+1)%81);
  await key('ArrowLeft');await key('Home');ok('lesson: Home goes to the row’s start',await q(()=>session.task.cursor)===cell-cell%9);
  await q(()=>document.body.focus());
  await drill(page,'X-Wing','find');
  await q(()=>document.body.focus());
  await key('Enter');ok('lesson: Enter never checks a half-done answer (no taps yet)',await q(()=>session.task.state==='open'&&!session.task.fb&&!session.task.issue));
  await key('h');ok('lesson: H gives the first hint',await q(()=>session.task.hint)===1);
  await key('h');ok('lesson: H again gives the next step',await q(()=>session.task.hint)===2);
  const word=await q(()=>document.querySelector('#app .qbar-hint')?.textContent.trim());
  await key('s');
  ok('lesson: S takes "Show me" when it’s offered (and does nothing otherwise)',await q(()=>session.task.hint)===(/^Show me/.test(word)?3:2),word);
  await key('Escape');ok('lesson: Esc closes the hint panel',await q(()=>!document.querySelector('#app .notice.hint-note')&&page==='lesson'));
  await q(()=>session.task.x.move.key.forEach(i=>clickCell(i)));await q(()=>document.body.focus());
  await key('Enter');ok('lesson: Enter checks once the question has its taps',await q(()=>session.task.state==='right'));
  const qi=await q(()=>session.i);
  await key('Enter');ok('lesson: Enter takes the panel’s main button (Next)',await q(()=>session.i)===qi+1);
  await key('Escape');ok('lesson: Esc with nothing open goes back to the skill map',await q(()=>page)==='home');
  const main=await (async()=>{await drill(page,'X-Wing','find');return q(()=>document.querySelector('#app .qbar-main [data-a]')?.getAttribute('aria-keyshortcuts')+' '+document.querySelector('#app .qbar-hint')?.getAttribute('aria-keyshortcuts'))})();
  ok('lesson: the main button and Hint carry aria-keyshortcuts (Enter, H)',main==='Enter H',main);
  ok('keyboard: no page errors',!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}

// ---------- the asked digit's sun badge stays readable everywhere, solid purple squares included ----------
for(const theme of ['light','dark']){
  console.log(`\n== the asked digit's badge, 402x874 ${theme}`);
  const {ctx,page,errors}=await start({width:402,height:874},{colorScheme:theme});
  await page.evaluate(th=>{progress.theme=th;save();render()},theme);
  const r=await page.evaluate(()=>{
    const rgb=s=>{const m=s.match(/[\d.]+/g).map(Number);return s.startsWith('color(srgb')?[m[0]*255,m[1]*255,m[2]*255,m[3]??1]:[m[0],m[1],m[2],m[3]??1]};
    const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
    const ratio=(a,b)=>{const x=lum(a),y=lum(b);return +((Math.max(x,y)+.05)/(Math.min(x,y)+.05)).toFixed(2)};
    // a board with the digit 2 asked about: a plain square, a purple pattern square, a pivot and a free end (solid purple)
    const b=Array(81).fill(0),m=Array(81).fill(0).map(()=>bit(2)|bit(5)|bit(7));
    const v=blankView(b,m);v.ask=2;v.key=new Set([1]);v.roles=new Map([[2,'pivot'],[3,'end']]);
    const host=document.createElement('div');host.innerHTML=boardHtml(v,{legend:false});document.querySelector('#app').appendChild(host);
    const out={};
    for(const [i,name] of [[0,'plain'],[1,'pattern'],[2,'pivot'],[3,'free end']]){
      const n=host.querySelector('[data-cell="'+i+'"] .note-ask');if(!n){out[name]=null;continue}
      const cs=getComputedStyle(n),bg=rgb(cs.backgroundColor),cell=rgb(getComputedStyle(n.closest('.cell')).backgroundColor);
      out[name]={filled:bg[3]===1,digit:ratio(rgb(cs.color),bg),badge:ratio(bg,cell),bg:cs.backgroundColor};
    }
    host.remove();return out});
  for(const [name,x] of Object.entries(r))ok(`${theme}: on a ${name} square the asked digit is ink on its sun badge (4.5:1 or more) and the badge stands out (3:1)`,!!x&&x.filled&&x.digit>=4.5&&(name==='plain'||name==='pattern'||x.badge>=3),JSON.stringify(x));
  ok(`${theme}: no page errors`,!errors.length,errors.slice(0,3).join(' | '));
  await ctx.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed?1:0);
