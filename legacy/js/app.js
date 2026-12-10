// DOM updates (morph), welcome, backup codes, install, render, actions and start-up. Loaded last.
'use strict';
let page='home',lesson=S.SCAN,warmup=null,session=null,solve=null,game=null;
/* ============================================================
   DOM updates: morph the new markup into the page so unchanged nodes stay put
   (animations play once, focus is kept).
   ============================================================ */
function syncAttrs(a,b){
 for(const at of [...a.attributes])if(!b.hasAttribute(at.name))a.removeAttribute(at.name);
 for(const at of [...b.attributes])if(a.getAttribute(at.name)!==at.value)a.setAttribute(at.name,at.value);
}
function syncChildren(a,b){
 const an=[...a.childNodes],bn=[...b.childNodes];
 bn.forEach((y,k)=>{
  const x=an[k];
  if(!x){a.appendChild(document.importNode(y,true));return}
  if(x.nodeType!==y.nodeType||x.nodeName!==y.nodeName||x.nodeType===1&&x.getAttribute('data-key')!==y.getAttribute('data-key')){a.replaceChild(document.importNode(y,true),x);return}
  if(x.nodeType!==1){if(x.nodeValue!==y.nodeValue)x.nodeValue=y.nodeValue;return}
  syncAttrs(x,y);syncChildren(x,y);
 });
 for(let k=an.length-1;k>=bn.length;k--)a.removeChild(an[k]);
}
function morph(el,html){if(el._html===html)return;el._html=html;const tpl=document.createElement('template');tpl.innerHTML=html;syncChildren(el,tpl.content)}
const appEl=document.querySelector('#app'),headerEl=document.querySelector('#header');
const playLayer=document.body.appendChild(Object.assign(document.createElement('div'),{id:'play-layer'}));
let lastRoute='';
/* Browser navigation records screens and dialog openings. Saved progress still owns lesson stages and games. */
let navEntry=null,navEnd=0,navFloor=0,navLayers=[],navClosed=[];
const activeScreen=()=>page==='lesson'?{page,lesson}:page==='welcome'?{page,step:onboard.step}:{page};
const sameScreen=(a,b)=>a?.page===b.page&&a.lesson===b.lesson&&a.step===b.step;
function writeNavigation(entry,replace=false){
 navEntry={...entry,floor:navFloor};
 history[replace?'replaceState':'pushState']({gridschool:navEntry},'');
 navEnd=replace?Math.max(navEnd,entry.index):entry.index;
}
function startNavigation(restored=false){
 const saved=history.state?.gridschool,index=saved?.index??0,screen=activeScreen();
 navFloor=restored?index:(saved?.floor??0);
 const same=!restored&&sameScreen(saved?.screen,screen),base=same?saved.base:index;
 navLayers=[];navClosed=[];
 // A reload with a Settings view open opens it again over the same screen (the results card comes back by itself),
 // so Back and Forward still match what shows. A Play sheet stays shut (the game comes back paused); a dialog that
 // can't come back leaves the screen bare, as before.
 let layer=null;
 if(same&&saved.layer){
  if(modalStack().at(-1)!==saved.layer&&saved.layer.startsWith('settings:'))reopenHistoryLayer(saved.layer);
  const names=modalStack();
  if(names.at(-1)===saved.layer&&names.length<=index-base){
   layer=saved.layer;navLayers=names.map((name,i)=>({name,index:index-(names.length-1-i)}));
  }
 }
 writeNavigation({index,base,screen,map:same&&base===saved?.base?saved.map:null,layer},true);
}
function modalStack(){
 const layers=[];
 if(page==='play'){
  if(playFinishOpen())layers.push('results');
  if(playUi.sheet)layers.push('play:'+playUi.sheet);
 }
 if(settingsUi.open){
  if(settingsUi.view!=='restore')layers.push('settings:main');
  if(settingsUi.view!=='main')layers.push('settings:'+settingsUi.view);
 }
 return layers;
}
function recordNavigation(){
 const screen=activeScreen();
 if(!sameScreen(navEntry.screen,screen)){
  const prev=navEntry,fromLesson=prev.screen.page==='lesson'||prev.screen.page==='keep';
  const toLesson=screen.page==='lesson'||screen.page==='keep';
  navLayers=[];navClosed=[];
  if(fromLesson&&prev.map&&sameScreen(prev.map.screen,screen)){
   // The in-app back button returns to the screen the lesson was opened from: the trip collapses onto that entry.
   // A Back to a different screen (Today → lesson → Learn) and Next skill (lesson → lesson) get entries of their own.
   writeNavigation({index:prev.index,base:prev.map.base,screen,map:null},true);
  }else{
   const index=prev.index+1;
   writeNavigation({index,base:index,screen,map:toLesson&&(prev.screen.page==='home'||prev.screen.page==='learn')?{base:prev.base,screen:prev.screen}:null});
  }
 }
 const names=modalStack();
 const common=navLayers.findIndex((l,i)=>l.name!==names[i]);
 if(common>=0)navLayers.length=common;
 // A dialog closed in the app (its Close button) leaves its entry behind: the entry now says what's still open,
 // so a reload there doesn't open it again
 if(navEntry.layer&&navEntry.layer!==names.at(-1)&&names.length===navLayers.length)writeNavigation({...navEntry,layer:names.at(-1)??null},true);
 for(const name of names.slice(navLayers.length)){
  const index=navEntry.index+1;
  navLayers.push({name,index});
  writeNavigation({...navEntry,index,layer:name});
 }
}
// Forward onto a dialog's entry opens it again, but only one that Back closed on this same screen.
function reopenHistoryLayer(name){
 if(name==='results'){if(page!=='play'||!game?.data.finished)return false;playUi.doneHidden=false;playUi.sheet=null;return true}
 if(name.startsWith('play:')){if(page!=='play'||!game||game.data.finished)return false;playUi.sheet=name.slice(5);return true}
 if(name==='settings:main'){settingsUi.open=true;settingsUi.view='main';settingsUi.focus=true;return true}
 if(name.startsWith('settings:'))return settingsAction(name.slice(9)==='restore'?'restore-open':name.slice(9));
 return false;
}
function closeHistoryLayer(name){
 if(name.startsWith('settings:')){
  if(name==='settings:main'||name==='settings:restore')settingsAction('settings-close');
  else settingsAction('settings-main');
 }else if(name.startsWith('play:'))playCloseSheet();
 else{
  playUi.doneHidden=true;
  playUi.focus='#app [data-a="play-show-done"]';
 }
}
addEventListener('popstate',e=>{
 if(!tabActive())return;
 const next=e.state?.gridschool;
 if(!next||!navEntry)return;
 tickPlayClock();
 const from=navEntry,back=next.index<from.index;
 if(back&&next.index<navFloor){
  // Restore replaced progress. Bypass the old app entries in one traversal, or return to the restored entry
  // if Gridschool was the first document in the tab.
  navEntry={...from,index:next.index};
  history.go(history.length>navEnd+1?-next.index-1:navFloor-next.index);
  return;
 }
 navEntry=next;
 navEnd=Math.max(navEnd,next.index);
 if(from.base===next.base||back&&from.base<=next.index&&(from.screen.page==='home'||from.screen.page==='learn')){
  if(back){
   const closed=navLayers.filter(l=>l.index>next.index);
   if(closed.length){
    closed.reverse().forEach(l=>closeHistoryLayer(l.name));
    navClosed.push(...closed.map(l=>l.name));
    render();
   }else{
    // A Close button already dismissed this dialog. Skip its entry and the duplicate screen behind it.
    navEntry={...from,index:next.index};
    const previous=(navLayers.at(-1)?.index??from.base)-1;
    history.go(previous-next.index);
   }
  }else if(next.layer&&navClosed.includes(next.layer)&&reopenHistoryLayer(next.layer)&&modalStack().at(-1)===next.layer){
   const names=modalStack();
   navLayers=names.map((name,i)=>({name,index:next.index-(names.length-1-i)}));
   render();
  }else if(next.index<navEnd)history.forward();
  return;
 }
 navLayers=[];navClosed=[];
 if(settingsUi.open)settingsAction('settings-close');
 playUi.sheet=null;
 playUi.doneHidden=true;
 const screen=next.screen;
 if(screen.page==='lesson'&&progress.lessons[screen.lesson])openLesson(screen.lesson,progress.lessons[screen.lesson].stage);
 else if(screen.page==='keep')openKeep(true);
 else{
  // Welcome is behind you once it's done: its old entry shows Today
  page=screen.page==='welcome'&&progress.welcomed?'home':screen.page;session=null;
  if(page==='welcome'){onboard.step=['hi','pick','first'].includes(screen.step)?screen.step:'hi';firstReset()}
  if(page==='play')playReturn();
 }
 render();
});

