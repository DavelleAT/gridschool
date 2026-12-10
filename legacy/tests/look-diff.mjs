// look-diff: did anything a player sees change?
//
//   node tests/look-diff.mjs record <dir>              record every screen of this checkout into <dir>
//   node tests/look-diff.mjs compare <dirA> <dirB>     list every difference; exit 1 if there is any, 0 if none
//
// Use it around a refactor that must not change the look (CSS clean-up, class renames, moving files):
//   node tests/look-diff.mjs record /tmp/look-before     (on the commit before)
//   ...refactor...
//   node tests/look-diff.mjs record /tmp/look-after
//   node tests/look-diff.mjs compare /tmp/look-before /tmp/look-after
//
// record opens file://<this checkout>/index.html in Playwright and drives the app through a fixed list of screens
// (tests/look-diff/states.mjs: welcome, skill map, lessons from every level group through Watch, warm-up, each
// Practice question kind with right / wrong / hint / answer shown, round summary, Use it with Notes on and off
// and hints, Spot practice with a level up, Keep sharp, Play from setup to the finish card, Settings, Backup,
// About) at 390x844 (phone: touch, no hover), 320x568 (phone), 768x1024 and 1440x900, each in the light and dark
// theme, plus 390x844 light with reduced motion. For every screen it saves
//   - every rendered element: tag, a position path (html>body>main>div[2]>...), its own text, its box (rounded
//     to 0.5px) and the computed value of each property in tests/look-diff/dump.mjs (colors, borders, radii,
//     shadows, fonts, spacing, sizes, transforms, filters, animation and transition settings, ...), plus
//     ::before / ::after when they have content; and page facts (scroll position, page size, fonts loaded)
//   - PNG screenshots of the whole page, a screen at a time from the top (up to 8 screens).
// Class names, ids and data-* attributes are not recorded, so renaming them is not a change.
// Runs are repeatable: the clock is fake and fixed (Date, timers and requestAnimationFrame only move when
// look-diff moves them), animations are run to their end (endless ones are stopped) before each recording,
// smooth scrolling is made instant, and the time zone, locale and color scheme are fixed. Two records of the
// same code compare with 0 differences.
//
// compare prints, per config and screen, each element that appeared or went, and each changed property
// (before -> after) and each screenshot whose pixels differ (count of differing pixels, with a diff image in
// <dirB>/diff/: differing pixels red on a gray copy of B), then a summary of the most common changes.
// Records made with and without --no-shots compare fine (screenshots are only compared when both have them).
//
// Options for record:  --only 390-light,1440-dark   only these configs (names: <width>-<theme>[-rm])
//                      --jobs N                     configs recorded at once (default 5, fewer on small machines)
//                      --no-shots                   skip screenshots (styles only, faster)
// Options for compare: --max N                      lines per screen before "... and N more" (default 25)
// Needs Playwright (npm install). Not part of npm test.
import {chromium} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import os from 'node:os';
import {Worker} from 'node:worker_threads';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {PROPS,dump} from './look-diff/dump.mjs';
import {helpers,steps} from './look-diff/states.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const [cmd,...rest]=process.argv.slice(2);
const flag=(name,def)=>{const k=rest.indexOf(name);if(k<0)return def;const v=rest[k+1];rest.splice(k,2);return v};
const bool=name=>{const k=rest.indexOf(name);if(k<0)return false;rest.splice(k,1);return true};
const opts={only:flag('--only',''),jobs:Number(flag('--jobs',Math.max(1,Math.min(5,os.cpus().length-1)))),shots:!bool('--no-shots'),max:Number(flag('--max',25))};

const CONFIGS=[
  ...[['390',390,844,true],['320',320,568,true],['768',768,1024,false],['1440',1440,900,false]].flatMap(([n,w,h,phone])=>
    ['light','dark'].map(theme=>({name:n+'-'+theme,w,h,phone,theme,rm:false}))),
  {name:'390-light-rm',w:390,h:844,phone:true,theme:'light',rm:true},
];
const FIXED_TIME=new Date('2026-03-10T10:00:00Z').getTime();
const STEP_MS=250,MAX_TILES=8;

