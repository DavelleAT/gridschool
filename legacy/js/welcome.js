// Welcome and onboarding (vision 2 Round 7): the Welcome page, Pick a start, First pattern, and the All caught up
// page for Keep sharp. One page ('welcome') with three steps; nothing here is saved until you finish, so a reload
// starts again at Welcome. Old saves never see it (progress.welcomed). Loaded after settings.js, before app.js.
'use strict';
// step: 'hi' (Welcome), 'pick' (Pick a start), 'first' (First pattern). pick: what the cards chose.
const onboard={step:'hi',pick:'new'};
// The three starts, each to a place the app already has: the first lesson, the Learn path, or Play.
const ONBOARD_PICKS=[
 {k:'new',name:'I’m new to sudoku',sub:'Start with the basics',c:3,icon:()=>glyphSvg(S.SCAN)},
 {k:'basics',name:'I know the basics',sub:'Pick a skill on the path',c:4,icon:()=>HOME_ICONS.learn},
 {k:'play',name:'I just want to play',sub:'A puzzle with a coach',c:5,icon:()=>HOME_ICONS.play},
];
const WL_ICONS={
 back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
 check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
 star:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.8l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.6l-5.6 3.2 1.3-6.2L3 9.3l6.3-.7z"/></svg>',
};
// The steps' dots (Pick a start is the 2nd of 3)
const onboardDots=n=>'<div class="wl-dots" aria-hidden="true">'+[0,1,2].map(k=>'<i class="'+(k<n?'wl-dot-done':k===n?'wl-dot-on':'')+'"></i>').join('')+'</div>';
const onboardTop=(n,back,right='')=>'<div class="wl-top"><button class="wl-icon-btn" data-a="'+back+'" aria-label="Back">'+WL_ICONS.back+'</button>'+onboardDots(n)+'<div class="wl-top-end">'+right+'</div></div>';

/* ---------- Welcome ---------- */
// Five number stickers pop in 80 ms apart, then float (css: .wl-sticker); Pip waves in the middle.
const WL_STICKERS=[[7,'sun'],[3,'mint'],[9,'tang'],[4,'pink'],[1,'blue']];
function welcomeHiHtml(){
 return '<section class="wl-page wl-hi" data-key="wl-hi" aria-labelledby="wl-title">'+
  '<h1 class="wl-word" id="wl-title"><span class="wl-word-a">grid</span><span class="wl-word-b">school</span></h1>'+
  '<div class="wl-stage" aria-hidden="true">'+WL_STICKERS.map(([n,c],k)=>'<span class="wl-sticker wl-st'+(k+1)+'" style="--c:var(--'+c+');--cd:var(--'+c+'-d);--d:'+(80+k*80)+'ms"><b>'+n+'</b></span>').join('')+
   '<span class="wl-pip">'+pipHtml('wave',220)+'</span></div>'+
  '<div class="wl-copy"><p class="wl-lead">Get better at sudoku, one pattern at a time.</p>'+
   '<p class="wl-sub">Short lessons, little puzzles, and me. I always have a hint.</p></div>'+
  '<div class="wl-actions"><button class="button wl-btn wl-btn-sun" data-a="onboard-go">Let’s go</button>'+
   '<button class="button wl-btn wl-btn-ghost wl-restore" data-a="restore-open" aria-haspopup="dialog">Restore your progress</button></div>'+
 '</section>';
}

/* ---------- Pick a start ---------- */
function welcomePickHtml(){
 return '<section class="wl-page wl-pick" data-key="wl-pick" aria-labelledby="wl-pick-title">'+
  onboardTop(1,'onboard-back','<button class="wl-skip" data-a="welcome-skip">Skip</button>')+
  '<div class="wl-pip-say"><span class="wl-pip-think">'+pipHtml('think',84)+'</span><p class="wl-bubble">So I know where to start you.</p></div>'+
  '<h1 class="wl-h" id="wl-pick-title">How do you play now?</h1>'+
  '<div class="wl-opts" role="radiogroup" aria-labelledby="wl-pick-title">'+ONBOARD_PICKS.map((o,k)=>{const on=onboard.pick===o.k;
   return '<button class="wl-opt'+(on?' wl-opt-on':'')+'" role="radio" aria-checked="'+on+'" tabindex="'+(on?0:-1)+'" data-a="onboard-pick:'+o.k+'" style="--c:var(--c'+o.c+');--cd:var(--c'+o.c+'-d);--on:var(--on-c'+o.c+');--d:'+(100+k*60)+'ms">'+
    '<span class="wl-opt-tile" aria-hidden="true">'+o.icon()+'</span><span class="wl-opt-text"><b>'+o.name+'</b><small>'+o.sub+'</small></span><span class="wl-opt-radio" aria-hidden="true">'+(on?WL_ICONS.check:'')+'</span></button>'}).join('')+
  '</div>'+
  '<div class="wl-actions wl-actions-end"><button class="button wl-btn wl-btn-grape" data-a="onboard-next">Next</button></div>'+
 '</section>';
}

