// Checks the "ready for other players" features over real HTTP (service workers need it):
// welcome screen (its Restore-only view), backup + restore round trip (a view in the Settings sheet), manifest + icons, offline play,
// install metadata.
//   node tests/pwa.mjs
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {root} from '../tools/engine.mjs';

const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  let f=decodeURIComponent(new URL(req.url,'http://x').pathname);if(f.endsWith('/'))f+='index.html';
  const file=path.join(root,path.normalize(f));
  if(!file.startsWith(root)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://localhost:'+server.address().port+'/';
const shots=process.env.TEST_SCREENSHOT_DIR||path.join(root,'tests/screenshots');fs.mkdirSync(shots,{recursive:true});
let failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));if(!c)failed++};

const browser=widenText(await chromium.launch());
for(const [tag,w,h] of [['phone',390,844],['tablet',768,1024],['desktop',1440,900]]){
  console.log('\n== '+tag);
  const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:tag!=='desktop',permissions:['clipboard-read','clipboard-write']});
  const page=await ctx.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const q=(f,a)=>page.evaluate(f,a);

  await page.goto(url);
  // vision 2 Round 7: Welcome is its own purple page (no top bar), the wordmark, five number stickers and Pip
  ok('fresh visit shows the welcome screen',await page.locator('.wl-hi').isVisible());
  ok('welcome: the wordmark says gridschool, no top bar',(await page.locator('#wl-title').innerText()).replace(/\s/g,'')==='gridschool'&&!(await page.locator('header.top').isVisible()));
  await page.waitForTimeout(1600);
  await page.screenshot({path:path.join(shots,'welcome-'+tag+'.png'),fullPage:true});
  ok('welcome: five number stickers and Pip, all shown',await q(()=>{const s=[...document.querySelectorAll('.wl-sticker')];return s.length===5&&s.every(x=>getComputedStyle(x).opacity==='1'&&x.getBoundingClientRect().height>30)&&!!document.querySelector('.wl-pip .pip-wave')}));
  ok('welcome: Let’s go, and a Restore your progress button, no small print',await q(()=>document.querySelector('[data-a="onboard-go"]')?.innerText.trim()==='Let’s go'&&document.querySelector('.wl-restore')?.innerText.trim()==='Restore your progress'&&!/No account needed|stays on this device/.test(document.querySelector('.wl-hi').innerText)));
  // small and short phones: no sideways scroll, both buttons on the first screen
  if(tag==='phone')for(const [sw,sh] of [[320,568],[375,667]]){
    const sc=await browser.newContext({viewport:{width:sw,height:sh},isMobile:true,hasTouch:true}),sp=await sc.newPage();
    await sp.goto(url);await sp.waitForTimeout(1600);
    const r=await sp.evaluate(()=>{const bottom=s=>document.querySelector(s).getBoundingClientRect().bottom;
      return {docW:document.documentElement.scrollWidth,W:innerWidth,H:innerHeight,go:bottom('[data-a="onboard-go"]'),restore:bottom('.wl-restore')}});
    ok(`welcome at ${sw}x${sh}: no sideways scroll, Let’s go and Restore your progress on the first screen`,r.docW<=sw&&r.W===sw&&r.go<=sh&&r.restore<=sh,JSON.stringify(r));
    await sc.close();
  }
  await page.click('[data-a="onboard-go"]');await page.click('[data-a="onboard-next"]');
  await page.click('[data-cell="31"]');await page.click('[data-a="onboard-done"]');
  ok('Let’s go, Next (I’m new to sudoku), the first pattern, Keep going: Scanning opens',await q(()=>__sg.page==='lesson'&&__sg.lesson===0&&__sg.progress().welcomed===true));
  await page.reload();
  ok('welcome does not come back after reload',!(await page.locator('.wl-page').count()));

  // Settings (the gear in the header) -> backup
  // vision 2 (Round 5): on phone lesson screens the top bar (and its brand) steps aside: the lesson's back button leads out
  if(await page.locator('#app .ls-back').isVisible()&&!await page.locator('.brand').isVisible()){await page.click('#app .ls-back');await page.locator('[data-a="home"]').filter({visible:true}).first().click()}
  else await page.click('.brand');
  ok('skill map: no footer, and no "saved on this device" small print',await q(()=>!document.querySelector('.home-foot')&&!/saved on this device/i.test(document.querySelector('#app').innerText)));
  await page.click('header [data-a="settings"]');
  ok('settings sheet links to backup, and says once that progress is saved on this device',await page.locator('.settings-sheet [data-a="backup"]').isVisible()&&/saved on this device only/.test(await page.locator('.settings-sheet [data-a="backup"]').innerText()));
  await q(()=>{const p=__sg.progress();[0,1,2].forEach(k=>{p.lessons[k].mastered=true;p.lessons[k].attempts.push({ok:true,time:Date.now()})});p.lessons[9].spot={level:2,best:3,streak:1,n:6,prev:'drill:2',spent:5};p.how={spot:3,keep:0,drill:1};p.theme='dark';p.prefs.timer=false;p.play.n[2]=5;localStorage.setItem('stillgrid-training',JSON.stringify(toStored(p)))});
  await page.reload();
  // fix-bugs S5: Settings was open at the reload, so it comes back open
  ok('Settings, open at the reload, is open again after it',await page.locator('.settings-sheet').isVisible());
  if(!await page.locator('.settings-sheet').isVisible())await page.click('header [data-a="settings"]');
  await page.click('.settings-sheet [data-a="backup"]');
  await page.waitForFunction(()=>__sg.backup.code.startsWith('GS'));
  ok('backup is a second view in the Settings sheet: the code with Copy, a paste box with Restore, nothing else',await q(()=>{const s=document.querySelector('.settings-sheet');if(!s)return false;const t=s.innerText;
    return __sg.page==='home'&&s.querySelector('.backup-code[readonly]')?.value.startsWith('GS')&&!!s.querySelector('[data-a="backup-copy"]')&&!!s.querySelector('#restore-input')&&!!s.querySelector('[data-a="restore"]')&&!s.querySelector('.eyebrow')&&!/mastered ·|day streak|Back to skill map/.test(t)&&!/Appearance/i.test(t)}));
  const code=await q(()=>__sg.backup.code);
  ok('backup code is made (compressed)',code.startsWith('GS1.'),code.slice(0,8));
  ok('backup code is short enough to paste',code.length<4000,String(code.length));
  await page.click('[data-a="backup-copy"]');
  await page.waitForTimeout(200);
  ok('copy button copies the code',(await q(()=>navigator.clipboard.readText()))===code);
  await page.screenshot({path:path.join(shots,'backup-'+tag+'.png'),fullPage:true});
  await page.click('.settings-sheet [data-a="settings-main"]');
  ok('backup: Back goes to the settings list',await q(()=>/Appearance/i.test(document.querySelector('.settings-sheet')?.innerText||'')&&!document.querySelector('.settings-sheet .backup-code')));
  await page.click('.settings-sheet [data-a="settings-close"]');

  // restore on a "new device"
  await q(()=>localStorage.clear());await page.reload();
  ok('cleared device shows welcome again',await page.locator('.wl-hi').isVisible());
  await page.click('.wl-hi [data-a="restore-open"]');
  ok('welcome: Restore your progress opens a Restore-only view over the welcome screen: its title, a paste box and Restore, no code or Copy',await q(()=>{const s=document.querySelector('.settings-sheet');if(!s)return false;
    return __sg.page==='welcome'&&s.querySelector('#settings-title')?.innerText.trim()==='Restore your progress'&&!!s.querySelector('#restore-input')&&!!s.querySelector('[data-a="restore"]')&&!s.querySelector('.backup-code[readonly],[data-a="backup-copy"],[data-a="settings-main"]')&&!/Your code|Appearance/i.test(s.innerText)}));
  await page.click('.settings-sheet [data-a="settings-close"]');
  ok('restore view: Close goes back to the welcome screen (not Settings), focus on the link',await q(()=>__sg.page==='welcome'&&!document.querySelector('.settings-sheet')&&document.activeElement?.matches('.wl-restore')));
  await page.click('.wl-hi [data-a="restore-open"]');await page.keyboard.press('Escape');
  ok('restore view: Escape goes back to the welcome screen too',await q(()=>__sg.page==='welcome'&&!document.querySelector('.settings-sheet')&&!!document.querySelector('.wl-hi')));
  await page.click('.wl-hi [data-a="restore-open"]');
  if(tag==='phone')await page.screenshot({path:path.join(shots,'restore-welcome-'+tag+'.png')});
  await page.fill('#restore-input','not a code');await page.click('[data-a="restore"]');
  await page.waitForSelector('.backup-msg.bad');
  ok('a bad code shows a friendly error',(await page.locator('.backup-msg').innerText()).includes('didn’t work'));
  await page.fill('#restore-input',code.slice(0,40)+'\n'+code.slice(40));await page.click('[data-a="restore"]');
  // a device with no progress has nothing to replace: no confirm, it restores straight away
  await page.waitForSelector('.backup-msg:not(.bad)');
  ok('restore on a device with no progress: no "Replace this device’s progress?" confirm',!(await page.locator('.backup-confirm').count()));
  ok('restore from the welcome screen: the skill map underneath, Restored in the sheet',await q(()=>__sg.page==='home'&&/Restored/.test(document.querySelector('.settings-sheet .backup-msg')?.innerText||'')));
  ok('restore brings back 3 mastered',await q(()=>__sg.progress().lessons.filter(L=>L.mastered).length===3));
  ok('restore brings back settings (dark theme, timer hidden) and Play progress',await q(()=>{const p=__sg.progress();return p.theme==='dark'&&p.prefs.timer===false&&p.prefs.match===true&&p.play.n[2]===5&&document.documentElement.dataset.theme==='dark'}));
  ok('restore brings back the tap-and-Check counts (backup codes carry them)',await q(()=>JSON.stringify(__sg.progress().how)==='{"spot":3,"keep":0,"drill":1}'));
  ok('restore brings back Spot practice levels',await q(()=>{const s=__sg.progress().lessons[9].spot;return s?.level===2&&s.best===3&&s.streak===1}));
  // with progress on the device, Restore asks first
  await page.click('.settings-sheet [data-a="settings-close"]');await page.click('header [data-a="settings"]');await page.click('.settings-sheet [data-a="backup"]');
  await page.fill('#restore-input',code);await page.click('[data-a="restore"]');
  await page.waitForSelector('.backup-confirm');
  ok('restore on a device with progress asks before replacing',(await page.locator('.backup-confirm').innerText()).includes('Backup: 3 / 22'));
  await page.click('[data-a="restore-no"]');await page.click('.settings-sheet [data-a="settings-close"]');
  await page.reload();
  ok('restored progress survives reload',await q(()=>__sg.page==='home'&&Object.values(JSON.parse(localStorage.getItem('stillgrid-training')).lessons).filter(L=>L.mastered).length===3));

  if(tag==='phone'){
    // A real v3 save (lessons by position) from before ids: progress lands on the right lessons and the open drill resumes.
    const fx=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/v3-save.json'),'utf8'));
    await q(j=>{localStorage.clear();localStorage.setItem('stillgrid-training',j)},JSON.stringify(fx.save));await page.reload();
    ok('v3 save: the same 3 skills are mastered',await q(()=>{const P=__sg.progress().lessons;return P[0].mastered&&P[1].mastered&&P[2].mastered&&P.filter(L=>L.mastered).length===3&&P[7].passed&&P[4].step===1&&P[4].learned}));
    ok('v3 save: stored again keyed by id',await q(()=>{const s=JSON.parse(localStorage.getItem('stillgrid-training'));return s.v===7&&s.lessons.scan.mastered&&s.lessons.pointing.passed&&s.last.id==='xwing'&&!!s.sessions['drill:xwing:drill']}));
    // Today's Up next is the lesson last open (vision 2 Home: the hero card's button, was the Continue card)
    await page.click('#app .today-hero-go[data-a="lesson:9"]');
    ok('v3 save: X-Wing drill resumes on the same question',await q(src=>__sg.page==='lesson'&&__sg.lesson===9&&__sg.session?.mode==='drill'&&JSON.stringify(__sg.session.task.src)===JSON.stringify(src),fx.openQuestion));
    // Old backup codes (v3 JSON, both formats)
    const old={v:3,theme:fx.save.theme,lessons:fx.save.lessons,days:fx.save.days,last:fx.save.last,welcomed:true},raw=Buffer.from(JSON.stringify(old));
    const b64u=b=>b.toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    for(const c of ['GS0.'+b64u(raw),'GS1.'+b64u(zlib.deflateRawSync(raw))]){
      ok('v3 backup code '+c.slice(0,3)+' restores onto the right lessons',await q(async c=>{const p=await __sg.readBackupCode(c);return p.lessons[0].mastered&&p.lessons[2].mastered&&!p.lessons[3].mastered&&p.lessons[7].passed&&p.lessons[9].stage==='drill'&&p.last.t===9},c));
    }
    // on an iPhone, Settings says how to install
    {const ic=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'}),ip=await ic.newPage();
     await ip.goto(url);await ip.click('[data-a="onboard-go"]');await ip.click('[data-a="welcome-skip"]');await ip.click('header [data-a="settings"]');
     ok('iPhone: the install tip is in Settings',/Add to Home Screen/.test(await ip.locator('.settings-sheet').innerText()));await ic.close()}
    const man=await (await page.request.get(url+'manifest.webmanifest')).json();
    ok('manifest is valid with name and icons',man.short_name==='Gridschool'&&man.icons.length===3&&man.display==='standalone');
    for(const ic of [...man.icons.map(i=>i.src),'icons/apple-touch-icon.png','icons/favicon-32.png']){
      const r=await page.request.get(url+ic);ok('icon loads: '+ic,r.ok()&&r.headers()['content-type']==='image/png');
    }
    // the logo (21a): the SVG favicon is linked before the PNG one, and the header's mark is icons/mark.svg, loaded, with the brand named Gridschool
    for(const ic of ['icons/favicon.svg','icons/mark.svg']){
      const r=await page.request.get(url+ic);ok('icon loads: '+ic,r.ok()&&/<svg[\s\S]*#ab93ff/.test(await r.text()));
    }
    ok('favicon.svg is linked before the PNG favicon',await q(()=>{const l=[...document.querySelectorAll('link[rel~=icon]')].map(e=>e.getAttribute('href'));return l[0]==='icons/favicon.svg'&&document.querySelector('link[rel~=icon]').type==='image/svg+xml'&&l.indexOf('icons/favicon-32.png')>0}));
    ok('header logo is mark.svg, drawn, the old sticker grid gone, brand named Gridschool',await q(()=>{const b=document.querySelector('header .brand'),i=b?.querySelector('.logo img');return !!i&&/icons\/mark\.svg$/.test(i.src)&&i.complete&&i.naturalWidth>0&&!b.querySelector('.logo i')&&b.querySelector('.logo').getAttribute('aria-hidden')==='true'&&b.textContent.trim()==='Gridschool'}));
    {// sw.js FILES must equal what the loaded page needs (scripts, stylesheets, icons, manifest + its icons) plus './' and index.html, as sw.js caches them
     const swSrc=fs.readFileSync(path.join(root,'sw.js'),'utf8');
     const listed=[...swSrc.match(/const FILES=\[([\s\S]*?)\]/)[1].matchAll(/'([^']*)'/g)].map(m=>m[1]).sort();
     const rel=u=>{const p=new URL(u,url).pathname.slice(new URL(url).pathname.length);return './'+p};
     const hrefs=await q(()=>[...document.scripts].map(e=>e.src).concat([...document.querySelectorAll('link[rel=stylesheet],link[rel~=icon],link[rel=apple-touch-icon],link[rel=manifest]')].map(e=>e.href)).concat([...document.querySelectorAll('header img')].map(e=>e.src)).filter(Boolean));
     const need=[...new Set(['./','./index.html',...hrefs.filter(h=>h.startsWith(url)).map(rel),...man.icons.map(i=>rel(url+i.src))])].sort();
     ok('sw.js FILES matches what the page loads (scripts, stylesheets, icons, manifest) plus ./ and index.html',JSON.stringify(listed)===JSON.stringify(need),'extra: '+listed.filter(f=>!need.includes(f))+' missing: '+need.filter(f=>!listed.includes(f)))}
    ok('apple touch icon + title tags',await q(()=>!!document.querySelector('link[rel=apple-touch-icon]')&&document.querySelector('meta[name=apple-mobile-web-app-title]').content==='Gridschool'));
    await page.waitForFunction(()=>navigator.serviceWorker.controller||navigator.serviceWorker.ready.then(()=>true),null,{timeout:10000});
    await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:10000});
    ok('service worker is active',await q(()=>!!navigator.serviceWorker.controller));
    // a reload opens where you were (the lesson above), so go to Learn first (vision 2: the path, was the skill map)
    await page.locator('header [data-a="learn"], #app .ls-back[data-a="learn"]').filter({visible:true}).first().click();
    await ctx.setOffline(true);
    await page.reload();
    ok('works offline: Learn renders the path (Advanced, where X-Wing is, 10 skills) and the three other levels',(await page.locator('#app .lp-node-btn').count())===10&&(await page.locator('#app .lp-level').count())===3);
    await page.click('#app [data-a="level:0"]');await page.click('#app [data-a="lesson:3"]');
    ok('works offline: a lesson opens with its board',(await page.locator('#app .board [data-cell]').count())===81);
    ok('works offline: the stylesheet loads',await q(()=>getComputedStyle(document.body).fontFamily.includes('Atkinson Hyperlegible Next')));
    ok('works offline: the font loads',await q(async ()=>{
      await document.fonts.ready;
      return [...document.fonts].some(face=>face.family==='Atkinson Hyperlegible Next'&&face.status==='loaded');
    }));
    const peer=await ctx.newPage();
    try{
      const covered=p=>p.locator('.tabcover-layer').waitFor({state:'visible',timeout:1200}).then(()=>true,()=>false);
      await peer.goto(url);
      const hadCover=await covered(page);
      if(hadCover)await page.getByRole('button',{name:'Use this tab',exact:true}).click();
      ok('works offline: service-worker-controlled pages hand off the active tab',
        await peer.evaluate(()=>!!navigator.serviceWorker.controller)&&hadCover&&await covered(peer)&&!(await page.locator('.tabcover-layer').isVisible()));
    }finally{await peer.close()}
    await ctx.setOffline(false);
  }
  ok('no console errors',!errors.length,errors.join(' | '));
  await ctx.close();
}
await browser.close();server.close();
console.log(failed?'\n'+failed+' FAILED':'\nAll PWA checks passed');process.exit(failed?1:0);
