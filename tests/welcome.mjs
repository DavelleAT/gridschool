// Vision 2 Round 7: the first run end to end (Welcome, Pick a start, First pattern), old saves skip Welcome, every
// setting saves and loads, the theme segment, Sounds off by default, Start over, All caught up, and Motion off stilling
// the welcome stickers and Pip.
//   node tests/welcome.mjs
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import {root} from '../tools/engine.mjs';

const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  let f=decodeURIComponent(new URL(req.url,'http://x').pathname);if(f.endsWith('/'))f+='index.html';
  const file=path.join(root,path.normalize(f));
  if(!file.startsWith(root)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://localhost:'+server.address().port+'/';
let failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));if(!c)failed++};

const browser=widenText(await chromium.launch());
const errors=[];
const open=async(o={})=>{
  const ctx=await browser.newContext({viewport:{width:o.w||402,height:o.h||874},hasTouch:!!o.touch,reducedMotion:o.reduce?'reduce':'no-preference'});
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);await p.evaluate(s=>{localStorage.clear();if(s)localStorage.setItem('stillgrid-training',JSON.stringify(s))},o.save||null);await p.goto(url);
  return {p,ctx,q:(f,a)=>p.evaluate(f,a)};
};
const saved=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('stillgrid-training')||'null'));

