import {chromium} from 'playwright';import path from 'node:path';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const url='file://'+path.join(root,'index.html');
const browser=await chromium.launch();const page=await browser.newPage({viewport:{width:390,height:844}});
const errs=[];page.on('pageerror',e=>errs.push(e.message));
await page.goto(url);
// 1. stage trail active state
await page.click('[data-a="lesson:0"]');await page.click('[data-a="stage:drill"]');
console.log('active tab after Drill click:',await page.$eval('.trail .active',e=>e.textContent));
// 2. answer every drill correctly via state, count failures
const res=await page.evaluate(()=>{
 const out=[];
 for(let l=0;l<13;l++){t=l;page='lesson';progress.stats[l].stage='drill';
  beginDrill(l,'drill');
  for(let k=0;k<6;k++){const q=drill.q;
   try{
    if(q.kind==='find')q.selected=new Set(q.move.key);
    if(q.kind==='cut')q.selected=new Set(q.move.cut.map(p=>p.join(':')));
    if(q.kind==='place'){q.cell=q.move.put[0];q.digit=q.move.put[1]}
    if(q.kind==='notes')q.selected=new Set(q.notes);
    if(q.kind==='explain')q.choice=q.correctChoice;
    if(q.kind==='spot'){q.yes=q.negative?0:1;if(!q.negative&&![1,4,12].includes(l))q.selected=new Set(q.move.key)}
    if(q.askTech||q.kind==='order')q.techPick=q.tech;
    score(q,false);
    out.push(l+':'+q.kind+(q.negative?'(neg)':'')+'='+q.result+(q.kind==='explain'?' ghost='+!!q.move?.put+' prompt="'+questionPrompt(q)+'"':''));
   }catch(e){out.push(l+':'+q.kind+' THREW '+e.message)}
   drill.index++;if(drill.index<drill.limit)nextQuestion();}
 }
 return out;});
console.log(res.filter(x=>!/=true$/.test(x)||/explain/.test(x)).join('\n'));
// 3. guided titles for pointing lesson steps
const titles=await page.evaluate(()=>{const o=[];for(const l of [5,6,7]){t=l;for(let s=0;s<6;s++){progress.stats[l].step=s;startGuided();o.push(l+'/'+s+':'+guided.q.facts.title)}}return o});
console.log(titles.join(' | '));
// 4. stale localStorage
await page.evaluate(()=>localStorage.setItem('stillgrid-training-v1',JSON.stringify({stats:[{attempts:[]}],days:[]})));
errs.length=0;await page.reload();await page.waitForTimeout(300);
console.log('stale storage errors:',errs, 'body text len',await page.evaluate(()=>document.body.innerText.length));
await browser.close();