// finished animations and transitions jump to their end; endless ones are stopped
// Then a real frame goes by, so animationend / transitionend handlers have run (the app removes a shake class on
// animationend), and again until nothing is left running.
async function settle(){
  const end=()=>{let n=0;for(const a of document.getAnimations()){if(a.playState==='finished')continue;n++;try{if(a.effect?.getComputedTiming().endTime===Infinity)a.cancel();else a.finish()}catch{a.cancel()}}return n};
  const frame=()=>new Promise(r=>window.__lookRealRaf(()=>r()));
  for(let k=0;k<5;k++){const n=end();if(!n&&k)break;await frame();if(!n)break}
}
// Chromium switches that keep painting the same from run to run (no partial raster, every compositor stage done
// before a screenshot, no LCD text)
const CHROME_ARGS=['--disable-gpu','--disable-threaded-animation','--disable-threaded-scrolling','--disable-checker-imaging','--disable-partial-raster',
  '--run-all-compositor-stages-before-draw','--disable-lcd-text','--force-color-profile=srgb','--font-render-hinting=none','--disable-skia-runtime-opts'];
const slug=s=>s.replace(/[^a-z0-9+-]+/gi,'_');

async function recordConfig(browser,cfg,dir,{shots}){
  const ctx=await browser.newContext({viewport:{width:cfg.w,height:cfg.h},isMobile:cfg.phone,hasTouch:cfg.phone,deviceScaleFactor:1,
    locale:'en-US',timezoneId:'UTC',colorScheme:'light',reducedMotion:cfg.rm?'reduce':'no-preference'});
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  // the page's real requestAnimationFrame, kept before the fake clock replaces it (settle waits on real frames)
  await page.addInitScript(()=>{window.__lookRealRaf=window.requestAnimationFrame.bind(window)});
  // fake time that stands still: it only moves when runFor moves it
  await page.clock.install({time:FIXED_TIME});
  await page.clock.pauseAt(FIXED_TIME+1000);
  await page.addInitScript(theme=>{
    // a first visit in the chosen theme
    if(!localStorage.getItem('stillgrid-training'))localStorage.setItem('stillgrid-training',JSON.stringify({v:7,theme,welcomed:false}));
    // smooth scrolling runs on the real clock: make it instant so where a screen is scrolled to is repeatable
    const plain=o=>o&&typeof o==='object'?{...o,behavior:'instant'}:o;
    for(const [obj,names] of [[window,['scrollTo','scrollBy','scroll']],[Element.prototype,['scrollTo','scrollBy','scroll','scrollIntoView']]])
      for(const n of names){const f=obj[n];obj[n]=function(...a){return f.apply(this,a.map(plain))}}
  },cfg.theme);
  await page.goto('file://'+path.join(root,'index.html'));
  await page.evaluate(()=>document.fonts.ready.then(()=>1));
  await page.evaluate(helpers);
  await page.clock.runFor(STEP_MS);
  const out={config:cfg,styles:[],states:[]},styleIds=new Map();
  const shotDir=path.join(dir,cfg.name);fs.mkdirSync(shotDir,{recursive:true});
  let n=0;
  for(const [name,fn,arg,opt={}] of steps()){
    let error=null;
    try{await page.evaluate(fn,arg)}catch(e){error=e.message.split('\n')[0]}
    if(opt.until&&!error){
      const t0=Date.now();
      while(!(await page.evaluate(opt.until))){if(Date.now()-t0>5000){error='timed out waiting';break}await new Promise(r=>setTimeout(r,10))}
    }
    // animations run on the real clock: end them before the app measures anything (it scrolls a notice into view
    // on the next frame, measured while it pops in)
    await page.evaluate(settle);
    await page.clock.runFor(opt.advance??STEP_MS);
    if(!name){if(error)out.states.push({name:'(setup before '+(n+1)+')',error});continue}
    n++;
    await page.evaluate(settle);
    const snap=JSON.parse(await page.evaluate(([PROPS,dumpSrc])=>{
      const scroll=[Math.round(scrollX),Math.round(scrollY)];
      scrollTo({left:0,top:0,behavior:'instant'});
      const d=(0,eval)('('+dumpSrc+')')(PROPS);
      const f=document.activeElement;d.page.focus=f&&f!==document.body?f.localName+(f.textContent||f.getAttribute('aria-label')||'').trim().slice(0,30):null;
      d.page.scroll=scroll;
      // a string crosses to Node far faster than a large object
      return JSON.stringify(d);
    },[PROPS,dump.toString()]));
    // one style table per config: the same look on many elements is stored once
    const remap=snap.styles.map(s=>{const k=JSON.stringify(s);let i=styleIds.get(k);if(i===undefined){i=out.styles.length;out.styles.push(s);styleIds.set(k,i)}return i});
    for(const e of snap.els){e.s=remap[e.s];for(const k of ['pb','pa','ph'])if(k in e)e[k]=remap[e[k]]}
    const file=String(n).padStart(3,'0')+'-'+slug(name)+'.png';
    // screenshots: the page a screen at a time, scrolled down (a full-page screenshot resizes the page for a
    // moment, and the app's layout after that differs by a pixel here and there); the app has no scroll handlers
    const files=[];
    if(shots){
      const tiles=Math.min(MAX_TILES,Math.max(1,Math.ceil(snap.page.size[1]/cfg.h)));
      for(let k=0;k<tiles;k++){
        const f=file.replace(/\.png$/,tiles>1?'-'+(k+1)+'.png':'.png');
        if(k)await page.evaluate(y=>scrollTo({left:0,top:y,behavior:'instant'}),k*cfg.h);
        await page.screenshot({path:path.join(shotDir,f),animations:'disabled',caret:'hide',scale:'css'});
        files.push(cfg.name+'/'+f);
      }
      if(tiles>1)await page.evaluate(()=>scrollTo({left:0,top:0,behavior:'instant'}));
    }
    out.states.push({name,shots:files,error,errors:errors.splice(0),page:snap.page,els:snap.els});
  }
  await ctx.close();
  fs.writeFileSync(path.join(dir,cfg.name+'.json.gz'),zlib.gzipSync(JSON.stringify(out)));
  // a step that failed, or a console error, is recorded (and compared) like the rest, and said here too
  const bad=out.states.filter(s=>s.error||s.errors?.length).map(s=>s.name+': '+(s.error||s.errors[0]));
  return {n,bad};
}