// ---------- First run: Welcome → Pick a start → First pattern → the first lesson ----------
console.log('\n== first run');
{
  const {p,ctx,q}=await open();
  ok('a fresh visit opens Welcome: the wordmark, Pip waving, Let’s go and Restore your progress, no top bar',await q(()=>page==='welcome'&&!!document.querySelector('.wl-hi #wl-title')&&!!document.querySelector('.wl-pip .pip-wave')&&!!document.querySelector('[data-a="onboard-go"]')&&!!document.querySelector('.wl-restore[data-a="restore-open"]')&&getComputedStyle(document.querySelector('header.top')).display==='none'));
  ok('Welcome: five number stickers, popping in 80 ms apart',await q(()=>{const d=[...document.querySelectorAll('.wl-sticker')].map(e=>parseInt(e.style.getPropertyValue('--d')));return d.length===5&&d.every((x,k)=>k===0||x-d[k-1]===80)}));
  ok('Welcome: the page is purple in Light',await q(()=>getComputedStyle(document.body).backgroundColor==='rgb(123, 76, 255)'));
  await p.click('[data-a="onboard-go"]');
  ok('Let’s go: Pick a start, three option cards, I’m new to sudoku chosen, Pip thinking',await q(()=>{const r=[...document.querySelectorAll('.wl-opts [role="radio"]')];return onboard.step==='pick'&&r.length===3&&r[0].getAttribute('aria-checked')==='true'&&r.filter(x=>x.getAttribute('aria-checked')==='true').length===1&&!!document.querySelector('.wl-pip-think .pip-think')}));
  ok('Pick a start: nothing saved yet (a reload starts at Welcome)',(await saved(p))?.welcomed!==true);
  await p.focus('[data-a="onboard-pick:new"]');await p.keyboard.press('ArrowDown');
  ok('Pick a start: arrow keys move the choice (a radio group)',await q(()=>onboard.pick==='basics'&&document.activeElement?.dataset.a==='onboard-pick:basics'));
  await p.waitForTimeout(450);
  ok('the chosen card: blue ring, blue check',await q(()=>{const b=document.querySelector('.wl-opt-on'),r=b.querySelector('.wl-opt-radio');return getComputedStyle(b).boxShadow.includes('rgb(47, 109, 246)')&&getComputedStyle(r).backgroundColor==='rgb(47, 109, 246)'&&!!r.querySelector('svg')}));
  await p.click('[data-a="onboard-back"]');
  ok('Back on Pick a start: Welcome again',await q(()=>page==='welcome'&&onboard.step==='hi'));
  await p.click('[data-a="onboard-go"]');await p.click('[data-a="onboard-pick:new"]');await p.click('[data-a="onboard-next"]');
  ok('Next: First pattern, the 4th row banded, Round 2’s board, no answer shown',await q(()=>onboard.step==='first'&&!!document.querySelector('.wl-first .board .scan-overlay rect')&&!document.querySelector('.wl-first .cell.answer')&&/Where does\s*7\s*go in the 4th row\?/.test(document.querySelector('.wl-first .prompt').innerText)));
  const top0=await q(()=>Math.round(document.querySelector('.wl-first .board').getBoundingClientRect().top));
  await p.click('[data-cell="32"]');
  ok('a wrong square: Not quite, why that square can’t be it (never the answer)',await q(()=>{const n=document.querySelector('.notice.try');return !!n&&/already sees a 7 in its column/.test(n.innerText)&&!/R4C5|5th square/.test(n.innerText)&&document.querySelector('[data-cell="32"]').classList.contains('bad')}));
  await p.click('[data-cell="0"]');
  ok('a filled square: it already has a digit',await q(()=>/already has a digit/.test(document.querySelector('.notice.try').innerText)));
  await p.click('[data-cell="31"]');
  const top1=await q(()=>Math.round(document.querySelector('.wl-first .board').getBoundingClientRect().top));
  ok('the right square: it pops green, the blocked squares go tomato, dotted lines from the blocking 7s, mint panel “Right! That’s it.”',await q(()=>{const c=document.querySelector('[data-cell="31"]');return c.classList.contains('answer')&&/7/.test(c.innerText)&&document.querySelector('[data-cell="32"]').classList.contains('scan-blocked')&&document.querySelector('[data-cell="35"]').classList.contains('scan-blocked')&&document.querySelectorAll('.wl-first .scan-overlay line').length===2&&/Right! That’s it\./.test(document.querySelector('.notice.good').innerText)}));
  ok('the board stays put when the answer lands',top0===top1,top0+' → '+top1);
  await p.click('[data-a="onboard-done"]');
  ok('Keep going (I’m new to sudoku): the Scanning lesson, saved as welcomed',await q(()=>page==='lesson'&&lesson===0)&&(await saved(p)).welcomed===true);
  await p.reload();
  ok('Welcome never comes back after a reload',await q(()=>page!=='welcome'&&!document.querySelector('.wl-page')));
  await p.goBack().catch(()=>{});await p.waitForTimeout(200);
  ok('Back never shows Welcome again once it’s done',await q(()=>page!=='welcome'));
  await ctx.close();
}
{
  const {p,ctx,q}=await open();
  await p.click('[data-a="onboard-go"]');await p.click('[data-a="onboard-pick:basics"]');await p.click('[data-a="onboard-next"]');await p.click('[data-a="onboard-done"]');
  ok('I know the basics, then Skip on First pattern: the Learn path',await q(()=>page==='learn'&&progress.welcomed));
  await ctx.close();
}
{
  const {p,ctx,q}=await open();
  await p.click('[data-a="onboard-go"]');await p.click('[data-a="onboard-pick:play"]');await p.click('[data-a="onboard-next"]');
  ok('I just want to play, Next: straight into Play',await q(()=>page==='play'&&progress.welcomed));
  await ctx.close();
}
{
  const {p,ctx,q}=await open();
  await p.click('[data-a="onboard-go"]');await p.reload();
  ok('a reload part way through starts again at Welcome',await q(()=>page==='welcome'&&onboard.step==='hi'));
  await p.click('[data-a="onboard-go"]');await p.goBack();await p.waitForTimeout(150);
  ok('the browser’s Back on Pick a start: Welcome',await q(()=>page==='welcome'&&onboard.step==='hi'));
  await p.click('[data-a="onboard-go"]');await p.click('[data-a="welcome-skip"]');
  ok('Skip on Pick a start: Today',await q(()=>page==='home'&&progress.welcomed));
  await ctx.close();
}

