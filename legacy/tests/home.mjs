// Vision 2 Home (Round 4): Today and the Learn page.
//   node tests/home.mjs
// Today's Up next for a fresh, a mid-way and a finished save; an old save (before the kind streak) loads with the
// streak at 0 and no errors; a rest day keeps the streak; Learn folds finished levels; nothing sits under the tab
// bar (phones) or the rail (tablets, laptops) at 402x874, 375x667, 320x568, 768x1024 and 1280x800, light and dark,
// with no sideways scroll and 44px taps; Motion off stills the loops.
import {chromium} from 'playwright';
import {widenText} from './wide-text.mjs';
import path from 'node:path';
import {root} from '../tools/engine.mjs';

let passed=0,failed=0;const ok=(n,c,d='')=>{console.log((c?'  ok   ':'  FAIL ')+n+(c||!d?'':' — '+d));c?passed++:failed++};
const url='file://'+path.join(root,'index.html');
const browser=widenText(await chromium.launch());

// Saves, built in the page from the app's own fresh save
const SAVES={
  fresh:()=>{},
  mid:()=>{
    for(const t of [...GROUPS[0][2],...GROUPS[1][2],S.STRONG])Object.assign(progress.lessons[t],{seen:true,learned:true,warm:true,drilled:true,passed:true,mastered:true,applied:true,stage:'done'});
    Object.assign(progress.lessons[S.XWING],{seen:true,learned:true,warm:true,stage:'drill'});progress.last={t:S.XWING};
  },
  done:()=>{for(const t of ORDER)Object.assign(progress.lessons[t],{seen:true,learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'done'})},
};
async function open(p,save,{theme='light',days=null}={}){
  await p.goto(url);await p.evaluate(()=>localStorage.clear());await p.goto(url);
  await p.evaluate(([src,theme,days])=>{progress.welcomed=true;progress.theme=theme;(0,eval)('('+src+')')();
    if(days){const at=k=>{const d=new Date();d.setDate(d.getDate()-k);return localDay(d)};progress.streak.days=days.map(at).sort()}
    save();},[SAVES[save].toString(),theme,days]);
  await p.goto(url);
}
const errors=[];
const ctx=await browser.newContext({viewport:{width:402,height:874},hasTouch:true});
const p=await ctx.newPage();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});

console.log('== Up next');
await open(p,'fresh');
let r=await p.evaluate(()=>{const h=document.querySelector('#app .today-hero');return {page,title:h?.querySelector('.today-hero-title')?.textContent,chip:h?.querySelector('.today-hero-chip')?.textContent,go:h?.querySelector('.today-hero-go')?.textContent,a:h?.querySelector('.today-hero-go')?.dataset.a,rows:[...document.querySelectorAll('#app .today-task strong')].map(e=>e.textContent),soon:[...document.querySelectorAll('#app .today-task-soon')].map(e=>e.dataset.a+':'+e.querySelector('small').textContent),count:document.querySelector('#app .today-three-head span').textContent,head:document.querySelector('#app .today-three-head h2').textContent,streak:!!document.querySelector('#app .today-streak'),strip:getComputedStyle(document.querySelector('.top'),'::after').content!=='none'}});
ok('fresh: Today opens with Up next Scanning (Basics), Start',r.page==='home'&&r.title==='Scanning'&&r.chip==='Up next · Basics'&&r.go==='Start'&&r.a==='lesson:'+0,JSON.stringify(r));
ok('fresh: Today’s three shows Keep sharp and Spot practice pale, saying what opens them (they go to Learn), then a puzzle; 0 of 1 done; no streak chip; the tab bar on its solid strip',
  r.rows.join()==='Keep sharp,Spot practice,An easy puzzle'&&r.soon.join('|')==='learn:Opens after two finished skills|learn:Finish a skill first'&&r.count==='0 of 1 done'&&r.head==='Today’s three'&&!r.streak&&r.strip,JSON.stringify(r));
ok('fresh: rows not open yet show no chevron (vision check polish b); the open puzzle row keeps its chevron',
  await p.evaluate(()=>[...document.querySelectorAll('#app .today-task')].map(e=>(e.classList.contains('today-task-soon')?'soon':'open')+':'+!!e.querySelector('.today-task-go')).join()==='soon:false,soon:false,open:true'));