/* ---------- First pattern ---------- */
// A board from the Scanning lesson's catalog (checked with the engine: one solution). Where does 7 go in the 4th
// row? R4C5. The row's other two empty squares already see a 7: R4C6 in its column (R8C6), R4C9 in its box (R5C7).
const FIRST={b:'400500910500700000901200060364800250219456738708002040197345000843627090605000473',cell:31,d:7,
 sees:[[32,68,'column'],[35,42,'box']]};
const first={state:'open',tap:-1,cursor:-1,msg:''};
function firstReset(){Object.assign(first,{state:'open',tap:-1,cursor:-1,msg:''})}
// a tap answers straight away: the right square, or why another one can't be it (never the answer)
function firstTap(i){
 if(first.state==='right')return;
 first.cursor=i;first.tap=i;
 const r=Math.floor(FIRST.cell/9),b=FIRST.b;
 if(i===FIRST.cell){first.state='right';first.msg='';return}
 first.state='wrong';
 const s=FIRST.sees.find(x=>x[0]===i);
 first.msg=s?'That square already sees a '+FIRST.d+' in its '+s[2]+'. Try another one.'
  :b[i]!=='0'?'That square already has a digit. Look for an empty one in the 4th row.'
  :Math.floor(i/9)!==r?'Look in the 4th row, the one in the blue band.':'Try another one.';
}
function welcomeFirstHtml(){
 const b=[...FIRST.b].map(Number),right=first.state==='right';
 const v=blankView(right?b.map((n,i)=>i===FIRST.cell?FIRST.d:n):b,emptyNotes());
 v.given=b;v.outline=[Math.floor(FIRST.cell/9)];
 // right: the answer pops green, the blocked squares go tomato, dotted tomato lines run from each blocking 7 (the
 // board's own Scanning lines)
 if(right){v.answer.add(FIRST.cell);v.pop=FIRST.cell;FIRST.sees.forEach(([i,from])=>{v.ruled.add(i);v.links.push([from,i])})}
 else if(first.state==='wrong'&&first.tap>=0)v.bad.add(first.tap);
 const board=boardHtml(v,{task:{cursor:first.cursor>=0?first.cursor:FIRST.cell-4},legend:false,cls:'wl-first-board'});
 const brief='<section class="panel lesson practice-brief task-card wl-first-card" id="task-card"><div class="eyebrow">Your first pattern</div><p class="prompt">Where does <em class="q-ask">'+FIRST.d+'</em> go in the 4th row?</p>'+
  // the line keeps its room once answered, so the board never moves under your finger
  '<p class="wl-first-how"'+(right?' aria-hidden="true" style="visibility:hidden"':'')+'>Tap its square.</p></section>';
 const fb=right?'<div class="notice good" role="status">'+confettiHtml(7)+'<div class="pf-head"><strong>Right! That’s it.</strong></div><p>The other empty squares in that row already see a '+FIRST.d+'. That trick is called scanning, and you just did it.</p></div>'
  :first.state==='wrong'?'<div class="notice try" role="status"><div class="pf-head"><strong>Not quite</strong></div><p>'+first.msg+'</p></div>':'';
 const panel=fb?'<div class="q-fb"><span class="q-fb-pip" aria-hidden="true">'+pipHtml(right?'cheer':'oops',52,'pip-panel')+'</span><div class="q-fb-in">'+fb+'</div></div>':'';
 const resp='<section class="panel lesson practice-response'+(panel?'':' practice-response-empty')+'">'+panel+'</section>';
 const bar=qbarHtml({back:'onboard-back',backLabel:'Back',main:right?btn('Keep going','onboard-done'):btn('Skip','onboard-done','secondary')});
 // the top row and the studio sit straight in #app, so the laptop's two panes (css/v2-board.css) lay them out
 return onboardTop(2,'onboard-back')+'<div class="studio practice q-screen wl-first" data-key="wl-first">'+brief+'<div class="board-wrap practice-board">'+board+'</div>'+resp+bar+'</div>';
}