/* ============================================================
   Welcome (first visit), backup / restore, install
   ============================================================ */
const isIOS=/iP(hone|ad|od)/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
// Reduced motion: the phone's setting, or Motion off in Settings. Every state still changes; nothing travels.
const osReduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const reducedMotion=()=>osReduceMotion.matches||typeof progress!=='undefined'&&progress?.prefs?.motion===false;
osReduceMotion.addEventListener('change',()=>render());
// The loops that never end (the path's floating tile and pulse ring, the Up next sticker) stop while the tab is hidden
document.addEventListener('visibilitychange',()=>document.documentElement.classList.toggle('gs-hidden',document.hidden));
// Press feel: a button goes down on pointer down and springs back on release (.is-pressed in css/app.css),
// because iOS Safari doesn't run :active without a touch listener.
document.addEventListener('touchstart',()=>{},{passive:true});
document.addEventListener('pointerdown',e=>{const b=e.target.closest?.('button');if(b&&!b.disabled)b.classList.add('is-pressed')},{passive:true});
for(const t of ['pointerup','pointercancel','dragstart','blur'])addEventListener(t,()=>{for(const b of document.querySelectorAll('.is-pressed'))b.classList.remove('is-pressed')},{passive:true});
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
let installEvt=null;
// Backup code: the progress and settings (minus unfinished games and drill sessions) as compressed JSON, base64url, with a version prefix.
const b64=u8=>{let t='';for(let k=0;k<u8.length;k+=8192)t+=String.fromCharCode(...u8.subarray(k,k+8192));return btoa(t).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const unb64=t=>Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function pipe(u8,Stream){return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new Stream('deflate-raw'))).arrayBuffer())}
async function makeBackupCode(){
 // the kind streak goes too (vision 2); older codes have none and restore with the streak at 0
 const {v,theme,prefs,play,lessons,days,last,welcomed,keep,how,streak}=toStored(latestProgress());
 const u8=new TextEncoder().encode(JSON.stringify({v,theme,prefs,play,lessons,days,last,welcomed,keep,how,streak}));
 try{if(window.CompressionStream)return 'GS1.'+b64(await pipe(u8,CompressionStream))}catch{/* Use the uncompressed backup format when compression fails. */}
 return 'GS0.'+b64(u8);
}
async function readBackupCode(code){
 const m=String(code).replace(/\s+/g,'').match(/^GS([01])\.([A-Za-z0-9_-]+)$/);
 if(!m)throw new Error('format');
 let u8=unb64(m[2]);
 if(m[1]==='1')u8=await pipe(u8,DecompressionStream);
 const raw=JSON.parse(new TextDecoder().decode(u8));
 if(!raw||typeof raw!=='object'||!raw.lessons||typeof raw.lessons!=='object')throw new Error('shape');
 // never read a code it can't understand as empty progress (that would replace the save with nothing): a code from a
 // newer Gridschool, a version that never existed, or lessons kept by id (v4 on) with none this version knows
 if(raw.v!==undefined&&!(Number.isInteger(raw.v)&&raw.v>=1))throw new Error('shape');
 if(raw.v>VERSION)throw new Error('newer');
 if(!Array.isArray(raw.lessons)&&!(raw.v>=4&&(!Object.keys(raw.lessons).length||IDS.some(id=>Object.hasOwn(raw.lessons,id)))))throw new Error('shape');
 return sanitize(raw);
}
const backup={code:'',msg:'',bad:false,pending:null};
const masteredIn=p=>p.lessons.filter(L=>L.mastered).length;
const noProgress=p=>!p.days.length&&p.play.n.every(n=>!n)&&p.lessons.every(L=>!L.seen&&!L.attempts.length&&!L.mastered&&!L.learned&&!L.passed);
let lastPage='';
// Check the stored claim before saving, even if the takeover message is still in flight.
const TAB_KEY='gridschool-tab',TAB_REQUEST='gridschool-tab-request';
const TAB_HANDOFF_MS=250;
const tabChannel=(()=>{try{return new BroadcastChannel('gridschool')}catch{return null}})();
let tabClaim='',tabClaimSaved=false,tabCovered=false,tabRequest=null;
function storedTabClaim(){try{return localStorage.getItem(TAB_KEY)}catch{return undefined}}
function writeTabSignal(key,value){
 try{localStorage.setItem(key,value);return true}catch{return false}
}
const newTabClaim=()=>Date.now()+':'+Math.random().toString(36).slice(2);
function tabActive(){
 if(!tabClaim||tabCovered)return false;
 const owner=storedTabClaim();
 return !tabClaimSaved||!owner||owner===tabClaim;
}
function tabCanSave(){
 if(!tabClaimSaved||!tabClaim||tabCovered)return false;
 const owner=storedTabClaim();
 return owner===null||owner===tabClaim;
}
const tabCover=document.body.appendChild(document.createElement('div'));
tabCover.className='tabcover-layer play-scrim';
tabCover.style.cssText='display:none;z-index:100;place-items:center;padding:16px';
tabCover.innerHTML='<section class="tabcover-card play-paused" role="dialog" aria-modal="true" aria-labelledby="tabcover-title" style="position:relative;inset:auto;width:min(440px,100%);max-height:100%;overflow:auto;cursor:default;padding:24px;text-align:center;box-shadow:6px 6px 0 var(--drop)">'+
 '<h2 id="tabcover-title" style="margin:0"><b>Gridschool is open in another tab.</b></h2>'+btn('Use this tab','use-this-tab','play-resume')+'</section>';