await p.click('#app .today-hero-go');
ok('fresh: Start opens Scanning',await p.evaluate(()=>page==='lesson'&&lesson===S.SCAN));
await open(p,'mid');
r=await p.evaluate(()=>{const h=document.querySelector('#app .today-hero');return {title:h.querySelector('.today-hero-title').textContent,chip:h.querySelector('.today-hero-chip').textContent,go:h.querySelector('.today-hero-go').textContent,step:h.querySelector('.today-hero-step').innerText.replace(/\s+/g,' '),bg:getComputedStyle(h).backgroundColor,rows:[...document.querySelectorAll('#app .today-task')].map(e=>e.dataset.a),head:document.querySelector('#app .today-three-head h2').textContent}});
ok('mid-way: Up next is X-Wing (Advanced, grape), Keep going, on Practice with 1 of 3 steps done',r.title==='X-Wing'&&r.chip==='Up next · Advanced'&&r.go==='Keep going'&&r.step==='Practice 1 of 3 steps'&&r.bg==='rgb(123, 76, 255)',JSON.stringify(r));
ok('mid-way: Today’s three is Keep sharp, Spot practice on a finished skill, a puzzle',r.head==='Today’s three'&&r.rows[0]==='keep'&&/^spot:\d+$/.test(r.rows[1])&&r.rows[2]==='play',JSON.stringify(r));
await p.click('#app .today-task[data-a^="spot:"]');
ok('mid-way: the Spot practice row opens that skill’s Spot practice',await p.evaluate(()=>page==='lesson'&&progress.lessons[lesson].stage==='spot'));
await open(p,'done');
r=await p.evaluate(()=>{const h=document.querySelector('#app .today-hero');return {title:h.querySelector('.today-hero-title').textContent,chip:h.querySelector('.today-hero-chip').textContent,a:h.querySelector('.today-hero-go').dataset.a,rows:[...document.querySelectorAll('#app .today-task')].map(e=>e.dataset.a)}});
ok('finished: Up next is Keep sharp, All 22 learned, and it isn’t repeated in the rows',r.title==='Keep sharp'&&r.chip==='All 22 learned'&&r.a==='keep'&&!r.rows.includes('keep')&&r.rows.includes('play'),JSON.stringify(r));

console.log('== kind streak');
// an old save: v7, with the old days list and no streak key
await p.goto(url);
await p.evaluate(()=>{localStorage.clear();const d=k=>{const x=new Date();x.setDate(x.getDate()-k);return x.toLocaleDateString('en-CA')};
  localStorage.setItem('stillgrid-training',JSON.stringify({v:7,theme:'light',welcomed:true,days:[d(3),d(2),d(1),d(0)],lessons:{scan:{mastered:true,stage:'done',seen:true}},how:{spot:0,keep:0,drill:0},where:'home'}))});
errors.length=0;await p.goto(url);
r=await p.evaluate(()=>({page,streak:kindStreak(),chip:!!document.querySelector('#app .today-streak'),on:document.querySelectorAll('#app .today-week-on').length,scan:progress.lessons[S.SCAN].mastered,days:progress.days.length,stored:JSON.parse(localStorage.getItem('stillgrid-training')).streak}));
ok('an old save loads on Today with the streak at 0, no chip, no practiced days in the week, progress unchanged',r.page==='home'&&r.streak===0&&!r.chip&&r.on===0&&r.scan&&r.days===4&&JSON.stringify(r.stored)==='{"days":[],"did":{}}',JSON.stringify(r));
ok('an old save: no console errors',!errors.length,errors.join(' | '));
// practice today: the streak starts at 1
await p.evaluate(()=>{action('lesson:'+S.HIDDEN_SINGLE);markPractice();action('home')});
r=await p.evaluate(()=>({streak:kindStreak(),chip:document.querySelector('#app .today-streak')?.getAttribute('aria-label'),done:!!document.querySelector('#app .today-week-today.today-week-done')}));
ok('practicing today starts the streak: "1-day streak", today filled in',r.streak===1&&r.chip==='1-day streak'&&r.done,JSON.stringify(r));
await open(p,'mid',{days:[0,1,3,4]});
r=await p.evaluate(()=>({streak:kindStreak(),chip:document.querySelector('#app .today-streak')?.innerText.trim()}));
ok('a rest day keeps the streak: 4 days across it',r.streak===4&&r.chip==='4 days',JSON.stringify(r));
await open(p,'mid',{days:[0,4,5]});
ok('three days off in a row end it: 1 day',await p.evaluate(()=>kindStreak()===1));
// what you did today ticks its row
await open(p,'mid');
await p.evaluate(()=>{page='keep';markPractice();page='home';render()});
ok('a Keep sharp board today ticks its row: 1 of 3 done',await p.evaluate(()=>!!document.querySelector('#app .today-task-done[data-a="keep"]')&&document.querySelector('#app .today-three-head span').textContent==='1 of 3 done'));