function welcomeHtml(){
 if(onboard.step==='pick')return welcomePickHtml();
 if(onboard.step==='first')return welcomeFirstHtml();
 return welcomeHiHtml();
}
// After a render: the page's class (the header steps aside, Welcome fills the window with color) and the browser bar
function welcomeAfter(){
 const root=document.documentElement,on=page==='welcome';
 root.classList.toggle('gs-onboard',on);
 root.classList.toggle('gs-wl-hi',on&&onboard.step==='hi');
 if(on&&onboard.step==='hi')for(const m of document.querySelectorAll('meta[name="theme-color"]'))m.content=root.dataset.theme==='dark'?'#15122c':'#7b4cff';
}
// Finish onboarding: saved as welcomed, then the place the pick named
function onboardFinish(){
 progress.welcomed=true;save();
 const k=onboard.pick;onboard.step='hi';firstReset();
 if(k==='play'){page='play';session=null;playEnter();return}
 if(k==='new'){page='home';recordNavigation();openLesson(S.SCAN)}else{page='learn';session=null}
}
function onboardAction(id,param){
 if(id==='onboard-go'){onboard.step='pick';return true}
 if(id==='onboard-pick'&&ONBOARD_PICKS.some(o=>o.k===param)){onboard.pick=param;return true}
 if(id==='onboard-next'){if(onboard.pick==='play'){onboardFinish();return true}onboard.step='first';firstReset();return true}
 if(id==='onboard-back'){onboard.step=onboard.step==='first'?'pick':'hi';firstReset();return true}
 if(id==='onboard-done'){onboardFinish();return true}
 // Skip (on Pick a start): Today, as "Look around first" did
 if(id==='welcome-skip'){progress.welcomed=true;save();onboard.step='hi';firstReset();page='home';session=null;return true}
 return false;
}

/* ---------- All caught up (Keep sharp) ---------- */
// Keep sharp with nothing due and today's round already done: Pip naps on a blue cushion. Decided when Keep sharp
// opens (openKeep), so answering a board never swaps the page under you. "Keep sharp anyway" (once every skill is
// learned there's nothing new to learn) opens the boards for this visit.
let keepRest=false;
const keepCaughtUp=()=>keepSkills().length>0&&!dueTechs().length&&didToday('keep');
function caughtUpHtml(){
 const learn=!allMastered();
 return spotHeadHtml(-1,{mixed:true,note:KEEP_NOTE})+keepRestHtml({title:'All caught up',text:'Nothing’s fading yet. I’ll have a few for you tomorrow.',
  actions:'<button class="button wl-btn wl-btn-blue" data-a="play">Play a puzzle instead</button>'+
   (learn?'<button class="button wl-btn wl-btn-soft" data-a="learn">Learn something new</button>':'<button class="button wl-btn wl-btn-soft" data-a="keep-anyway">Keep sharp anyway</button>')});
}
// Keep sharp at rest (All caught up, or nothing to practice yet): Pip asleep on the blue cushion, a title, a line
// and the buttons, under Keep sharp's own header
function keepRestHtml({title,text,actions}){
 return '<section class="wl-rest" data-key="wl-rest" aria-labelledby="wl-rest-title">'+
   '<div class="wl-rest-art" aria-hidden="true"><span class="wl-rest-cushion"></span><span class="wl-rest-pip">'+pipHtml('nap',140)+'</span>'+
    '<span class="wl-rest-star wl-rest-star-a">'+WL_ICONS.star+'</span><span class="wl-rest-star wl-rest-star-b">'+WL_ICONS.star+'</span></div>'+
   '<h2 class="wl-rest-title" id="wl-rest-title">'+title+'</h2>'+
   '<p class="wl-rest-text">'+text+'</p>'+
   '<div class="wl-actions wl-rest-actions">'+actions+'</div>'+
  '</section>';
}
