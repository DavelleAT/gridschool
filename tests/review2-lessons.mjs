// Review 2, lessons and copy (Lane B): one check per finding, named by its number in the review (B1, D5...).
//   node tests/review2-lessons.mjs            (every check)
//   node tests/review2-lessons.mjs D7 D14     (just those)
// APP_ROOT=/path/to/checkout runs the same checks against another copy of the app (to see one fail before a fix).
import {chromium} from 'playwright';
import path from 'node:path';
import {root} from '../tools/engine.mjs';

const app='file://'+path.join(process.env.APP_ROOT||root,'index.html');
const only=process.argv.slice(2);
let passed=0,failed=0;
const ok=(name,cond,detail='')=>{console.log((cond?'  ok   ':'  FAIL ')+name+(cond||!detail?'':' — '+detail));cond?passed++:failed++;return cond};
const checks=new Map();

// A fresh app, past the welcome screen, with every lesson's progress empty.
async function fresh(browser,{w=402,h=760,theme='light'}={}){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:w<700,hasTouch:w<700,reducedMotion:'reduce',colorScheme:theme});
  const p=await ctx.newPage();p.setDefaultTimeout(5000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await p.goto(app);await p.evaluate(()=>localStorage.clear());await p.goto(app);
  await p.locator('[data-a="welcome-skip"]').click();
  return {ctx,p,errors};
}

// ---- checks ----
// D31: Simple Coloring builds on Strong links only (Two-String Kite isn't needed for it).
checks.set('D31',async({p})=>{
  const r=await p.evaluate(()=>T[S.COLORING].builds.map(k=>T[k].name));
  ok('D31: Simple Coloring builds on Strong links only',r.join()==='Strong links',r.join());
});
// D29: Keep sharp doesn't count the skills (it counted only those with Spot practice).
checks.set('D29',async({p})=>{
  const r=await p.evaluate(()=>{for(const t of ORDER.slice(0,12))Object.assign(progress.lessons[t],{learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'done'});save();action('home');render();
    return document.querySelector('#app .dash-keep p')?.textContent});
  ok('D29: Keep sharp says "Mixed boards from the skills you’ve finished."',r==='Mixed boards from the skills you’ve finished.',r);
});
// D32 and D19: the Mastered card says how many Use it puzzles were solved, and names the skill as the map does.
checks.set('D32',async({p})=>{
  const r=await p.evaluate(()=>{const out={};
    for(const t of [S.SCAN,S.CORNER]){if(pool(t,'apply').length)markApplied(t,pool(t,'apply')[0]);Object.assign(progress.lessons[t],{learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'done'});save();
      action('lesson:'+t);render();const c=document.querySelector('#app .mastered-card');out[t]={head:c.querySelector('h2').textContent,facts:c.querySelector('.mastered-facts')?.textContent??''}}
    return out});
  ok('D32: Mastered card says "Solved 1 Use it puzzle"',/^Solved 1 Use it puzzle(Spot|$)/.test(r[0].facts)&&!/of \d/.test(r[0].facts),r[0].facts);
  ok('D19: Mastered heading uses the skill map name: "You’ve mastered Corner marks."',r[18].head==='You’ve mastered Corner marks.'&&r[0].head==='You’ve mastered Scanning.',JSON.stringify(r));
});
// D18: on a solved Use it puzzle, the button to the next one says Next puzzle (beside Next skill).
checks.set('D18',async({p})=>{
  const r=await p.evaluate(()=>{const t=S.POINTING;Object.assign(progress.lessons[t],{learned:true,warm:true,drilled:true,passed:true,mastered:true,stage:'drill'});save();action('lesson:'+t);action('stage:apply');
    for(let k=0;k<200&&!solve.done;k++)action('solve-hint');render();
    return [...document.querySelectorAll('#app .use-solved .actions .button')].map(b=>b.textContent)});
  ok('D18: solved Use it shows Next skill and Next puzzle',r.join('|')==='Next skill|Next puzzle',r.join('|'));
});

// ---- end of checks ----

const browser=await chromium.launch();
for(const [id,test] of checks){
  if(only.length&&!only.includes(id))continue;
  const {ctx,p,errors}=await fresh(browser);
  try{await test({p,browser,fresh})}catch(e){ok(id+': ran without throwing',false,e.message.split('\n')[0])}
  ok(id+': no console errors',!errors.length,errors.join(' | '));
  await ctx.close();
}
await browser.close();
console.log('\n'+passed+' passed, '+failed+' failed');
process.exit(failed?1:0);
