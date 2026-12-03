// Renders the link preview image (icons/og.png, 1200x630) in the sticker style.  node tools/make-og.mjs
// Shown by WhatsApp, iMessage, Slack and friends when someone shares the site, often as a small thumbnail.
import {chromium} from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import {root} from './engine.mjs';
import {iconSvg} from './make-icons.mjs';

const css=fs.readFileSync(path.join(root,'css/app.css'),'utf8');
const font=css.match(/@font-face\{[^}]*\}/)[0];

// A corner of a board: the top-left box plus a sliver of its neighbours, showing a hidden single.
// The yellow 5s rule out a row and a column of the box, so the 5 can only go in one square.
const B=[
 ['2','7','1',''],
 ['','4','','5'],
 ['8','9','',''],
 ['5','','',''],
];
const key=new Set(['1,3','3,0']);                  // the 5s that do the work
const ruled=new Set(['1,0','1,2']);               // open squares of the box they rule out
const win='2,2';
const cells=B.map((row,r)=>row.map((d,c)=>{
 const k=r+','+c,cls=[k===win?'og-win':key.has(k)?'og-key':ruled.has(k)?'og-ruled':'',c===2?'og-vr':'',r===2?'og-hb':''].join(' ');
 return '<div class="'+cls+'">'+(k===win?'5':d)+'</div>';
}).join('')).join('');

const st=(c,r,w)=>'<b style="background:var(--c'+c+');rotate:'+r+'deg">'+w+'</b>';
const html=`<!doctype html><html><head><meta charset="utf-8"><style>
${font}
:root{--bg:#fff6e9;--paper:#fffaf1;--ink:#2a2140;--muted:#6a6183;--accent:#6b4cf6;--key:#ffd84a;--answer:#b5f0cf;--answerInk:#0d6a3c;--grid:#eadfd0;
 --c0:#ff6b6b;--c1:#ffa94d;--c2:#ffd43b;--c3:#51cf66;--c4:#4dabf7;--c5:#b197fc}
*{box-sizing:border-box}
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{position:relative;background:var(--bg) radial-gradient(circle at 1px 1px,#6b4cf62e 2px,transparent 0) 0 0/30px 30px;color:var(--ink);font-family:'Atkinson Hyperlegible Next',sans-serif}
.og-text{position:absolute;left:68px;top:136px;width:680px}
.og-brand{display:flex;align-items:center;gap:26px}
.og-logo{width:112px;height:112px;flex:none;rotate:-7deg}
.og-logo svg{width:100%;height:100%;display:block;border-radius:26px;border:5px solid var(--ink);box-shadow:7px 7px 0 var(--ink)}
.og-name{margin:0;font-size:94px;line-height:1;font-weight:800;letter-spacing:-.04em}
.og-line{margin:54px 0 0;font-size:56px;line-height:1.42;font-weight:800;letter-spacing:-.02em}
.og-line b{display:inline-block;color:var(--ink);border:4px solid var(--ink);border-radius:16px;padding:0 .14em .04em;box-shadow:5px 5px 0 var(--ink)}
.og-stage{position:absolute;right:80px;top:146px;width:360px;height:360px;rotate:3deg}
.og-board{display:grid;grid-template-columns:repeat(4,1fr);width:360px;height:360px;border:5px solid var(--ink);border-radius:22px;background:var(--paper);box-shadow:9px 9px 0 var(--ink);overflow:hidden}
.og-board div{display:grid;place-items:center;font-size:52px;font-weight:800;border-right:2px solid var(--grid);border-bottom:2px solid var(--grid)}
.og-board div:nth-child(4n){border-right:0}.og-board div:nth-child(n+13){border-bottom:0}
.og-board .og-vr{border-right:5px solid var(--ink)}.og-board .og-hb{border-bottom:5px solid var(--ink)}
.og-board .og-ruled{background:#fff0b8}
.og-board .og-key{background:var(--key)}
.og-board .og-win{background:var(--answer);color:var(--answerInk)}
.og-area{position:absolute;left:11px;top:11px;width:253px;height:253px;border:5px dashed var(--accent);border-radius:14px}
.og-chip{position:absolute;left:30px;top:-48px;z-index:3;background:var(--accent);color:#fff;font-size:30px;font-weight:800;border:4px solid var(--ink);border-radius:999px;padding:6px 22px;box-shadow:5px 5px 0 var(--ink);rotate:-4deg}
.og-sticker{position:absolute;display:grid;place-items:center;width:84px;height:84px;font-size:44px;font-weight:800;border:4px solid var(--ink);border-radius:20px;box-shadow:5px 5px 0 var(--ink);z-index:2}
</style></head><body>
<div class="og-text">
 <div class="og-brand"><div class="og-logo">${iconSvg({pad:.15,bg:'#6b4cf6'})}</div><h1 class="og-name">Gridschool</h1></div>
 <p class="og-line">Learn the ${st(0,-3,'tricks')} that ${st(3,2,'solve')} any ${st(4,-2,'sudoku.')}</p>
</div>
<div class="og-stage">
 <div class="og-board">${cells}</div>
 <div class="og-area"></div>
 <div class="og-chip">Hidden single</div>
 <div class="og-sticker" style="background:var(--c0);right:-34px;top:-34px;rotate:10deg">1</div>
 <div class="og-sticker" style="background:var(--c2);left:196px;bottom:-50px;rotate:-8deg">9</div>
 <div class="og-sticker" style="background:var(--c5);right:-40px;top:190px;rotate:6deg;width:70px;height:70px;font-size:36px">7</div>
</div>
</body></html>`;

const out=path.join(root,'icons','og.png');
const browser=await chromium.launch();
const page=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1});
await page.setContent(html);
await page.evaluate(()=>document.fonts.ready);
const ok=await page.evaluate(()=>document.fonts.check("800 40px 'Atkinson Hyperlegible Next'"));
if(!ok)throw new Error('font did not load');
await page.screenshot({path:out,clip:{x:0,y:0,width:1200,height:630}});
await browser.close();
console.log('preview image written to',out);