const tabCoverButton=tabCover.querySelector('button');
function showTabCover(show){
 tabCover.style.display=show?'grid':'none';
 updateModalInert();
 if(show)tabCoverButton.focus({preventScroll:true});
}
function updateModalInert(){
 const playDialog=page==='play'&&!!playLayer.firstElementChild;
 headerEl.inert=headerEl.parentElement.inert=appEl.inert=tabCovered||settingsUi.open||playDialog;
 playLayer.inert=tabCovered||settingsUi.open;
 settingsLayer.inert=tabCovered;
}
function observeTabClaim(claim){
 const owner=(tabClaimSaved||tabRequest?storedTabClaim():null)||claim;
 if(tabRequest&&owner===tabRequest.to)return activateTab(owner);
 if(!tabClaim||!owner||owner===tabClaim||tabCovered)return;
 tabCovered=true;
 if(game)game.paused=true;
 clearTimeout(tutTimer);if(tut)tut.playing=false;
 clearTimeout(playHold?.t);playHold=null;
 showTabCover(true);
}
function answerTabRequest(request){
 if(!tabClaim||request?.from!==tabClaim||typeof request.to!=='string'||!tabCanSave())return;
 flushPlayForHandoff();
 if(tabCanSave()&&writeTabSignal(TAB_KEY,request.to)){
  observeTabClaim(request.to);
  tabChannel?.postMessage(request.to);
 }
}
function requestTab(){
 if(tabRequest)return;
 const from=storedTabClaim(),to=newTabClaim();
 if(!from||from===tabClaim)return activateTab(to);
 const request={from,to};
 // A tab that crashed or was suspended may never reply.
 tabRequest={to,timer:setTimeout(()=>activateTab(to),TAB_HANDOFF_MS)};
 writeTabSignal(TAB_REQUEST,JSON.stringify(request));
 tabChannel?.postMessage(request);
}
tabChannel?.addEventListener('message',e=>{
 if(typeof e.data==='string')observeTabClaim(e.data);
 else answerTabRequest(e.data);
});
addEventListener('storage',e=>{
 if(e.key===TAB_KEY){
  if(!e.newValue&&tabRequest&&!storedTabClaim())activateTab(tabRequest.to);
  else observeTabClaim(e.newValue);
 }
 if(e.key===TAB_REQUEST&&e.newValue){
  let request;
  try{request=JSON.parse(e.newValue)}catch{return}
  answerTabRequest(request);
 }
});
addEventListener('pageshow',e=>{
 if(e.persisted&&!tabClaim&&!tabCovered)requestTab();
 else observeTabClaim();
});
addEventListener('pagehide',()=>{
 if(tabClaim&&storedTabClaim()===tabClaim&&tabActive())try{localStorage.removeItem(TAB_KEY)}catch{/* A new tab can replace the claim if storage is unavailable here. */}
 clearTimeout(tabRequest?.timer);tabRequest=null;tabClaim='';
});
function activateTab(claim,keepSettings=false){
 const wasCovered=tabCovered;
 clearTimeout(tabRequest?.timer);tabRequest=null;
 tabClaim=claim;
 tabClaimSaved=storedTabClaim()===claim||writeTabSignal(TAB_KEY,claim);
 tabCovered=false;
 tabChannel?.postMessage(tabClaim);
 progress=loadProgress();
 // a saved step the skill doesn't have (Use it on Corner marks, say) becomes Practice, as Up next shows it
 for(const t of ORDER){const L=progress.lessons[t];if(L.stage==='apply'&&!hasApply(t)||L.stage==='spot'&&!hasSpot(t))L.stage='drill'}
 clearTimeout(tutTimer);
 for(const toast of [playToastState,useToastState]){clearTimeout(toast.timer);toast.value=null}
 page='home';lesson=S.SCAN;game=null;session=null;solve=null;warmup=null;tut=null;spotRun=null;liveDrills={};
 lastPage='';lastRoute='';swapTap=null;coachTap=null;
 Object.assign(playUi,{sheet:null,doneHidden:false,shake:-1,focus:null,reveal:false,opener:null});
 // what the sounds last saw starts again: a restored or replaced save's mastered skills weren't earned here
 soundSeen={notes:new Set(),mastered:-1,solved:false};
 if(!keepSettings){
  Object.assign(settingsUi,{open:false,focus:false,view:'main',back:''});
  Object.assign(backup,{pending:null,code:'',msg:'',bad:false});
 }
 // a fresh save starts Welcome over, Pick a start on its default too (Start over keeps the tab, so the old pick lingered)
 if(!progress.welcomed){page='welcome';onboard.step='hi';onboard.pick='new';firstReset()}
 else try{
  const w=progress.where,k=progress.last?.t;
  if(w==='play'){page='play';playReturn()}
  else if(w==='lesson'&&progress.lessons[k])openLesson(k,progress.lessons[k].stage);
  else if(w==='keep'&&keepSkills().length)openKeep(true);
  else if(w==='learn')page='learn';
 }catch{page='home';lesson=S.SCAN;session=null;warmup=null;solve=null;game=null}
 showTabCover(false);
 startNavigation(keepSettings);
 render();
 if(page==='lesson'&&!settingsUi.open){
  if(appEl.querySelector('.choices .correct-choice'))showFeedback(true);
  else if(solve?.hint&&solve.msg)showFeedback();
 }
 if(wasCovered)(appEl.querySelector('button:not([disabled])')||headerEl.querySelector('button'))?.focus({preventScroll:true});
}
function render(){
 if(!tabActive())return;
 recordNavigation();
 // leaving Play: save the game, so its clock comes back as it was
 if(lastPage==='play'&&page!=='play'&&game)persistGame();
 lastPage=page;
 // where you are, so a reload (or the phone reopening the tab) comes back here
 if(page!=='welcome'&&progress.where!==page){progress.where=page;save()}
 const theme=themeNow();document.documentElement.dataset.theme=theme;
 // the browser bar follows the theme shown, not the device (every theme-color meta, whatever its media)
 for(const m of document.querySelectorAll('meta[name="theme-color"]'))m.content=theme==='dark'?'#15122c':'#f5f3fb';
 document.documentElement.classList.toggle('gs-still',reducedMotion());
 // Today, Learn and Play's setup view: the tab bar (phones) or the left rail (tablets, laptops) instead of the top bar
 // (gs-playset: the setup view, whose page keeps its own width and padding on tablets and laptops)
 document.documentElement.classList.toggle('gs-tabs',homeTabs());document.documentElement.classList.toggle('gs-playset',page==='play'&&!game);document.documentElement.classList.toggle('gs-learn',page==='learn');document.documentElement.classList.toggle('gs-lesson',page==='lesson'||page==='keep');document.documentElement.classList.toggle('gs-playhead',page==='play'&&!!game);document.documentElement.classList.toggle('gs-mastered',page==='lesson'&&progress.lessons[lesson]?.stage==='done');
 morph(headerEl,headerHtml());
 const route=page+(page==='lesson'?':'+lesson+':'+progress.lessons[lesson].stage:page==='welcome'?':'+onboard.step:'');
 let html='',dialog='';
 if(page==='home')html=homeHtml();
 if(page==='learn')html=learnHtml();
 if(page==='lesson')html=lessonHtml();
 if(page==='play')({content:html,dialog}=playHtml());
 if(page==='welcome')html=welcomeHtml();
 if(page==='keep')html=keepRest?caughtUpHtml():keepHtml();
 morph(appEl,html);
 morph(playLayer,dialog);updateModalInert();
 const shook=page==='play'&&playUi.shake>=0;
 renderSettings();playAfterRender();useFit();qDock();pipWatch();drawLearnTrail();bgLayer();
 const lv=page==='lesson'?lvColor(lesson):page==='keep'?'var(--c1)':'';
 appEl.classList.toggle('lv-pop',!!lv);if(lv){appEl.style.setProperty('--lv',lv);appEl.style.setProperty('--lv-on',lv.replace('--c','--on-c'))}else{appEl.style.removeProperty('--lv');appEl.style.removeProperty('--lv-on')}
 welcomeAfter();soundWatch(shook);
 if(route!==lastRoute){swapTap=null;lastRoute=route;window.scrollTo(0,0);if(page==='learn')learnScroll()}
 if(settingsUi.open||page==='play'&&playUi.sheet)swapTap=null;
 if(settingsUi.open||page!=='play'||playUi.sheet!=='coach')coachTap=null;
 watchDay();
}
// Today follows the date: it draws itself again just after local midnight, and on coming back to the app (a phone
// waking up, the tab shown again, the page restored) when the day changed while it was away.
let dayShown='',dayTimer=0;
function watchDay(){
 clearTimeout(dayTimer);
 if(page!=='home'){dayShown='';return}
 const now=new Date();dayShown=localDay(now);
 dayTimer=setTimeout(()=>{if(tabActive()&&page==='home')render()},new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,1)-now);
}
const dayCheck=()=>{if(!document.hidden&&dayShown&&page==='home'&&tabActive()&&localDay(new Date())!==dayShown)render()};
for(const ev of ['focus','pageshow'])addEventListener(ev,dayCheck);
document.addEventListener('visibilitychange',dayCheck);
// The page background (BG-A, peeking stickers): four soft shapes cut by the screen edges, in a fixed layer behind
// everything (index.html, css: .bg-stickers). Which shapes show, and where, goes by the kind of screen: Today, Learn,
// other pages, or a question screen, where only one faint corner circle shows above the header and only if it stays
// clear of the board, the question, the answer panel and the keys. Full color screens (Mastered) get none.
const bgEl=document.querySelector('.bg-stickers');
function bgKind(){
 if(page==='home')return 'today';
 if(page==='learn')return 'learn';
 if(page==='welcome')return onboard.step==='first'?'question':onboard.step==='pick'?'page':'off';
 if(appEl.querySelector('.mastered-card'))return 'off';
 return appEl.querySelector('.board-wrap,.board-frame')?'question':'page';
}
function bgLayer(){
 if(!bgEl)return;
 let k=bgKind();
 if(bgEl.dataset.bg!==k)bgEl.dataset.bg=k;
 if(k!=='question')return;
 // the corner circle scrolls with the page (css), so compare page positions; its drift moves it up to 16px
 const c=bgEl.querySelector('.bg-s1'),cr={left:c.offsetLeft-16,top:c.offsetTop-16,right:c.offsetLeft+c.offsetWidth+16,bottom:c.offsetTop+c.offsetHeight+16};
 const hit=[...appEl.querySelectorAll('.board-frame,.practice-brief,.practice-response,.task-card,.q-keys,.q-fb,.qbar,.pad,.play-coach')].some(e=>{
  const r=e.getBoundingClientRect(),fixed=getComputedStyle(e).position==='fixed',y=fixed?0:scrollY,x=fixed?0:scrollX;
  return r.width&&r.height&&r.left+x<cr.right+8&&r.right+x>cr.left-8&&r.top+y<cr.bottom+8&&r.bottom+y>cr.top-8});
 if(hit)bgEl.dataset.bg='off';
}
function pinnedQuestionBar(){
 const bar=appEl.querySelector('.qbar');
 return bar&&getComputedStyle(bar).position==='fixed'?bar:null;
}
// Phones: how far Pip peeks over the docked answer panel's top edge (from layout, not the panel's slide-up transform)
function pipPeek(){
 const slot=appEl.querySelector('.q-screen .q-fb .q-fb-pip');
 return slot&&getComputedStyle(slot.parentElement).position==='fixed'?Math.max(0,-slot.offsetTop):0;
}
// Phones: the keys and the answer panel dock above the pinned bar (css: q-keys, q-fb). Their heights go to the page,
// so each sits right above the one below it and the page keeps room for all of them under its last card.
function qDock(){
 const root=document.documentElement,bar=pinnedQuestionBar();
 const docked=el=>el&&getComputedStyle(el).position==='fixed'?el.offsetHeight:0;
 if(!bar){for(const v of ['--qbar-px','--qkeys-px','--qbar-room'])root.style.removeProperty(v);return}
 // Pip tucked into the panel's corner takes a line of its height, so the panel's cap is worked out again with it there
 let lift=panelFit();pipFit();if(appEl.querySelector('.q-screen .q-fb.q-fb-tuck'))lift=panelFit();panelMore();
 const keys=docked(appEl.querySelector('.q-screen .q-keys')),fb=docked(appEl.querySelector('.q-screen .q-fb'))+pipPeek();
 root.style.setProperty('--qbar-px',bar.offsetHeight+'px');
 root.style.setProperty('--qkeys-px',keys+'px');
 root.style.setProperty('--qbar-room',bar.offsetHeight+keys+fb+12+'px');
 // (once the page has its room under the dock, so it can move that far)
 if(lift>0)window.scrollBy({top:lift,behavior:'instant'});
}
addEventListener('resize',()=>{qDock();drawLearnTrail();bgLayer()});
document.fonts?.ready.then(()=>qDock());
// The top of what's docked at the bottom (the answer panel, the keys, the bar), from their heights: the panel slides
// up as it opens, so its on-screen box isn't where it will be yet.
function dockTop(){
 const bar=pinnedQuestionBar();if(!bar)return innerHeight;
 const above=[appEl.querySelector('.q-screen .q-keys'),appEl.querySelector('.q-screen .q-fb')].filter(e=>e&&getComputedStyle(e).position==='fixed').reduce((a,e)=>a+e.offsetHeight,0)+pipPeek();
 return bar.getBoundingClientRect().top-above;
}
// After an answer, a hint or picking a square: the whole board and its key stay in view above the dock (one scroll,
// only when something is hidden). Measured from the board, which doesn't animate.
// Phones (FINAL-DESIGN M3): the board never moves when a panel rises. The page doesn't scroll; the panel rises out of
// the dock, its words scroll inside it (with a fade while there's more), and on a short phone it may sit over the
// board's last rows, which a scroll of the page brings back.
function keepBoardInView(){
 const st=appEl.querySelector('.studio.q-screen');if(!st||!pinnedQuestionBar())return false;
 return !!st.querySelector('.practice-board>.board-frame');
}
// The board stays put, so the panel takes the room under the board and its key when there's a fair amount of it
// (a 402x760 or 375x667 phone): it ends there and its words scroll inside it (with the fade). Only on the shortest
// phones, with less room than that, may it sit over the board's last rows, within its usual cap.
const PANEL_FLOOR=120,PANEL_MIN=104;
function panelFit(){
 const fb=appEl.querySelector('.q-screen .q-fb');if(!fb)return 0;
 fb.style.removeProperty('max-height');fb.classList.remove('q-fb-lines');
 const bar=pinnedQuestionBar(),st=appEl.querySelector('.studio.q-screen'),b=st?.querySelector('.practice-board>.legend')??st?.querySelector('.practice-board>.board-frame');
 if(!bar||!b||getComputedStyle(fb).position!=='fixed')return;
 const keys=appEl.querySelector('.q-screen .q-keys'),k=keys&&getComputedStyle(keys).position==='fixed'?keys.offsetHeight:0;
 const T=currentTask(),key=T?.x?.move?.key||[];
 const rs=key.map(i=>st.querySelector('.board [data-cell="'+i+'"]')?.getBoundingClientRect()).filter(Boolean);
 // the pattern's squares keep 8px clear of the panel's top
 const low=rs.length?Math.max(...rs.map(r=>r.bottom))+8:0,dock=innerHeight-bar.offsetHeight-k;
 const room=Math.floor(innerHeight-bar.offsetHeight-k-b.getBoundingClientRect().bottom-8);
 // phones under 700px tall (375x667, 320x568; designer's vision check): the whole explanation shows (css caps the
 // panel at 44svh) when the page can move, at once, to make room for it: just enough to bring the pattern's squares
 // 8px clear of it, where the panel may then sit over the board's last rows (under 120px of room); or else far
 // enough for the whole board to clear it. With 120px or more under the board it doesn't move (M3). The top square stays in the window. When neither works (or the words
 // scroll inside it anyway) the board stays put and the panel gets shorter, ending on a whole line (panelLines).
 // Once the page has moved, the next pass finds the panel fits and leaves it as it is.
 if(rs.length&&matchMedia('(max-width: 620px) and (max-height: 700px)').matches){
  const H=fb.offsetHeight,inner=fb.querySelector('.q-fb-in'),whole=!inner||inner.scrollHeight<=inner.clientHeight+1;
  const need=Math.ceil(low-(dock-H));
  // how far the page can move: the top square stays in the window, and the page's foot (its room for the dock, which
  // qDock sets from this panel's height) can't come up past the window's foot
  const pad=parseFloat(getComputedStyle(appEl).paddingBottom)||0,foot=document.documentElement.scrollHeight-pad+bar.offsetHeight+k+H+12;
  const up=Math.max(0,Math.floor(Math.min(Math.min(...rs.map(r=>r.top))-8,foot-innerHeight-scrollY)));
  // 120px or more under the board: the board never moves (M3); the panel fits under it, on a whole line
  if(room>=PANEL_FLOOR){if(H>room){fb.style.maxHeight=room+'px';panelLines(fb)}return}
  if(whole){
   if(need<=0)return;
   const lb=Math.max(0,need);if(lb<=up&&room+lb<PANEL_FLOOR)return lb;
   const la=Math.max(0,need,H-room);if(la<=up)return la;
  }
  if(need<=0){panelLines(fb);return}
  const cap=Math.floor(dock-low);
  fb.style.maxHeight=Math.max(PANEL_MIN,cap)+'px';panelLines(fb);
  return cap>=PANEL_MIN?0:Math.min(up,Math.ceil(low-(dock-fb.offsetHeight)));
 }
 if(room>=PANEL_FLOOR&&fb.offsetHeight>room){fb.style.maxHeight=room+'px';return}
 // shorter phones: the panel never covers the pattern's squares (3.10). It gets shorter to clear them while it can
 // still hold its title and a line or two (its words scroll inside, with the fade); only when it can't does the page
 // move, at once and just enough to show them.
 if(!rs.length)return;
 if(dock-fb.offsetHeight>=low)return;
 const cap=Math.floor(dock-low);
 if(cap>=PANEL_MIN){fb.style.maxHeight=cap+'px';return}
 fb.style.maxHeight=PANEL_MIN+'px';
 return Math.ceil(low-(dock-fb.offsetHeight));
}
// When the panel's words scroll inside it, the box they scroll in ends on a whole line: the panel gets shorter by the
// part of a line that would show sliced (a line straddling the box's foot), so the cut always falls between lines.
function panelLines(fb){
 const inner=fb.querySelector('.q-fb-in');if(!inner||inner.scrollHeight<=inner.clientHeight+1)return;
 // the chevron gets a foot of its own under the words (css), so no fade lies over the last whole line
 fb.classList.add('q-fb-lines');
 const box=inner.getBoundingClientRect(),foot=box.top+inner.clientHeight,range=document.createRange();
 let cut=0;
 for(const w=document.createTreeWalker(inner,NodeFilter.SHOW_TEXT);w.nextNode();){
  if(!w.currentNode.data.trim())continue;range.selectNodeContents(w.currentNode);
  for(const r of range.getClientRects())if(r.height&&r.top<foot-.5&&r.bottom>foot+.5)cut=Math.max(cut,foot-r.top);
 }
 if(cut>0)fb.style.maxHeight=Math.floor(fb.offsetHeight-cut)+'px';
}
// Pip peeks over the panel's top edge only as far as the room under the board allows, so it's never over the board;
// with no room it tucks into the panel's top-right corner, beside the title. The panel's top is worked out from the
// docked heights: it slides up as it opens, so its on-screen box isn't where it will be yet.
function pipFit(){
 const fb=appEl.querySelector('.q-screen .q-fb');if(!fb)return;
 fb.style.removeProperty('--pip-peek');fb.classList.remove('q-fb-tuck');
 const bar=pinnedQuestionBar(),frame=appEl.querySelector('.q-screen .practice-board>.board-frame');
 if(!bar||!frame||getComputedStyle(fb).position!=='fixed')return;
 const keys=appEl.querySelector('.q-screen .q-keys'),k=keys&&getComputedStyle(keys).position==='fixed'?keys.offsetHeight:0;
 const gap=Math.floor(innerHeight-bar.offsetHeight-k-fb.offsetHeight-frame.getBoundingClientRect().bottom-4);
 if(gap>=30)return;
 if(gap>=14)fb.style.setProperty('--pip-peek',gap+'px');else fb.classList.add('q-fb-tuck');
}
// the panel's words scroll inside it: a fade and a chevron at its foot while there's more to read (M7)
function panelMore(){
 const inner=appEl.querySelector('.q-screen .q-fb .q-fb-in'),fb=inner?.parentElement;if(!fb)return;
 const more=()=>fb.classList.toggle('q-fb-more',getComputedStyle(inner).overflowY==='auto'&&inner.scrollTop+inner.clientHeight<inner.scrollHeight-2);
 if(!inner.dataset.more){inner.dataset.more='1';inner.scrollTop=0;inner.addEventListener('scroll',more,{passive:true})}
 more();
}
function scrollAboveQuestionBar(el){
 const bar=pinnedQuestionBar();
 if(!el||!bar)return;
 const r=el.getBoundingClientRect(),below=r.bottom-bar.getBoundingClientRect().top;
 if(below>0||r.top<0)window.scrollBy(0,below>0?below+2:r.top-2);
}
function showFeedback(answered=false){
 requestAnimationFrame(()=>{
  const hint=appEl.querySelector('.use-hint-message');
  // phones: Use it's docked strip already shows the message, so the page stays put (FINAL-DESIGN S7)
  if(hint&&appEl.querySelector('.use-dock-msg'))return;
  if(hint){
   const r=hint.getBoundingClientRect(),dy=r.bottom+14-innerHeight;
   if(dy>0||r.top<12)window.scrollBy(0,r.height+26>innerHeight||dy<=0?r.top-12:dy);
   return;
  }
  // after an answer, or a hint on a choices question (Pip peeks over the panel, so its choices scroll clear of it too)
  const choices=(answered||appEl.querySelector('.q-fb .hint-note'))&&pinnedQuestionBar()&&appEl.querySelector('.choices');
  if(choices){
   const limit=dockTop()-8,group=choices.getBoundingClientRect();
   const target=choices.querySelector('.correct-choice')??choices.querySelector('.choice.on')??choices.querySelector('.choice');
   const r=group.height<=limit-8?group:target?.getBoundingClientRect();
   if(r&&(r.bottom>limit||r.top<8))window.scrollBy(0,r.bottom>limit?r.bottom-limit:r.top-8);
   return;
  }
  // a phone's answer panel is always on screen: only the board is kept in view above it (a level-up card is in the page)
  if(!document.querySelector('#app .spot-up')&&keepBoardInView())return;
  // a Spot practice level up: bring its card (with Stay) into view, the answer sits just above it
  const el=document.querySelector('#app .spot-up')??[...document.querySelectorAll('#app .notice')].pop();if(!el)return;
  // on a phone the question bar is pinned over the bottom of the screen: the card has to clear it (the page's
  // scroll-padding keeps scrollIntoView above it too)
  const r=el.getBoundingClientRect(),bar=pinnedQuestionBar();
  if(r.bottom>(bar?.getBoundingClientRect().top??innerHeight)||r.top<0)el.scrollIntoView({block:'nearest',behavior:reducedMotion()?'auto':'smooth'});
 });
}
// A Use it puzzle just solved: its card (Next, Spot practice) can sit below the fold on a phone, so it
// scrolls into view, the nearest way. Worked out from the layout box: the card pops in scaled, so its on-screen
// box is still too small at this point.
function showSolved(){
 requestAnimationFrame(()=>{
  const c=document.querySelector('#app .use-solved');if(!c)return;
  let top=0;for(let e=c;e;e=e.offsetParent)top+=e.offsetTop;
  const bottom=top+c.offsetHeight+12,y=bottom>scrollY+innerHeight?Math.min(top-12,bottom-innerHeight):top-12<scrollY?top-12:scrollY;
  if(y!==scrollY)window.scrollTo({top:y,behavior:reducedMotion()?'auto':'smooth'});
 });
}
function bringTaskIntoView(){
 const el=document.querySelector('.studio');
 if(!el)return;
 const top=el.getBoundingClientRect().top;
 if(top<0||top>window.innerHeight*.5)window.scrollTo({top:window.scrollY+top-12});
}

