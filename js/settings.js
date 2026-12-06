// Settings: one sheet for the whole app, opened from the gear in the header. A bottom sheet on phones,
// a popover under the gear on desktop. Appearance, what Play shows and does, and backup (a second view
// in the sheet). Saved in progress (theme, prefs), so backup codes carry them.
'use strict';
// mainH: the main view's height as last drawn as a phone sheet, so Back up and About open at the same height
const settingsUi={open:false,focus:false,view:'main',back:'',mainH:0};
const darkQuery=matchMedia('(prefers-color-scheme: dark)');
// The theme on screen: light unless chosen otherwise; "match device" follows the device, live.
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
// A switch for one setting. The Play setup view shows some of these too, so they stay in sync.
const prefRow=(k,name,note='',off=false,on=progress.prefs[k])=>'<button class="settings-row" role="switch" aria-checked="'+on+'" data-a="pref:'+k+'"'+(off?' disabled':'')+'><span class="settings-row-text"><b>'+name+'</b>'+(note?'<small>'+note+'</small>':'')+'</span><span class="settings-switch" aria-hidden="true"></span></button>';
// Auto-notes fills in full notes, so it's off (and says why) while Play uses corner and center marks
// (shown off while it's locked; the saved choice comes back with full notes)
const autoRow=(note=true)=>progress.prefs.marks?prefRow('auto','Auto-notes','Works with full notes.',true,false):prefRow('auto','Auto-notes',note?'Pencil in every possible digit for you.':'');
// Note style: full notes (the default) or corner and center marks, like Appearance
const settingsRadio=(action,name,checked)=>'<button role="radio" aria-checked="'+checked+'" tabindex="'+(checked?0:-1)+'" data-a="'+action+'">'+name+'</button>';
const marksStyleHtml=()=>'<div class="marks-style"><span class="marks-style-name" id="marks-style-name">Note style</span><div class="settings-seg marks-seg" role="radiogroup" aria-labelledby="marks-style-name">'+[['full','Full notes'],['marks','Corner & center']].map(([k,name])=>settingsRadio('set-marks:'+k,name,progress.prefs.marks===(k==='marks'))).join('')+'</div></div>';
const settingsChev='<svg class="settings-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5l4.5 4.5L6 12.5"/></svg>';
const feedbackOut='<svg class="settings-chev feedback-out" viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5L7.5 8.5M12 9.5v2.75c0 .7-.55 1.25-1.25 1.25h-7c-.7 0-1.25-.55-1.25-1.25v-7c0-.7.55-1.25 1.25-1.25H6.5"/></svg>';
function settingsMainHtml(){
 const P=progress.prefs,row=prefRow;
 const themes=[['light','Light'],['dark','Dark'],['auto','Match device']];
 // installing: the browser's own prompt where there is one (Android), or how to on an iPhone
 const install=installEvt?'<button class="settings-row" data-a="install"><span class="settings-row-text"><b>Install the app</b></span>'+settingsChev+'</button>'
  :isIOS&&!standalone()?'<div class="settings-row settings-row-tip"><span class="settings-row-text"><b>Install the app</b><small>Tap Share, then Add to Home Screen.</small></span></div>':'';
 return '<div class="settings-head"><h2 id="settings-title">Settings</h2><button class="settings-close" data-a="settings-close" aria-label="Close">×</button></div>'+
  '<div class="settings-group"><h3>Appearance</h3><div class="settings-seg" role="radiogroup" aria-label="Appearance">'+themes.map(([k,name])=>settingsRadio('set-theme:'+k,name,progress.theme===k)).join('')+'</div>'+
   '<div class="settings-rows settings-motion">'+(osReduceMotion.matches?row('motion','Motion','Off while your phone is set to reduce motion.',true,false):row('motion','Motion','Buttons bounce and boards animate.'))+'</div></div>'+
  '<div class="settings-group"><h3>In Play</h3>'+marksStyleHtml()+'<div class="settings-rows">'+row('timer','Show timer')+row('mistakes','Show mistakes','Wrong digits turn red and shake.')+
   autoRow()+row('match','Highlight matching digits','Tap a 5 to see every 5.')+row('peers','Highlight row, column and box')+'</div></div>'+
  '<div class="settings-group"><h3>Progress</h3><div class="settings-rows"><button class="settings-row" data-a="backup"><span class="settings-row-text"><b>Back up or move progress</b><small>Your progress is saved on this device only.</small></span>'+settingsChev+'</button>'+install+'</div></div>'+
  // Send feedback: its own group at the bottom, with an arrow out of a box (it opens the form in a new tab)
  '<div class="settings-group feedback-group"><div class="settings-rows"><a class="settings-row feedback-row" href="'+feedbackHref()+'" '+feedbackNewTab+'><span class="settings-row-text"><b>Send feedback</b><small>Tell us what confused you.</small><span class="sr"> (opens in a new tab)</span></span>'+feedbackOut+'</a>'+
   '<button class="settings-row about-row" data-a="about"><span class="settings-row-text"><b>About Gridschool</b></span>'+settingsChev+'</button></div></div>';
}
// The paste box with Restore (it asks before replacing anything), and how it went.
function restoreHtml(main=false){
 const B=backup,pend=B.pending;
 return '<textarea id="restore-input" class="backup-code" rows="3" placeholder="Paste a backup code" aria-label="Backup code to restore" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>'+
   (pend?'<div class="backup-confirm" role="alert"><p><b>Replace this device’s progress?</b> This device: '+masteredIn(progress)+' / '+N+' mastered. Backup: '+masteredIn(pend)+' / '+N+' mastered.</p><div class="backup-actions">'+btn('Yes, replace','restore-yes')+btn('Cancel','restore-no','secondary')+'</div></div>'
    :'<div class="backup-actions">'+btn('Restore','restore',main?'':'secondary')+'</div>')+
   (B.msg?'<p class="backup-msg'+(B.bad?' bad':'')+'" role="status">'+B.msg+'</p>':'');
}
// The welcome screen's "Restore your progress": just the paste box. Closing it goes back to the welcome screen.
const settingsRestoreHtml=()=>'<div class="settings-head"><h2 id="settings-title">Restore your progress</h2><button class="settings-close" data-a="settings-close" aria-label="Close">×</button></div>'+
 '<div class="settings-group"><p class="backup-lede">Paste the backup code from your other device.</p>'+restoreHtml(true)+'</div>';
