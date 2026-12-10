// Progress: versioned storage, migration of old saves, practice days and when a skill is due in Keep sharp.
'use strict';
/* ============================================================
   Progress, versioned storage, safe migration
   ============================================================ */
// Storage keys keep the app's first name so nobody loses progress after the rename.
const STORE='stillgrid-training',OLD_STORE='stillgrid-training-v1',VERSION=7;
const ATTEMPT_LIMIT=60,APPLY_DONE_LIMIT=30,RECENT_BOARD_LIMIT=10,DAY_HISTORY_LIMIT=400;
// Lessons are saved by technique id (v4+), so adding a technique anywhere in T leaves everyone's progress in place.
// Saves before v4 listed lessons by position, in this order. Never edit this list: it is how old saves are read.
const V3_ORDER=['scan','notes','nakedsingle','hiddensingle','elim','nakedsubset','hiddensubset','pointing','boxline','xwing','swordfish','xywing','together'];
const IDS=T.map(x=>x.id),tIndex=id=>IDS.indexOf(id);
// A board key names one board of one lesson's pool: 'xwing:drill:4'. Before v4 it was '9drill4'.
const boardKey=(t,k,i)=>IDS[t]+':'+k+':'+i;
const oldBoardKey=x=>{const m=/^(\d+)([a-z]+)(\d+)$/.exec(x);return m&&V3_ORDER[m[1]]?V3_ORDER[m[1]]+':'+m[2]+':'+m[3]:x};
const freshLesson=()=>({stage:'learn',step:0,attempts:[],mastered:false,applied:false,passed:false,seen:false,recent:[]});
const freshKeep=()=>({n:0,id:'',sn:-1,streak:0});
// Settings (one set for the whole app) and Play: the difficulty and mode, how many puzzles each difficulty has
// started (n, so a new puzzle is the next one not played yet), which of them is open (cur) and whether the
// press-and-hold tip has done its job.
// motion: animations on (the default); the phone's reduce-motion setting turns them off whatever this says
// sound: the Sounds switch (off by default); bigText: Text size Bigger (the type scale); shapes: Color-blind shapes,
// a small shape on right and wrong squares (off by default, vision 2 Round 7)
const freshPrefs=()=>({timer:true,mistakes:true,haptics:true,auto:false,match:true,peers:true,marks:false,motion:true,sound:false,bigText:false,shapes:false});
const freshPlay=()=>({level:0,mode:'coach',n:[0,0,0,0],cur:[-1,-1,-1,-1],tip:false});
// How many boards showed the "Tap its squares, then Check." line, per place (Spot practice, Keep sharp, Practice
// rounds): it shows on the first HOW_BOARDS only.
const HOW_BOARDS=3,freshHow=()=>({spot:0,keep:0,drill:0});
// theme: 'light', 'dark', or 'auto' to follow the device (the default for a new install; a save from before keeps
// what it had, and a save with none, or a junk one, is light as it always was)
// where: the page you were on (home, play, lesson or keep), so a reload opens it again
// streak: the kind streak (Today's chip and week strip), new in vision 2 and saved apart from the old days list, so
// every older save starts it at 0. days: the days you practiced, in order; did: for each recent practice day, what
// you finished that day (Today's three ticks), so going back to a day (a clock change, travel) finds its ticks.
const freshStreak=()=>({days:[],did:{}});
const freshProgress=()=>({v:VERSION,theme:'auto',prefs:freshPrefs(),play:freshPlay(),lessons:T.map(freshLesson),days:[],last:null,sessions:{},welcomed:false,folded:[],keep:freshKeep(),how:freshHow(),where:'home',streak:freshStreak()});
/* The kind streak counts the days you practiced. A day off is a rest day, and up to two rest days in a row never
   break it; the third day off in a row ends it (the next practice day starts a new one). Today doesn't count
   against you before it's over. Days are local dates, 'YYYY-MM-DD'. */