console.log('== Learn');
await open(p,'mid');
await p.click('header [data-a="learn"]');
r=await p.evaluate(()=>({page,cards:[...document.querySelectorAll('#app .lp-level-done')].map(c=>c.querySelector('strong').textContent+': '+c.querySelector('small').textContent),hidden:!document.querySelector('#app [data-a="lesson:'+S.SCAN+'"]'),cur:document.querySelector('#app .lp-current h2')?.textContent,now:document.querySelector('#app .lp-now [data-a]')?.dataset.a,nodes:document.querySelectorAll('#app .lp-node-btn').length,later:[...document.querySelectorAll('#app .lp-level-later')].map(c=>c.querySelector('strong').textContent+': '+c.querySelector('small').textContent),end:document.querySelector('#app .lp-end-name')?.textContent,next:document.querySelector('#app .lp-next')?.innerText.replace(/\s+/g,' ').trim(),learned:document.querySelector('#app .home-learned').textContent}));
ok('Learn: Basics and Intermediate fold into one solid card each, their skills hidden',r.page==='learn'&&r.cards.join('|')==='Basics: All 7 learned|Intermediate: All 4 learned'&&r.hidden,JSON.stringify(r));
ok('Learn: the current level (Advanced) is one path of its 10 skills, X-Wing up next, to an end marker; 12 of 22 learned',r.cur==='Advanced'&&r.now==='lesson:'+9&&r.nodes===10&&r.end==='Advanced doneThen Final step'&&r.learned==='12 of 22 learned',JSON.stringify(r));
ok('Learn: the Up next card names the skill and its step, with one sun button',/^UP NEXT X-Wing .+ Keep going$/i.test(r.next)&&!/minute/i.test(r.next),r.next);
ok('Learn: the later level folds under the path, pale, and says when it comes (nothing locked)',r.later.join('|')==='Final step: One last skill · after Advanced'&&!/lock/i.test(r.later.join()),JSON.stringify(r.later));
ok('Learn: the done part of the trail is solid up to X-Wing, the rest dotted',await p.evaluate(()=>{const d=document.querySelector('#app .lp-trail-done'),a=document.querySelector('#app .lp-trail-all');return d.getTotalLength()>100&&a.getTotalLength()>d.getTotalLength()*3}));
await p.click('#app [data-a="level:0"]');
ok('Learn: a folded level opens on tap, with its 7 skills',await p.evaluate(()=>document.querySelector('#app [data-a="level:0"]').getAttribute('aria-expanded')==='true'&&document.querySelectorAll('#app #lp-open-0 [data-a^="lesson:"]').length===7));
await p.click('#app [data-a="lesson:'+0+'"]');
// a mastered skill opens on Mastered (vision 2), whose close button is its way back
ok('Learn: a skill opens its lesson, and its back button returns to Learn',await p.evaluate(()=>page==='lesson'&&document.querySelector('#app .back-btn, #app .ls-m-close').dataset.a==='learn'));
await p.click('#app .back-btn, #app .ls-m-close');
ok('Learn: back lands on Learn',await p.evaluate(()=>page==='learn'));
await open(p,'done');await p.click('header [data-a="learn"]');
ok('Learn, finished save: every level is a solid card, no path',await p.evaluate(()=>document.querySelectorAll('#app .lp-level-done').length===4&&!document.querySelector('#app .lp-path')));
await open(p,'fresh');await p.click('header [data-a="learn"]');
ok('Learn, fresh save: Basics is the path, Scanning to start (Start here, Let’s go), no done trail, the other three levels pale under it',await p.evaluate(()=>document.querySelector('#app .lp-current h2').textContent==='Basics'&&document.querySelector('#app .lp-now [data-a]').dataset.a==='lesson:0'&&/^Start here$/i.test(document.querySelector('#app .lp-next-eyebrow').textContent)&&document.querySelector('#app .lp-next-go').textContent==='Let’s go'&&!document.querySelector('#app .lp-trail-done').getAttribute('d')&&document.querySelectorAll('#app .lp-level-later').length===3&&!document.querySelector('#app .lp-level-done')));
await p.click('#app [data-a="level:3"]');
ok('Learn: a later level unfolds on tap too, and its skill opens',await p.evaluate(()=>document.querySelector('#app [data-a="level:3"]').getAttribute('aria-expanded')==='true'&&!!document.querySelector('#app #lp-open-3 [data-a="lesson:'+GROUPS[3][2][0]+'"]')));
await ctx.close();

