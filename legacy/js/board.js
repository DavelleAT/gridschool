// Board rendering: turned views for walkthroughs, the board markup, overlays, number pad and buttons.
'use strict';
/* ============================================================
   Board rendering. The legend lists only what is actually on the board.
   ============================================================ */
/* ---------- Board symmetries: turning or flipping a sudoku gives another valid one ---------- */
// a square, area or note id after turning the board 90° clockwise
const symCell=i=>col(i)*9+(8-row(i));
const symUnit=u=>{const cs=units[u].map(i=>symCell(i));return units.findIndex(U=>cs.every(i=>U.includes(i)))};
const symId=id=>{const [i,d]=id.split(':');return symCell(+i)+':'+d};
// Corner and center marks (the notation before full notes): v.corner and v.center hold a mask per square, like v.m.
// Ids 'square:digit' in v.markNew (just written: accent), v.markCut (ruled out: red), v.markBad (wrong: red ring) and
// v.markMissing (left out: a dashed gap) pick a mark out.
const MARK_SETS=['markNew','markCut','markBad','markMissing'];
// Corner marks fill the corners first, then the top and bottom middles (then the sides and middle, rarely needed).
const CORNER_SLOTS=['tl','tr','bl','br','tm','bm','ml','mr','mm'];
// With center marks in the square too, corner marks keep to the top and bottom rows: past four, the rest share
// the top and bottom middles.
function cornerSlots(ds,center){
 if(!center||ds.length<=6)return ds.map((d,k)=>[CORNER_SLOTS[k],[d]]);
 const rest=ds.slice(4),top=Math.ceil(rest.length/2);
 return [...ds.slice(0,4).map((d,k)=>[CORNER_SLOTS[k],[d]]),['tm',rest.slice(0,top)],['bm',rest.slice(top)]];
}
function marksHtml(v,i,used){
 const cm=v.corner?.[i]||0,ce=v.center?.[i]||0;
 const miss=[...(v.markMissing||[])].filter(id=>+id.split(':')[0]===i).map(id=>+id.split(':')[1]);
 if(!cm&&!ce&&!miss.length)return '';
 const cls=d=>{const id=i+':'+d,c=[];if(v.markNew?.has(id))c.push('marks-new');if(v.markCut?.has(id)){c.push('marks-cut');used.add('markCut')}if(v.markBad?.has(id)){c.push('marks-bad');used.add('markBad')}return c.length?' class="'+c.join(' ')+'"':''};
 const mid=[...values(ce),...miss].sort((a,b)=>a-b);
 const corner=cornerSlots(values(cm),mid.length>0).map(([slot,ds])=>'<span class="marks-corner marks-'+slot+'">'+ds.map(d=>'<b'+cls(d)+'>'+d+'</b>').join('')+'</span>').join('');
 // four marks shrink a little; five or more wrap onto two rows, so they stay inside the square
 const center=mid.length?'<span class="marks-center'+(mid.length>=5?' marks-wrap':mid.length===4?' marks-many':'')+'">'+mid.map(d=>miss.includes(d)&&!(ce&bit(d))?(used.add('markMissing'),'<b class="marks-missing">?</b>'):'<b'+cls(d)+'>'+d+'</b>').join('')+'</span>':'';
 // inside an outlined area the corner marks sit further in, clear of the dashed line
 const inset=v.outline?.some(u=>units[u]?.includes(i));
 // many corner marks with center marks too: everything a size smaller, so nothing overlaps
 const crowd=values(cm).length>4&&mid.length>0||values(cm).length>6;
 return '<span class="marks'+(inset?' marks-inset':'')+(crowd?' marks-crowd':'')+'">'+corner+center+'</span>';
}
// A board view, turned 90°: every cell, note, area, line and role moves with the board.
function turnView(v){
 const C=symCell,S=set=>new Set([...set].map(i=>C(i))),N=set=>new Set([...set].map(id=>symId(id)));
 const perm=a=>{const o=Array(81);a.forEach((x,i)=>o[C(i)]=x);return o};
 Object.assign(v,{b:perm(v.b),m:perm(v.m),given:perm(v.given)});
 for(const k of ['corner','center'])if(v[k])v[k]=perm(v[k]);
 for(const k of ['key','answer','picked','ruled','bad','miss','shade','focus','near'])if(v[k])v[k]=S(v[k]);
 for(const k of ['red','marked','badNotes','hiNotes','gone','missingNotes',...MARK_SETS])if(v[k])v[k]=N(v[k]);
 v.outline=v.outline.map(u=>symUnit(u));
 v.links=v.links.map(([a,b])=>[C(a),C(b)]);
 if(v.chains)v.chains=v.chains.map(([a,b,...r])=>[C(a),C(b),...r]);
 if(v.roles)v.roles=new Map([...v.roles].map(([i,r])=>[C(i),r]));
 if(v.ghost)v.ghost=[C(v.ghost[0]),v.ghost[1]];
 if(v.ghosts)v.ghosts=v.ghosts.map(([i,n])=>[C(i),n]);
 for(const k of ['pop','placed','active'])if(v[k]>=0)v[k]=C(v[k]);
 return v;
}
// The last walkthrough step: the same pattern on the board turned on its side (notes shown before erasing).
const rotFrame=()=>({id:'turned-board',rot:true,cap:'Same pattern, turned on its side. It works just the same.',fx:v=>{v.gone?.forEach(id=>v.red.add(id));v.gone?.clear();v.pop=-1}});
function blankView(b,m){return {b,m,given:b,corner:null,center:null,key:new Set(),answer:new Set(),picked:new Set(),outline:[],links:[],ruled:new Set(),red:new Set(),marked:new Set(),bad:new Set(),miss:new Set(),badNotes:new Set(),ghost:null,active:-1,clickable:null,placed:-1,shade:new Set()}}
// The coach's marks (Use it and Play): the squares, notes and areas it points at.
function markView(v,M){
 M=M||{};
 for(const k of ['bad','miss','key','answer','red','badNotes'])(M[k]||[]).forEach(x=>v[k].add(x));
 v.outline=M.outline||[];
}
// The squares a walkthrough step is about: outlined areas, marked squares, circled or red notes, link ends.
function focusCells(v){
 const f=new Set([...v.key,...v.answer,...v.ruled,...v.shade,...(v.focus||[])]);
 v.outline.forEach(u=>units[u]?.forEach(i=>f.add(i)));
 v.roles?.forEach((_,i)=>f.add(i));
 for(const k of ['hiNotes','red','gone',...MARK_SETS])v[k]?.forEach(id=>f.add(+id.split(':')[0]));
 for(const k of ['corner','center'])v[k]?.forEach((x,i)=>{if(x)f.add(i)});
 if(v.ghost)f.add(v.ghost[0]);
 v.ghosts?.forEach(([i])=>f.add(i));
 v.near?.forEach(i=>f.add(i));
 [...v.links,...(v.chains||[])].forEach(([a,b])=>{f.add(a);f.add(b)});
 if(v.pop>=0)f.add(v.pop);
 return f;
}
function boardHtml(v,o={}){
 const used=new Set();
 const out=[];
 const canPick=i=>v.clickable===null||v.clickable.has(i);
 const canNavigate=o.task||!o.cover&&(v.clickable===null||v.clickable.size);
 const picked=v.active>=0?v.active:v.picked.values().next().value;
 const stop=canNavigate?(o.task?.cursor??picked??cells.find(i=>!v.b[i]&&canPick(i))??cells.find(i=>!v.b[i])??0):-1;
 // v.dim fades every square outside the step's focus; v.only shows just that digit's notes, v.onlySet just those digits'
 const focus=v.dim?focusCells(v):null,dim=!!focus?.size;
 for(const i of cells){
  const n=v.b[i],cls=['cell'];
  if(dim&&!focus.has(i))cls.push('dimmed');
  if(n&&v.given[i])cls.push('given');else if(n)cls.push('entered');
  if(!v.dim&&v.peers?.has(i))cls.push('peer');
  if(!v.dim&&v.same?.has(i))cls.push('match');
  if(v.shade.has(i)){cls.push('shade');if(v.shadeHatch)cls.push('shade-hatch');used.add(v.shadeHatch?'hatch':'shade')}
  if(v.ruled.has(i)){cls.push('scan-blocked');used.add('ruled')}
  if(v.key.has(i)){cls.push('key');used.add('key')}
  const role=v.roles?.get(i);if(role){cls.push('role-'+role);used.add(role)}
  if(v.answer.has(i)){cls.push('answer');used.add('answer')}
  if(v.picked.has(i)){cls.push('picked');used.add('picked')}
  if(v.bad.has(i)){cls.push('bad');used.add('bad')}
  if(v.miss.has(i)){cls.push('miss');used.add('miss')}
  if(v.near?.has(i)){cls.push('near-miss');used.add('near')}
  if(v.active===i)cls.push(v.quietSel?'sel-ring':'selected');
  // a square with notes to erase: a dashed tomato frame (solid mint once they're gone)
  if(!n&&[...(v.red||[])].some(id=>+id.split(':')[0]===i))cls.push(v.cutDone?'cut-done':'cut-target');
  if(v.placed===i||v.pop===i)cls.push('placed');
  // Play with Show mistakes off: the digit just placed pops in ungraded (no right-answer shape on it, right or wrong)
  if(v.placed===i&&v.ungraded)cls.push('placed-ungraded');
  const ghost=v.ghost&&v.ghost[0]===i?v.ghost[1]:v.ghosts?.find(g=>g[0]===i)?.[1]??0;
  if(ghost&&v.pencil&&!v.whatIf?.has(i)){cls.push('ghost-keep','ghost-pencil');used.add('ghost')}
  else if(ghost&&v.ghostKeep&&!v.whatIf?.has(i))cls.push('ghost-keep');else if(ghost){if(v.pencil)cls.push('ghost-pencil');cls.push('ghost-cell');if(v.whatIf?.has(i)){cls.push('ghost-whatif');used.add('whatif')}else used.add('ghost')}
  const notes=values(v.m[i]||0).filter(d=>(!v.only||d===v.only)&&(!v.onlySet||v.onlySet.includes(d)));
  let inner='',marks='';
  if(ghost)inner='<span class="ghost-digit">'+ghost+'</span>';
  else if(n)inner='<span class="cell-v">'+n+'</span>';
  else if(!notes.length&&(marks=marksHtml(v,i,used)))inner=marks;
  else if(notes.length||v.ghostMissing?.[0]===i||[...(v.missingNotes||[])].some(id=>id.startsWith(i+':')))inner='<span class="notes">'+digits.map(d=>{
   const id=i+':'+d,c=[];
   if(v.red.has(id)){c.push('note-hit');used.add('red')}
   if(v.marked.has(id)){c.push('note-marked');used.add('marked')}
   if(v.badNotes.has(id)){c.push('note-wrong');used.add('badNote')}
   if(v.hiNotes?.has(id))c.push('note-focus');
   if(v.ask&&d===v.ask&&notes.includes(d))c.push('note-ask');
   if(v.stale?.has(id)){c.push('note-stale');used.add('stale')}
   if(v.gone?.has(id))c.push('note-gone');
   const missing=v.ghostMissing?.[0]===i&&v.ghostMissing[1]===d;
   const forgot=v.missingNotes?.has(id);
   if(missing||forgot){c.push('note-missing');used.add('missing')}
   return '<span class="'+c.join(' ')+'">'+(notes.includes(d)||forgot?d:missing?'?':'')+'</span>';
  }).join('')+'</span>';
  const click=canPick(i);
  const cm=values(v.corner?.[i]||0),ce=values(v.center?.[i]||0);
  const label=cellName(i)+(ghost?', proposed '+ghost:n?', '+n:notes.length?', notes '+notes.join(' '):marks?(cm.length?', corner marks '+cm.join(' '):'')+(ce.length?', center marks '+ce.join(' '):''):', empty');
  out.push('<button class="'+cls.join(' ')+'" data-cell="'+i+'" aria-label="'+label+'"'+' tabindex="'+(i===stop?0:-1)+'"'+(click?'':' aria-disabled="true"')+(v.active===i||v.picked.has(i)?' aria-current="true"':'')+'>'+inner+'</button>');
 }
 if(v.outline.length)used.add('outline');
 // strong links: one line style everywhere (Skyscraper's walls and the Kite's strings are caption words only)
 if(v.chains?.length)used.add('chain');
 const svg=overlay(v);
 const labels={shade:v.shadeLabel||'Row, column and box',hatch:v.shadeLabel||'Shaded',ruled:'Ruled out',key:v.keyLabel||'Key squares',outline:v.outlineLabel||'Area to look at',answer:'Answer',picked:'Your picks',bad:'Not this one',miss:v.missLabel||'Look here',ghost:v.ghostLabel||'Answer',red:'Notes to erase',floor:'Floor',roof:'Roof',knot:'Knot',end:'Free ends',cblue:'Blue',corange:'Orange',chain:v.chainLabel||(v.chains?.length===1?'Strong link':'Strong links'),pivot:'Pivot',bwing:'Wings',link:'Strong link',boxn:'Box squares',marked:'Notes you’re erasing',badNote:'Should stay',missing:'Missing note',stale:'Out of date',markCut:'Mark ruled out',markBad:'Wrong mark',markMissing:'Missing mark'};
 const sw={shade:'shade',hatch:'hatch',ruled:'ruled',key:'gold',outline:'outline',answer:'green',picked:'picked',bad:'mistaken',miss:'missed',ghost:'green',red:'rose',floor:'floor',roof:'roof',knot:'gold',end:'roof',cblue:'cblue',corange:'corange',chain:'chainline',pivot:'gold',bwing:'bwing',link:'gold',boxn:'bwing',marked:'marked',badNote:'mistaken',missing:'missed',stale:'stale',markCut:'rose',markBad:'mistaken',markMissing:'missed'};
 if(v.redLabel)labels.red=v.redLabel;
 const legend=o.legend===false||!used.size?'':'<div class="legend" aria-label="Board key">'+[...new Set(['shade','hatch','ruled','key','floor','roof','knot','end','pivot','link','cblue','corange','chain','bwing','boxn','outline','picked','answer','ghost','red','markCut','marked','stale','bad','badNote','markBad','miss','missing','markMissing'])].filter(k=>used.has(k)).filter((k,_,a)=>a.find(j=>labels[j]===labels[k])===k).map(k=>'<span><i class="'+sw[k]+'"></i>'+labels[k]+'</span>').join('')+'</div>';
 const board='<div class="board-frame">'+(o.cover??'')+'<div class="board'+(o.cls?' '+o.cls:'')+(dim?' dim':'')+(v.ask?' board-ask':'')+'" role="group" aria-label="Sudoku board">'+out.join('')+svg+'</div></div>';
 return o.legendApart?{board,legend}:board+legend;
}
function overlay(v){
 if(!v.outline.length&&!v.links.length&&!v.chains?.length)return '';
 const rects=[...new Set(v.outline)].filter(u=>u>=0&&units[u]).map(u=>{
  const cs=units[u],x=Math.min(...cs.map(col)),y=Math.min(...cs.map(row));
  const w=Math.max(...cs.map(col))-x+1,h=Math.max(...cs.map(row))-y+1;
  return '<rect class="band-'+(w>h?'row':h>w?'col':'box')+'" x="'+(x+.06)+'" y="'+(y+.06)+'" width="'+(w-.12)+'" height="'+(h-.12)+'" rx=".1"/>';
 }).join('');
 const lines=v.links.map(([a,b])=>{
  const dx=col(b)-col(a),dy=row(b)-row(a),len=Math.hypot(dx,dy)||1;
  const ox=.3*dx/len,oy=.3*dy/len;
  return '<line x1="'+(col(a)+.5+ox)+'" y1="'+(row(a)+.5+oy)+'" x2="'+(col(b)+.5-ox)+'" y2="'+(row(b)+.5-oy)+'"/>';
 }).join('');
 // strong links: a line from one note of the digit to the other, with a ring round each note
 const notePt=(i,d)=>[col(i)+.04+.92*((d-1)%3+.5)/3,row(i)+.04+.92*(Math.floor((d-1)/3)+.5)/3];
 const ghostAt=i=>v.ghost?.[0]===i||!!v.ghosts?.some(g=>g[0]===i);
 const chains=(v.chains||[]).map(([a,b,d])=>{
  // when a ghost digit stands in for one end, both ends anchor at their square's middle (so the line stays straight),
  // and a note end keeps its ring on the note
  const ga=ghostAt(a),gb=ghostAt(b),g=ga||gb,[n1,m1]=notePt(a,d),[n2,m2]=notePt(b,d),[x1,y1]=g?[col(a)+.5,row(a)+.5]:[n1,m1],[x2,y2]=g?[col(b)+.5,row(b)+.5]:[n2,m2],len=Math.hypot(x2-x1,y2-y1)||1,r=.15,ra=g?.42:r,rb=g?.42:r,ux=(x2-x1)/len,uy=(y2-y1)/len,cl=' link-chain';
  return '<line class="link-line'+cl+'" x1="'+(x1+ra*ux)+'" y1="'+(y1+ra*uy)+'" x2="'+(x2-rb*ux)+'" y2="'+(y2-rb*uy)+'"/>'+(ga?'':'<circle class="link-end'+cl+'" cx="'+n1+'" cy="'+m1+'" r="'+r+'"/>')+(gb?'':'<circle class="link-end'+cl+'" cx="'+n2+'" cy="'+m2+'" r="'+r+'"/>');
 }).join('');
 return '<svg class="scan-overlay" viewBox="0 0 9 9" aria-hidden="true">'+rects+lines+chains+'</svg>';
}
// o.full: digits with all nine placed, switched off (same look: digit only, no counts, no dimming);
// o.clear: the tenth key, an eraser, with that action
const padHtml=(o={})=>'<div class="pad'+(o.cls?' '+o.cls:'')+'" role="group" aria-label="'+(o.label||'Number pad')+'">'+(o.digits||digits).map(n=>'<button data-a="pad:'+n+'" class="'+(o.on?.has(n)?'on':'')+(o.full?.has(n)?' pad-full':'')+'" aria-pressed="'+!!o.on?.has(n)+'"'+(o.allowed&&!o.allowed.has(n)||o.full?.has(n)?' disabled':'')+(o.full?.has(n)?' aria-label="'+n+', all nine placed"':'')+'>'+n+'</button>').join('')+(o.clear?'<button class="pad-clear" data-a="'+o.clear+'" aria-label="Erase" aria-keyshortcuts="Backspace Delete"'+(o.clearOff?' disabled':'')+'>'+(typeof PLAY_ICONS!=='undefined'?PLAY_ICONS.erase:'×')+'</button>':'')+'</div>';
const btn=(label,action,kind='',disabled=false)=>'<button class="button'+(kind?' '+kind:'')+'" data-a="'+action+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