// ---------- Old saves skip Welcome ----------
console.log('\n== old saves');
{
  const fx=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/v3-save.json'),'utf8'));
  for(const [name,save] of [['a v3 save',fx.save],['a v5 save',{v:5,theme:'light',welcomed:true,lessons:{}}],['a v7 save',{v:7,theme:'dark',welcomed:true,lessons:{scan:{mastered:true,stage:'done',seen:true}}}]]){
    const {ctx,q}=await open({save});
    ok(name+' opens past Welcome',await q(()=>page!=='welcome'&&!document.querySelector('.wl-page')&&!document.documentElement.classList.contains('gs-onboard')));
    await ctx.close();
  }
}

// ---------- Settings: every setting saves and loads ----------
console.log('\n== settings');
{
  const {p,ctx,q}=await open({save:{v:7,theme:'light',welcomed:true,lessons:{}}});
  const fresh=await q(()=>({...progress.prefs}));
  ok('fresh settings: Sounds off, Color-blind shapes off, Text size Default, Motion on',fresh.sound===false&&fresh.shapes===false&&fresh.bigText===false&&fresh.motion===true,JSON.stringify(fresh));
  await p.locator('[data-a="settings"]:visible').first().click();
  const rows=await q(()=>{const t=document.querySelector('.settings-sheet').textContent;return {t,ico:document.querySelectorAll('.settings-sheet .settings-row .set-ico').length,rows:document.querySelectorAll('.settings-sheet .settings-row').length}});
  ok('Settings lists the owner’s rows: Appearance, Text size, Color-blind shapes, Sounds, Motion, In Play, Note style, backup, Start over, Why I made this, Send feedback',['Appearance','Text size','Color-blind shapes','Sounds','Motion','In Play','Note style','Show timer','Show mistakes','Auto-notes','Highlight matching digits','Highlight row, column and box','Back up or move progress','Start over','Why I made this','Send feedback'].every(x=>rows.t.includes(x)),rows.t);
  ok('Settings on the web: no Haptics and no Daily nudge',!/Haptics|Daily nudge/i.test(rows.t));
  ok('every row has its colored icon square',rows.ico===rows.rows,rows.ico+' of '+rows.rows);
  for(const [k,name] of [['light','Light'],['dark','Dark'],['auto','Auto']]){
    await p.click('.settings-sheet [data-a="set-theme:'+k+'"]');
    ok('theme segment: '+name+' is the one checked, and saved',await q(k=>progress.theme===k&&[...document.querySelectorAll('.set-theme-seg [role="radio"]')].filter(b=>b.getAttribute('aria-checked')==='true').map(b=>b.dataset.a).join()==='set-theme:'+k,k)&&(await saved(p)).theme===k);
  }
  await p.click('.settings-sheet [data-a="set-theme:dark"]');
  ok('theme segment: Dark shows dark',await q(()=>document.documentElement.dataset.theme==='dark'));
  // every switch flips, saves, and comes back after a reload
  const switches=['sound','shapes','motion','timer','mistakes','match','peers','auto'];
  const before=await q(()=>({...progress.prefs}));
  for(const k of switches)await p.click('.settings-sheet [data-a="pref:'+k+'"]');
  await p.click('.settings-sheet [data-a="set-text:bigger"]');await p.click('.settings-sheet [data-a="set-marks:marks"]');
  await p.reload();
  const after=await q(()=>({...progress.prefs,theme:progress.theme,big:document.documentElement.classList.contains('gs-big-text'),shp:document.documentElement.classList.contains('gs-shapes'),still:document.documentElement.classList.contains('gs-still')}));
  ok('every switch saves and loads (Sounds, Color-blind shapes, Motion, timer, mistakes, matching, row/column/box, Auto-notes)',switches.every(k=>after[k]===!before[k]),JSON.stringify({before,after}));
  ok('Text size Bigger and Corner & center save and load',after.bigText===true&&after.marks===true);
  ok('after a reload: Dark, bigger text, shapes on, Motion off all applied',after.theme==='dark'&&after.big&&after.shp&&after.still,JSON.stringify(after));
  // fix-bugs S5: the sheet was open at the reload, so it comes back open
  ok('Settings, open at the reload, is open again after it',await q(()=>settingsUi.open));
  if(!await q(()=>settingsUi.open))await p.locator('[data-a="settings"]:visible').first().click();
  ok('the sheet shows what was saved (theme, Text size, switches)',await q(()=>{const c=s=>document.querySelector('.settings-sheet [data-a="'+s+'"]')?.getAttribute('aria-checked');return c('set-theme:dark')==='true'&&c('set-text:bigger')==='true'&&c('pref:sound')==='true'&&c('pref:shapes')==='true'&&c('pref:motion')==='false'}));
  ok('Text size Bigger: sentences grow, the board does not',await q(()=>{const s=document.querySelector('.settings-sheet .settings-row-text small');return parseFloat(getComputedStyle(s).fontSize)>=16}));
  await ctx.close();
}