async function record(dir){
  if(!dir)usage();
  const {only,jobs,shots}=opts;
  const cfgs=only?CONFIGS.filter(c=>only.split(',').includes(c.name)):CONFIGS;
  if(!cfgs.length){console.error('no config matches --only '+only+' (have: '+CONFIGS.map(c=>c.name).join(', ')+')');process.exit(2)}
  // only an earlier recording (or an empty or new folder) is replaced
  if(fs.existsSync(dir)&&fs.readdirSync(dir).length&&!fs.existsSync(path.join(dir,'manifest.json'))){console.error(dir+' has other files in it: give a new or empty folder');process.exit(2)}
  fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
  const t0=Date.now(),queue=[...cfgs];
  // each config in its own Node process and browser: one Node process can't keep several pages busy
  await Promise.all(Array.from({length:Math.min(jobs,cfgs.length)},async()=>{
    for(let c;(c=queue.shift());){
      const code=await new Promise(done=>spawn(process.execPath,[fileURLToPath(import.meta.url),'record-config',dir,c.name,...(shots?[]:['--no-shots'])],{stdio:'inherit'}).on('exit',done));
      if(code){console.error(c.name+': recording failed');process.exitCode=1}
    }
  }));
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({root,configs:cfgs.map(c=>c.name),shots,recorded:new Date().toISOString(),seconds:(Date.now()-t0)/1000},null,1));
  console.log('recorded '+cfgs.length+' configs into '+dir+' in '+((Date.now()-t0)/1000).toFixed(1)+'s');
}