// Backup: the code with Copy, and the paste box with Restore.
function settingsBackupHtml(){
 const B=backup;
 return '<div class="settings-head"><button class="settings-close settings-back" data-a="settings-main" aria-label="Back to settings"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg></button><h2 id="settings-title">Back up or move</h2><button class="settings-close" data-a="settings-close" aria-label="Close">×</button></div>'+
  '<div class="settings-group"><h3>Your code</h3><p class="backup-lede">Keep it in a note, or paste it on another device. It saves your lessons and settings. A puzzle you’re partway through stays on this device.</p>'+
   '<textarea class="backup-code" readonly rows="3" aria-label="Your backup code">'+(B.code||'Making your code…')+'</textarea>'+
   '<div class="backup-actions">'+btn(B.copied?'Copied ✓':'Copy code','backup-copy','',!B.code)+(navigator.share?btn('Share…','backup-share','secondary',!B.code):'')+'</div></div>'+
  '<div class="settings-group"><h3>Restore</h3>'+restoreHtml()+'</div>';
}
// About: who made Gridschool and why, in the maker's own words, with a LinkedIn link.
function settingsAboutHtml(){
 return '<div class="settings-head"><button class="settings-close settings-back" data-a="settings-main" aria-label="Back to settings"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg></button><h2 id="settings-title">About</h2><button class="settings-close" data-a="settings-close" aria-label="Close">×</button></div>'+
  '<div class="about-hi"><span class="about-avatar" aria-hidden="true">D</span><div><b>Hi, I’m Davelle.</b><small>College senior. I made Gridschool.</small></div></div>'+
  '<p class="about-why">It started as a project in my software development class, but it became a passion project because my partner and I are addicted to getting good at sudoku. I made it with them in mind, and for us to play and learn together.</p>'+
  '<div class="settings-rows"><a class="settings-row about-link" href="https://www.linkedin.com/in/davelleat/" '+feedbackNewTab+'><span class="settings-row-text"><b>Say hi</b><small>On LinkedIn</small><span class="sr"> (opens in a new tab)</span></span>'+feedbackOut+'</a></div>'+
  '<p class="about-foot">Gridschool · 2026</p>';
}
function settingsHtml(at){
 if(!settingsUi.open)return '';
 return '<div class="settings-scrim" data-a="settings-close"></div>'+
 '<section class="settings-sheet'+(settingsUi.view!=='main'?' settings-backup':'')+(settingsUi.view==='restore'?' settings-restore':'')+'" role="dialog" aria-modal="true" aria-labelledby="settings-title"'+at+'><div class="settings-grab" aria-hidden="true"></div>'+
  (settingsUi.view==='backup'?settingsBackupHtml():settingsUi.view==='about'?settingsAboutHtml():settingsUi.view==='restore'?settingsRestoreHtml():settingsMainHtml())+
 '</section>';
}
function settingsAction(id,param){
 if(id==='settings'){settingsUi.open=!settingsUi.open;settingsUi.view='main';settingsUi.focus=true;return true}
 // closing goes back to what opened it: the gear, or the welcome screen's restore link
 if(id==='settings-close'){if(!settingsUi.open)return false;settingsUi.back=settingsUi.view==='restore'?'#app .welcome-restore button':'';settingsUi.open=false;settingsUi.view='main';settingsUi.focus=true;return true}
 // the welcome screen's restore link: the paste box on its own
 if(id==='restore-open'){
  Object.assign(backup,{msg:'',bad:false,pending:null});
  settingsUi.open=true;settingsUi.view='restore';settingsUi.focus=true;
  return true;
 }
 // backup opens in the sheet from Settings, with a fresh code
 if(id==='backup'){
  Object.assign(backup,{code:'',msg:'',bad:false,pending:null,copied:false});
  settingsUi.open=true;settingsUi.view='backup';settingsUi.focus=true;
  makeBackupCode().then(c=>{backup.code=c;if(settingsUi.view==='backup')render()});
  return true;
 }
 if(id==='settings-main'){settingsUi.view='main';settingsUi.focus=true;return true}
 if(id==='about'){settingsUi.open=true;settingsUi.view='about';settingsUi.focus=true;return true}
 if(id==='set-theme'&&['auto','light','dark'].includes(param)){progress.theme=param;save();return true}
 if(id==='set-marks'&&['full','marks'].includes(param)){progress.prefs.marks=param==='marks';save();return true}
 if(id==='pref'&&param in progress.prefs){progress.prefs[param]=!progress.prefs[param];save();return true}
 return false;
}
// After a render: show the sheet, and move focus into it when it opens and back to the gear when it closes.
function renderSettings(){
 let at='';
 if(settingsUi.open){
  // desktop: a popover under the gear (its place is worked out from the gear on screen)
  const g=document.querySelector('header .settings-btn')?.getBoundingClientRect(),bar=document.querySelector('header .wrap')?.getBoundingClientRect();
  // Today and Learn on a laptop: the gear is at the foot of the left rail, so the popover opens beside the rail
  const rail=g&&bar&&document.documentElement.classList.contains('gs-tabs')&&bar.height>innerHeight/2;
  const vars=(rail?'--settings-top:'+Math.round(scrollY+16)+'px;--settings-right:'+Math.max(12,Math.round(document.documentElement.clientWidth-bar.right-16-400))+'px;--settings-max:'+Math.round(innerHeight-32)+'px;'
   :g&&bar?'--settings-top:'+Math.round(bar.bottom+scrollY+14)+'px;--settings-right:'+Math.max(12,Math.round(document.documentElement.clientWidth-bar.right))+'px;--settings-max:'+Math.max(320,Math.round(innerHeight-bar.bottom-30))+'px;':'')+
   // phones: Back up and About keep the main view's height, so the × and the back button don't jump between views
   ((settingsUi.view==='backup'||settingsUi.view==='about')&&settingsUi.mainH?'--settings-h:'+settingsUi.mainH+'px':'');
  at=vars?' style="'+vars+'"':'';
 }
 morph(settingsLayer,settingsHtml(at));
 const sheet=settingsLayer.querySelector('.settings-sheet');
 if(sheet&&settingsUi.shown!==settingsUi.view)sheet.scrollTop=0;
 if(sheet&&settingsUi.view==='main')settingsUi.mainH=sheet.offsetHeight;
 settingsUi.shown=settingsUi.open?settingsUi.view:'';
 document.documentElement.classList.toggle('settings-on',settingsUi.open);
 if(settingsUi.focus){settingsUi.focus=false;(settingsUi.open?settingsLayer.querySelector('.settings-close'):settingsUi.back&&document.querySelector(settingsUi.back)||document.querySelector('header .settings-btn'))?.focus({preventScroll:true})}
}
addEventListener('resize',()=>{if(settingsUi.open)renderSettings()});
// An open sheet (Settings, or one of Play's) keeps Tab and Shift+Tab inside it.
document.addEventListener('keydown',e=>{
 if(e.key!=='Tab')return;
 const box=settingsUi.open?settingsLayer.querySelector('.settings-sheet'):
  playLayer.querySelector('[role="dialog"]');
 if(!box||!tabActive())return;
 const f=[...box.querySelectorAll('button,[href],input,select,textarea,[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);
 if(!f.length)return;
 const first=f[0],last=f.at(-1),at=document.activeElement;
 if(!box.contains(at)){e.preventDefault();(e.shiftKey?last:first).focus();return}
 if(e.shiftKey&&at===first){e.preventDefault();last.focus()}
 else if(!e.shiftKey&&at===last){e.preventDefault();first.focus()}
});
