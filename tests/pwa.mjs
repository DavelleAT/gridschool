// Checks the "ready for other players" features over real HTTP (service workers need it):
// welcome screen, backup + restore round trip, manifest + icons, offline play, install metadata.
//   node tests/pwa.mjs
import {chromium} from 'playwright';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {root} from '../tools/engine.mjs';

const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
  let f=decodeURIComponent(new URL(req.url,'http://x').pathname);if(f.endsWith('/'))f+='index.html';
  const file=path.join(root,path.normalize(f));
  if(!file.startsWith(root)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://localhost:'+server.address().port+'/';
const shots=path.join(root,'tests/screenshots');fs.mkdirSync(shots,{recursive:true});
let failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));if(!c)failed++};

const browser=await chromium.launch();
for(const [tag,w,h] of [['phone',390,844],['tablet',768,1024],['desktop',1440,900]]){
  console.log('\n== '+tag);
  const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:tag!=='desktop',permissions:['clipboard-read','clipboard-write']});
  const page=await ctx.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const q=(f,a)=>page.evaluate(f,a);

  await page.goto(url);
  ok('fresh visit shows the welcome screen',await page.locator('.welcome-card').isVisible());
  ok('header says Gridschool',(await page.locator('.brand').innerText()).includes('Gridschool'));
  await page.waitForTimeout(1600);
  await page.screenshot({path:path.join(shots,'welcome-'+tag+'.png'),fullPage:true});
  ok('welcome title stickers visible',await q(()=>{const b=[...document.querySelectorAll('.welcome-title b')];return b.length===3&&b.every(x=>getComputedStyle(x).opacity==='1'&&x.getBoundingClientRect().height>30)}));
  ok('welcome board plays a real scene',await q(()=>document.querySelectorAll('.welcome-board>div').length===81&&!!document.querySelector('.welcome-chip').textContent&&[...document.querySelectorAll('.welcome-board>div')].some(c=>/^[1-9]$/.test(c.textContent))));
  await page.click('[data-a="welcome-start"]');
  ok('Start lesson 1 opens Scanning',await q(()=>__sg.page==='lesson'&&__sg.lesson===0));
  await page.reload();
  ok('welcome does not come back after reload',!(await page.locator('.welcome-card').count()));

  // Settings (the gear in the header) -> backup
  await page.click('.brand');
  await page.click('header [data-a="settings"]');
  ok('settings sheet links to backup',await page.locator('.settings-sheet [data-a="backup"]').isVisible());
  await q(()=>{const p=__sg.progress();[0,1,2].forEach(k=>{p.lessons[k].mastered=true;p.lessons[k].attempts.push({ok:true,time:Date.now()})});p.lessons[9].spot={level:2,best:3,streak:1,n:6,prev:'drill:2',spent:5};p.theme='dark';p.prefs.timer=false;p.play.n[2]=5;localStorage.setItem('stillgrid-training',JSON.stringify(toStored(p)))});
  await page.reload();
  await page.click('header [data-a="settings"]');
  await page.click('.settings-sheet [data-a="backup"]');
  ok('backup opens with the settings sheet closed',await q(()=>__sg.page==='backup'&&!document.querySelector('.settings-sheet')));
  await page.waitForFunction(()=>__sg.backup.code.startsWith('GS'));
  const code=await q(()=>__sg.backup.code);
  ok('backup code is made (compressed)',code.startsWith('GS1.'),code.slice(0,8));
  ok('backup code is short enough to paste',code.length<4000,String(code.length));
  await page.click('[data-a="backup-copy"]');
  await page.waitForTimeout(200);
  ok('copy button copies the code',(await q(()=>navigator.clipboard.readText()))===code);
  await page.screenshot({path:path.join(shots,'backup-'+tag+'.png'),fullPage:true});

  // restore on a "new device"
  await q(()=>localStorage.clear());await page.reload();
  ok('cleared device shows welcome again',await page.locator('.welcome-card').isVisible());
  await page.click('.welcome-card [data-a="backup"]');
  await page.fill('#restore-input','not a code');await page.click('[data-a="restore"]');
  await page.waitForSelector('.backup-msg.bad');
  ok('a bad code shows a friendly error',(await page.locator('.backup-msg').innerText()).includes('didn’t work'));
  await page.fill('#restore-input',code.slice(0,40)+'\n'+code.slice(40));await page.click('[data-a="restore"]');
  await page.waitForSelector('.backup-confirm');
  ok('restore asks before replacing',(await page.locator('.backup-confirm').innerText()).includes('Backup: 3 / 18'));
  await page.click('[data-a="restore-yes"]');
  await page.waitForSelector('.backup-msg:not(.bad)');
  ok('restore brings back 3 mastered',await q(()=>__sg.progress().lessons.filter(L=>L.mastered).length===3));
  ok('restore brings back settings (dark theme, timer hidden) and Play progress',await q(()=>{const p=__sg.progress();return p.theme==='dark'&&p.prefs.timer===false&&p.prefs.match===true&&p.play.n[2]===5&&document.documentElement.dataset.theme==='dark'}));
  ok('restore brings back Spot practice levels',await q(()=>{const s=__sg.progress().lessons[9].spot;return s?.level===2&&s.best===3&&s.streak===1}));
  await page.reload();
  ok('restored progress survives reload',await q(()=>__sg.page==='home'&&Object.values(JSON.parse(localStorage.getItem('stillgrid-training')).lessons).filter(L=>L.mastered).length===3));

  if(tag==='phone'){
    // A real v3 save (lessons by position) from before ids: progress lands on the right lessons and the open drill resumes.
    const fx=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/v3-save.json'),'utf8'));
    await q(j=>{localStorage.clear();localStorage.setItem('stillgrid-training',j)},JSON.stringify(fx.save));await page.reload();
    ok('v3 save: the same 3 skills are mastered',await q(()=>{const P=__sg.progress().lessons;return P[0].mastered&&P[1].mastered&&P[2].mastered&&P.filter(L=>L.mastered).length===3&&P[7].passed&&P[4].step===1&&P[4].learned}));
    ok('v3 save: stored again keyed by id',await q(()=>{const s=JSON.parse(localStorage.getItem('stillgrid-training'));return s.v===6&&s.lessons.scan.mastered&&s.lessons.pointing.passed&&s.last.id==='xwing'&&!!s.sessions['drill:xwing:drill']}));
    await page.click('.dash-continue[data-a="lesson:9"]');
    ok('v3 save: X-Wing drill resumes on the same question',await q(src=>__sg.page==='lesson'&&__sg.lesson===9&&__sg.session?.mode==='drill'&&JSON.stringify(__sg.session.task.src)===JSON.stringify(src),fx.openQuestion));
    // Old backup codes (v3 JSON, both formats)
    const old={v:3,theme:fx.save.theme,lessons:fx.save.lessons,days:fx.save.days,last:fx.save.last,welcomed:true},raw=Buffer.from(JSON.stringify(old));
    const b64u=b=>b.toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    for(const c of ['GS0.'+b64u(raw),'GS1.'+b64u(zlib.deflateRawSync(raw))]){
      ok('v3 backup code '+c.slice(0,3)+' restores onto the right lessons',await q(async c=>{const p=await __sg.readBackupCode(c);return p.lessons[0].mastered&&p.lessons[2].mastered&&!p.lessons[3].mastered&&p.lessons[7].passed&&p.lessons[9].stage==='drill'&&p.last.t===9},c));
    }
    const man=await (await page.request.get(url+'manifest.webmanifest')).json();
    ok('manifest is valid with name and icons',man.short_name==='Gridschool'&&man.icons.length===3&&man.display==='standalone');
    for(const ic of [...man.icons.map(i=>i.src),'icons/apple-touch-icon.png','icons/favicon-32.png']){
      const r=await page.request.get(url+ic);ok('icon loads: '+ic,r.ok()&&r.headers()['content-type']==='image/png');
    }
    ok('apple touch icon + title tags',await q(()=>!!document.querySelector('link[rel=apple-touch-icon]')&&document.querySelector('meta[name=apple-mobile-web-app-title]').content==='Gridschool'));
    await page.waitForFunction(()=>navigator.serviceWorker.controller||navigator.serviceWorker.ready.then(()=>true),null,{timeout:10000});
    await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:10000});
    ok('service worker is active',await q(()=>!!navigator.serviceWorker.controller));
    await ctx.setOffline(true);
    await page.reload();
    ok('works offline: home renders 18 skills',(await page.locator('.skill').count())===18);
    await page.click('[data-a="lesson:3"]');
    ok('works offline: a lesson opens with its board',(await page.locator('#app .board [data-cell]').count())===81);
    ok('works offline: the stylesheet loads',await q(()=>getComputedStyle(document.body).fontFamily.includes('Atkinson Hyperlegible Next')));
    await ctx.setOffline(false);
  }
  ok('no console errors',!errors.length,errors.join(' | '));
  await ctx.close();
}
await browser.close();server.close();
console.log(failed?'\n'+failed+' FAILED':'\nAll PWA checks passed');process.exit(failed?1:0);