/* ============================================================
   Actions
   ============================================================ */
function currentTask(){
 if(page==='lesson'){const st=progress.lessons[lesson].stage;if(st==='drill')return !warmDone(lesson)&&warmup?.task?warmup.task:shownTask(session);if(st==='apply')return solve?.multi??null;if(st==='spot')return spotRun?.task??null}
 if(page==='keep')return spotRun?.task??null;
 return null;
}
function enterStage(s){
 const L=progress.lessons[lesson];
 // the Mastered screen is only for a mastered lesson
 if(s==='done'&&!L.mastered)s='drill';
 L.stage=s;
 if(s==='done'){warmup=null;session=null;delete L.cheer}
 if(s==='learn')warmup=null;
 // Practice opens with the warm-up (the guided examples, steps 1 and on) until it's been done once
 if(s==='drill'){
  if(!warmDone(lesson)){L.step=Math.max(1,L.step);startLearn(lesson)}
  else{warmup=null;session=resumeDrill(lesson,s);if(!session)startSession(lesson,s)}
 }
 if(s==='spot'){if(hasSpot(lesson))startSpot(lesson);else{L.stage='learn';startLearn(lesson)}}
 if(s==='apply'){
  // coming back to Apply after solving the open puzzle: go on to the next one you haven't solved
  const ps=pool(lesson,'apply');
  if(ps.length>1&&applyIsSolved(lesson,ps[applyIndex(lesson)])&&ps.some(p=>!applyIsSolved(lesson,p)))applyGo(lesson,'unsolved');else startApply(lesson);
 }
 if(L.stage==='learn'){
  const t=lesson;
  if(!tut||tut.t!==t)setTimeout(()=>{
   if(tabActive()&&page==='lesson'&&lesson===t&&progress.lessons[t].stage==='learn'&&(!tut||tut.t!==t)){tutStart(t);render()}
  },0);
 }
 save();
}
// A lesson opens where you left it; a mastered skill opens on its Mastered screen, with the ways back in (the path
// opens everything else too).
function openLesson(k,st){
 const L=progress.lessons[k];lesson=k;page='lesson';progress.last={t:k,up:L.mastered?progress.last?.up:k};if(progress.last.up==null)delete progress.last.up;L.seen=true;session=null;
 enterStage(st??(L.mastered?'done':stageFor(k)));
}
// back: a reload or Back/Forward, which keeps an answered board waiting for Next on screen (All caught up only when
// none is waiting)
function openKeep(back=false){page='keep';session=null;keepRest=keepCaughtUp()&&!(back&&keepOf().ans);startKeep();save()}
function readyToCheck(task){
 const k=task.kind;
 if(k==='find')return task.sel.size>0;
 if(k==='cut')return task.cuts.size>0;
 if(k==='place')return task.cell>=0&&task.digit>0;
 if(k==='notes')return task.notes.size>0;
 if(k==='notesMulti')return task.cells.some(i=>task.notesBy[i].size);
 if(k==='explain')return task.choice!==null;
 if(k==='spot')return spotTaps(task.x.t)?task.sel.size>0:task.yes!==null;
 if(k==='order')return task.pick!==null;
 return true;
}
function check(task){
 if(task.state!=='open'||viewing(task))return;
 if(task.mode==='spot'){spotCheck(task);return}
 if(!readyToCheck(task)){task.issue=task.kind==='cut'?'Mark at least one note to erase first.':task.kind==='place'?'Choose a square and a digit first.':['find','spot'].includes(task.kind)?cap(skillName(task.x.t,'spotTap'))+' first.':['explain','order'].includes(task.kind)?'Pick an answer first.':task.kind==='notes'?'Tap at least one digit first.':'Write at least one note first.';return}
 task.issue='';
 // A wrong square gets an explanation and another try, as in Spot practice.
 const ok=checkTask(task);
 if(task.mode==='learn'||task.mode==='apply'){
  // every answer checked counts as practice for the streak (a right one in Use it through markApplied)
  if(ok){task.state='right';if(task.mode==='apply'){markApplied(task.x.t,task.x.p);persistApply()}else markPractice()}else{task.tries++;markPractice(false)}
  if(task.mode==='learn')persistWarm();
  return;
 }
 const yesNo=task.kind==='spot'&&!spotTaps(task.x.t);
 if(!task.counted){
  task.counted=true;
  logAttempt(task.t,ok);
 }
 // yes/no questions only have one other answer, so a wrong one is explained right away
 if(ok)task.state='right';else if(yesNo)task.state='wrong';else task.tries++;
 markPractice(task.state==='right');persistDrill();save();
}
function action(code){
 if(code==='use-this-tab'&&tabCovered)return requestTab();
 if(!tabActive())return;
 // Settle the current interval before an action can pause, leave, or replace the game.
 tickPlayClock();
 const [id,param]=code.split(':'),num=Number(param);
 if(settingsAction(id,param))return render();
 if(id==='tut-play'||id==='tut-replay'){if(id==='tut-replay'){tut.k=0;tutRemember()}tut.playing=true;tutTick();return render()}
 if(id==='tut-pause'){tut.playing=false;clearTimeout(tutTimer);return render()}
 if(id==='tut-go'){tut.k=num;tut.playing=false;clearTimeout(tutTimer);tutRemember();return render()}
 if(id==='tut-step'&&tut){tut.k=Math.max(0,Math.min(tut.frames.length-1,tut.k+num));tut.playing=false;clearTimeout(tutTimer);tutRemember();return render()}
 if(onboardAction(id,param))return render();
 if(id==='keep-anyway'&&page==='keep'){keepRest=false;return render()}
 // Start over (Settings): a fresh save with today's theme and settings, then Welcome. Back can't return to the old
 // screens (the same history floor as a restore).
 if(id==='reset-yes'&&settingsUi.open&&settingsUi.view==='reset'){
  const fresh={...freshProgress(),theme:progress.theme,prefs:{...progress.prefs}};
  if(!writeProgress(fresh)){settingsUi.resetMsg='Couldn’t save on this device. Your progress wasn’t changed.';return render()}
  Object.assign(settingsUi,{open:false,view:'main',focus:false,back:'',resetMsg:''});
  activateTab(newTabClaim(),true);
  appEl.querySelector('[data-a="onboard-go"]')?.focus({preventScroll:true});
  return;
 }
 if(id==='install'&&installEvt){installEvt.prompt();installEvt.userChoice.finally(()=>{installEvt=null;render()});return}
 if(id==='backup-copy'){navigator.clipboard?.writeText(backup.code).then(()=>{backup.copied=true;render()},()=>{document.querySelector('.settings-sheet .backup-code')?.select()});return}
 if(id==='backup-share'){navigator.share({title:'Gridschool backup',text:backup.code}).catch(()=>{});return}
 if(id==='restore'){
  const v=document.querySelector('#restore-input')?.value||'';
  if(!v.trim()){backup.msg='Paste a backup code first.';backup.bad=true;return render()}
  // a device with no progress has nothing to lose: restore straight away
  const startedIn=tabClaim,stillActive=()=>tabClaim===startedIn&&tabActive();
  readBackupCode(v).then(p=>{if(!stillActive())return;backup.pending=p;backup.msg='';backup.bad=false;if(noProgress(latestProgress()))action('restore-yes');else render()},e=>{if(!stillActive())return;backup.pending=null;backup.msg=e?.message==='newer'?'This code is from a newer Gridschool. Close and reopen the app to update it, then try again.':'That code didn’t work. Copy the whole thing, starting with GS.';backup.bad=true;render()});
  return;
 }
 if(id==='restore-no'){backup.pending=null;return render()}
 if(id==='restore-yes'&&backup.pending){
  // Restore replaces the save before re-entering the app and announcing ownership again.
  const restored={...backup.pending,welcomed:true,where:page==='play'?'play':'home'};
  if(!writeProgress(restored)){
   backup.pending=null;backup.bad=true;backup.msg='Couldn’t save on this device. Your progress wasn’t changed.';
   return render();
  }
  const box=document.querySelector('#restore-input');if(box)box.value='';
  backup.pending=null;backup.bad=false;backup.msg='Restored ✓ '+masteredIn(restored)+' / '+N+' mastered.';
  activateTab(newTabClaim(),true);
  makeBackupCode().then(c=>{backup.code=c;render()});return;
 }
 if(id==='drill-back'&&session?.hist?.length){session.view=session.view==null?session.hist.length-1:Math.max(0,session.view-1);persistDrill();render();bringTaskIntoView();return}
 if(id==='drill-fwd'&&session?.view!=null){session.view++;if(session.view>=session.hist.length)session.view=null;persistDrill();render();bringTaskIntoView();return}
 if(id==='drill-view'&&session?.hist?.length){session.view=0;persistDrill();render();bringTaskIntoView();return}
 // a level card on the path opens (or folds) its skills; for this visit only
 if(id==='level'&&GROUPS[num]){levelOpen(num)?learnOpen.delete(num):learnOpen.set(num,levelDone(num));return render()}
 if(id==='home'||id==='learn'){if(!progress.welcomed){progress.welcomed=true;save()}page=id;session=null;return render()}
 // Today: Watch it again on Up next, and Spot practice on a finished skill
 if(id==='watch'&&T[num]){openLesson(num,'learn');return render()}
 if(id==='spot'&&T[num]&&hasSpot(num)){openLesson(num,'spot');return render()}
 // the Play tab never starts the clock: an open puzzle opens paused, otherwise the setup view
 if(id==='play'){if(!progress.welcomed){progress.welcomed=true;save()}if(page!=='play'){page='play';session=null;playEnter()}return render()}
 if(id==='lesson'){openLesson(num);return render()}
 if(id==='keep'){openKeep();return render()}
 if(id==='drill-again'&&page==='lesson'&&session&&!session.task){startSession(lesson,'drill');render();bringTaskIntoView();return}
 if(id==='stage'){
  if(page!=='lesson')openLesson(lesson,param);
  else{
   if(param!=='drill'&&keepsDrill(session)&&!session.task&&session.view==null){
    const key=drillKey(lesson,'drill');delete progress.sessions[key];delete liveDrills[key];
   }
   session=null;enterStage(param);
  }
  return render();
 }
 if((id==='learn-next'||id==='learn-back')&&warmup){
  const L=progress.lessons[lesson];L.step=Math.max(1,Math.min(warmup.steps.length-1,L.step+(id==='learn-next'?1:-1)));
  buildLearnTask();save();render();bringTaskIntoView();return;
 }
 if(id==='warm-done'&&page==='lesson'){progress.lessons[lesson].warm=true;delete progress.sessions['warm:'+IDS[lesson]];session=null;enterStage('drill');render();bringTaskIntoView();return}
 if(page==='lesson'&&progress.lessons[lesson].stage==='apply'&&(id==='apply-go'||id==='apply-next')){applyGo(lesson,id==='apply-next'?'unsolved':num);render();bringTaskIntoView();return}
 if(page==='lesson'&&progress.lessons[lesson].stage==='apply'&&solve&&!solve.multi&&!solve.empty){
  const s=solve,was=s.done;
  // the note over the tool row goes as soon as a tool is used
  if(id!=='pad')useToastState.value=null;
  if(id==='pad'){
   if(s.sel<0)return;
   // Notes on, a digit that isn't one of the square's notes: Use it starts with every possible note, so a missing one
   // was already proven wrong. Say so, by the pad and on the card; nothing on the board changes and it isn't counted.
   if(s.mode==='erase'&&s.t!==S.SCAN&&!s.done&&!s.b[s.sel]&&!(s.m[s.sel]&bit(num))){
    const text='That one’s already ruled out.';s.msg={tone:'try',text,marks:{}};useToastShow(text);return render();
   }
   if(s.mode==='erase'&&s.t!==S.SCAN)solveErase(s.sel,num);else solvePlace(s.sel,num);
   render();if(!was&&s.done)showSolved();return;
  }
  // the Notes tool: on, a tap on a note erases it (solve-mode sets either mode straight off)
  if(id==='note-mode'&&s.t!==S.SCAN){s.mode=s.mode==='erase'?'place':'erase';return render()}
  if(id==='solve-mode'){s.mode=param;return render()}
  if(id==='solve-hint'){solveHint();render();if(!was&&s.done)showSolved();else showFeedback();return}
  if(id==='apply-reset'){startApply(lesson,true);return render()}
  // phones: the docked message strip shows the whole card under the board
  if(id==='use-read'){const c=appEl.querySelector('.use-hint-message,.practice-response .notice');c?.scrollIntoView({block:'end',behavior:reducedMotion()?'auto':'smooth'});return}
 }
 if(spotAction(id)){render();if(id==='spot-next')bringTaskIntoView();else showFeedback();return}
 const task=currentTask();
 if(task){
  if(viewing(task))return;
  // Show me counts as practice for the streak, like a checked answer (it doesn't finish a board for Today's three)
  if(id==='reveal'&&task.kind==='notesMulti'){if(task.state==='open'){notesMultiAnswer(task);markPractice(false)}render();showFeedback();return}
  if(id==='reveal'){task.issue='';if(task.state==='open')markPractice(false);revealTask(task);if(task.mode==='learn')persistWarm();else if(task.mode!=='apply')persistDrill();render();showFeedback(true);return}
  if(id==='check'){check(task);render();if(!task.issue)showFeedback(true);return}
  // a Practice round's plain yes-or-no question: Yes or No answers straight away
  if((id==='spot-no'||id==='spot-yes')&&task.kind==='spot'&&!spotTaps(task.x.t)&&task.state==='open'){task.yes=id==='spot-yes'?1:0;task.fb=null;check(task);render();showFeedback();return}
  if(id==='hint'){
   task.issue='';
   if(task.kind==='notesMulti'){if(task.state!=='open')return;if(task.hint===0)task.hints++;task.hint=Math.min(task.hint+1,maxHint(task));task.fb=null;persistApply();render();showFeedback();return}
   task.hint++;task.fb=null;task.hintHidden=false;
   if(task.hint>maxHint(task))revealTask(task);
   if(task.mode==='drill')persistDrill();
   if(task.mode==='learn')persistWarm();
   render();showFeedback();return;
  }
  if(id==='retry'){sessionNext(true);render();bringTaskIntoView();return}
  if(id==='next'){sessionNext();render();bringTaskIntoView();return}
  if(task.state!=='open')return;
  task.issue='';if(task.fb&&!task.fb.ok)task.fb=null;
  if(id==='choice')task.choice=num;
  if(id==='pick')task.pick=num;
  if(id==='pad'){
   if(task.kind==='place'&&task.cell>=0)task.digit=num;
   if(task.kind==='notes')task.notes.has(num)?task.notes.delete(num):task.notes.add(num);
   if(task.kind==='notesMulti'&&task.cell>=0){const s=task.notesBy[task.cell];s.has(num)?s.delete(num):s.add(num)}
   if(task.kind==='cut'&&task.cell>=0&&task.x.m[task.cell]&bit(num)){const k=task.cell+':'+num;task.cuts.has(k)?task.cuts.delete(k):task.cuts.add(k)}
  }
  if(task.mode==='drill'&&['choice','pick','pad'].includes(id))persistDrill();
  if(task.mode==='learn'&&['choice','pick','pad','spot-yes','spot-no'].includes(id))persistWarm();
  if(task.mode==='apply'&&id==='pad')persistApply();
  return render();
 }
 if(page==='play')playAction(id,param,num);
}
function clickCell(i){
 if(!tabActive())return;
 if(page==='welcome'){firstTap(i);return render()}
 if(page==='lesson'&&progress.lessons[lesson].stage==='apply'&&solve&&!solve.multi){solve.sel=i;solve.placed=-1;return render()}
 const task=currentTask();
 if(task){
  if(task.state!=='open'||viewing(task))return;
  const v=boardView(task);if(v.clickable&&!v.clickable.has(i))return;
  task.issue='';if(task.fb&&!task.fb.ok)task.fb=null;
  const k=task.kind;task.cursor=i;
  // a one-square answer: a new tap moves the pick
  if(k==='find'||k==='spot'){if(findOne(task))task.sel=new Set(task.sel.has(i)?[]:[i]);else task.sel.has(i)?task.sel.delete(i):task.sel.add(i)}
  if(k==='cut'||k==='notesMulti')task.cell=i;
  if(k==='place')task.cell=i;
  if(task.mode==='drill')persistDrill();
  if(task.mode==='apply')persistApply();
  if(task.mode==='learn')persistWarm();
  if(task.mode==='spot')persistSpot();
  render();
  if(k==='cut'&&!keepBoardInView())scrollAboveQuestionBar(appEl.querySelector('.erase-pad'));
  return;
 }
 if(page==='play'&&game&&!game.paused){if(game.selected!==i)game.hi=null;game.selected=i;game.placed=-1;render()}
}
// Use it: press and hold a digit for the other mode (erase that note, or with Notes on place the digit), as in Play
const TOAST_MS=3800;
function showToast(state,text,visible){
 state.value={text,n:++state.n};
 clearTimeout(state.timer);
 state.timer=setTimeout(()=>{state.value=null;if(visible())render()},TOAST_MS);
}
function flashHeldDigit(board,n){
 const digit=document.querySelector('#app '+board+' [data-a="pad:'+n+'"]');
 if(digit){digit.classList.add('play-held');setTimeout(()=>digit.classList.remove('play-held'),260)}
}
function solveHoldDigit(n){
 const s=solve;if(page!=='lesson'||progress.lessons[lesson].stage!=='apply'||!s||s.multi||s.empty||s.done||s.t===S.SCAN||s.sel<0||s.b[s.sel])return;
 // with Notes off a hold erases that note: a digit that isn't one of the square's notes does nothing (no buzz, no flash)
 if(s.mode!=='erase'&&!(s.m[s.sel]&bit(n)))return;
 const was=s.mode;s.mode=was==='erase'?'place':'erase';action('pad:'+n);s.mode=was;render();playBuzz(15);
 flashHeldDigit('.use-board',n);
}
// Ignore a second pointer tap within 48 px of a question or puzzle swap, for 350 ms.
// Keyboard clicks and controls outside the question or puzzle still work immediately.
const TAP_GUARD_MS=350;
// (Spot practice's Skip too: the next board's Skip sits under the second tap)
const questionSwaps=new Set(['next','retry','spot-next','spot-skip','learn-next','warm-done','drill-fwd']);
const questionControls=new Set([...questionSwaps,'drill-back','learn-back','apply-go','apply-next',
 'choice','pick','pad','spot-yes','spot-no','check','hint','solve-hint','reveal']);
