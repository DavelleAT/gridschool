// Sounds (vision 2): off by default, one switch in Settings (prefs.sound). Short, soft tones made with Web Audio (no
// files): a two-note ding on a right answer, a low bonk on a wrong one, a rising chord when a skill is mastered and
// a little fanfare when a puzzle is solved. They play only right after you tap or press a key, so a reload, a
// restore or a day change never makes a sound. soundWatch() runs after every render (js/app.js) and listens to what
// the screen shows, so the lesson, Spot practice and Play code need no hooks.
'use strict';
let soundCtx=null,soundInputAt=-1e9;
for(const ev of ['pointerdown','keydown'])addEventListener(ev,()=>{soundInputAt=performance.now()},{capture:true,passive:true});
const SOUNDS={
 right:[[660,0,.11],[880,.09,.16]],
 wrong:[[196,0,.16,'triangle',147]],
 mastered:[[523,0,.5],[659,.09,.45],[784,.18,.42],[1047,.27,.5]],
 solved:[[392,0,.12],[523,.1,.12],[659,.2,.12],[784,.3,.45]],
};
// one tone: [frequency, start (s), length (s), wave, glide-to frequency]
function soundPlay(name){
 const notes=SOUNDS[name];if(!notes||!progress?.prefs?.sound)return false;
 try{
  soundCtx??=new (window.AudioContext||window.webkitAudioContext)();
  if(soundCtx.state==='suspended')soundCtx.resume();
  const t0=soundCtx.currentTime+.01,out=soundCtx.createGain();out.gain.value=.5;out.connect(soundCtx.destination);
  for(const [f,at,len,wave='sine',to] of notes){
   const o=soundCtx.createOscillator(),g=soundCtx.createGain();
   o.type=wave;o.frequency.setValueAtTime(f,t0+at);if(to)o.frequency.exponentialRampToValueAtTime(to,t0+at+len);
   g.gain.setValueAtTime(.0001,t0+at);g.gain.exponentialRampToValueAtTime(.16,t0+at+.012);g.gain.exponentialRampToValueAtTime(.0001,t0+at+len);
   o.connect(g);g.connect(out);o.start(t0+at);o.stop(t0+at+len+.02);
  }
  return true;
 }catch{return false} // no audio on this device: stay quiet
}
// What the last render showed: the answer notices, how many skills are mastered, whether the puzzle was solved
let soundSeen={notes:new Set(),mastered:-1,solved:false};
function soundWatch(shook=false){
 const notes=new Set([...document.querySelectorAll('#app .notice.good,#app .notice.try')].map(n=>(n.classList.contains('good')?'good|':'try|')+n.textContent));
 const mastered=progress.lessons.filter(L=>L.mastered).length,solved=page==='play'&&!!game?.data.finished;
 const was=soundSeen,fresh=performance.now()-soundInputAt<1500;
 soundSeen={notes,mastered,solved};
 if(!fresh||was.mastered<0)return;
 if(mastered>was.mastered)return soundPlay('mastered');
 if(solved&&!was.solved)return soundPlay('solved');
 const added=[...notes].filter(k=>!was.notes.has(k));
 if(added.some(k=>k.startsWith('good|')))return soundPlay('right');
 if(shook||added.some(k=>k.startsWith('try|')))return soundPlay('wrong');
}