console.log('== nothing under the tab bar or rail, no sideways scroll, 44px taps');
for(const [w,h] of [[402,874],[375,667],[320,568],[768,1024],[1280,800]])for(const theme of ['light','dark']){
  const c=await browser.newContext({viewport:{width:w,height:h},hasTouch:w<700});const q=await c.newPage();
  const errs=[];q.on('pageerror',e=>errs.push(e.message));
  for(const save of ['fresh','mid','done'])for(const pg of ['home','learn']){
    await open(q,save,{theme,days:[0,1,3]});
    if(pg==='learn')await q.evaluate(()=>action('learn'));
    await q.evaluate(()=>{document.getAnimations().forEach(a=>{try{a.finish()}catch{}});scrollTo(0,document.documentElement.scrollHeight)});
    await q.waitForTimeout(60);
    const m=await q.evaluate(()=>{
      const bar=document.querySelector('header .gs-tabbar'),br=bar.getBoundingClientRect(),rail=getComputedStyle(bar).position!=='fixed';
      const railR=document.querySelector('header .top,.top')?.getBoundingClientRect?.()||null;
      const top=document.querySelector('header.top').getBoundingClientRect();
      const items=[...document.querySelectorAll('#app button,#app p,#app h1,#app h2,#app li,#app .today-hero,#app .lp-node')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height);
      const under=items.filter(e=>{const r=e.getBoundingClientRect();return rail?r.left<top.right-1:r.bottom>br.top+1&&r.top<br.bottom&&r.right>br.left&&r.left<br.right}).map(e=>e.className||e.tagName);
      const small=[...document.querySelectorAll('#app button,header button')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect()).filter(r=>r.width<44||r.height<44).length;
      // the path: no name or Up next card on the trail (path-v2's __audit), and the card inside the window
      const onTrail=[],t=document.querySelector('#app .lp-trail-all');
      if(t){const sv=t.ownerSVGElement.getBoundingClientRect(),L=t.getTotalLength(),boxes=[...document.querySelectorAll('#app .lp-name,#app .lp-next')].map(e=>[e,e.getBoundingClientRect()]);
        for(let l=0;l<L;l+=4){const p=t.getPointAtLength(l),x=sv.left+p.x,y=sv.top+p.y;for(const [e,r] of boxes)if(x>r.left-6&&x<r.right+6&&y>r.top-6&&y<r.bottom+6)onTrail.push(e.textContent.trim().slice(0,16))}
        const c=document.querySelector('#app .lp-next')?.getBoundingClientRect();if(c&&(c.left<0||c.right>innerWidth))onTrail.push('card off screen')}
      return {rail,under:under.slice(0,4),side:document.documentElement.scrollWidth>innerWidth,small,onTrail:[...new Set(onTrail)]};
    });
    ok(`${w}x${h} ${theme} ${save} ${pg==='home'?'Today':'Learn'}: nothing under the ${m.rail?'rail':'tab bar'}, no sideways scroll, taps ≥ 44px`,!m.under.length&&!m.side&&!m.small&&!m.onTrail.length,JSON.stringify(m));
  }
  ok(`${w}x${h} ${theme}: no page errors`,!errs.length,errs.join(' | '));
  await c.close();
}

console.log('== Your path: the done-level pills stay inside the card');
// 'mid' has two levels done; three and four done go two to a row where a row has no room (four always)
SAVES.three=()=>{for(const t of GROUPS.slice(0,3).flatMap(g=>g[2]))Object.assign(progress.lessons[t],{seen:true,learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'done'})};
for(const [w,h] of [[1024,768],[1280,800],[1440,900]]){
  const c=await browser.newContext({viewport:{width:w,height:h}});const q=await c.newPage();
  for(const save of ['mid','three','done']){
    await open(q,save);
    const m=await q.evaluate(()=>{const card=document.querySelector('#app .today-path'),ps=[...document.querySelectorAll('#app .today-path-pill')];if(!card)return null;
      const cr=card.getBoundingClientRect(),pad=parseFloat(getComputedStyle(card).paddingRight),rs=ps.map(p=>p.getBoundingClientRect());
      return {n:ps.length,out:rs.filter(r=>r.left<cr.left+pad-.5||r.right>cr.right-pad+.5).length,short:rs.filter(r=>r.height<44).length,side:document.documentElement.scrollWidth>innerWidth}});
    ok(`${w}x${h} ${save}: ${m?.n} level pills, all inside Your path's padding, 44px tall, no sideways scroll`,m&&m.n>=2&&!m.out&&!m.short&&!m.side,JSON.stringify(m));
  }
  await c.close();
}

console.log('== Motion off');
{
  const c=await browser.newContext({viewport:{width:402,height:874}});const q=await c.newPage();
  await open(q,'mid');await q.evaluate(()=>{progress.prefs.motion=false;save();render()});
  const still=await q.evaluate(()=>[...document.querySelectorAll('#app .today-hero-tile,#app .today-week-today,.gs-tab.current')].every(e=>getComputedStyle(e).animationName==='none'&&getComputedStyle(e,'::after').animationName==='none'));
  await q.evaluate(()=>action('learn'));
  const still2=await q.evaluate(()=>{const els=[...document.querySelectorAll('#app .lp-now .lp-tile,#app .lp-node,#app .lp-next,#app .lp-bar i,#app .lp-trail-done')];return els.length>=5&&els.every(e=>getComputedStyle(e).animationName==='none')&&getComputedStyle(document.querySelector('#app .lp-ring')).display==='none'});
  ok('Motion off: the Up next sticker, today’s ring, the tab and the whole path (pop-in, draw, float, pulse) are still',still&&still2);
  ok('Motion off: the done part of the trail is drawn all the way, not waiting on its animation',await q.evaluate(()=>{const c=getComputedStyle(document.querySelector('#app .lp-trail-done'));return c.strokeDasharray==='none'&&parseFloat(c.strokeDashoffset)===0}));
  await c.close();
  const c2=await browser.newContext({viewport:{width:402,height:874},reducedMotion:'reduce'});const q2=await c2.newPage();
  await open(q2,'mid');
  ok('phone set to reduce motion: Today’s loops are still',await q2.evaluate(()=>getComputedStyle(document.querySelector('#app .today-hero-tile')).animationName==='none'));
  await c2.close();
}