const REST_DAYS=2,STREAK_DAY_LIMIT=400,STREAK_DID_LIMIT=60,STREAK_KINDS=['lesson','spot','keep','play'];
const dayNum=x=>Date.UTC(+x.slice(0,4),+x.slice(5,7)-1,+x.slice(8,10))/86400000;
// a real calendar date (no Feb 30, no month 13); dates ahead of the clock are kept for when it catches up
const isDayKey=x=>{
 if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;
 const d=new Date(dayNum(x)*86400000);return d.toISOString().slice(0,10)===x;
};
const localDay=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const dayShift=(d,n)=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()+n);return x};
// past the history limit, drop the oldest days, but never the run the streak is on now (it can grow past 400)
function trimDays(days){
 if(days.length<=STREAK_DAY_LIMIT)return days;
 let i=days.length-1;
 while(i>0&&dayNum(days[i])-dayNum(days[i-1])-1<=REST_DAYS)i--;
 return days.slice(Math.min(i,days.length-STREAK_DAY_LIMIT));
}
// what was done on each day: only practice days, only known kinds, the most recent STREAK_DID_LIMIT days
function trimDid(did,days){
 const has=new Set(days),out={};
 for(const day of Object.keys(did).filter(d=>has.has(d)).sort().slice(-STREAK_DID_LIMIT)){
  const k=[...new Set(did[day].filter(x=>STREAK_KINDS.includes(x)))];if(k.length)out[day]=k;
 }
 return out;
}
function sanitizeStreak(q){
 const s=freshStreak();if(!q||typeof q!=='object'||Array.isArray(q))return s;
 if(Array.isArray(q.days))s.days=trimDays([...new Set(q.days.filter(isDayKey))].sort());
 const d=q.did,raw={};
 // Round 4's first saves kept one day: {day, k}
 if(d&&typeof d==='object'&&!Array.isArray(d)){
  if('day' in d||'k' in d){if(isDayKey(d.day)&&Array.isArray(d.k))raw[d.day]=d.k}
  else for(const [day,k] of Object.entries(d))if(isDayKey(day)&&Array.isArray(k))raw[day]=k;
 }
 s.did=trimDid(raw,s.days);
 return s;
}
const firstDay=days=>days.reduce((a,b)=>a<b?a:b,days[0]||'');
// the streak on a given day: practice days back from today (or yesterday, if today has none yet), through rest days
function kindStreakOf(p,now=new Date()){
 const has=new Set(p.streak?.days||[]),first=firstDay(p.streak?.days||[]);if(!first)return 0;
 let d=has.has(localDay(now))?now:dayShift(now,-1),count=0,off=0;
 while(localDay(d)>=first){
  if(has.has(localDay(d))){count++;off=0}else if(++off>REST_DAYS)break;
  d=dayShift(d,-1);
 }
 return count;
}
// This week, Monday to Sunday: each day practiced ('on'), a rest day inside a streak ('rest'), a day off that isn't
// one ('off'), today ('today', with done when practiced) or still to come ('later').
function weekOf(p,now=new Date()){
 const days=p.streak?.days||[],has=new Set(days),first=firstDay(days),today=localDay(now),monday=dayShift(now,-((now.getDay()+6)%7));
 // a past day off is a rest day when its run of days off has practice before it and is at most REST_DAYS long
 // (a run still open up to today counts what it has so far)
 const rest=d=>{
  let a=0,b=0;
  for(;;){const x=localDay(dayShift(d,-(a+1)));if(has.has(x))break;if(x<first||a>=REST_DAYS)return false;a++}
  for(;;){const x=localDay(dayShift(d,b+1));if(x>=today||has.has(x))break;if(b>=REST_DAYS)return false;b++}
  return a+b+1<=REST_DAYS;
 };
 return Array.from({length:7},(_,k)=>{
  const d=dayShift(monday,k),key=localDay(d),done=has.has(key);
  return {key,st:key===today?'today':key>today?'later':done?'on':first&&key>first&&rest(d)?'rest':'off',done};
 });
}
function sanitizePlay(q){
 const p=freshPlay();if(!q||typeof q!=='object')return p;
 if([0,1,2,3].includes(q.level))p.level=q.level;
 if(q.mode==='free')p.mode='free';
 const nat=v=>Number.isInteger(v)&&v>=0?Math.min(v,1e6):0;
 if(Array.isArray(q.n))p.n=p.n.map((_,l)=>nat(q.n[l]));
 if(Array.isArray(q.cur))p.cur=p.cur.map((_,l)=>Number.isInteger(q.cur[l])&&q.cur[l]>=0&&q.cur[l]<p.n[l]?q.cur[l]:-1);
 p.tip=q.tip===true;
 return p;
}
// v3 drill sessions: key 'drill:9:drill' and lesson positions inside become ids.
function migrateSessions(o){
 const out={},task=x=>{if(!x)return x;const {t,...src}=x.src;return {...x,src:{...src,id:V3_ORDER[t]}}};
 for(const [k,v] of Object.entries(o)){
  const m=/^drill:(\d+):(\w+)$/.exec(k);
  if(!m){out[k]=v;continue}
  try{if(V3_ORDER[m[1]])out['drill:'+V3_ORDER[m[1]]+':'+m[2]]={...v,plan:v.plan.map(([t,kind])=>[V3_ORDER[t],kind]),used:v.used.map(oldBoardKey),hist:v.hist.map(task),cur:task(v.cur)}}catch{/* Skip this malformed legacy session and continue migrating the rest. */}
 }
 return out;
}
// A Spot practice board answered before a reload (saved so it shows answered again), if it is board n: cleaned up.
// find marks an answer to a Find question (every board has its pattern). Answers without it are from before: their
// yes (0 for a "No") and 'wrong' say whether spot.js skips them, so the save version stays the same. h names the
// board it was answered on (spot.js skips an answer whose board has changed since).
function spotAnswer(a,n){
 if(!(a&&typeof a==='object'&&a.n===n&&[1,2,3].includes(a.lv)&&['right','wrong','shown','open'].includes(a.st)&&Array.isArray(a.sel)))return null;
 const nat=v=>Number.isInteger(v)&&v>=0?v:0;
 return {n:a.n,lv:a.lv,yes:a.yes===0||a.yes===1?a.yes:null,sel:a.sel.filter(i=>Number.isInteger(i)&&i>=0&&i<81).slice(0,81),st:a.st,...(a.st==='open'&&a.correction===true?{correction:true}:{}),hint:nat(a.hint)>3?3:nat(a.hint),tries:Math.min(nat(a.tries),99),counted:!!a.counted,broke:!!a.broke,up:[2,3].includes(a.up)?a.up:0,...(a.find===true?{find:true}:{}),...(typeof a.h==='string'&&a.h.length<16?{h:a.h}:{})};
}
// Use it puzzles replaced when X-Wing moved before Skyscraper: old board key to the key of the board in its place.
// A solve of the old board counts for the new one; an unfinished old one is dropped (that board is gone).
const APPLY_SWAPS={xwing:{'1fhmkv1':'svlgk3'},colouring:{'1k17m7f':'1cp8wft',ou068f:'1wu6lr1','1bw8fkw':'192hgte'},er:{nyyluu:'1a9umpx'}};
// In memory, progress.lessons is an array lined up with T. On disk and in backup codes it is an object keyed by id.
function sanitize(raw){
 const p=freshProgress();
 if(!raw||typeof raw!=='object')return p;
 p.theme='light';
 const byId=raw.v>=4&&raw.lessons&&typeof raw.lessons==='object'&&!Array.isArray(raw.lessons);
 // Light is the default from v7. Before that "match device" was the default nobody chose, so an 'auto' from an
 // older save becomes light; light and dark stay as they are. Two saves were called v6: the Play side's already had
 // light as the default (its 'auto' was chosen), the Learn side's didn't. The Learn side's is the one with the
 // tap-and-Check counts (how) or a Spot board's logged mark, so those fields, not the number, decide.
 const learnV6=raw.v===6&&(raw.how&&typeof raw.how==='object'||!!raw.lessons&&typeof raw.lessons==='object'&&Object.values(raw.lessons).some(s=>s&&Number.isInteger(s.spot?.logged)));
 if(raw.theme==='dark'||raw.theme==='light'||raw.theme==='auto'&&(raw.v>=7||raw.v===6&&!learnV6))p.theme=raw.theme;
 if(raw.prefs&&typeof raw.prefs==='object')for(const k in p.prefs)if(typeof raw.prefs[k]==='boolean')p.prefs[k]=raw.prefs[k];
 p.play=sanitizePlay(raw.play);
 if(['home','learn','play','lesson','keep'].includes(raw.where))p.where=raw.where;
 if(Array.isArray(raw.folded))p.folded=raw.folded.filter(x=>GROUPS.some(g=>g[0]===x));
 if(Array.isArray(raw.days))p.days=raw.days.filter(d=>typeof d==='string').slice(-DAY_HISTORY_LIMIT);
 const src={};
 if(byId){for(const id of IDS)if(Object.hasOwn(raw.lessons,id))src[id]=raw.lessons[id]}
 else (Array.isArray(raw.lessons)?raw.lessons:Array.isArray(raw.stats)?raw.stats:[]).forEach((s,k)=>{if(V3_ORDER[k])src[V3_ORDER[k]]=s});
 T.forEach((x,k)=>{
  const s=src[x.id];
  if(!s||typeof s!=='object')return;
  const L=p.lessons[k];
  // the mastery round is gone: a clean Practice round counts instead, so a save on it opens Practice
  if(['learn','drill','apply','spot'].includes(s.stage)||s.stage==='done'&&s.mastered)L.stage=s.stage;else if(s.stage==='mastery')L.stage='drill';
  // the lesson path: walkthrough seen to the end, a Practice round finished, the warm-up done (kept only once set)
  for(const k of ['learned','drilled','warm'])if(s[k])L[k]=true;
  // Spot practice: level (1-3), best level reached, streak, and where the board stream is
  if(s.spot&&typeof s.spot==='object'){const q=s.spot,lv=v=>[1,2,3].includes(v)?v:1,nat=v=>Number.isInteger(v)&&v>=0?v:0;L.spot={level:lv(q.level),best:Math.max(lv(q.level),lv(q.best)),streak:Math.min(nat(q.streak),999),n:nat(q.n),prev:typeof q.prev==='string'?q.prev.slice(0,60):'',spent:Number.isInteger(q.spent)?q.spent:-1};
   // boards right first time, no hint (naked singles' Spot practice ends after two)
   if(nat(q.got))L.spot.got=Math.min(nat(q.got),9999);
   // the fastest board right first time, no hint, in seconds (the timer ring's "Your best", vision 2)
   if(nat(q.fast))L.spot.fast=Math.min(nat(q.fast),3600);
   // the last board shown, and where (Spot practice or Keep sharp), so the other one doesn't show it again
   const sn=q.seen;if(sn&&typeof sn==='object'&&Number.isInteger(sn.n)&&['spot','keep'].includes(sn.by)&&[1,2,3].includes(sn.lv)){
    const hint=Math.min(nat(sn.hint),3);
    L.spot.seen={n:sn.n,by:sn.by,lv:sn.lv,...(hint?{hint}:{})};
   }
   // the last board whose first answer went into attempts (Learn side's v6, and v7+), so a board is only counted once
   if(Number.isInteger(q.logged))L.spot.logged=q.logged;
   // the board on screen, if it was answered before a reload (shown answered again, not answered twice)
   const a=spotAnswer(q.ans,L.spot.n);if(a)L.spot.ans=a}
  if(Number.isInteger(s.step)&&raw.v>=3)L.step=Math.max(0,s.step);
  if(Number.isSafeInteger(s.watchFrame)&&s.watchFrame>0)L.watchFrame=s.watchFrame;
  if(typeof s.watchStep==='string'&&/^[a-z0-9-]{1,48}$/.test(s.watchStep))L.watchStep=s.watchStep;
  // saves from before the lesson path (v3, v4): step 0 was the walkthrough and steps 1 and on its examples, three
  // of each. Past step 0 means the walkthrough was seen, so Learn is done; the warm-up (shorter now) starts again.
  if(raw.v<5&&L.step>0){L.learned=true;L.step=1}
  if(Array.isArray(s.attempts))L.attempts=s.attempts.filter(a=>a&&typeof a.time==='number').map(a=>({ok:!!a.ok,time:a.time})).slice(-ATTEMPT_LIMIT);
  if(Array.isArray(s.recent))L.recent=s.recent.filter(x=>typeof x==='string').map(oldBoardKey).slice(-RECENT_BOARD_LIMIT);
  if(Number.isInteger(s.applyIdx)&&s.applyIdx>=0)L.applyIdx=s.applyIdx;
  // Apply puzzles solved, one entry per board (see applyKey)
  if(Array.isArray(s.applyDone)){const sw=APPLY_SWAPS[x.id]||{},d=[...new Set(s.applyDone.filter(y=>typeof y==='string'&&y.length<16).map(y=>Object.hasOwn(sw,y)?sw[y]:y))].slice(-APPLY_DONE_LIMIT);if(d.length)L.applyDone=d}
  L.mastered=!!s.mastered;L.applied=!!s.applied;if(L.mastered&&s.cheer===true)L.cheer=true;L.passed=!!(s.passed||s.mastered);L.seen=!!(s.seen||s.visited||s.step||L.attempts.length);
 });
 const last=raw.last&&typeof raw.last==='object'?(byId?tIndex(raw.last.id):tIndex(V3_ORDER[raw.last.t])):tIndex(V3_ORDER[raw.lastLesson]);
 if(last>=0)p.last={t:last};
 // up: Up next, the last skill opened that wasn't learned yet (Spot practice on a learned skill doesn't move it)
 const up=byId&&raw.last&&typeof raw.last==='object'?tIndex(raw.last.up):-1;
 if(last>=0&&up>=0)p.last.up=up;
 if(raw.sessions&&typeof raw.sessions==='object'&&!Array.isArray(raw.sessions)){if(raw.v>=4)p.sessions=raw.sessions;else if(raw.v===3)p.sessions=migrateSessions(raw.sessions)}
 // games from the old free play library (keys like 'coach:0:1'): that library is gone, so they can't be resumed;
 // mastery rounds are gone too (a clean Practice round counts instead)
 for(const k of Object.keys(p.sessions))if(/^(coach|free):\d+:\d+$/.test(k)||/^drill:.*:mastery$/.test(k))delete p.sessions[k];
 for(const id in APPLY_SWAPS)for(const k in APPLY_SWAPS[id])delete p.sessions['apply:'+id+':'+k];
 // Keep sharp: where the mixed Spot practice is (its board count, the skill and stream position of the board on
 // screen, the shared streak, and that board's answer if it was answered before a reload)
 const K=raw.keep;
 if(K&&typeof K==='object'&&!Array.isArray(K)){
  const nat=v=>Number.isInteger(v)&&v>=0?v:0;
  p.keep={n:nat(K.n),id:IDS.includes(K.id)?K.id:'',sn:Number.isInteger(K.sn)?K.sn:-1,streak:Math.min(nat(K.streak),9999)};
  const a=p.keep.id&&K.ans?.id===p.keep.id?spotAnswer(K.ans,p.keep.sn):null;
  if(a)p.keep.ans={id:K.ans.id,...a};
 }
 // the tap-and-Check line: a save with the counts keeps them. One without (before v6, the Play side's v6, older
 // backup codes) counts the Spot practice and Keep sharp boards already played, which were answered that way
 // already. Practice rounds weren't (their "Is there" questions were Yes and No before v6), and attempts hold
 // Spot and Keep sharp answers too, so Practice starts at 0 and its first rounds say how.
 const H=raw.how,cap=v=>Number.isInteger(v)&&v>=0?Math.min(v,HOW_BOARDS):0;
 if(H&&typeof H==='object'&&!Array.isArray(H))for(const k in p.how)p.how[k]=cap(H[k]);
 else{
  p.how.spot=cap(p.lessons.reduce((a,L)=>a+(L.spot?.n||0),0));
  p.how.keep=cap(p.keep.n);
 }
 p.streak=sanitizeStreak(raw.streak);
 // only a real true counts (a hand-edited "false" is a string); saves from before the flag go by their history
 p.welcomed=raw.welcomed===true||p.lessons.some(L=>L.seen||L.attempts.length)||p.days.length>0;
 return p;
}
function toStored(p){
 return {...p,v:VERSION,lessons:Object.fromEntries(IDS.map((id,k)=>[id,p.lessons[k]])),last:p.last?{id:IDS[p.last.t],...(p.last.up!=null?{up:IDS[p.last.up]}:{})}:null};
}
function decodeProgress(text){try{return JSON.parse(text)}catch{return null}}
function readProgress(){
 let raw;
 try{raw=decodeProgress(localStorage.getItem(STORE))||decodeProgress(localStorage.getItem(OLD_STORE))}
 catch{return null}
 try{return sanitize(raw)}catch{return freshProgress()}
}
function loadProgress(){
 const p=readProgress();
 progressUnsaved=!p||!writeProgress(p,true);
 return p??freshProgress();
}
let progress,progressUnsaved=false;
function latestProgress(){return progressUnsaved?progress:readProgress()??progress}
// Keep live progress available for backup when saving to storage fails.
function save(){progressUnsaved=!writeProgress(progress)}
function writeProgress(p,migrate=false){
 if(!tabCanSave())return false;
 try{
  const encoded=JSON.stringify(toStored(p));
  if(!tabCanSave())return false;
  localStorage.setItem(STORE,encoded);
 }catch{return false} // The caller keeps the current progress in memory.
 if(migrate)try{localStorage.removeItem(OLD_STORE)}catch{/* The migrated save is already stored under STORE. */}
 return true;
}
function logAttempt(t,ok){
 const attempts=progress.lessons[t].attempts;
 attempts.push({ok,time:Date.now()});
 if(attempts.length>ATTEMPT_LIMIT)attempts.shift();
}
const dayKey=(d=new Date())=>d.toLocaleDateString('en-CA');
// Practice: today is a practice day (the old days list and the kind streak). Every intentional answer, a "Show me",
// a finished Watch, a solved puzzle counts. finished: this event also finishes a board (answered right) or a puzzle,
// which ticks its row in Today's three (Keep sharp, Spot practice, the puzzle). One clock reading per event.
function markPractice(finished=true){
 const d=new Date(),now=localDay(d),k=dayKey(d),S=progress.streak;
 if(!progress.days.includes(k))progress.days.push(k);
 if(!S.days.includes(now)){S.days.push(now);S.days.sort();S.days=trimDays(S.days)}
 if(finished){
  const kind=page==='keep'?'keep':page==='play'?'play':page==='lesson'&&progress.lessons[lesson]?.stage==='spot'?'spot':'lesson';
  const list=S.did[now]||(S.did[now]=[]);
  if(!list.includes(kind))list.push(kind);
  S.did=trimDid(S.did,S.days);
 }
 save();
}
const kindStreak=(now=new Date())=>kindStreakOf(progress,now);
const didToday=(kind,now=new Date())=>(progress.streak.did[localDay(now)]||[]).includes(kind);
function accuracy(t,n=Infinity){const a=progress.lessons[t].attempts.slice(-n);return a.length?Math.round(100*a.filter(x=>x.ok).length/a.length):null}
function skillStatus(t){const L=progress.lessons[t];return L.mastered?'Mastered':L.seen||L.step||L.attempts.length?'Learning':'Not started'}
function reviewInterval(t){const L=progress.lessons[t],r=accuracy(t,10)??0;return L.mastered&&r>=80?7:r>=70?3:1}
function isDue(t){
 const a=progress.lessons[t].attempts,last=a.at(-1);
 if(!last)return false;
 return Date.now()-last.time>=reviewInterval(t)*86400000||!last.ok||a.slice(-4).filter(x=>!x.ok).length>=2;
}
// Due skills come up three times as often in Keep sharp. Its answers (and Spot practice's) feed the attempts.
const dueTechs=()=>keepSkills().filter(isDue);
const dueCount=()=>dueTechs().length;
