// Pip, the app's buddy: a sun-yellow sudoku square with a face. pipHtml(mood, size) returns it as inline SVG.
// Moods: wave, think, cheer, oops, nap. Same colors day and night. Decorative only: hidden from screen readers,
// never focusable. Its loops (bob, blink, hop, breathe, z's) run only while it is on screen and the page is showing;
// reduced motion (the phone's setting or Motion off in Settings, css .gs-still) stops them all (css/app.css "Pip").
'use strict';
const PIP_MOODS=['wave','think','cheer','oops','nap'];
const PIP_INK='#1c1838',PIP_PINK='#ff6fb1';

// The face: eyes, mouth, cheeks, plus brows and a sweat drop for oops. Drawn on a 100-wide body, eyes at y 48.
function pipFace(mood){
 const k=PIP_INK,cx=50,cy=48,ex=13,my=cy+15,line=(d,w)=>'<path d="'+d+'" stroke="'+k+'" stroke-width="'+w+'" fill="none" stroke-linecap="round"/>';
 let eyes;
 if(mood==='nap')eyes=line('M'+(cx-ex-6)+' '+cy+'q6 5 12 0M'+(cx+ex-6)+' '+cy+'q6 5 12 0',4);
 else if(mood==='cheer')eyes=line('M'+(cx-ex-7)+' '+(cy+2)+'q7 -9 14 0M'+(cx+ex-7)+' '+(cy+2)+'q7 -9 14 0',4.5);
 else{
  const dx=mood==='think'?3:0,dy=mood==='think'?-3:0,ry=mood==='oops'?6.5:8;
  eyes='<g class="pip-eyes">'+[-1,1].map(side=>{const x=cx+side*ex;
   return '<ellipse cx="'+(x+dx)+'" cy="'+(cy+dy)+'" rx="6" ry="'+ry+'" fill="'+k+'"/><circle cx="'+(x+dx+2)+'" cy="'+(cy+dy-3)+'" r="2.2" fill="#fff"/>'}).join('')+'</g>';
  if(mood==='oops')eyes+='<path d="M'+(cx-ex-7)+' '+(cy-13)+'l11 3M'+(cx+ex+7)+' '+(cy-13)+'l-11 3" stroke="'+k+'" stroke-width="3.5" stroke-linecap="round"/>';
 }
 const mouth={
  wave:line('M'+(cx-9)+' '+(my-2)+'q9 9 18 0',4.5),
  cheer:'<path d="M'+(cx-13)+' '+(my-4)+'q13 20 26 0z" fill="'+k+'"/><path d="M'+(cx-6)+' '+(my+3)+'q6 5 12 0" fill="'+PIP_PINK+'"/>',
  think:'<ellipse cx="'+(cx+7)+'" cy="'+my+'" rx="4" ry="3.4" fill="'+k+'"/>',
  oops:line('M'+(cx-10)+' '+(my+1)+'q5 -6 10 0t10 0',4),
  nap:line('M'+(cx-6)+' '+my+'q6 3 12 0',4),
 }[mood];
 const cheeks='<ellipse cx="'+(cx-25)+'" cy="'+(cy+13)+'" rx="7" ry="4.5" fill="'+PIP_PINK+'" opacity=".75"/><ellipse cx="'+(cx+25)+'" cy="'+(cy+13)+'" rx="7" ry="4.5" fill="'+PIP_PINK+'" opacity=".75"/>';
 const sweat=mood==='oops'?'<path d="M'+(cx+33)+' '+(cy-20)+'q-5 8 0 10q5 -2 0 -10z" fill="#7fc4ff" stroke="'+k+'" stroke-width="1.5"/>':'';
 return cheeks+eyes+mouth+sweat;
}
// Arms: round strokes from the two shoulders, posed by mood, drawn behind the body
function pipArms(mood,color){
 const L=(x1,y1,x2,y2)=>'<path d="M'+x1+' '+y1+'L'+x2+' '+y2+'" stroke="'+color+'" stroke-width="9" stroke-linecap="round" fill="none"/>';
 if(mood==='cheer')return L(14,58,3,34)+L(86,58,97,34);
 if(mood==='wave')return L(14,58,8,72)+L(86,58,98,36);
 if(mood==='think')return L(14,58,8,72)+'<path d="M86 58Q92 76 70 78" stroke="'+color+'" stroke-width="9" stroke-linecap="round" fill="none"/>';
 if(mood==='oops')return L(14,58,0,52)+L(86,58,100,52);
 return '';
}
// size: the width in px (the height is 1.1 times it). cls: the spot's own class, for placing it.
function pipHtml(mood='wave',size=50,cls=''){
 const m=PIP_MOODS.includes(mood)?mood:'wave',c='#ffcd2e',d='#d9a400';
 const zz=m==='nap'?'<g class="pip-zz" font-family="Gabarito, sans-serif" font-weight="900" fill="currentColor"><text x="80" y="20" font-size="18">z</text><text x="92" y="4" font-size="13">z</text></g>':'';
 return '<span class="pip pip-'+m+(cls?' '+cls:'')+'" style="--pip:'+size+'px" aria-hidden="true" data-mood="'+m+'">'+
  '<svg viewBox="0 -8 100 118" focusable="false"><ellipse cx="50" cy="105" rx="30" ry="4.5" fill="#000" opacity=".16"/><g class="pip-body">'+pipArms(m,d)+
  '<rect x="31" y="92" width="12" height="11" rx="5" fill="'+d+'"/><rect x="57" y="92" width="12" height="11" rx="5" fill="'+d+'"/>'+
  '<path d="M50 16l5-12" stroke="'+d+'" stroke-width="4" stroke-linecap="round"/><circle cx="56" cy="4" r="5.5" fill="'+PIP_PINK+'"/>'+
  '<rect x="10" y="20" width="80" height="78" rx="26" fill="'+d+'"/><rect x="10" y="14" width="80" height="78" rx="26" fill="'+c+'"/>'+
  '<rect x="18" y="20" width="22" height="8" rx="4" fill="#fff" opacity=".45"/>'+pipFace(m)+'</g>'+zz+'</svg></span>';
}

// Loops only while seen: each Pip's animations pause when it scrolls out of view or the page is hidden. The page
// re-renders by morphing (attributes are rewritten), so the state lives here, not in a class. pipWatch() runs after
// every render (js/app.js) to pick up new Pips and pause any new animations of an unseen one.
const pipSeen=new Map();
const pipObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(es=>{for(const e of es){pipSeen.set(e.target,e.isIntersecting);pipPlay(e.target)}}):null;
function pipPlay(el){
 const on=pipSeen.get(el)!==false&&!document.hidden;
 for(const a of el.getAnimations({subtree:true}))if(on?a.playState==='paused':a.playState==='running')on?a.play():a.pause();
}
function pipWatch(){
 // forget the ones a render took away
 for(const el of pipSeen.keys())if(!el.isConnected){pipObserver?.unobserve(el);pipSeen.delete(el)}
 for(const el of document.querySelectorAll('.pip')){
  if(!pipSeen.has(el)){pipSeen.set(el,true);pipObserver?.observe(el)}
  pipPlay(el);
 }
}
document.addEventListener('visibilitychange',pipWatch);
// Round 4's hook: Today (wave, 96, beside its bubble) and the Learn path's Up next card draw Pip through gsPip.
window.gsPip=(mood,size)=>pipHtml(mood,size,'pip-home');