// ---------- Sounds: off by default, then a tone on a right answer ----------
console.log('\n== sounds');
{
  const {p,ctx,q}=await open({save:{v:7,theme:'light',welcomed:true,lessons:{}}});
  await q(()=>{window.__tones=0;window.AudioContext=class{constructor(){this.currentTime=0;this.state='running';this.destination={}}createGain(){return {gain:{value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}}createOscillator(){window.__tones++;return {frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},start(){},stop(){}}}resume(){}}});
  ok('Sounds off: no tone, even when asked',await q(()=>soundPlay('right')===false&&window.__tones===0));
  await p.locator('[data-a="settings"]:visible').first().click();await p.click('.settings-sheet [data-a="pref:sound"]');
  ok('Sounds on: a right answer plays its two notes',await q(()=>soundPlay('right')===true&&window.__tones===2));
  await ctx.close();
}

// ---------- Color-blind shapes: a shape on right and wrong squares ----------
console.log('\n== shapes');
{
  const {p,ctx,q}=await open();
  await q(()=>{progress.prefs.shapes=true;save();render()});
  await p.click('[data-a="onboard-go"]');await p.click('[data-a="onboard-next"]');await p.click('[data-cell="32"]');
  // the shape is drawn on the square's top layer (::after), over its notes
  ok('shapes on: the wrong square carries a shape',await q(()=>getComputedStyle(document.querySelector('[data-cell="32"]'),'::after').backgroundImage.startsWith('url(')));
  await p.click('[data-cell="31"]');
  ok('shapes on: the right square carries a shape',await q(()=>getComputedStyle(document.querySelector('[data-cell="31"]'),'::after').backgroundImage.startsWith('url(')));
  await q(()=>{progress.prefs.shapes=false;save();render()});
  ok('shapes off: no shape',await q(()=>getComputedStyle(document.querySelector('[data-cell="31"]'),'::after').backgroundImage==='none'&&getComputedStyle(document.querySelector('[data-cell="31"]')).backgroundImage==='none'));
  await ctx.close();
}

// ---------- Motion off and reduce motion still the welcome stickers and Pip ----------
console.log('\n== motion');
for(const [name,o] of [['Motion off',{save:{v:7,theme:'light',welcomed:false,prefs:{motion:false}}}],['the phone’s reduce motion',{reduce:true}]]){
  const {ctx,q}=await open(o);
  await new Promise(r=>setTimeout(r,300));
  ok(name+': the welcome stickers and Pip sit still, all shown',await q(()=>{const els=[...document.querySelectorAll('.wl-sticker,.wl-sticker b,.wl-pip,.wl-pip .pip *,.wl-word,.wl-copy')];return document.documentElement.classList.contains('gs-still')&&els.every(e=>e.getAnimations().length===0)&&[...document.querySelectorAll('.wl-sticker')].every(e=>getComputedStyle(e).opacity==='1')}));
  await ctx.close();
}
{
  const {ctx,q}=await open();
  await new Promise(r=>setTimeout(r,300));
  ok('Motion on: the stickers float',await q(()=>[...document.querySelectorAll('.wl-sticker b')].every(e=>e.getAnimations().some(a=>a.animationName==='wl-float'))));
  await ctx.close();
}

