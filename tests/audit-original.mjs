// One-off audit of the original app: visits every lesson/stage, collects errors + screenshots.
import {chromium} from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const out=process.argv[2]||path.join(root,'tests/screenshots/audit');
fs.mkdirSync(out,{recursive:true});
const url='file://'+path.join(root,'index.html');
const browser=await chromium.launch();
const report=[];
for(const [w,h,tag] of [[1280,900,'desk'],[390,844,'phone']]){
  const page=await browser.newPage({viewport:{width:w,height:h}});
  const errs=[];
  page.on('pageerror',e=>errs.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
  await page.goto(url);
  await page.screenshot({path:`${out}/${tag}-home.png`,fullPage:true});
  for(let l=0;l<13;l++){
    for(const st of ['learn','drill','apply','mastery']){
      errs.length=0;
      try{
        await page.evaluate(()=>{document.querySelector('[data-a="home"]').click()});
        await page.click(`[data-a="lesson:${l}"]`,{timeout:2000});
        await page.click(`[data-a="stage:${st}"]`,{timeout:2000});
        const info=await page.evaluate(()=>({
          cells:document.querySelectorAll('.board .cell').length,
          title:document.querySelector('.practice-brief h2')?.textContent,
          prompt:document.querySelector('.practice-brief .prompt, .explain-question')?.textContent,
          coords:/R\dC\d/.test(document.body.innerText),
          stuck:/stuck/i.test(document.body.innerText),
          text:document.querySelector('.practice-brief')?.innerText.slice(0,300)
        }));
        // try hint path on learn
        if(st==='learn'){
          for(let k=0;k<2;k++){const b=await page.$('[data-a="guided-hint"]');if(b)await b.click();}
          info.hintText=await page.evaluate(()=>[...document.querySelectorAll('.notice')].map(n=>n.innerText).join(' | '));
        }
        await page.screenshot({path:`${out}/${tag}-L${l}-${st}.png`,fullPage:true});
        report.push({tag,l,st,...info,errs:[...errs]});
      }catch(e){report.push({tag,l,st,fail:e.message.split('\n')[0],errs:[...errs]});}
    }
  }
  for(const p of ['review','play']){
    errs.length=0;
    await page.click(`nav [data-a="${p}"]`);
    await page.screenshot({path:`${out}/${tag}-${p}.png`,fullPage:true});
    report.push({tag,p,errs:[...errs]});
  }
  await page.close();
}
await browser.close();
fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,1));
for(const r of report){
  const flags=[r.fail&&'FAIL '+r.fail,r.cells===0&&'NO BOARD',r.coords&&'RxCy text',r.stuck&&'STUCK',r.errs?.length&&r.errs.join(';')].filter(Boolean);
  console.log(r.tag,r.p??`L${r.l} ${r.st}`,'|',r.title??'', flags.length?' <<< '+flags.join(' / '):'');
}
