// WIDE_TEXT=1: render every page's text a little wider, to stand in for Linux (GitHub CI) and some Android phones,
// whose fonts set the same words wider than a Mac does. Layout checks that pass on a Mac by a pixel fail there, so
// run the layout checks this way too:
//   WIDE_TEXT=1 node tests/e2e.mjs        every letter .04em further apart (words about 6-8% wider)
//   WIDE_TEXT=.06em node tests/e2e.mjs    any other amount
// How: after the page's own stylesheets, a copy of them is added in which every letter-spacing gets the extra amount
// (calc(theirs + .04em)), behind a no-specificity *{letter-spacing:.04em} for elements with none. The cascade is the
// app's own, so only the spacing between letters changes. Wired into every Chromium test file with widenText(browser).
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const env=process.env.WIDE_TEXT;
export const wideText=env?(/^[\d.]+em$/.test(env)?env:'.04em'):'';
let css='';
if(wideText){
  const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
  const sheets=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(m=>m[1]);
  css='*{letter-spacing:'+wideText+'}\n'+sheets.map(s=>fs.readFileSync(path.join(root,s),'utf8')
    .replace(/letter-spacing:\s*([^;}!]+?)\s*(!important)?\s*(?=[;}])/g,(m,v,imp)=>'letter-spacing:'+(v==='normal'?wideText:'calc('+v+' + '+wideText+')')+(imp?' !important':''))).join('\n');
}
export function widenText(browser){
  if(!wideText||!browser||browser.__wide)return browser;
  const make=browser.newContext.bind(browser);
  browser.newContext=async(...a)=>{const ctx=await make(...a);
    await ctx.addInitScript(css=>{const add=()=>{if(document.getElementById('wide-text-test'))return;const s=document.createElement('style');s.id='wide-text-test';
      s.textContent=css;(document.body||document.documentElement).appendChild(s)};
      if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',add);else add()},css);
    return ctx};
  browser.__wide=true;
  console.log('WIDE_TEXT: letter-spacing +'+wideText+' on every page');
  return browser;
}
