// Settings: one sheet for the whole app, opened from the gear in the header. A bottom sheet on phones,
// a popover under the gear on desktop. Appearance, what Play shows and does, and backup.
// Saved in progress (theme, prefs), so backup codes carry them.
'use strict';
const settingsUi={open:false,focus:false};
const darkQuery=matchMedia('(prefers-color-scheme: dark)');
// The theme on screen: "match device" follows the device, live.
const themeNow=()=>progress.theme==='auto'?(darkQuery.matches?'dark':'light'):progress.theme==='dark'?'dark':'light';
darkQuery.addEventListener('change',()=>{if(progress.theme==='auto')render()});
// A cog: eight square teeth round a ring, with a hole in the middle.
const gearIcon=(()=>{
 const pts=[];
 for(let k=0;k<8;k++){
  const a=k*Math.PI/4;
  for(const [r,d] of [[7.4,-.42],[10.2,-.24],[10.2,.24],[7.4,.42]])pts.push((12+r*Math.cos(a+d)).toFixed(2)+' '+(12+r*Math.sin(a+d)).toFixed(2));
 }
 return '<svg class="settings-gear" viewBox="0 0 24 24" aria-hidden="true"><path d="M'+pts.join('L')+'Z"/><circle cx="12" cy="12" r="3.1"/></svg>';
})();
const settingsBtnHtml=()=>'<button class="theme settings-btn" data-a="settings" aria-label="Settings" title="Settings" aria-haspopup="dialog" aria-expanded="'+settingsUi.open+'">'+gearIcon+'</button>';
const settingsLayer=document.body.appendChild(Object.assign(document.createElement('div'),{id:'settings-layer'}));
function settingsHtml(){
 if(!settingsUi.open)return '';
 const P=progress.prefs;
 const row=(k,name,note='',off=false)=>'<button class="settings-row" role="switch" aria-checked="'+P[k]+'" data-a="pref:'+k+'"'+(off?' disabled':'')+'><span class="settings-row-text"><b>'+name+'</b>'+(note?'<small>'+note+'</small>':'')+'</span><span class="settings-switch" aria-hidden="true"></span></button>';
 const themes=[['light','Light'],['dark','Dark'],['auto','Match device']];
 // desktop: a popover under the gear (its place is worked out from the gear on screen)
 const g=document.querySelector('header .settings-btn')?.getBoundingClientRect(),bar=document.querySelector('header .wrap')?.getBoundingClientRect();
 const at=g&&bar?' style="--settings-top:'+Math.round(bar.bottom+scrollY+14)+'px;--settings-right:'+Math.max(12,Math.round(document.documentElement.clientWidth-bar.right))+'px"':'';
 return '<div class="settings-scrim" data-a="settings-close"></div>'+
 '<section class="settings-sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title"'+at+'><div class="settings-grab" aria-hidden="true"></div>'+
  '<div class="settings-head"><h2 id="settings-title">Settings</h2><button class="settings-close" data-a="settings-close" aria-label="Close">×</button></div>'+
  '<div class="settings-group"><h3>Appearance</h3><div class="settings-seg" role="radiogroup" aria-label="Appearance">'+themes.map(([k,name])=>'<button role="radio" aria-checked="'+(progress.theme===k)+'" data-a="set-theme:'+k+'">'+name+'</button>').join('')+'</div></div>'+
  '<div class="settings-group"><h3>On the board</h3><div class="settings-rows">'+row('timer','Show timer')+row('mistakes','Show mistakes','Wrong digits turn red and shake.')+(navigator.vibrate?row('haptics','Haptics',P.mistakes?'Buzz on a wrong digit (Android).':'Turn on Show mistakes to use this.',!P.mistakes):'')+'</div></div>'+
  '<div class="settings-group"><h3>Helpers</h3><div class="settings-rows">'+row('auto','Auto-notes','Pencil in every possible digit for you.')+row('match','Highlight matching digits','Tap a 5 to see every 5.')+row('peers','Highlight row, column and box')+'</div></div>'+
  '<div class="settings-group"><h3>Progress</h3><div class="settings-rows"><button class="settings-row" data-a="backup"><span class="settings-row-text"><b>Back up or move progress</b><small>Your progress is saved on this device only.</small></span><svg class="settings-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5l4.5 4.5L6 12.5"/></svg></button></div></div>'+
 '</section>';
}
function settingsAction(id,param){
 if(id==='settings'){settingsUi.open=!settingsUi.open;settingsUi.focus=true;return true}
 if(id==='settings-close'){if(!settingsUi.open)return false;settingsUi.open=false;settingsUi.focus=true;return true}
 if(id==='backup'&&settingsUi.open){settingsUi.open=false;return false}
 if(id==='set-theme'&&['auto','light','dark'].includes(param)){progress.theme=param;save();return true}
 if(id==='pref'&&param in progress.prefs){progress.prefs[param]=!progress.prefs[param];save();return true}
 return false;
}
// After a render: show the sheet, and move focus into it when it opens and back to the gear when it closes.
function renderSettings(){
 morph(settingsLayer,settingsHtml());
 document.documentElement.classList.toggle('settings-on',settingsUi.open);
 if(settingsUi.focus){settingsUi.focus=false;(settingsUi.open?settingsLayer.querySelector('.settings-close'):document.querySelector('header .settings-btn'))?.focus({preventScroll:true})}
}
addEventListener('resize',()=>{if(settingsUi.open)renderSettings()});
// An open sheet (Settings, or one of Play's) keeps Tab and Shift+Tab inside it.
document.addEventListener('keydown',e=>{
 if(e.key!=='Tab')return;
 const box=settingsUi.open?settingsLayer.querySelector('.settings-sheet'):typeof playUi!=='undefined'&&playUi.sheet?document.querySelector('#app .play-sheet'):null;
 if(!box)return;
 const f=[...box.querySelectorAll('button,[href],input,select,textarea,[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);
 if(!f.length)return;
 const first=f[0],last=f.at(-1),at=document.activeElement;
 if(!box.contains(at)){e.preventDefault();(e.shiftKey?last:first).focus();return}
 if(e.shiftKey&&at===first){e.preventDefault();last.focus()}
 else if(!e.shiftKey&&at===last){e.preventDefault();first.focus()}
});