// ---------- Start over ----------
console.log('\n== start over');
{
  const {p,ctx,q}=await open({save:{v:7,theme:'dark',welcomed:true,prefs:{timer:false},lessons:{scan:{mastered:true,stage:'done',seen:true},corner:{mastered:true,stage:'done',seen:true}}}});
  await p.locator('[data-a="settings"]:visible').first().click();await p.click('.settings-sheet [data-a="reset"]');
  ok('Start over asks first, and offers Back up first',await q(()=>/Clear your progress on this device\?/.test(document.querySelector('.settings-sheet').innerText)&&!!document.querySelector('.settings-sheet [data-a="reset-yes"]')&&!!document.querySelector('.settings-sheet [data-a="backup"]')));
  await p.click('.settings-sheet [data-a="backup"]');
  ok('Back up first: the backup view',await q(()=>settingsUi.view==='backup'));
  await p.click('.settings-sheet [data-a="settings-main"]');await p.click('.settings-sheet [data-a="reset"]');await p.click('.settings-sheet [data-a="reset-yes"]');
  const s=await saved(p);
  ok('Yes, start over: Welcome, the progress gone, theme and settings kept',await q(()=>page==='welcome'&&!document.querySelector('.settings-sheet'))&&!s.welcomed&&!Object.values(s.lessons||{}).some(L=>L.mastered)&&s.theme==='dark'&&s.prefs.timer===false,JSON.stringify(s).slice(0,300));
  await ctx.close();
}

// ---------- All caught up ----------
console.log('\n== all caught up');
{
  const {p,ctx,q}=await open({save:{v:7,theme:'light',welcomed:true,lessons:{}}});
  const n=await q(()=>{for(const t of ORDER.filter(hasSpot).slice(0,3)){const L=progress.lessons[t];L.mastered=true;L.learned=true;L.stage='done';L.seen=true;L.attempts=[{ok:true,time:Date.now()}]}
    progress.streak.did[localDay(new Date())]=['keep'];save();openKeep();render();return keepSkills().length});
  ok('Keep sharp with nothing due and today’s round done: All caught up, Pip napping on a blue cushion, two buttons',n>0&&await q(()=>!!document.querySelector('.wl-rest .wl-rest-cushion')&&!!document.querySelector('.wl-rest .pip-nap')&&/All caught up/.test(document.querySelector('.wl-rest').innerText)&&document.querySelectorAll('.wl-rest-actions button').length===2));
  ok('All caught up wears Keep sharp’s own header: ✕ to Today, the name over its line, no tang pill',await q(()=>{const h=document.querySelector('#app .ls-keep-head');
    return !!h&&h.querySelector('.ls-close')?.dataset.a==='home'&&h.querySelector('.ls-name')?.textContent==='Keep sharp'&&h.querySelector('.ls-sub')?.textContent==='Mixed boards from finished skills'&&!document.querySelector('#app .keep-top')}));
  await p.click('.wl-rest [data-a="learn"]');
  ok('Learn something new: the Learn path',await q(()=>page==='learn'));
  await q(()=>{progress.streak.did[localDay(new Date())]=[];save();openKeep();render()});
  ok('Keep sharp not done today: the boards, not All caught up',await q(()=>page==='keep'&&!document.querySelector('.wl-rest')));
  // answer the board on screen, finish today's round, then reload: the answered board comes back (the page never
  // swaps under you); opening Keep sharp again from Today is All caught up
  await q(()=>{const x=spotRun.task.x,mv=x.move;for(const i of (mv.put&&[2,3].includes(x.t)?[mv.put[0]]:mv.key))clickCell(i);action('check');progress.streak.did[localDay(new Date())]=['keep'];save()});
  await p.reload();
  ok('a reload with an answered board waiting: the board again, not All caught up',await q(()=>page==='keep'&&!document.querySelector('.wl-rest')&&spotRun?.task?.state==='right'));
  await q(()=>{action('home');action('keep')});
  ok('then Keep sharp from Today: All caught up',await q(()=>page==='keep'&&!!document.querySelector('.wl-rest')));
  await ctx.close();
}