const load=(dir,name)=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir,name+'.json.gz'))));
const short=v=>{v=v==null?String(v):typeof v==='string'?v:JSON.stringify(v);return v.length>140?v.slice(0,90)+'…('+v.length+' chars)…'+v.slice(-30):v};

async function compare(a,b){
  if(!a||!b)usage();
  const {max}=opts;
  const ma=JSON.parse(fs.readFileSync(path.join(a,'manifest.json'))),mb=JSON.parse(fs.readFileSync(path.join(b,'manifest.json')));
  const diffDir=path.join(b,'diff');fs.rmSync(diffDir,{recursive:true,force:true});
  const common=new Map(),note=k=>common.set(k,(common.get(k)||0)+1);
  const blocks=[],shots=[];// blocks: {head, lines} in print order; shots: screenshot pairs to count pixels of
  for(const c of [...new Set([...ma.configs,...mb.configs])]){
    if(!ma.configs.includes(c)||!mb.configs.includes(c)){blocks.push({head:'['+c+'] only recorded in '+(ma.configs.includes(c)?a:b),lines:[],n:1});continue}
    const A=load(a,c),B=load(b,c);
    const sb=new Map(B.states.map(s=>[s.name,s])),names=new Set(A.states.map(s=>s.name));
    for(const s of A.states)if(!sb.has(s.name))blocks.push({head:'['+c+'] '+s.name+': only in A',lines:[],n:1});
    for(const s of B.states)if(!names.has(s.name))blocks.push({head:'['+c+'] '+s.name+': only in B',lines:[],n:1});
    for(const sa of A.states){
      const sB=sb.get(sa.name);if(!sB)continue;
      const out=[];const add=(line,key)=>{out.push(line);if(key)note(key)};
      if(sa.error!==sB.error)add('step error: '+short(sa.error)+' -> '+short(sB.error),'step error');
      if(JSON.stringify(sa.errors||[])!==JSON.stringify(sB.errors||[]))add('console errors: '+short(sa.errors)+' -> '+short(sB.errors),'console errors');
      for(const k of new Set([...Object.keys(sa.page||{}),...Object.keys(sB.page||{})])){
        const x=JSON.stringify(sa.page?.[k]),y=JSON.stringify(sB.page?.[k]);if(x!==y)add('page '+k+': '+short(x)+' -> '+short(y),'page '+k)}
      const eb=new Map((sB.els||[]).map(e=>[e.p,e])),ea=new Set((sa.els||[]).map(e=>e.p));
      const label=e=>e.p+(e.t?' "'+e.t.slice(0,40)+'"':'');
      for(const e of sa.els||[]){
        const f=eb.get(e.p);
        if(!f){add('- gone: '+label(e),'element gone');continue}
        if(e.t!==f.t)add(label(e)+'  text: '+short(e.t)+' -> '+short(f.t),'text');
        if(JSON.stringify(e.b)!==JSON.stringify(f.b))add(label(e)+'  box [x,y,w,h]: '+JSON.stringify(e.b)+' -> '+JSON.stringify(f.b),'box');
        if(JSON.stringify(e.a)!==JSON.stringify(f.a))add(label(e)+'  attributes: '+short(e.a)+' -> '+short(f.a),'attributes');
        for(const [k,pre] of [['s',''],['pb','::before '],['pa','::after '],['ph','::placeholder ']]){
          if(e[k]===undefined&&f[k]===undefined)continue;
          if(e[k]===undefined||f[k]===undefined){add(label(e)+'  '+pre+(e[k]===undefined?'appeared':'went'),pre+'appeared/went');continue}
          const x=A.styles[e[k]],y=B.styles[f[k]];
          if(JSON.stringify(x)===JSON.stringify(y))continue;
          for(const p of new Set([...Object.keys(x),...Object.keys(y)]))if(x[p]!==y[p])add(label(e)+'  '+pre+p+': '+short(x[p])+' -> '+short(y[p]),pre+p+': '+short(x[p])+' -> '+short(y[p]));
        }
      }
      for(const e of sB.els||[])if(!ea.has(e.p))add('+ new: '+label(e),'element new');
      const block={head:'['+c+'] '+sa.name,lines:out};blocks.push(block);
      // screenshots: identical bytes are the same picture; otherwise the pixels are counted (below)
      const ta=sa.shots||[],tb=sB.shots||[];
      if(ta.length&&tb.length&&ta.length!==tb.length)add('screenshots: '+ta.length+' screens tall -> '+tb.length,'page height in screens');
      for(let k=0;k<Math.min(ta.length,tb.length);k++)
        if(!fs.readFileSync(path.join(a,ta[k])).equals(fs.readFileSync(path.join(b,tb[k]))))
          shots.push({block,a:path.join(a,ta[k]),b:path.join(b,tb[k]),out:path.join(diffDir,tb[k])});
    }
  }
  // pixel counts in worker threads (decoding big PNGs is the slow part)
  if(shots.length){
    const workers=Array.from({length:Math.min(shots.length,Math.max(1,os.cpus().length-1))},()=>new Worker(new URL('./look-diff/pixel-worker.mjs',import.meta.url)));
    let next=0;
    await Promise.all(workers.map(w=>new Promise(done=>{
      const go=()=>{if(next>=shots.length){w.terminate();return done()}const id=next++;w.postMessage({id,a:shots[id].a,b:shots[id].b,out:shots[id].out})};
      w.on('message',r=>{const s=shots[r.id];
        if(r.error)s.block.lines.push('screenshot: could not compare ('+r.error+')');
        else if(r.n){note('screenshot pixels');s.block.lines.push('screenshot: '+r.n+' pixels differ'+(r.sizeA.join()!==r.sizeB.join()?' (size '+r.sizeA.join('x')+' -> '+r.sizeB.join('x')+')':'')+'  diff image: '+s.out);s.pixels=true}
        go()});
      go();
    })));
  }
  let total=0;
  for(const k of blocks){
    const n=k.n??k.lines.length;if(!n)continue;total+=n;
    console.log(k.head+(k.lines.length?'  ('+k.lines.length+' differences)':''));
    for(const l of k.lines.slice(0,max))console.log('    '+l);
    if(k.lines.length>max)console.log('    ... and '+(k.lines.length-max)+' more');
  }
  if(total){
    console.log('\nMost common changes:');
    for(const [k,n] of [...common].sort((x,y)=>y[1]-x[1]).slice(0,15))console.log(String(n).padStart(7)+'  '+k);
    const px=shots.filter(s=>s.pixels).length;
    console.log('\n'+total+' differences'+(px?', '+px+' screenshots with differing pixels (diff images in '+diffDir+')':''));
    process.exit(1);
  }
  console.log('0 differences ('+ma.configs.length+' configs, '+blocks.length+' screens)');
}

function usage(){console.error('usage: node tests/look-diff.mjs record <dir> [--only 390-light,...] [--jobs N] [--no-shots]\n       node tests/look-diff.mjs compare <dirA> <dirB> [--max N]');process.exit(2)}

if(cmd==='record')await record(rest[0]);
else if(cmd==='record-config'){
  // one config, run by record in a child process
  const c=CONFIGS.find(c=>c.name===rest[1]),t=Date.now(),browser=await chromium.launch({args:CHROME_ARGS});
  const {n,bad}=await recordConfig(browser,c,rest[0],{shots:opts.shots});await browser.close();
  console.log(c.name.padEnd(13)+n+' screens  '+((Date.now()-t)/1000).toFixed(1)+'s'+(bad.length?'  '+bad.length+' with errors:\n  '+bad.slice(0,10).join('\n  '):''));
}
else if(cmd==='compare')await compare(rest[0],rest[1]);
else usage();