let swapTap=null,coachTap=null;
const nearTap=(tap,e,now)=>tap&&now-tap.t<TAP_GUARD_MS&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=48;
const backPosition=id=>id==='drill-back'?session?.view:id==='learn-back'?progress.lessons[lesson].step:undefined;
document.addEventListener('click',e=>{
 const a=e.target.closest('[data-a]'),c=e.target.closest('[data-cell]');
 const id=a?.dataset.a.split(':')[0];
 const pointer=e.detail>0&&appEl.contains(e.target)&&!e.target.closest('#settings-layer,.play-sheet,.play-scrim,.play-finish');
 const now=performance.now();
 // a keyboard press moves on deliberately, so the double-tap guard has nothing left to protect
 if(e.detail===0)swapTap=null;
 if(pointer&&(c||questionControls.has(id))&&nearTap(swapTap,e,now))return;
 // The second tap of a double tap on Hint can land on the backdrop, or on the Coach's own next-step button, as soon
 // as the Coach opens (on a phone: the coach line comes up and Hint stays put): ignore it there. The × is a small,
 // deliberate target, so it always closes.
 if(e.detail>0&&e.target.closest('.play-scrim-clear,.play-coach-sheet,#app .play-hint-tool,#app .pcl-go')&&!e.target.closest('.play-close')&&nearTap(coachTap,e,now))return;
 if(a&&!a.disabled){
  const applyNav=id==='apply-go'||id==='apply-next',before=solve?.idx,back=backPosition(id),route=lastRoute;
  const coachWasOpen=playUi.sheet==='coach',lineWasUp=playUi.line&&!!game?.message;
  const answer=pointer&&(id==='check'||id==='reveal')&&a.closest('.qbar');
  const mainAction=()=>appEl.querySelector('.qbar-main [data-a]')?.dataset.a;
  const beforeAnswer=answer&&mainAction();
  action(a.dataset.a);
  if(pointer&&route===lastRoute&&(questionSwaps.has(id)||backPosition(id)!==back||applyNav&&solve?.idx!==before||answer&&beforeAnswer!==mainAction()))swapTap={x:e.clientX,y:e.clientY,t:now};
  if(e.detail>0&&page==='play'&&(!coachWasOpen&&playUi.sheet==='coach'||!lineWasUp&&playUi.line&&!!game?.message))coachTap={x:e.clientX,y:e.clientY,t:now};
  return;
 }
 if(c&&c.getAttribute('aria-disabled')!=='true')clickCell(Number(c.dataset.cell));
});
let swipe=null;
document.addEventListener('touchstart',e=>{swipe=e.target.closest('.tut-screen')&&e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null},{passive:true});
document.addEventListener('touchend',e=>{
 if(!swipe||!tut)return;const t=e.changedTouches[0],dx=t.clientX-swipe.x,dy=t.clientY-swipe.y;swipe=null;
 if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.5)action('tut-step:'+(dx<0?1:-1));
},{passive:true});
function radioArrow(e){
 const step={ArrowUp:-1,ArrowLeft:-1,ArrowDown:1,ArrowRight:1}[e.key];
 if(!step||!e.target.matches('[role="radio"]'))return false;
 const group=e.target.closest('[role="radiogroup"]');if(!group)return false;
 const radios=[...group.querySelectorAll('[role="radio"]:not([disabled])')];
 const next=radios[(radios.indexOf(e.target)+step+radios.length)%radios.length];
 if(!next)return false;
 e.preventDefault();action(next.dataset.a);next.focus();
 return true;
}
function moveBoardFocus(e,delta,task,s,g){
 const board=e.target.closest('.board');
 const cell=e.target.closest('[data-cell]');
 if(task&&!cell)return false;
 const start=cell?.dataset.cell??(s?.sel>=0?s.sel:g?.selected>=0?g.selected:null);
 const i=start===null?Number(appEl.querySelector('.board [tabindex="0"]')?.dataset.cell):(+start+delta+81)%81;
 if(!Number.isInteger(i))return false;
 e.preventDefault();
 if(task){task.cursor=i;render()}
 else if(page==='welcome'){first.cursor=i;render()}
 else clickCell(i);
 const target=(board?.isConnected?board:appEl).querySelector('[data-cell="'+i+'"]');
 target?.focus({preventScroll:true});
 scrollAboveQuestionBar(target);
 return true;
}
document.addEventListener('keydown',e=>{
 if(!tabActive()){
  if(tabCovered&&e.key==='Tab'){e.preventDefault();tabCoverButton.focus()}
  return;
 }
 // Play: Ctrl+Z or Cmd+Z undoes, with Shift (or Ctrl+Y) redoes
 if((e.ctrlKey||e.metaKey)&&!e.altKey&&page==='play'&&game&&!settingsUi.open&&!playUi.sheet&&!e.target.matches('input,textarea,select')&&(/^z$/i.test(e.key)||/^y$/i.test(e.key)&&e.ctrlKey&&!e.metaKey)){e.preventDefault();action(e.key.toLowerCase()==='y'||e.shiftKey?'redo':'undo');return}
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 const k=e.key;
 // Watch's section sheet (a popover) takes the keys: the browser closes it on Escape, and nothing reaches the lesson
 if(document.querySelector('#app :popover-open'))return;
 // An open sheet takes the keys. Escape closes the top sheet.
 if(settingsUi.open||page==='play'&&(playUi.sheet||playFinishOpen())){
  if(k==='Escape'){
   if(settingsUi.open)action('settings-close');
   else if(playUi.sheet)action('play-close');
   else action('play-hide-done');
  }else if(settingsUi.open&&settingsLayer.contains(e.target))radioArrow(e);
  else if(!settingsUi.open&&playUi.sheet==='coach'&&/^[hs]$/i.test(k)){
   // the coach sheet's next step, as on the laptop's coach card: H moves on along the ladder, S only takes Show me.
   // The board behind stays inert.
   const b=[...playLayer.querySelectorAll('button[data-a="hint"]')].find(b=>!b.disabled&&(k.toLowerCase()==='h'||/^\s*Show me\b/.test(b.textContent)));
   if(b){e.preventDefault();b.click()}
  }
  return;
 }
 if(e.target.matches('input,textarea,select'))return;
 // a paused game: Escape (or Space) resumes, and the board takes no keys
 if(page==='play'&&game?.paused&&!game.data.finished){if(k==='Escape'||k===' '&&!onControl(e)){e.preventDefault();action('play-resume')}return}
 if(wideKeys(e,k))return;
 if(radioArrow(e))return;
 if(/^[1-9]$/.test(k)&&(currentTask()||page==='play'||page==='lesson'&&solve&&progress.lessons[lesson].stage==='apply')){e.preventDefault();action('pad:'+k)}
 const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-9,ArrowDown:9}[k];
 const task=currentTask();
 const s=page==='lesson'&&progress.lessons[lesson].stage==='apply'&&solve&&!solve.multi&&!solve.empty&&!solve.done?solve:null;
 const g=page==='play'&&game&&!game.data.finished?game:null;
 if(delta&&(task||s||g)&&moveBoardFocus(e,delta,task,s,g))return;
 // Apply: arrows move the selection, N switches between placing and erasing, Backspace/Delete switch to erasing
 if(s){
  if(s.t!==S.SCAN&&k.toLowerCase()==='n'){action('solve-mode:'+(s.mode==='erase'?'place':'erase'));return}
  if(s.t!==S.SCAN&&(k==='Backspace'||k==='Delete')){e.preventDefault();if(s.mode!=='erase')action('solve-mode:erase');return}
  return;
 }
 if(page==='play'&&game){
  if(k==='Backspace'||k==='Delete'){e.preventDefault();action('erase')}
  // N: Notes, or in marks style N for center marks and C for corner marks
  if(progress.prefs.marks){const m={c:'corner',n:'center'}[k.toLowerCase()];if(m)action('mark-mode:'+m)}
  else if(k.toLowerCase()==='n')action('note-mode');
 }
});
// Keys from the wide-screen table (HANDOFF 3.11): H hint, S Show me, Enter the main button, Space pause, Esc closes
// the panel then goes back, Home/End along the row. Letters and Space only when focus isn't on a text control.
const onControl=e=>!!e.target.closest?.('button:not([data-cell]),a,[role="radio"],[role="switch"],summary');
function clickVisible(sel){
 const b=[...appEl.querySelectorAll(sel)].find(b=>!b.disabled&&b.offsetParent!==null);
 if(!b)return false;b.click();return true;
}
function wideKeys(e,k){
 const lk=k.length===1?k.toLowerCase():k;
 // Enter on a focused square picks it (the square is a button), never the bar's buttons; in Play, Space pauses even
 // there (the arrows already move the selection), and elsewhere Space on a square picks it as any button would
 const onCell=!!e.target.closest?.('.board [data-cell]');
 if(lk==='h'){
  // the hint ladder's button wherever the screen has one (question bar, Use it, Play's coach)
  if(clickVisible('.qbar-hint,[data-a="solve-hint"],.play-board [data-a="hint"],.play-coach [data-a="hint"]')){e.preventDefault();return true}
  return false;
 }
 if(lk==='s'){
  // Show me: only when a coach or hint offers it
  const b=[...appEl.querySelectorAll('button[data-a]')].find(b=>!b.disabled&&b.offsetParent!==null&&/^\s*Show me\b/.test(b.textContent));
  if(b){e.preventDefault();b.click();return true}
  return false;
 }
 if(k===' '&&page==='play'&&game&&!game.data.finished&&!onControl(e)){e.preventDefault();action('play-pause');return true}
 if(k==='Enter'&&!onControl(e)&&!onCell){
  // a plain yes-or-no question has two main buttons: Enter picks neither
  const main=[...appEl.querySelectorAll('.qbar-main:not(:has(>[data-a]~[data-a])) [data-a],.tut-controls .tut-next')].find(b=>!b.disabled&&b.offsetParent!==null);
  if(!main)return false;
  // never a half-done answer by accident: Check only once the question has its taps
  const task=currentTask();
  if(main.dataset.a==='check'&&(!task||!readyToCheck(task))){e.preventDefault();return true}
  e.preventDefault();main.click();return true;
 }
 if(k==='Escape'){
  const task=currentTask();
  // first the panel (a hint or a "not quite"), then back to the skill map
  if(task&&task.state==='open'&&(task.fb||task.issue||task.hint>0&&!task.hintHidden)){e.preventDefault();task.fb=null;task.issue='';if(task.hint>0)task.hintHidden=true;render();return true}
  if(page==='lesson'||page==='keep'){e.preventDefault();action('home');return true}
  return false;
 }
 if((k==='Home'||k==='End')&&e.target.closest?.('.board [data-cell]')){
  const i=+e.target.closest('[data-cell]').dataset.cell,r=row(i);
  return moveBoardFocus(e,(k==='Home'?r*9:r*9+8)-i,currentTask(),page==='lesson'&&progress.lessons[lesson].stage==='apply'&&solve&&!solve.multi&&!solve.empty&&!solve.done?solve:null,page==='play'&&game&&!game.data.finished?game:null);
 }
 return false;
}
// Test hook: a read-only view of the current state for the automated checks.
window.__sg={backup,readBackupCode,get page(){return page},get lesson(){return lesson},task:()=>currentTask(),get session(){return session},get solve(){return solve},get warmup(){return warmup},progress:()=>progress};
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;render()});
addEventListener('appinstalled',()=>{installEvt=null;render()});
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{/* The site still works online without an offline cache. */}));
requestTab();