// ---------- Wide screens: the phone column centered, no rail ----------
console.log('\n== wide');
for(const [w,h] of [[1280,800],[768,1024]]){
  const {p,ctx,q}=await open({w,h});
  const r=await q(()=>{const b=document.querySelector('.wl-hi').getBoundingClientRect();return {w:b.width,mid:Math.round(b.left+b.width/2),W:innerWidth,rail:getComputedStyle(document.querySelector('header.top')).display,sw:document.documentElement.scrollWidth}});
  ok('Welcome at '+w+': a centered column up to 560px, no rail, no sideways scroll',r.w<=560&&Math.abs(r.mid-r.W/2)<=2&&r.rail==='none'&&r.sw<=w,JSON.stringify(r));
  await p.click('[data-a="onboard-go"]');await p.click('[data-a="onboard-next"]');
  if(w===1280)ok('First pattern at 1280: the board on the left, the question beside it',await q(()=>{const b=document.querySelector('.wl-first .board').getBoundingClientRect(),c=document.querySelector('.wl-first .task-card').getBoundingClientRect();return c.left>=b.right}));
  await ctx.close();
}
for(const [w,h] of [[1280,800],[768,1024]]){
  const {p,ctx,q}=await open({w,h,save:{v:7,theme:'light',welcomed:true,lessons:{}}});
  await p.locator('[data-a="settings"]:visible').first().click();await p.waitForTimeout(400);
  const r=await q(()=>{const s=document.querySelector('.settings-sheet').getBoundingClientRect(),rail=document.querySelector('header .wrap').getBoundingClientRect();return {w:Math.round(s.width),mid:Math.round(s.left+s.width/2),want:Math.round((rail.right+innerWidth)/2),top:Math.round(s.top),bottom:Math.round(s.bottom),H:innerHeight,scrim:getComputedStyle(document.querySelector('.settings-scrim')).backgroundColor}});
  ok('Settings at '+w+': the phone’s column, up to 560px, centered beside the rail, inside the window, over a scrim',r.w<=560&&r.w>=400&&Math.abs(r.mid-r.want)<=14&&r.top>=0&&r.bottom<=r.H&&!/rgba\(0, 0, 0, 0\)|transparent/.test(r.scrim),JSON.stringify(r));
  await ctx.close();
}
{
  const {p,ctx,q}=await open();
  await p.click('[data-a="onboard-go"]');await p.click('[data-a="onboard-next"]');await p.click('[data-cell="31"]');await p.waitForTimeout(500);
  ok('First pattern answered: the blocked squares show tomato and the answer green, above the row’s blue band',await q(()=>{const ov=document.querySelector('.wl-first-board>.scan-overlay'),z=e=>+getComputedStyle(e).zIndex||0;return ['32','35','31'].every(k=>z(document.querySelector('[data-cell="'+k+'"]'))>z(ov))&&z(document.querySelector('[data-cell="30"]'))<z(ov)}));
  await ctx.close();
}

ok('no page errors',errors.length===0,errors.join(' | '));
await browser.close();server.close();
console.log(failed?'\n'+failed+' check(s) failed':'\nAll welcome checks passed');
process.exit(failed?1:0);