console.log('== page background (BG-A)');
{
  const c=await browser.newContext({viewport:{width:402,height:874},hasTouch:true});const q=await c.newPage();
  const errs=[];q.on('pageerror',e=>errs.push(e.message));
  await open(q,'mid');
  const kind=()=>q.evaluate(()=>document.querySelector('.bg-stickers').dataset.bg);
  const shown=()=>q.evaluate(()=>[...document.querySelectorAll('.bg-s')].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.classList[1]).join(','));
  const layer=await q.evaluate(()=>{const l=document.querySelector('.bg-stickers');return {first:document.body.firstElementChild===l,hidden:l.getAttribute('aria-hidden')==='true',pe:[l,...l.querySelectorAll('*')].every(e=>getComputedStyle(e).pointerEvents==='none'),inApp:!!l.closest('#app'),text:l.textContent.trim(),focus:l.querySelectorAll('a,button,input,[tabindex]').length}});
  ok('background: one layer, the first thing in the page, hidden from screen readers, no taps, outside #app, no text or focus',layer.first&&layer.hidden&&layer.pe&&!layer.inApp&&!layer.text&&!layer.focus,JSON.stringify(layer));
  ok('background: taps go straight through it (the hit test finds the page, not a shape)',await q.evaluate(()=>{const r=document.querySelector('.bg-s1').getBoundingClientRect();const e=document.elementFromPoint(Math.min(innerWidth-2,r.left+r.width/2),Math.max(2,r.top+r.height/2));return !!e&&!e.closest('.bg-stickers')}));
  ok('background: Today shows all four shapes',await kind()==='today'&&await shown()==='bg-s1,bg-s2,bg-s3,bg-s4',await shown());
  await q.evaluate(()=>action('learn'));
  ok('background: Learn shows three (no squiggle)',await kind()==='learn'&&await shown()==='bg-s1,bg-s2,bg-s3',await shown());
  await q.evaluate(()=>action('settings'));
  ok('background: with Settings open the layer stays',await q.evaluate(()=>settingsUi.open)&&await kind()==='learn');
  await q.evaluate(()=>action('settings'));
  await q.evaluate(()=>action('play'));
  ok('background: another page (Play\u2019s picker) shows two',await kind()==='page'&&await shown()==='bg-s1,bg-s3',await shown());
  await q.evaluate(()=>{action('lesson:'+S.XWING);action('stage:drill')});
  ok('background: a question screen shows only the corner circle',await kind()==='question'&&await shown()==='bg-s1',await shown());
  await q.evaluate(()=>{action('home');action('lesson:'+S.SCAN)});
  ok('background: a full color screen (Mastered) shows none',await q.evaluate(()=>!!document.querySelector('#app .mastered-card'))&&await kind()==='off'&&await shown()==='');
  ok('background: no errors',!errs.length,errs.join(' | '));
  await c.close();
  // question screens: nothing of the layer under the board, the question, the answer panel or the keys
  const screens=[['Watch',()=>{action('lesson:'+S.XWING);action('stage:learn')}],['Practice',()=>{action('lesson:'+S.XWING);action('stage:drill')}],['Spot',()=>{action('lesson:'+S.SCAN);action('stage:spot')}],['Use it',()=>{action('lesson:'+S.XWING);action('stage:apply')}],['Keep sharp',()=>action('keep')],['Play',()=>{action('play');action('play-start')}]];
  for(const [w,h] of [[402,874],[390,664],[320,568],[1280,800]]){
    const c2=await browser.newContext({viewport:{width:w,height:h},hasTouch:w<700});const q2=await c2.newPage();
    await open(q2,'mid');const bad=[],kinds=[];
    for(const [name,go] of screens){
      await q2.evaluate(go);await q2.waitForTimeout(80);
      for(const y of [0,99999]){
        await q2.evaluate(y=>scrollTo(0,y),y);await q2.waitForTimeout(30);
        const r=await q2.evaluate(()=>{const l=document.querySelector('.bg-stickers'),fixedL=getComputedStyle(l).position==='fixed';
          const shapes=[...l.querySelectorAll('.bg-s')].filter(e=>getComputedStyle(e).display!=='none').map(e=>e.getBoundingClientRect());
          const parts=[...document.querySelectorAll('#app :is(.board-frame,.practice-brief,.practice-response,.task-card,.q-keys,.q-fb,.qbar,.pad)')].filter(e=>e.getBoundingClientRect().height).map(e=>[e.className.split(' ')[0],e.getBoundingClientRect()]);
          const hits=[];for(const s of shapes)for(const [n,b] of parts)if(s.left<b.right&&s.right>b.left&&s.top<b.bottom&&s.bottom>b.top)hits.push(n);
          return {kind:l.dataset.bg,hits,board:!!document.querySelector('#app .board-frame')}});
        kinds.push(r.kind);if(r.hits.length)bad.push(name+'@'+y+': '+r.hits.join(','));if(!r.board)bad.push(name+': no board');
      }
      await q2.evaluate(()=>action('home'));
    }
    ok(`background ${w}x${h}: on question screens (Watch, Practice, Spot, Use it, Keep sharp, Play) nothing of it is under the board, the question, the panel or the keys, top or scrolled`,!bad.length&&kinds.every(k=>k==='question'||k==='off'),JSON.stringify({bad,kinds}));
    await c2.close();
  }
  // Motion off and the phone's reduce motion: the shapes don't drift; a hidden tab pauses them
  const c3=await browser.newContext({viewport:{width:402,height:874}});const q3=await c3.newPage();
  await open(q3,'mid');
  ok('background: the shapes drift by default',await q3.evaluate(()=>[...document.querySelectorAll('.bg-s')].filter(e=>getComputedStyle(e).display!=='none').every(e=>e.getAnimations().some(a=>a.playState==='running'))));
  ok('background: a hidden tab pauses the drift',await q3.evaluate(()=>{document.documentElement.classList.add('gs-hidden');const r=[...document.querySelectorAll('.bg-s1,.bg-s2')].every(e=>getComputedStyle(e).animationPlayState==='paused');document.documentElement.classList.remove('gs-hidden');return r}));
  await q3.evaluate(()=>{progress.prefs.motion=false;save();render()});
  ok('background: Motion off, no drift',await q3.evaluate(()=>[...document.querySelectorAll('.bg-s')].every(e=>!e.getAnimations().some(a=>a.playState==='running'))));
  await c3.close();
  const c4=await browser.newContext({viewport:{width:402,height:874},reducedMotion:'reduce'});const q4=await c4.newPage();
  await open(q4,'mid');
  ok('background: phone set to reduce motion, no drift',await q4.evaluate(()=>[...document.querySelectorAll('.bg-s')].every(e=>!e.getAnimations().some(a=>a.playState==='running'))));
  await c4.close();
}
console.log('== Codex audit fixes');
{
  const cx=await browser.newContext({viewport:{width:402,height:874},hasTouch:true});const c=await cx.newPage();
  c.on('pageerror',e=>errors.push(e.message));errors.length=0;
  const ev=(f,a)=>c.evaluate(f,a);
  // 1: a backup carries the streak; an older code restores with it at 0
  await open(c,'mid',{days:[0,1]});
  let r=await ev(async()=>{const d=localDay(new Date());progress.streak.did[d]=['lesson','play'];save();
    const back=await readBackupCode(await makeBackupCode());
    const raw=toStored(progress);delete raw.streak;const older=await readBackupCode('GS0.'+b64(new TextEncoder().encode(JSON.stringify(raw))));
    backup.pending=back;action('restore-yes');
    return {days:back.streak.days.length,did:back.streak.did[d],older:older.streak.days.length,stored:JSON.parse(localStorage.getItem('stillgrid-training')).streak.days.length,live:kindStreak()}});
  ok('Codex 1: a backup keeps the streak days and today’s ticks, and restoring it writes them; an older code starts at 0',r.days===2&&JSON.stringify(r.did)==='["lesson","play"]'&&r.older===0&&r.stored===2&&r.live===2,JSON.stringify(r));
  // 2: Spot practice on a learned skill doesn't take over Up next
  await open(c,'fresh');
  r=await ev(()=>{Object.assign(progress.lessons[S.XWING],{seen:true,learned:true,warm:true,drilled:true,passed:true,mastered:true,applied:true,stage:'done'});
    Object.assign(progress.lessons[S.STRONG],{seen:true,learned:true,warm:true,drilled:true,passed:true,mastered:true,applied:true,stage:'done'});save();
    action('lesson:'+S.SCAN);action('home');action('spot:'+S.XWING);const onSpot=progress.lessons[S.XWING].stage==='spot';action('home');
    const h=document.querySelector('#app .today-hero');action('learn');const now=document.querySelector('#app .lp-now .lp-node-btn')?.dataset.a;action('home');
    return {onSpot,title:h.querySelector('.today-hero-title').textContent,go:h.querySelector('.today-hero-go').dataset.a,now,spot:!!document.querySelector('#app .today-task[data-a="spot:'+S.XWING+'"]')}});
  ok('Codex 2: after X-Wing’s Spot practice, Up next is still Scanning on Today and on Learn, and the X-Wing Spot row stays',r.onSpot&&r.title==='Scanning'&&r.go==='lesson:'+0&&r.now==='lesson:0'&&r.spot,JSON.stringify(r));
  await cx.close();

  // 3: Today follows the date past midnight, and on coming back to the app
  const nyc=await browser.newContext({viewport:{width:402,height:874},timezoneId:'America/New_York'});
  await nyc.clock.install({time:new Date('2026-12-06T23:59:55-05:00')});
  const n=await nyc.newPage();
  await open(n,'mid');
  await n.evaluate(()=>{const d=localDay(new Date());progress.streak.days=[d];progress.streak.did[d]=['play'];save();render()});
  const shot=()=>n.evaluate(()=>({day:document.querySelector('#app .today-day').textContent,play:!!document.querySelector('#app .today-task-done[data-a="play"]'),today:document.querySelector('#app .today-week-today span[aria-hidden]')?.textContent}));
  r={before:await shot()};
  await nyc.clock.runFor(10000);r.after=await shot();
  ok('Codex 3: at local midnight Today turns to Monday by itself: new day, new week spot, the puzzle row unticked',r.before.day==='Sunday'&&r.before.play&&r.after.day==='Monday'&&!r.after.play&&r.after.today==='M',JSON.stringify(r));
  await n.evaluate(()=>{const d=localDay(new Date());progress.streak.did[d]=['play'];progress.streak.days.push(d);save();render()});
  await nyc.clock.setSystemTime(new Date('2026-12-08T09:00:00-05:00'));
  await n.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  r=await shot();
  ok('Codex 3: back in the app on a later day (no timer), Today shows that day',r.day==='Tuesday'&&!r.play,JSON.stringify(r));
  // 4: going back and forth across days keeps each day's ticks; a day recorded out of order counts at once
  r=await n.evaluate(()=>{progress.streak={days:[],did:{}};save();return 1});
  await nyc.clock.setSystemTime(new Date('2026-12-06T12:00:00-05:00'));await n.evaluate(()=>{page='play';markPractice();page='home'});
  await nyc.clock.setSystemTime(new Date('2026-12-07T12:00:00-05:00'));await n.evaluate(()=>{page='keep';markPractice();page='home'});
  await nyc.clock.setSystemTime(new Date('2026-12-06T13:00:00-05:00'));await n.evaluate(()=>{page='lesson';markPractice(false);page='home'});
  const sun=await n.evaluate(()=>didToday('play'));
  await nyc.clock.setSystemTime(new Date('2026-12-07T13:00:00-05:00'));
  const mon=await n.evaluate(()=>didToday('keep'));
  ok('Codex 4: Sunday’s puzzle tick and Monday’s Keep sharp tick both survive going back to Sunday and forward again',sun&&mon,JSON.stringify({sun,mon}));
  await n.evaluate(()=>{progress.streak={days:['2026-12-08'],did:{}};save()});
  r=await n.evaluate(()=>{page='lesson';markPractice(false);page='home';return {live:kindStreak(),days:progress.streak.days.join()}});
  ok('Codex 4: with only Tuesday saved, practicing on Monday counts at once (streak 1), and the days stay in order',r.live===1&&r.days==='2026-12-07,2026-12-08',JSON.stringify(r));
  await nyc.close();

  const cy=await browser.newContext({viewport:{width:402,height:874},hasTouch:true});const d=await cy.newPage();
  d.on('pageerror',e=>errors.push(e.message));
  const raw=async save=>{await d.goto(url);await d.evaluate(s=>{localStorage.clear();localStorage.setItem('stillgrid-training',JSON.stringify(s))},save);await d.goto(url)};
  // 5: junk ticks on a day without practice don't tick a row
  await raw({v:7,welcomed:true,lessons:{},streak:{days:['2026-02-30','2026-13-99'],did:{[new Date().toLocaleDateString('en-CA')]:['play','spot','junk']}}});
  r=await d.evaluate(()=>({play:!!document.querySelector('#app .today-task-done'),streak:kindStreak(),days:progress.streak.days.length}));
  ok('Codex 5: impossible dates and ticks on an unpracticed day are dropped: nothing ticked, streak 0',!r.play&&r.streak===0&&r.days===0,JSON.stringify(r));
  // 6: a saved Use it step on a skill without Use it: the card and its button both mean Practice
  await raw({v:7,welcomed:true,last:{id:'corner'},lessons:{corner:{stage:'apply',seen:true,learned:true}}});
  r=await d.evaluate(()=>{const h=document.querySelector('#app .today-hero');const step=h.querySelector('.today-hero-step span').textContent;h.querySelector('.today-hero-go').click();
    return {step,page,stage:progress.lessons[S.CORNER].stage,solve:!!solve?.empty}});
  ok('Codex 6: Corner marks saved on Use it: Up next says Practice and Keep going opens Practice, not an empty Use it',r.step==='Practice'&&r.page==='lesson'&&r.stage==='drill'&&!r.solve,JSON.stringify(r));
  // 7: one rule for practice credit: finishing Watch and Show me count for the streak; a shown or wrong board doesn't tick its row
  await open(d,'fresh');
  r=await d.evaluate(()=>{action('lesson:'+S.SCAN);tutStart(S.SCAN);tut.k=tut.frames.length-1;tutRemember();return {streak:kindStreak(),learned:progress.lessons[S.SCAN].learned}});
  ok('Codex 7: reaching the end of Watch starts the streak',r.streak===1&&r.learned,JSON.stringify(r));
  await open(d,'mid');
  r=await d.evaluate(()=>{action('lesson:'+S.XWING);const t=currentTask();const open=t?.state==='open';action('reveal');return {open,streak:kindStreak(),page,stage:progress.lessons[S.XWING].stage}});
  ok('Codex 7: Show me on a Practice round board counts for the streak',r.open&&r.streak===1,JSON.stringify(r));
  await open(d,'mid');
  r=await d.evaluate(()=>{action('keep');const t=currentTask();const open=t?.state==='open';action('reveal');const a={open,streak:kindStreak(),keep:didToday('keep')};action('home');a.row=!!document.querySelector('#app .today-task-done[data-a="keep"]');return a});
  ok('Codex 7: Show me in Keep sharp counts for the streak but doesn’t tick the Keep sharp row',r.open&&r.streak===1&&!r.keep&&!r.row,JSON.stringify(r));
  await open(d,'mid');
  r=await d.evaluate(()=>{action('keep');spotScore(spotRun.task,false);return {streak:kindStreak(),keep:didToday('keep'),open:spotRun.task.state!=='right'}});
  ok('Codex 7: a wrong Keep sharp answer counts for the streak, the row stays unticked while the board is open',r.streak===1&&!r.keep&&r.open,JSON.stringify(r));
  // 8: Up next on Use it doesn't hide the same skill's Spot practice row
  await open(d,'fresh');
  r=await d.evaluate(()=>{const L=progress.lessons[S.XWING];Object.assign(L,{seen:true,learned:true,warm:true,drilled:true,passed:true,stage:'apply'});markApplied(S.XWING,pool(S.XWING,'apply')[0]);
    progress.last={t:S.XWING,up:S.XWING};save();action('home');
    return {mastered:L.mastered,keep:keepSkills().includes(S.XWING),step:document.querySelector('#app .today-hero-step span').textContent,spot:!!document.querySelector('#app .today-task[data-a="spot:'+S.XWING+'"]')}});
  ok('Codex 8: X-Wing on Use it (1 of 3 solved): Up next is Use it and the X-Wing Spot practice row is there',!r.mastered&&r.keep&&r.step==='Use it'&&r.spot,JSON.stringify(r));
  // 9: the puzzle row says "Pick up" only for a game Play can open
  await open(d,'fresh');
  r=await d.evaluate(()=>{progress.play.cur[0]=3;save();action('home');const stale=document.querySelector('#app .today-task[data-a="play"] small').textContent;
    progress.sessions['play:0:3']={data:{finished:Date.now()}};save();render();const fin=document.querySelector('#app .today-task[data-a="play"] small').textContent;
    progress.sessions['play:0:3']={data:{}};save();render();return {stale,fin,open:document.querySelector('#app .today-task[data-a="play"] small').textContent}});
  ok('Codex 9: a stale or finished puzzle isn’t offered as "Pick up where you left off"; an open one is',r.stale!=='Pick up where you left off'&&r.fin!=='Pick up where you left off'&&r.open==='Pick up where you left off',JSON.stringify(r));
  // 10: opening a later skill doesn't paint the skipped ones as done
  await open(d,'fresh');
  r=await d.evaluate(()=>{action('learn');action('level:2');action('lesson:'+S.XWING);action('learn');const p=document.querySelector('#app .lp-path');
    return {now:document.querySelector('#app .lp-now .lp-node-btn')?.dataset.a==='lesson:'+S.XWING,solid:p.dataset.solid,d:p.querySelector('.lp-trail-done').getAttribute('d'),count:document.querySelector('#app .lp-current-head span').textContent}});
  ok('Codex 10: X-Wing opened first: it is ringed, Advanced reads 0 of 10, and no solid trail runs through Strong links',r.now&&r.count==='0 of 10'&&r.solid==='0'&&!r.d,JSON.stringify(r));
  // 11: a level finished while unfolded starts folded
  await open(d,'mid');
  r=await d.evaluate(()=>{action('learn');action('level:3');const was=!!document.querySelector('#lp-open-3');
    Object.assign(progress.lessons[S.TOGETHER],{seen:true,learned:true,warm:true,drilled:true,passed:true,mastered:true,applied:true,stage:'done'});save();action('learn');
    const b=document.querySelector('#app [data-a="level:3"]');const a={was,done:/All 1 learned/.test(b.innerText),exp:b.getAttribute('aria-expanded'),grid:!!document.querySelector('#lp-open-3')};
    action('level:3');a.reopen=!!document.querySelector('#lp-open-3');return a});
  ok('Codex 11: Final step unfolded, then finished: its card is folded (aria-expanded false) and a tap unfolds it',r.was&&r.done&&r.exp==='false'&&!r.grid&&r.reopen,JSON.stringify(r));
  // 13: the end marker names a level still to do, or none
  r=await d.evaluate(()=>{action('learn');return document.querySelector('#app .lp-end-name')?.innerText.replace(/\s+/g,' ')});
  ok('Codex 13: with Final step finished early, the Advanced end marker doesn’t send you to it',!/Final step/.test(r||''),r);
  // 14: all learned, nothing due: the Keep sharp hero promises finished skills, not every skill
  await open(d,'done');
  r=await d.evaluate(()=>document.querySelector('#app .today-hero .today-hero-line')?.textContent);
  ok('Codex 14: all learned: Keep sharp says "Mixed boards from finished skills."',r==='Mixed boards from finished skills.'||/^Due: /.test(r||''),r);
  ok('Codex fixes: no page errors',!errors.length,errors.join(' | '));
  await cy.close();
}
await browser.close();
console.log('\n'+passed+' passed, '+failed+' failed');process.exit(failed?1:0);
