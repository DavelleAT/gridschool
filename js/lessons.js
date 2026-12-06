// Words, the curriculum (T), where-to-look tips, positions, teaching facts and "Explain it" answer options.
'use strict';
/* ============================================================
   Words: everything the learner reads is built from these helpers.
   No R3C5-style labels anywhere in user-facing text.
   ============================================================ */
const boxNames=['top-left','top-middle','top-right','middle-left','center','middle-right','bottom-left','bottom-middle','bottom-right'];
const ORD=['1st','2nd','3rd','4th','5th','6th','7th','8th','9th'];
// Rows count from the top and columns from the left; the edges get names ("the top row", "the left column").
const rowName=r=>r===0?'the top row':r===8?'the bottom row':'the '+ORD[r]+' row';
const colName=c=>c===0?'the left column':c===8?'the right column':'the '+ORD[c]+' column';
const unitName=u=>u<9?rowName(u):u<18?colName(u-9):'the '+boxNames[u-18]+' box';
const unitKind=u=>u<9?'row':u<18?'column':'box';
// What two squares share: their row, else their column, else their box.
const sharedKind=(a,b)=>row(a)===row(b)?'row':col(a)===col(b)?'column':'box';
const cellName=i=>'row '+(row(i)+1)+', column '+(col(i)+1);
const list=(a,join='and')=>a.length<2?String(a[0]??''):a.slice(0,-1).join(', ')+' '+join+' '+a.at(-1);
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
// 'a' or 'an' before a digit or a technique name: an 8, an X-Wing, an XY-Wing, an elimination
const aN=x=>(/^(8|11|18|[aeiou]|x-|xy)/i.test(String(x))?'an ':'a ')+x;
const groupWord=k=>['','','pair','triple','quad'][k]??'group';
const numWord=n=>['zero','one','two','three','four','five','six','seven','eight','nine'][n]??String(n);
const rowOf=i=>row(i),colOf=i=>9+col(i),boxOf=i=>18+box(i);
const unitsOfCell=i=>[rowOf(i),colOf(i),boxOf(i)];
const plural=(n,word)=>n===1?word:word+'s';
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hash=s=>{let h=2166136261;for(const ch of String(s))h=Math.imul(h^ch.charCodeAt(0),16777619);return h>>>0};
function seededShuffle(a,seed){a=[...a];let s=seed||1;for(let i=a.length-1;i>0;i--){s=Math.imul(s^s>>>15,2246822507)+i>>>0;const j=s%(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}

/* ============================================================
   Curriculum: names, tags, prerequisites (suggestions only) and the tip each walkthrough shows.
   ============================================================ */
const T=[
 {id:'scan',name:'Scanning',tag:'Find where a digit must go',
  tip:'Work one digit at a time. Digits that already appear a lot on the board are the easiest to scan.'},
 {id:'notes',name:'Full notes',tag:'Write down what each square could be',
  tip:'Every later technique needs accurate notes. One missing note can hide a move for the rest of the puzzle.'},
 {id:'nakedsingle',name:'Naked singles',tag:'A square with one note left',
  tip:'After each placement, glance at the neighbors. Erasing one note often leaves a new naked single next door.'},
 {id:'hiddensingle',name:'Hidden singles',tag:'A digit with one place left',
  tip:'Boxes are the easiest place to spot hidden singles. Run through each digit and count its notes in the box.'},
 {id:'elim',name:'Elimination',tag:'Tidy notes after each placement',
  tip:'Make it a habit: place, then sweep the row, the column and the box for that digit.'},
 {id:'nakedsubset',name:'Naked pairs, triples & quads',tag:'Squares that share a small set of digits',
  tip:'Count digits, not squares: if N squares in one area only ever hold N digits between them, those digits are used up.'},
 {id:'hiddensubset',name:'Hidden pairs, triples & quads',tag:'Digits that only fit in a few squares',
  tip:'Start from digits with few notes in the area. Two digits with exactly two notes each, in the same two squares, make a hidden pair.'},
 {id:'pointing',name:'Pointing pairs & triples',tag:'When a box’s digit lines up',
  tip:'You only erase outside the box, along the line. Squares inside the box keep their notes.'},
 {id:'boxline',name:'Box/line reduction',tag:'When a line’s digit stays in one box',
  tip:'Pointing starts in a box and erases along a line. Box/line starts in a line and erases inside the box.'},
 {id:'xwing',name:'X-Wing',tag:'Two rows, two columns, one digit',
  tip:'Look for a digit with exactly two notes in a row (or column). Then find another row (or column) where its two notes line up with the first two.'},
 {id:'swordfish',name:'Swordfish',tag:'Three rows, three columns, one digit',
  tip:'Swordfish are rare. Check for them only after pairs, pointing and X-Wings come up empty.'},
 {id:'xywing',name:'XY-Wing',tag:'Follow both choices of a two-note square',
  tip:'Start from two-note squares: each could be a pivot. Look for two wings it sees, each with one of its digits plus the same new digit.'},
 {id:'together',name:'Putting it together',tag:'Choose what to look for next',
  tip:'Easy checks first, every time. Hard patterns are only worth hunting when the easy ones are gone.'},
 {id:'strong',name:'Strong links',tag:'A digit with exactly two places',
  tip:'Look at one digit at a time. Rows, columns and boxes with just two of its notes soon jump out.'},
 {id:'skyscraper',name:'Skyscraper',tag:'Two links with a shared floor',
  tip:'Start from a digit with lots of two-note rows (or columns). Look for two that line up at one end only.'},
 {id:'kite',name:'Two-String Kite',tag:'A row and a column tied in one box',
  tip:'Like a Skyscraper, but with one row and one column instead of two parallel lines. Look for the knot box first.'},
 {id:'colouring',name:'Simple Coloring',tag:'Two colors along a chain of links',
  tip:'Pick a digit with lots of strong links. Color as far as the links go, then look for a square that sees both colors.'},
 {id:'xyzwing',name:'XYZ-Wing',tag:'An XY-Wing with a three-note pivot',
  tip:'Start from a three-note square. Find two two-note squares it sees, each using two of its digits, with one in common.'},
 // the notation many solvers use before full notes (shown in Basics, after Scanning)
 {id:'corner',name:'Corner marks',tag:'Last places for a digit',
  tip:'Take one digit through every box. Each box where it’s down to two or three places gets its corner marks.'},
 {id:'center',name:'Center marks',tag:'A square’s last few digits',
  tip:'Start with squares in busy rows, columns and boxes. They’re the ones most likely to be down to two or three digits.'},
 {id:'wwing',name:'W-Wing',tag:'Twin pairs tied by a strong link',
  tip:'When two squares that don’t see each other hold the same pair, look for a strong link on one of its digits that joins them.'},
 {id:'er',name:'Empty Rectangle',tag:'A box’s row and column, and a strong link',
  tip:'Take one digit box by box. Find a box whose notes fit one row and one column, then a strong link in line with one of them.'}
];
const SKILL_PREREQUISITES={
 [S.NOTES]:[S.SCAN],
 [S.NAKED_SINGLE]:[S.NOTES],
 [S.HIDDEN_SINGLE]:[S.NOTES],
 [S.ELIM]:[S.NOTES],
 [S.NAKED_SUBSET]:[S.NAKED_SINGLE,S.ELIM,S.CENTER],
 [S.HIDDEN_SUBSET]:[S.NAKED_SUBSET],
 [S.POINTING]:[S.HIDDEN_SINGLE,S.CORNER],
 [S.BOXLINE]:[S.POINTING],
 [S.XWING]:[S.POINTING],
 [S.SWORDFISH]:[S.XWING],
 [S.XYWING]:[S.NAKED_SUBSET],
 [S.STRONG]:[S.NOTES,S.POINTING],
 [S.SKYSCRAPER]:[S.STRONG,S.XWING],
 [S.KITE]:[S.SKYSCRAPER],
 [S.COLORING]:[S.STRONG],
 [S.XYZWING]:[S.XYWING],
 [S.CORNER]:[S.SCAN],
 [S.CENTER]:[S.SCAN],
 [S.WWING]:[S.STRONG,S.NAKED_SUBSET],
 [S.ER]:[S.POINTING,S.STRONG],
};
T.forEach((skill,t)=>{skill.builds=SKILL_PREREQUISITES[t]??[]});
// Wording varies by context, including the shorter names on Play results.
const SKILL_NAMES={
 [S.SCAN]:{move:'scanning move'},
 [S.NAKED_SINGLE]:{family:'Naked single',article:'a naked single',move:'naked single',play:'Naked single'},
 [S.HIDDEN_SINGLE]:{family:'Hidden single',article:'a hidden single',move:'hidden single',play:'Hidden single'},
 [S.ELIM]:{move:'elimination'},
 [S.NAKED_SUBSET]:{family:'Naked pair, triple or quad',article:'a naked pair, triple or quad',idle:'naked pair, triple or quad'},
 [S.HIDDEN_SUBSET]:{family:'Hidden pair, triple or quad',article:'a hidden pair, triple or quad',idle:'hidden pair, triple or quad'},
 [S.POINTING]:{family:'Pointing',article:'a pointing pair or triple',idle:'pointing pair or triple',play:'Pointing'},
 [S.BOXLINE]:{family:'Box/line reduction',article:'a box/line reduction',idle:'box/line reduction',move:'box/line reduction',play:'Box/line'},
 [S.XWING]:{family:'X-Wing',article:'an X-Wing',idle:'X-Wing',move:'X-Wing',play:'X-Wing'},
 [S.SWORDFISH]:{family:'Swordfish',article:'a Swordfish',idle:'Swordfish',move:'Swordfish',play:'Swordfish'},
 [S.XYWING]:{family:'XY-Wing',article:'an XY-Wing',idle:'XY-Wing',move:'XY-Wing',play:'XY-Wing'},
 [S.SKYSCRAPER]:{family:'Skyscraper',article:'a Skyscraper',idle:'Skyscraper',move:'Skyscraper',play:'Skyscraper'},
 [S.KITE]:{family:'Two-String Kite',article:'a Two-String Kite',idle:'Two-String Kite',move:'Two-String Kite',play:'Kite'},
 [S.COLORING]:{family:'Simple Coloring',article:'a Simple Coloring move',idle:'Simple Coloring chain',move:'Simple Coloring',play:'Coloring'},
 [S.XYZWING]:{family:'XYZ-Wing',article:'an XYZ-Wing',idle:'XYZ-Wing',move:'XYZ-Wing',play:'XYZ-Wing'},
 [S.WWING]:{family:'W-Wing',article:'a W-Wing',idle:'W-Wing',move:'W-Wing',play:'W-Wing'},
 [S.ER]:{family:'Empty Rectangle',article:'an Empty Rectangle',idle:'Empty Rectangle',move:'Empty Rectangle',play:'Empty Rectangle'},
};
// The difficulty picker describes groups of skills.
const PLAY_LEVEL_NEEDS=['Singles only','Needs pointing, box/line, pairs, triples or quads','Needs Skyscraper, Kite, Coloring, Swordfish or Empty Rectangle','Needs XY-Wing, XYZ-Wing or W-Wing'];
function skillName(t,form,size){
 const names=SKILL_NAMES[t];
 const subset=t===S.NAKED_SUBSET||t===S.HIDDEN_SUBSET;
 const prefix=t===S.NAKED_SUBSET?'naked ':'hidden ';
 const point=()=> 'pointing '+(size===2?'pair':'triple');
 switch(form){
  case 'display':return T[t]?.name;
  case 'move':
   if(subset)return prefix+groupWord(size);
   return t===S.POINTING?point():names?.move??'';
  case 'find':
   if(subset)return prefix+(size===undefined?'pair, triple or quad':groupWord(size));
   if(t===S.POINTING)return size===undefined?'pointing pair or triple':point();
   return t===S.COLORING?names.idle:names.article.replace(/^an? /,'');
  case 'shape':return subset?prefix+groupWord(size):t===S.POINTING?point():t===S.BOXLINE?'box/line reduction':names?.idle;
  case 'solve':return t===S.COLORING?names.idle:skillName(t,'move',size);
  case 'play':
   if(subset)return cap(prefix)+(['pair','triple','quad'][size-2]||'group');
   return names?.play||T[t].name;
  case 'spotTap':return SINGLE_SQUARE_ANSWERS.has(t)?'tap its square':t===S.STRONG?'tap its two squares':FOUR_SPOT_TAPS.has(t)?'tap its four squares':t===S.XYWING||t===S.XYZWING?'tap its three squares':t===S.ER?'tap the box’s squares and the link’s two ends':'tap its squares';
  default:return names?.[form];
 }
}
// A missing move has no label. Other labels use the number of squares in the pattern.
const techLabel=move=>move?skillName(move.t,'move',move.key?.length):'';

// X-Wing and Swordfish "where to look": the lines the pattern is built on, rows or columns as on the board
// (bk 'row' or 'column'; with no pattern to go by, both). d names the digit when only its notes show.
const fishLook=(t,bk,d)=>{const B=bk?bk+'s':'rows (or columns)',C=bk?(bk==='row'?'columns':'rows'):'columns (or rows)',has=(d||'it')+' has';
 return (d?'':'Pick a digit. ')+(t===S.XWING?'Look for '+B+' where '+has+' exactly two notes. Then look for a second '+(bk||'one')+' with the same two '+C+'.'
  :'Look for three '+B+' where '+has+' only two or three notes, all inside the same three '+C+'.')};
// Hand-written "where to look" tips, shown as the first hint.
const LOOK=['Pick one digit and one row, column or box that is missing it. Every copy of that digit nearby rules out squares; look for the one square left.', 'For the purple square, go through 1 to 9 and drop any digit already in its row, then its column, then its box.', 'Run your eye over the notes and look for a square with only one small digit in it.', 'Pick a digit and a box (or row, or column). Count how many squares there have that digit as a note. If it is just one, that is your hidden single.', 'Find the digit that was just placed. Check its row, its column and its box for notes of that digit.', 'Look for two squares in the same row, column or box with exactly the same two notes, like 4 7 and 4 7, or three squares that hold only three digits between them. Quads are rare: check for them after triples.', 'Pick a row, column or box and count where each digit can go. Two digits that only fit in the same two squares form a hidden pair; three in the same three squares, a hidden triple. Quads are rare: check for them after triples.', 'Go box by box. Pick a digit and check whether all its notes inside the box sit on one row or one column.', 'Go row by row (then column by column). Pick a digit and check whether all its notes on that line sit inside one box.', fishLook(S.XWING), fishLook(S.SWORDFISH), 'Look for squares with exactly two notes. Pick one as the pivot and check the squares it sees for two wings: each shares one of its digits, and both share one new digit.', 'Start with singles: scan for a square with one note, or a digit with one place. Only when none are left, look for pointing, then pairs, then the bigger patterns.', 'Look only at the digit’s notes inside the outlined area. Count them: a strong link has exactly two.', 'Pick one digit and find two rows (or columns) where it has exactly two notes. Check whether one end of each lines up and the other doesn’t.', 'Pick one digit and find a row and a column with exactly two notes each. Check whether one end of each sits in the same box.', 'Pick a digit with lots of two-note rows, columns or boxes. Follow its strong links, color them in two colors, then look for a square that sees both colors, or two squares of one color in the same row, column or box.', 'Look for squares with exactly three notes. For each one, check the squares it sees for two with two notes each, both made from its three digits and sharing one of them.', 'Pick one digit and one box. Every copy of that digit nearby rules out squares in the box; count the squares left.', 'For the purple square, go through 1 to 9 and drop any digit already in its row, column or box. Every digit left is a center mark.', 'Look for two squares with the same two notes that don’t share a row, column or box. Then look for a strong link on one of those digits, with one end seeing each square.', 'Pick a digit and go box by box. Look for a box whose notes for it all sit in one row and one column. Then look outside the box for a strong link on that digit, with one end in line with that row or column.'];
const N=T.length;
// One line icon per skill. One set of rules: a 24px grid with everything inside 3 to 21, a 2px round stroke in the
// ink color, outer frames with 4px corners and inner shapes with 1.5px, and a filled shape always means the key
// square (the pivot, the single, the pair). The four "inside a square" skills each get their own silhouette.
const ICON=[
 // Scanning: a magnifier
 '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3L20.5 20.5"/>',
 // Full notes: a pencil
 '<path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M13.5 7l3 3"/>',
 // Naked singles: a square's notes, all gone but one
 '<circle cx="5" cy="5" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="5" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="5" r="1" fill="currentColor" stroke="none"/><circle cx="5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="5" cy="19" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="19" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
 // Hidden singles: a target
 '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
 // Elimination: an eraser
 '<path d="M5 15.5l8-8 5 5-6.5 6.5H8.5z"/><path d="M10 10.5l5 5"/><path d="M13 19h7"/>',
 // Naked pairs: two notes in one pill
 '<rect x="3" y="6.5" width="18" height="11" rx="5.5"/><circle cx="9" cy="12" r="2.2" fill="currentColor"/><circle cx="15" cy="12" r="2.2" fill="currentColor"/>',
 // Hidden pairs: two circles that overlap
 '<circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/>',
 // Pointing: a box whose digit points along a line
 '<rect x="3" y="4" width="9" height="9" rx="1.5"/><path d="M7.5 8.5H21"/><path d="M18 5.5l3 3-3 3"/><circle cx="7.5" cy="8.5" r="1.5" fill="currentColor"/>',
 // Box/line: a line that stays in one box
 '<path d="M3 12h18"/><rect x="8" y="5.5" width="8" height="13" rx="1.5"/>',
 // X-Wing: four corners crossed
 '<path d="M6 6l12 12M18 6L6 18"/><circle cx="5" cy="5" r="2" fill="currentColor"/><circle cx="19" cy="5" r="2" fill="currentColor"/><circle cx="5" cy="19" r="2" fill="currentColor"/><circle cx="19" cy="19" r="2" fill="currentColor"/>',
 // Swordfish: a fish
 '<path d="M3 12c3.5-5 10-6 14 0-4 6-10.5 5-14 0z"/><path d="M17 12l4-3.5v7z"/><circle cx="7.5" cy="11" r="1" fill="currentColor"/>',
 // XY-Wing: a filled pivot and its two wings
 '<path d="M10.4 8.8L6.6 15.2M13.6 8.8l3.8 6.4"/><circle cx="12" cy="6" r="3" fill="currentColor"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/>',
 // Putting it together: four squares, one picked
 '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.5"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="1.5"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="1.5"/><rect x="13" y="13" width="7.5" height="7.5" rx="1.5" fill="currentColor"/>',
 // Strong links: two ends, one link
 '<path d="M8.2 15.8l7.6-7.6"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="18" cy="6" r="3" fill="currentColor"/>',
 // Skyscraper: two towers on one floor
 '<path d="M3 21h18"/><rect x="5" y="9" width="5" height="12" rx="1.5"/><rect x="14" y="4" width="5" height="17" rx="1.5"/><path d="M10 9l4-5"/>',
 // Two-String Kite: a kite and its string
 '<path d="M12 3l6 6-6 6-6-6z"/><path d="M12 15c0 3-2 3-2 6M12 15c0 2 2 2.5 2 5"/>',
 // Simple Coloring: a chain in two colors
 '<circle cx="6" cy="6.5" r="3" fill="currentColor"/><circle cx="18" cy="6.5" r="3"/><circle cx="12" cy="17.5" r="3" fill="currentColor"/><path d="M9 6.5h6M16.4 9.1l-2.8 5.8"/>',
 // XYZ-Wing: a filled three-note pivot and two wings
 '<path d="M12 14L6.5 7.5M12 14l5.5-6.5"/><rect x="8" y="14" width="8" height="7" rx="1.5" fill="currentColor"/><circle cx="5" cy="5.5" r="2.5"/><circle cx="19" cy="5.5" r="2.5"/>',
 // Corner marks: a square with a small digit in its corner
 '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 8.3a1.7 1.7 0 0 1 3.3.4c0 1.4-3.3 2.2-3.3 3.6h3.5"/>',
 // Center marks: a square with two small digits across its middle
 '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M6.7 10.4l1.4-1v5.2M17.2 14.6V9.4l-2.9 3.4h3.9"/>',
 // W-Wing: a W whose two outer tips are the wings
 '<path d="M4.5 8l3.5 10 4-7.5 4 7.5 3.5-10"/><circle cx="4.5" cy="5.5" r="2.2" fill="currentColor"/><circle cx="19.5" cy="5.5" r="2.2" fill="currentColor"/>',
 // Empty Rectangle: one row and one column of a box, the rest of it empty (a dashed edge)
 '<rect x="3" y="3" width="18" height="18" rx="4" stroke-dasharray="3 3.2"/><path d="M9 3v18M3 9h18"/><circle cx="9" cy="9" r="2.4" fill="currentColor"/>'
];
const iconSvg=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+ICON[k]+'</svg>';
// Vision 2 skill glyphs (approved path-v2 sheet): each drawn as what it's named for, white line art on a level
// colored tile, in T order. Each is [stroke width, inner SVG]; text in them is Gabarito.
const GLYPH=[
 // Scanning: a magnifier over a 5
 [2.6,'<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/><text x="10.5" y="13.6" font-family="Gabarito,sans-serif" font-size="9" font-weight="900" text-anchor="middle" fill="currentColor" stroke="none">5</text>'],
 // Full notes: a pencil
 [2.3,'<path d="M5 19.5l1-4.2L15.6 5.7a2 2 0 012.8 0l.1.1a2 2 0 010 2.8L8.9 18.2 5 19.5z"/><path d="M13.8 7.5l2.9 2.9"/>'],
 // Naked singles: a square with a big 5
 [2.2,'<rect x="3" y="3" width="18" height="18" rx="4.5"/><text x="12" y="17.2" font-family="Gabarito,sans-serif" font-size="13" font-weight="900" text-anchor="middle" fill="currentColor" stroke="none">5</text>'],
 // Hidden singles: a box with one filled cell
 [2,'<rect x="3" y="3" width="18" height="18" rx="4" opacity=".55"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" opacity=".55" stroke-width="1.6"/><rect x="14.6" y="14.6" width="6.4" height="6.4" rx="1.6" fill="currentColor" stroke="none"/>'],
 // Elimination: a struck-out 7
 [2.6,'<text x="11" y="18.5" font-family="Gabarito,sans-serif" font-size="17" font-weight="900" text-anchor="middle" fill="currentColor" stroke="none">7</text><path d="M4.5 20L19.5 4"/>'],
 // Naked pairs: two cells with two dots each
 [2.2,'<rect x="2.5" y="6" width="8.5" height="12" rx="2.5"/><rect x="13" y="6" width="8.5" height="12" rx="2.5"/><circle cx="6.75" cy="9.8" r="1.6" fill="currentColor" stroke="none"/><circle cx="6.75" cy="14.2" r="1.6" fill="currentColor" stroke="none"/><circle cx="17.25" cy="9.8" r="1.6" fill="currentColor" stroke="none"/><circle cx="17.25" cy="14.2" r="1.6" fill="currentColor" stroke="none"/>'],
 // Hidden pairs: two filled cells in a dashed row
 [2,'<rect x="1.5" y="5" width="21" height="14" rx="4" stroke-dasharray="2 2.6" opacity=".7" stroke-width="1.8"/><rect x="5" y="8.5" width="5.5" height="7" rx="1.8" fill="currentColor" stroke="none"/><rect x="13.5" y="8.5" width="5.5" height="7" rx="1.8" fill="currentColor" stroke="none"/>'],
 // Pointing: two dots in a box, an arrow out along the row
 [2.3,'<rect x="2.5" y="2.5" width="11" height="11" rx="3" opacity=".6"/><circle cx="6" cy="8" r="2.4" fill="currentColor" stroke="none"/><circle cx="10.5" cy="8" r="2.4" fill="currentColor" stroke="none"/><path d="M15.5 8h6M18.8 5.2L21.6 8l-2.8 2.8"/>'],
 // Box/line: two dots on a line in a box, an arrow down into it
 [2.3,'<rect x="6" y="3" width="12" height="18" rx="3" opacity=".6"/><path d="M1.5 8h21"/><circle cx="10" cy="8" r="2.4" fill="currentColor" stroke="none"/><circle cx="14" cy="8" r="2.4" fill="currentColor" stroke="none"/><path d="M12 12.5v5.5M9.8 15.8L12 18l2.2-2.2"/>'],
 // X-Wing: four corner dots and an X
 [2.4,'<path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/><circle cx="5.5" cy="5.5" r="3" fill="currentColor" stroke="none"/><circle cx="18.5" cy="5.5" r="3" fill="currentColor" stroke="none"/><circle cx="5.5" cy="18.5" r="3" fill="currentColor" stroke="none"/><circle cx="18.5" cy="18.5" r="3" fill="currentColor" stroke="none"/>'],
 // Swordfish: a fish with a sword nose
 [2.2,'<path d="M5 12c3.2-5.2 9-5.2 12.5 0-3.5 5.2-9.3 5.2-12.5 0z"/><path d="M17.5 12l4-4v8z" fill="currentColor"/><path d="M5 12H1.5"/><circle cx="8.6" cy="11" r="1.3" fill="currentColor" stroke="none"/>'],
 // XY-Wing: a V with a solid pivot
 [2.4,'<path d="M5 5l7 13 7-13"/><circle cx="5" cy="5" r="2.8" fill="currentColor" stroke="none"/><circle cx="19" cy="5" r="2.8" fill="currentColor" stroke="none"/><circle cx="12" cy="18" r="3.4" fill="currentColor" stroke="none"/>'],
 // Putting it together: a puzzle piece
 [2,'<path d="M4 7.5h4.2a2.6 2.6 0 115 0h4.3v4.3a2.6 2.6 0 110 5V21H13.3a2.6 2.6 0 10-5 0H4v-4.2a2.6 2.6 0 100-5z" fill="currentColor" stroke="none"/>'],
 // Strong links: a chain link
 [2.5,'<rect x="2" y="8" width="11.5" height="8" rx="4"/><rect x="10.5" y="8" width="11.5" height="8" rx="4"/>'],
 // Skyscraper: two towers
 [2.2,'<rect x="4" y="9" width="6.5" height="12" rx="1.5"/><rect x="13.5" y="3" width="6.5" height="18" rx="1.5"/><path d="M2 21h20"/><circle cx="7.25" cy="13" r="1.1" fill="currentColor" stroke="none"/><circle cx="7.25" cy="17" r="1.1" fill="currentColor" stroke="none"/><circle cx="16.75" cy="7" r="1.1" fill="currentColor" stroke="none"/><circle cx="16.75" cy="11" r="1.1" fill="currentColor" stroke="none"/><circle cx="16.75" cy="15" r="1.1" fill="currentColor" stroke="none"/>'],
 // Two-String Kite: a kite
 [2.2,'<path d="M12 2L19 9.5 12 16.5 5 9.5z"/><path d="M12 2v14.5M5 9.5h14" opacity=".55" stroke-width="1.6"/><path d="M12 16.5c-1.5 1.6 1.5 2.4 0 4M12 20.5c1 .4 1.8.3 2.6-.2"/>'],
 // Simple Coloring: a paintbrush
 [2.3,'<path d="M19.5 3.5l-8.2 8.2"/><path d="M11.3 11.7c-2.6-.5-5 1.2-5.2 4-.2 2.2-1.2 3.4-3 4.3 3.9.8 8.2-.3 8.9-3.9.3-1.5 0-3.1-.7-4.4z" fill="currentColor"/>'],
 // XYZ-Wing: the V and a middle stem
 [2.3,'<path d="M5 5l7 13 7-13M12 4v14"/><circle cx="5" cy="5" r="2.6" fill="currentColor" stroke="none"/><circle cx="19" cy="5" r="2.6" fill="currentColor" stroke="none"/><circle cx="12" cy="4" r="2.6" fill="currentColor" stroke="none"/><circle cx="12" cy="18" r="3.4" fill="currentColor" stroke="none"/>'],
 // Corner marks: 1, 4 and 7 in a square’s corners
 [2.2,'<rect x="3" y="3" width="18" height="18" rx="4.5"/><text x="7.6" y="10" font-family="Gabarito,sans-serif" font-size="6.2" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none">1</text><text x="16.4" y="10" font-family="Gabarito,sans-serif" font-size="6.2" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none">4</text><text x="7.6" y="18.6" font-family="Gabarito,sans-serif" font-size="6.2" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none">7</text>'],
 // Center marks: 26 in a square’s middle
 [2.2,'<rect x="3" y="3" width="18" height="18" rx="4.5"/><text x="12" y="14.4" font-family="Gabarito,sans-serif" font-size="7.4" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none">26</text>'],
 // W-Wing: a W
 [2.5,'<path d="M3 5l4.5 14L12 9l4.5 10L21 5"/><circle cx="3" cy="5" r="2.6" fill="currentColor" stroke="none"/><circle cx="21" cy="5" r="2.6" fill="currentColor" stroke="none"/>'],
 // Empty Rectangle: a box with an empty dashed corner
 [2.2,'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 3v18M3 9h18"/><rect x="12.3" y="12.3" width="6.2" height="6.2" rx="1.4" stroke-dasharray="2 2" stroke-width="1.7"/>']
];
const glyphSvg=k=>{const [w,g]=GLYPH[k];return '<svg class="skill-glyph" viewBox="0 0 24 24"'+(w?' fill="none" stroke="currentColor" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"':'')+' aria-hidden="true">'+g+'</svg>'};
// a skill's level color, and the text that goes on it (white on blue and grape, ink on the rest)
const lvIndex=t=>[3,4,5,0][Math.max(0,GROUPS.findIndex(g=>g[2].includes(t)))];
const lvColor=t=>'var(--c'+lvIndex(t)+')';
const lvOn=t=>'var(--on-c'+lvIndex(t)+')';
const lvShade=t=>'var(--c'+lvIndex(t)+'-d)';
// GROUPS (the skill map sections) and ORDER (the order lessons are taken in) live in js/core/curriculum.js.
const nextLesson=t=>ORDER[ORDER.indexOf(t)+1]??t;

/* ============================================================
   Positions: turn catalog entries into boards with a single, verified move.
   ============================================================ */
const readBoard=s=>Array.from(s,Number);
const emptyNotes=()=>Array(81).fill(0);
const maskOf=ns=>ns.reduce((m,n)=>m|bit(n),0);
// Which unit kind blocks digit d at cell i (from placed digits)
const blockersOf=(b,i,d)=>unitsOfCell(i).filter(u=>units[u].some(j=>j!==i&&b[j]===d));
function position(t,p,kind='drill'){
 const b=readBoard(p.b);
 const x={t,p,kind,b,m:null,move:null,unit:-1,digit:0,cell:-1,id:p.b+'|'+t+'|'+kind};
 if(t===S.SCAN){
  x.unit=p.u;x.digit=p.n;
  const cand=candidates(b);
  x.open=units[p.u].filter(i=>!b[i]&&cand[i]&bit(p.n));
  x.move=x.open.length===1?{t:S.SCAN,key:x.open,put:[x.open[0],p.n],cut:[]}:null;
  x.evidence=scanEvidence(b,p.u,p.n);
 }else if(t===S.NOTES){
  x.cell=p.i;x.notes=values(candidates(b)[p.i]);x.m=emptyNotes();
  // a digit ruled out by exactly one of row / column / box, for "why isn't d a note?"
  x.missing=digits.filter(d=>!x.notes.includes(d)&&blockersOf(b,p.i,d).length===1);
  x.move={t:S.NOTES,key:[p.i],put:null,cut:[]};
 }else if(t===S.CORNER){
  // Corner marks: the digit's spots in the box (going by the placed digits), and the digit that lands later and
  // leaves one of them (cutAt: the spots it rules out)
  x.unit=p.u;x.digit=p.n;
  const cand=candidates(b);
  x.open=units[p.u].filter(i=>!b[i]&&cand[i]&bit(p.n));
  x.land=[[p.i,p.n]];x.cutAt=x.open.filter(i=>peers[p.i].includes(i));
  const left=x.open.filter(i=>!x.cutAt.includes(i));
  x.move=left.length===1?{t:S.CORNER,key:x.open,put:[left[0],p.n],cut:[]}:null;
  x.evidence=scanEvidence(b,p.u,p.n);
 }else if(t===S.CENTER){
  // Center marks: every digit the square can be, and the digits that land later and leave just one
  x.cell=p.i;x.notes=values(candidates(b)[p.i]);x.land=p.j;
  const left=x.notes.filter(d=>!p.j.some(([,e])=>e===d));
  x.move=left.length===1?{t:S.CENTER,key:[p.i],put:[p.i,left[0]],cut:[]}:null;
 }else if(t===S.ELIM){
  const m=decodeNotes(b,p.d),[i,n]=[p.i,p.n];
  b[i]=n;m[i]=0;
  if(kind==='none')for(const j of peers[i])m[j]&=~bit(n);
  x.m=m;x.cell=i;x.digit=n;x.placed=i;
  const cut=peers[i].filter(j=>m[j]&bit(n)).map(j=>[j,n]);
  x.move=cut.length?{t:S.ELIM,key:[i],put:null,cut}:null;
 }else{
  x.m=decodeNotes(b,p.d);
  if(t===S.STRONG){
   x.unit=p.u;x.digit=p.n;
   x.open=units[p.u].filter(i=>!b[i]&&x.m[i]&bit(p.n));
   x.move=x.open.length===2?{t:S.STRONG,key:x.open,put:null,cut:[]}:null;
  }
  else if(t===S.TOGETHER){x.answer=p.a??null;x.move=p.a!=null?movesFor(b,x.m,p.a)[0]??null:null;x.single=movesFor(b,x.m,S.NAKED_SINGLE)[0]??movesFor(b,x.m,S.HIDDEN_SINGLE)[0]??null}
  else x.move=movesFor(b,x.m,t)[0]??null;
 }
 if(x.move)x.facts=facts(x.move,x.b,x.m,x);
 return x;
}
// The Watch board: the last Practice board, which Practice never asks. The Skyscraper is taught upright, so its
// board is turned to match: walls in columns, the floor below the roof. A sudoku stays a sudoku (and the pattern
// the same pattern) when it's mirrored on its diagonal or turned upside down.
function watchPosition(t){
 const P=pool(t,'drill')[pool(t,'drill').length-1],x=position(t,P,'drill');
 if(t!==S.SKYSCRAPER||!x.move)return x;
 const sky=x.facts.sky,tr=sky.baseKind==='row',to=i=>tr?col(i)*9+row(i):i;
 const fr=row(to(sky.floor[0])),flip=fr<row(to(sky.roof[0])),at=i=>{const j=to(i);return flip?(8-row(j))*9+col(j):j};
 const b=Array(81).fill(0),m=Array(81).fill(0);
 cells.forEach(i=>{b[at(i)]=x.b[i];m[at(i)]=x.m[i]});
 return position(t,{...P,b:b.join(''),d:encodeNotes(b,m)},'drill');
}
function scanEvidence(b,u,n){
 const blank=units[u].filter(i=>!b[i]);
 const links=[];
 for(const i of blank){
  const bl=peers[i].filter(j=>b[j]===n);
  if(!bl.length)continue;
  const pickOne=bl.find(j=>row(j)===row(i)&&u>=9)??bl.find(j=>col(j)===col(i)&&(u<9||u>=18))??bl.find(j=>box(j)===box(i)&&u<18)??bl[0];
  links.push([pickOne,i]);
 }
 return {unit:u,links,blockers:[...new Set(links.map(l=>l[0]))],blocked:links.map(l=>l[1])};
}

/* ============================================================
   Teaching facts for a move: plain-language "why", where to look, title.
   ============================================================ */
function commonUnits(cellsList){return units.map((u,k)=>k).filter(k=>cellsList.every(i=>units[k].includes(i)))}
function fishShape(move){
 const {key,cut}=move;
 const try_=(base,cross)=>{
  const bs=[...new Set(key.map(base))],cs=[...new Set(key.map(cross))];
  if(bs.length!==cs.length)return null;
  if(!cut.every(([i])=>cs.includes(cross(i))&&!bs.includes(base(i))))return null;
  return {bases:bs.sort((a,b)=>a-b),crosses:cs.sort((a,b)=>a-b)};
 };
 const r=try_(row,col);if(r)return {...r,baseKind:'row',crossKind:'column',baseU:r.bases.map(x=>x),crossU:r.crosses.map(x=>9+x)};
 const c=try_(col,row);return {...c,baseKind:'column',crossKind:'row',baseU:c.bases.map(x=>9+x),crossU:c.crosses.map(x=>x)};
}
// Skyscraper parts: the two base lines, the floor (the two ends that share a crossing line) and the roof.
// Kite parts: the row and column (strings), the knot (the two ends in one box), the free ends.
// true when the only erase square is where the kite's row and column cross
const kiteCrossingCut=(move,f)=>move.cut.length===1&&row(move.cut[0][0])===f.kite.row&&col(move.cut[0][0])===f.kite.col;
function kiteShape(move,m,n){
 const {key}=move;
 const r=[...new Set(key.map(row))].find(x=>key.filter(i=>row(i)===x).length===2&&key.filter(i=>row(i)===x).every(i=>key.filter(j=>col(j)===col(i)).length===1));
 const R=key.filter(i=>row(i)===r),C=key.filter(i=>!R.includes(i));
 const ka=R.find(i=>C.some(j=>box(j)===box(i))),kb=C.find(j=>box(j)===box(ka));
 return {row:r,col:col(C[0]),rowU:r,colU:9+col(C[0]),knotBox:18+box(ka),knot:[ka,kb],ends:[R.find(i=>i!==ka),C.find(i=>i!==kb)],strings:[R,C]};
}
// Simple Coloring parts: the chain (cells, two sides, links in coloring order), which rule fires, and for the
// same-color rule the two clashing squares and the area they share.
function colourShape(move,b,m,n){
 const ch=colourChains(b,m,n).find(c=>c.cells.length===move.key.length&&c.cells.every(i=>move.key.includes(i)));
 const inC=move.cut.filter(([i])=>ch.cells.includes(i)),rule=inC.length?'wrap':'trap';
 let clash=null;
 if(rule==='wrap'){const sd=ch.side.get(inC[0][0]),side=ch.sides[sd];
  for(const a of side)for(const c of side)if(!clash&&a<c&&peers[a].includes(c))clash={cells:[a,c],u:commonUnits([a,c]).sort((x,y)=>y-x)[0],side:sd}}
 const painted=new Set([ch.links[0][0]]),tree=[],extra=[];
 for(const [a,c,u] of ch.links){if(painted.has(a)&&painted.has(c)){extra.push([a,c,u]);continue}const [p,q]=painted.has(a)?[a,c]:[c,a];tree.push([p,q,u]);painted.add(q)}
 return {...ch,rule,clash,tree,extra,start:ch.links[0][0]};
}
const colourName=sd=>sd?'orange':'blue';
function colourRoles(v,c,n){
 v.roles=new Map(c.cells.map(i=>[i,'c'+colourName(c.side.get(i))]));
 v.chains=c.links.map(([a,b])=>[a,b,n,'chain']);
}
function xyzRoles(v,f){
 v.roles=new Map([[f.pivot,'pivot'],...f.wings.map(i=>[i,'bwing'])]);
}
function kiteRoles(v,k,n){
 v.roles=new Map([...k.knot.map(i=>[i,'knot']),...k.ends.map(i=>[i,'end'])]);
 v.chains=k.strings.map(([a,b])=>[a,b,n,'string']);
}
function skyRoles(v,sky,n){
 v.roles=new Map([...sky.floor.map(i=>[i,'floor']),...sky.roof.map(i=>[i,'roof'])]);
 v.chains=sky.ends.map(([a,b])=>[a,b,n,'wall']);
}
// W-Wing parts: the two wings (same two notes), the strong link's ends (ends[k] sees wings[k]) and its area, the
// digit erased (x) and the link's digit (y). Idle shapes (no erase) take the first way the squares fit.
function wwShape(move,m){
 const {key}=move,x0=move.cut?.[0]?.[1];
 for(const [a,c] of choose(key,2)){
  if(m[a]!==m[c]||size(m[a])!==2||peers[a].includes(c))continue;
  const [p,q]=key.filter(i=>i!==a&&i!==c);
  for(const y of values(m[a])){
   const x=values(m[a]).find(d=>d!==y);
   if(x0&&x!==x0)continue;
   const u=commonUnits([p,q]).find(u=>units[u].filter(i=>m[i]&bit(y)).length===2&&m[p]&bit(y)&&m[q]&bit(y));
   if(u===undefined)continue;
   for(const [ea,ec] of [[p,q],[q,p]])if(peers[a].includes(ea)&&peers[c].includes(ec))return {wings:[a,c],ends:[ea,ec],x,y,linkU:u,pair:values(m[a])};
  }
 }
 return null;
}
// Empty Rectangle parts: the box and its notes for n (all in one row r and one column c of the box), the strong
// link (ends: near end in line with one box line, far end), its area, the box line the near end lines up with
// (nearU) and the other one (farU), the erase square (where farU meets the far end's crossing line, crossU).
function erShape(move,m,n){
 const {key}=move,t0=move.cut?.[0]?.[0];
 for(const bx of [...new Set(key.map(box))]){
  const B=boxes[bx],at=B.filter(i=>m[i]&bit(n)),ends=key.filter(i=>box(i)!==bx);
  if(ends.length!==2||!at.every(i=>key.includes(i))||at.length+2!==key.length)continue;
  const bR=[...new Set(B.map(row))],bC=[...new Set(B.map(col))];
  for(const r of bR)for(const c of bC){
   if(!at.every(i=>row(i)===r||col(i)===c)||!at.some(i=>row(i)===r&&col(i)!==c)||!at.some(i=>col(i)===c&&row(i)!==r))continue;
   for(const [e1,e2] of [ends,[ends[1],ends[0]]]){
    const byRow=row(e1)===row(e2)&&!bR.includes(row(e1))&&col(e1)===c&&!bC.includes(col(e2));
    const byCol=col(e1)===col(e2)&&!bC.includes(col(e1))&&row(e1)===r&&!bR.includes(row(e2));
    if(!byRow&&!byCol)continue;
    const target=byRow?r*9+col(e2):row(e2)*9+c;
    if(t0!==undefined&&target!==t0)continue;
    return {box:at,boxU:18+bx,r,c,rowU:r,colU:9+c,ends:[e1,e2],linkU:byRow?row(e1):9+col(e1),linkKind:byRow?'row':'column',
     nearU:byRow?9+c:r,farU:byRow?r:9+c,crossU:byRow?9+col(e2):row(e2),target,
     rect:B.filter(i=>row(i)!==r&&col(i)!==c)};
   }
  }
 }
 return null;
}
function wwRoles(v,w){
 v.roles=new Map([...w.wings.map(i=>[i,'bwing']),...w.ends.map(i=>[i,'link'])]);
 v.chains=[[w.ends[0],w.ends[1],w.y,'chain']];v.chainLabel='Strong link';
}
function erRoles(v,e,n){
 v.roles=new Map([...e.box.map(i=>[i,'boxn']),...e.ends.map(i=>[i,'link'])]);
 v.chains=[[e.ends[0],e.ends[1],n,'chain']];v.chainLabel='Strong link';
}
function skyShape(move,m){
 const {key}=move;
 const byRow=new Set(key.map(row)).size===2&&new Set(key.map(col)).size===3;
 const [base,cross,kind,crossKind]=byRow?[row,col,'row','column']:[col,row,'column','row'];
 const bases=[...new Set(key.map(base))].sort((a,b)=>a-b);
 const fc=key.map(cross).find((c,_,a)=>a.filter(x=>x===c).length===2);
 const floor=key.filter(i=>cross(i)===fc),roof=key.filter(i=>cross(i)!==fc);
 const ends=bases.map(b=>key.filter(i=>base(i)===b));
 return {baseKind:kind,crossKind,bases,baseU:bases.map(x=>byRow?x:9+x),floor,roof,floorU:byRow?9+fc:fc,ends};
}
// Scanning: what can block a square of area u (the area itself can't: it has no copy of the digit yet)
const scanVia=u=>u<9?'column or box':u<18?'row or box':'row or column';
const lineList=(kind,ids)=>'the '+list(ids.map(x=>ORD[x]))+' '+kind+'s';
// One row or column by number ("the 9th column"), as lineList names them, for patterns named with lineList.
const lineName=u=>'the '+ORD[u%9]+' '+unitKind(u);
// Areas to look in: two or more rows (or two or more columns) by number, "the 3rd, 5th and 9th columns", as the
// patterns built on them name them; anything else one by one.
const areaList=us=>us.length>1&&us.every(u=>u<9)?lineList('row',[...us].sort((a,b)=>a-b)):us.length>1&&us.every(u=>u>=9&&u<18)?lineList('column',us.map(u=>u-9).sort((a,b)=>a-b)):list(us.map(unitName));
function facts(move,b,m,x={}){
 const {t,key,put,cut}=move;
 const f={t,title:T[t]?.name??'',focus:[],why:'',short:'',digit:0,group:[]};
 const n=put?put[1]:cut[0]?.[1];
 f.digit=n;
 if(t===S.SCAN){
  const u=x.unit>=0?x.unit:units.findIndex(u=>units[u]?.includes(put[0]));
  f.title='Scanning';f.focus=[u];
  f.why='Every other empty square in '+unitName(u)+' already sees '+aN(n)+' in its '+scanVia(u)+'. That leaves just this one square for the '+n+'.';
 }
 if(t===S.STRONG){
  const U=unitName(x.unit),n=f.digit=x.digit;
  f.title='Strong link';f.focus=[x.unit];f.unit=x.unit;
  f.why='The '+n+' has only two places in '+U+': these two squares. If it isn’t in one, it must be in the other.';
 }
 if(t===S.CORNER){
  const u=x.unit,U=unitName(u),k=key.length;
  f.title='Corner marks';f.focus=[u];f.unit=u;
  f.why='Every other empty square in '+U+' already sees '+aN(n)+'. That leaves '+numWord(k)+' places, so '+aN(n)+' goes small in the corner of each.';
  if(x.land){const [[i]]=x.land,line=sharedKind(i,x.cutAt[0])==='row'?rowOf(i):colOf(i),more=x.cutAt.length>1;f.line=line;
   f.whyPlace='The new '+n+' rules out the corner '+n+(more?'s':'')+' in '+unitName(line)+'. That leaves one place in '+U+', so the '+n+' goes there.'}
 }
 if(t===S.CENTER){
  const i=key[0],ns=x.notes;
  f.title='Center marks';f.focus=unitsOfCell(i);
  f.why='Every other digit is already in this square’s row, column or box. So '+list(ns)+' are its center marks.';
  if(x.land){const ds=x.land.map(l=>l[1]);f.whyPlace=(ds.length===1?'The new '+ds[0]+' rules out the center '+ds[0]:'The new '+list(ds)+' rule out those center marks')+'. That leaves just the '+n+', so it goes in.'}
 }
 if(t===S.NOTES){
  f.title='Full notes';f.focus=unitsOfCell(key[0]);
  const ns=values(candidates(b)[key[0]]);
  f.why='The notes are '+list(ns)+'. Every other digit is already placed somewhere in this square’s row, column or box.';
 }
 if(t===S.NAKED_SINGLE){
  const i=put[0];f.title='Naked single';f.focus=[boxOf(i)];
  f.why='This square’s row, column and box already use every digit except '+n+'. With only one note left, '+n+' is the only thing that fits.';
  // in a puzzle, earlier moves may have ruled out digits its row, column and box still allow: say so
  const raw=values(candidates(b)[i]),gone=raw.filter(d=>d!==n);
  if(m&&gone.length){const by=gone.length===1?'An earlier move ruled out the '+gone[0]+'.':'Earlier moves ruled out the '+list(gone)+'.',rule='This square’s row, column and box rule out every digit except '+list(raw)+'. '+by;
   f.why=rule+' With only one note left, '+n+' is the only thing that fits.';f.whyDigits=rule+' Only one digit fits: '+n+'.'}
 }
 if(t===S.HIDDEN_SINGLE){
  const i=put[0];
  const us=unitsOfCell(i).filter(u=>units[u].filter(j=>m[j]&bit(n)).length===1);
  const u=us.find(u=>u>=18)??us[0];
  f.title='Hidden single';f.focus=[u];f.unit=u;
  f.why=cap(unitName(u))+' needs '+aN(n)+', and this is the only square in it with '+aN(n)+' note. It has other notes too, but nowhere else can take the '+n+'.';
 }
 if(t===S.ELIM){
  f.title='Elimination';f.focus=unitsOfCell(key[0]);
  f.why=cap(aN(n))+' now sits here, so no other square in its row, column or box can be '+n+'. Those '+n+' notes are out of date. Other digits stay.';
 }
 if(t===S.NAKED_SUBSET){
  const D=values(key.reduce((a,i)=>a|m[i],0)),k=key.length;
  const us=commonUnits(key).filter(u=>cut.some(([i])=>units[u].includes(i)));
  f.title='Naked '+groupWord(k);f.focus=us;f.group=D;f.unit=us[0];
  const where=list(us.map(unitName),'and');
  f.why='These '+numWord(k)+' squares in '+where+' can only hold '+list(D)+'. '+cap(numWord(k))+' squares, '+numWord(k)+' digits: they’ll use them all up between them. So no other square in '+where+' can be '+list(D,'or')+'.';
 }
 if(t===S.HIDDEN_SUBSET){
  const erased=new Set(cut.map(c=>c.join(':')));
  const D=values(key.reduce((a,i)=>a|maskOf(values(m[i]).filter(d=>!erased.has(i+':'+d))),0)),k=key.length;
  const u=commonUnits(key).find(u=>units[u].every(i=>key.includes(i)||!(m[i]&maskOf(D))))??commonUnits(key)[0];
  f.title='Hidden '+groupWord(k);f.focus=[u];f.group=D;f.unit=u;
  f.why='In '+unitName(u)+', '+list(D)+' can only go in these '+numWord(k)+' squares. So these squares are taken by '+list(D)+', and any other notes in them can be erased.';
 }
 if(t===S.POINTING){
  const bx=boxOf(key[0]),line=key.every(i=>row(i)===row(key[0]))?rowOf(key[0]):colOf(key[0]);
  f.title='Pointing '+(key.length===2?'pair':'triple');f.focus=[bx,line];f.box=bx;f.line=line;
  f.why='In '+unitName(bx)+', every square that could be '+n+' sits in '+unitName(line)+'. So the box’s '+n+' will land on '+unitName(line)+', and the rest of '+unitName(line)+', outside the box, can’t be '+n+'.';
 }
 if(t===S.BOXLINE){
  const bx=boxOf(key[0]),line=key.every(i=>row(i)===row(key[0]))?rowOf(key[0]):colOf(key[0]);
  f.title='Box/line reduction';f.focus=[line,bx];f.box=bx;f.line=line;
  f.why='On '+unitName(line)+', every square that could be '+n+' is inside '+unitName(bx)+'. So that line’s '+n+' will be in the box, and the box’s other squares can’t be '+n+'.';
 }
 if(t===S.XWING||t===S.SWORDFISH){
  const s=fishShape(move);
  f.title=t===S.XWING?'X-Wing':'Swordfish';f.focus=s.baseU;f.shape=s;
  const B=lineList(s.baseKind,s.bases),C=lineList(s.crossKind,s.crosses);
  f.why='In '+B+', the '+n+'s can only go in '+C+'. Each of those '+s.baseKind+'s needs '+aN(n)+', and no two can share a '+s.crossKind+', so together they fill '+C+' with one '+n+' each. No other square in '+C+' can be '+n+'.';
 }
 if(t===S.KITE){
  const k=kiteShape(move,m,n);
  f.title='Two-String Kite';f.focus=[k.rowU,k.colU];f.kite=k;
  const R=unitName(k.rowU),C=unitName(k.colU),K=unitName(k.knotBox);
  f.why='In '+R+' and '+C+', the '+n+' has only two places each. One end of each sits in '+K+', so only one of them can be '+n+'. That means at least one free end is '+n+', so any square that sees both free ends can’t be '+n+'.';
 }
 if(t===S.COLORING){
  const c=colourShape(move,b,m,n);
  f.title='Simple Coloring';f.colour=c;f.focus=[...new Set([...(c.clash?[c.clash.u]:[]),...c.links.map(l=>l[2])])];
  f.why='The '+n+'s in these '+c.cells.length+' squares are joined by strong links. Color them in two alternating colors: one color is all '+n+'s, the other has none. '+(c.rule==='wrap'?'Two '+colourName(c.clash.side)+' squares share '+unitName(c.clash.u)+', so '+colourName(c.clash.side)+' can’t be '+n+'. Erase '+n+' from every '+colourName(c.clash.side)+' square.':'Any square that sees both colors can’t be '+n+'.');
 }
 if(t===S.SKYSCRAPER){
  const sky=skyShape(move,m);
  f.title='Skyscraper';f.focus=sky.baseU;f.sky=sky;
  const B=lineList(sky.baseKind,sky.bases),F=lineName(sky.floorU);
  f.why='In '+B+', the '+n+' has only two places each. Their floor squares share '+F+', so only one of them can be '+n+'. That means at least one roof square is '+n+', so any square that sees both roof squares can’t be '+n+'.';
 }
 if(t===S.XYZWING){
  const pivot=key.find(i=>size(m[i])===3),wings=key.filter(i=>i!==pivot);
  const [px,py]=values(m[pivot]).filter(d=>d!==n);
  const w1=wings.find(w=>m[w]&bit(px)),w2=wings.find(w=>w!==w1);
  f.title='XYZ-Wing';f.pivot=pivot;f.wings=[w1,w2];f.xyz=[px,py,n];
  f.focus=[...new Set(wings.map(w=>commonUnits([pivot,w]).sort((a,b)=>b-a)[0]))];
  f.why='The pivot can be '+list([px,py,n].sort((a,b)=>a-b),'or')+'. If it’s '+px+', the wing with '+px+' and '+n+' is '+n+'. If it’s '+py+', the other wing is '+n+'. If it’s '+n+', the '+n+' is in the pivot. So one of the three is always '+n+', and any square that sees all three can’t be '+n+'.';
 }
 if(t===S.WWING){
  const w=wwShape(move,m),U=unitName(w.linkU);
  f.title='W-Wing';f.ww=w;
  f.focus=[...new Set([w.linkU,...w.wings.map((a,k)=>commonUnits([a,w.ends[k]])[0])])];
  f.why='The two wings can only be '+list(w.pair,'or')+'. In '+U+', the '+w.y+' has just two places, one seeing each wing. If neither wing were '+w.x+', both would be '+w.y+', and '+U+' would have no room for its '+w.y+'. So one wing is '+w.x+', and any square that sees both can’t be '+w.x+'.';
 }
 if(t===S.ER){
  const e=erShape(move,m,n),BX=unitName(e.boxU),NL=unitName(e.nearU),FL=unitName(e.farU),LU=unitName(e.linkU);
  f.title='Empty Rectangle';f.er=e;f.focus=[e.boxU,e.linkU];
  f.why='In '+BX+', every '+n+' sits in '+unitName(e.rowU)+' or '+unitName(e.colU)+'. In '+LU+', the '+n+' has two places, one of them in '+NL+'. If the square where '+FL+' meets '+unitName(e.crossU)+' were '+n+', the link’s '+n+' would be the one in '+NL+', and the box would have no room left for its '+n+'. So that square can’t be '+n+'.';
 }
 if(t===S.XYWING){
  const pivot=key.find(i=>!(m[i]&bit(n)));
  const wings=key.filter(i=>i!==pivot);
  const [px,py]=values(m[pivot]);
  const w1=wings.find(w=>m[w]&bit(px)),w2=wings.find(w=>w!==w1);
  f.title='XY-Wing';f.focus=[...new Set([boxOf(pivot),...wings.map(w=>commonUnits([pivot,w]).sort((a,b)=>b-a)[0])])];f.pivot=pivot;f.wings=[w1,w2];
  f.why='The pivot can only be '+px+' or '+py+'. If it’s '+px+', the wing with '+px+' and '+n+' must be '+n+'. If it’s '+py+', the other wing must be '+n+'. One wing is '+n+' either way, so any square that sees both wings can’t be '+n+'.';
  f.xyz=[px,py,n];
 }
 return f;
}

/* ============================================================
   "Explain it" answer options. One right answer plus believable beginner
   mistakes, written in the same voice. A distractor is only offered when it
   is actually false on this board. Each wrong one carries its own correction.
   ============================================================ */
function explainSet(x){
 const {t,b,m,move,facts:f}=x;
 const n=f?.digit;
 const opts=[];let q='',right='';
 const W=(text,why,marks={},valid=true)=>{if(valid)opts.push({text,why,marks})};
 if(t===S.SCAN){
  const u=x.unit,U=unitName(u),i=move.put[0];
  const blank=units[u].filter(j=>!b[j]&&j!==i);
  q='Why must '+n+' go here?';
  right=['Every other empty square in '+U+' already sees '+aN(n)+' in its '+scanVia(u)+'.','Each other empty square in '+U+' is blocked by '+aN(n)+' in its '+scanVia(u)+', so only this one is left.'];
  W(cap(U)+' has only one empty square left, so the '+n+' has to go there.',cap(U)+' has '+numWord(blank.length+1)+' empty squares, not just this one.',{outline:[u]});
  const lineKind=u<9?'column':'row',lineOf=u<9?col:row;
  const notByLine=blank.filter(j=>!b.some((v,k)=>v===n&&lineOf(k)===lineOf(j)));
  W('Every other empty square in '+U+' has '+aN(n)+' somewhere in its '+lineKind+'.','Not all of them: the outlined '+plural(notByLine.length,'square')+' '+(notByLine.length===1?'has':'have')+' no '+n+' in '+(notByLine.length===1?'its':'their')+' '+lineKind+'.',{miss:notByLine},notByLine.length>0&&u<18);
  const boxFree=blank.filter(j=>!units[boxOf(j)].some(k=>b[k]===n));
  W('This is the only empty square in '+U+' with no '+n+' anywhere in its box.','The outlined '+plural(boxFree.length,'square')+' '+(boxFree.length===1?'has':'have')+' no '+n+' in '+(boxFree.length===1?'its':'their')+' box either.',{miss:boxFree},boxFree.length>0&&u<18);
  const boxNotByBox=blank.filter(j=>!units[boxOf(j)].some(k=>b[k]===n));
  if(u>=18){
   const notByRow=blank.filter(j=>!units[rowOf(j)].some(k=>b[k]===n));
   W('Every other empty square in '+U+' has '+aN(n)+' somewhere in its row.','Not all of them: the outlined '+plural(notByRow.length,'square')+' '+(notByRow.length===1?'has':'have')+' no '+n+' in '+(notByRow.length===1?'its':'their')+' row.',{miss:notByRow},notByRow.length>0);
   const notByCol=blank.filter(j=>!units[colOf(j)].some(k=>b[k]===n));
   W('Every other empty square in '+U+' has '+aN(n)+' somewhere in its column.','Not all of them: the outlined '+plural(notByCol.length,'square')+' '+(notByCol.length===1?'has':'have')+' no '+n+' in '+(notByCol.length===1?'its':'their')+' column.',{miss:notByCol},notByCol.length>0);
  }else W('Every other empty square in '+U+' has '+aN(n)+' somewhere in its box.','Not all of them: the outlined '+plural(boxNotByBox.length,'square')+' '+(boxNotByBox.length===1?'has':'have')+' no '+n+' in '+(boxNotByBox.length===1?'its':'their')+' box.',{miss:boxNotByBox},boxNotByBox.length>0);
 }
 if(t===S.NOTES){
  const i=x.cell,d=x.missing[hash(x.id)%x.missing.length];
  const kind=unitKind(blockersOf(b,i,d)[0]);
  x.askDigit=d;
  q='Why isn’t '+d+' one of this square’s notes?';
  right='There’s already '+aN(d)+' in this square’s '+kind+'.';
  const blocker=units[blockersOf(b,i,d)[0]].find(j=>b[j]===d);
  for(const k of ['row','column','box'])if(k!==kind)W('There’s already '+aN(d)+' in this square’s '+k+'.','Check the '+k+' again (outlined): there’s no '+d+' in it.',{outline:[{row:rowOf(i),column:colOf(i),box:boxOf(i)}[k]]});
  W('A square next to it already has '+d+' as one of its notes.','A note on its own doesn’t rule anything out: it’s only a possibility.',{});
 }
 if(t===S.NAKED_SINGLE){
  const i=move.put[0];
  q='Why must '+n+' go here?';
  right=['Its row, column and box already contain every digit except '+n+'.','This square has only one note left, so '+n+' is all that fits.'];
  const rowMissing=digits.filter(d=>!units[rowOf(i)].some(j=>b[j]===d));
  W(n+' is the only digit missing from this square’s row.','The row alone is still missing '+list(rowMissing)+'.',{outline:[rowOf(i)]},rowMissing.length>1);
  const others=units[boxOf(i)].filter(j=>j!==i&&m[j]&bit(n));
  W('No other square in its box has '+aN(n)+' note, so the '+n+' goes here.','Other squares in the box have '+n+' notes too (outlined).',{miss:others},others.length>0);
  const colMissing=digits.filter(d=>!units[colOf(i)].some(j=>b[j]===d));
  W(n+' is the only digit missing from this square’s column.','The column alone is still missing '+list(colMissing)+'.',{outline:[colOf(i)]},colMissing.length>1);
  W('Its box is missing only one digit, and that digit is '+n+'.','The box has '+numWord(units[boxOf(i)].filter(j=>!b[j]).length)+' empty squares, so it’s missing more than one digit.',{outline:[boxOf(i)]},units[boxOf(i)].filter(j=>!b[j]).length>1);
 }
 if(t===S.HIDDEN_SINGLE){
  const i=move.put[0],u=f.unit,U=unitName(u),ns=values(m[i]);
  q='Why must '+n+' go here?';
  right=[cap(U)+' needs '+aN(n)+', and this is the only square in it that can take one.','In '+U+', no other square has '+aN(n)+' note, so the '+n+' has just this one place.'];
  W('This square has only one note left, so '+n+' is all that fits.','This square still has '+list(ns)+'.',{},ns.length>1);
  W(cap(U)+' is missing only one digit, and that digit is '+n+'.',cap(U)+' has '+numWord(units[u].filter(j=>!b[j]).length)+' empty squares, so it’s missing more than one digit.',{outline:[u]},units[u].filter(j=>!b[j]).length>1);
  W('Its row, column and box already contain every digit except '+n+'.','That would make it a naked single, but this square still has '+list(ns)+' as notes.',{outline:[u]},ns.length>1);
  const elsewhere=unitsOfCell(i).filter(v=>v!==u&&units[v].filter(j=>m[j]&bit(n)).length>1);
  W('In every row, column and box through this square, '+n+' has just this one place.','Not every one: in '+unitName(elsewhere[0])+' the '+n+' has other places too (outlined).',{outline:[elsewhere[0]]},elsewhere.length>0);
 }
 if(t===S.ELIM){
  q='Why can the marked '+n+'s be erased?';
  right=['Each one shares a row, column or box with the '+n+' that was just placed.','They can all see the new '+n+', and no row, column or box can hold two '+n+'s.'];
  W('Every note in a square next to a new digit has to be cleared.','A new '+n+' says nothing about the other digits, so they stay.',{});
  W(cap(aN(n))+' appears once on the whole board, so every other '+n+' note goes.','There are nine '+n+'s on a finished board, not just one.',{});
  W('They’re out of date only where a square shares both a box and a row or column.','Some of the marked '+n+'s share only one of those with the new '+n+'.',{},move.cut.some(([j])=>!(box(j)===box(move.key[0])&&(row(j)===row(move.key[0])||col(j)===col(move.key[0])))));
  W('Only the '+n+' notes in the same box as the new '+n+' need to go.','Some of the marked '+n+'s are outside its box.',{},move.cut.some(([j])=>box(j)!==box(move.key[0])));
 }
 if(t===S.NAKED_SUBSET){
  const D=f.group,k=move.key.length,U=unitName(f.unit);
  // the areas the group erases in (a pair in one column and one box uses its digits up in both)
  const cutIn=commonUnits(move.key).filter(u=>move.cut.some(([j])=>units[u].includes(j))),UA=cutIn.length?list(cutIn.map(unitName)):U;
  q='Why can the marked notes be erased?';
  right=['The '+numWord(k)+' purple squares only hold '+list(D)+', so those digits are used up in '+UA+'.',cap(numWord(k))+' squares in '+UA+' share just '+numWord(k)+' digits, '+list(D)+', so no other square there can be one of them.'];
  W('The purple squares share a note, so that note can’t appear anywhere else in '+U+'.','Sharing one note isn’t enough: squares share notes all the time. Count how many digits the purple squares hold between them.',{});
  W('The purple squares need '+list(D)+', so any square that sees one of them can drop those digits.','Seeing just one purple square isn’t enough: that square might be a different digit from the one you’d erase. Only a square in '+list(commonUnits(move.key).map(unitName),'or')+' (outlined) sees '+(k===2?'both':'all '+numWord(k))+'.',{outline:commonUnits(move.key)});
  W(list(D)+' have nowhere else to go in '+U+', so the purple squares drop their other notes.','That’s a hidden group. The purple squares hold only '+list(D)+', and the rest of '+U+' (outlined) still has '+list(D,'or')+' notes.',{outline:[f.unit]});
 }
 if(t===S.HIDDEN_SUBSET){
  const D=f.group,k=move.key.length,U=unitName(f.unit);
  q='Why can the marked notes be erased?';
  right=['In '+U+', '+list(D)+' only fit in the purple squares, so those squares must hold '+list(D)+'.',list(D)+' have no other place in '+U+', so the purple squares are taken by them and lose their other notes.'];
  W('The purple squares hold only '+list(D)+', so those digits can go from the rest of '+U+'.','The purple squares have other notes too, not only '+list(D)+'.',{});
  W('In '+U+', '+list(D)+' only fit in the purple squares, so the other squares in '+U+' lose their '+list(D,'and')+' notes.','No other square in '+U+' (outlined) has '+list(D,'or')+' notes. The notes to erase (red) are in the purple squares.',{outline:[f.unit]});
  W('Every other square in '+U+' is full, so the purple squares keep only '+list(D)+'.','Other squares in '+U+' are still empty.',{},units[f.unit].some(i=>!b[i]&&!move.key.includes(i)));
 }
 if(t===S.POINTING||t===S.BOXLINE){
  const B=unitName(f.box),L=unitName(f.line);
  const onLineAll=units[f.line].filter(i=>m[i]&bit(n)).every(i=>box(i)===box(move.key[0]));
  const inBoxAll=units[f.box].filter(i=>m[i]&bit(n)).every(i=>units[f.line].includes(i));
  const alt=hash(x.id+'r')%2;
  const pointRight=alt?'The box’s '+n+' has to land on '+L+', so no square on '+L+' outside '+B+' can be '+n+'.':'Every '+n+' in '+B+' sits on '+L+', so the rest of '+L+' can’t be '+n+'.';
  const claimRight=alt?L.replace(/^the/,'The')+'’s '+n+' has to land inside '+B+', so the box’s squares off the line can’t be '+n+'.':'Every '+n+' on '+L+' sits in '+B+', so the box’s other squares can’t be '+n+'.';
  q='Why can the marked '+n+'s be erased?';
  if(t===S.POINTING){right=pointRight;W(claimRight,'Check '+L+' (outlined): it has '+n+'s outside the box too.',{outline:[f.line]},!onLineAll)}
  else{right=claimRight;W(pointRight,'Check '+B+' (outlined): it has '+n+'s off the line too.',{outline:[f.box]},!inBoxAll)}
  W('The purple squares share '+aN(n)+', so any square that sees one of them loses its '+n+'.','Seeing one purple square isn’t enough: the '+n+' might be in another purple square. Only squares that see every purple square can lose it.',{outline:[t===S.POINTING?f.line:f.box]});
  W(cap(t===S.POINTING?B:L)+' already has its '+n+', so the marked squares can’t be '+n+'.',cap(t===S.POINTING?B:L)+' has no '+n+' placed yet.',{});
 }
 if(t===S.XWING||t===S.SWORDFISH){
  const s=f.shape,B=lineList(s.baseKind,s.bases),C=lineList(s.crossKind,s.crosses);
  q='Why can the marked '+n+'s be erased?';
  right=[cap(B)+' must put their '+n+'s in '+C+', so the rest of '+C+' can’t be '+n+'.','Between them, '+B+' fill '+C+' with one '+n+' each, so there’s no room for another '+n+' there.'];
  const crossAlso=s.crossU.every(u=>units[u].filter(i=>m[i]&bit(n)).every(i=>move.key.includes(i)));
  W(cap(C)+' must put their '+n+'s in '+B+', so the rest of '+B+' can’t be '+n+'.','Check '+C+' (outlined): they have '+n+'s outside the purple squares too.',{outline:s.crossU},!crossAlso);
  W('The purple squares form a '+(t===S.XWING?'rectangle':'grid')+', so any '+n+' inside it can be erased.','The shape alone rules nothing out. Look at where '+B+' (outlined) can put their '+n+'s.',{outline:s.baseU});
  W('Each of '+B+' has more than one '+n+', so those '+n+'s can all go.','If every '+n+' there went, those '+s.baseKind+'s would have nowhere left for the '+n+'.',{});
  W('The '+n+'s in '+B+' are in the same boxes, so the boxes can drop the rest.','Boxes aren’t part of this pattern.',{});
 }
 if(t===S.KITE){
  const K=unitName(f.kite.knotBox);
  q='Why can the marked '+n+'s be erased?';
  right=['At least one free end must be '+n+', and these squares see both free ends.','The knot box holds at most one '+n+', so a free end is '+n+'. These squares see both free ends.'];
  W('Both knot squares must be '+n+', so the box is full of '+n+'s.','The knot squares share '+K+', so at most one of them can be '+n+'.',{});
  W('Every square in the kite is '+n+', so everything near it loses '+n+'.','Each string holds just one '+n+', so not every square in the kite can be '+n+'.',{});
  W('Both free ends are '+n+', so everything near them loses '+n+'.','Not both for sure: at least one free end is '+n+', but the other one might not be. So only a square that sees both is safe to erase from.',{});
  W('The square where the kite’s row and column cross always loses its '+n+'.','Where the row and column cross isn’t special on its own.',{},!kiteCrossingCut(move,f));
 }
 if(t===S.COLORING){
  const c=f.colour;
  q='Why can the marked '+n+'s be erased?';
  const both='Each strong link has '+aN(n)+' at both ends.',bothWhy='A strong link means exactly one end is '+n+', never both.';
  if(c.rule==='wrap'){
   const C=colourName(c.clash.side),O=colourName(1-c.clash.side),U=unitName(c.clash.u);
   right=['Two '+C+' squares share '+U+'. An area can’t hold two '+n+'s, so '+C+' isn’t '+n+'.',cap(C)+' appears twice in '+U+', so '+C+' is the false color and loses its '+n+'s.'];
   W('Two '+C+' squares share '+U+', so '+C+' must be '+n+'.','If '+C+' were '+n+', '+U+' would hold two '+n+'s.',{});
   W('The '+O+' squares see the '+C+' ones, so '+O+' loses its '+n+'s.','Seeing the other color doesn’t rule '+O+' out.',{});
   W(both,bothWhy,{});
  }else{
   right=['One color is all '+n+'s. Whichever it is, these squares see a square of that color.','These squares see both colors, and one color is '+n+', so they can’t be '+n+'.'];
   W('Blue is '+n+', so every square that sees a blue square loses '+n+'.','You don’t know yet which color is '+n+'.',{});
   W('Every square in the chain is '+n+', so everything near it loses '+n+'.','Only one color of the chain is '+n+', never both.',{});
   W(both,bothWhy,{});
  }
 }
 if(t===S.SKYSCRAPER){
  const sk=f.sky,F=unitName(sk.floorU);
  q='Why can the marked '+n+'s be erased?';
  right=['At least one roof square must be '+n+', and these squares see both of them.',cap(aN(n))+' has to sit on the roof, and these squares see both roof squares.'];
  W('One floor square must be '+n+', and these squares see both of them.','Nothing forces a floor square to be '+n+': both could be other digits.',{});
  W('The roof squares are both '+n+', so everything near them loses '+n+'.','Not both for sure: at least one roof square is '+n+', but the other one might not be. So only a square that sees both is safe to erase from.',{});
  W('Each '+sk.baseKind+' has two '+n+'s, so all four squares are '+n+'.','Each '+sk.baseKind+' holds just one '+n+', so only two of the four squares are '+n+'.',{});
  W('The four squares make a rectangle, so it works like an X-Wing.','It isn’t a rectangle. The roof squares don’t line up.',{});
 }
 if(t===S.XYWING){
  const [px,py,z]=f.xyz;
  q='Why can the marked '+z+'s be erased?';
  right=['The pivot is '+px+' or '+py+', and either way a wing becomes '+z+', so squares seeing both wings lose '+z+'.','Whichever the pivot is, one wing ends up '+z+'. These squares see both wings, so they can’t be '+z+'.'];
  W('One wing will be '+z+', so any square that sees either wing can drop its '+z+'.','Seeing one wing isn’t enough: that wing might be its other digit, with the '+z+' in the other wing. A square has to see both.',{});
  W('The pivot has two notes, so we can assume it’s '+px+' and follow that.','Never assume: the pivot could just as well be '+py+'.',{});
  W('The pivot and the wings all share '+z+', so the pivot is '+z+'.','The pivot has no '+z+' note at all.',{});
  W('The two wings share '+z+', so neither wing can actually be '+z+'.','Sharing a note doesn’t rule it out: either wing can still be '+z+'.',{});
 }
 if(t===S.XYZWING){
  const [px,py,z]=f.xyz;
  q='Why can the marked '+z+'s be erased?';
  right=['The '+z+' is in the pivot or a wing, and these squares see all three.','Whatever the pivot is, one of the three squares is '+z+', and these squares see all three.'];
  W('One wing will be '+z+', so any square that sees both wings loses its '+z+'.','The '+z+' could be in the pivot instead: it has '+aN(z)+' note too. A square has to see the pivot as well.',{});
  W('The pivot has three notes, so it can’t be '+z+'. Only the wings can.','Three notes alone don’t rule out '+z+': it’s still one of the pivot’s notes.',{});
  W('The wings share '+z+', so the pivot can drop its '+z+'.','The pivot can still be '+z+'. The wings sharing it doesn’t change that.',{});
  W('All three squares will be '+z+', so everything near them loses '+z+'.','They can’t all be '+z+': the pivot shares an area with each wing.',{});
 }
 if(t===S.WWING){
  const w=f.ww,X=w.x,Y=w.y;
  q='Why can the marked '+X+'s be erased?';
  right=['One wing must be '+X+', and these squares see both wings.','If neither wing were '+X+', both would be '+Y+', and the link would have no '+Y+'. So one wing is '+X+'.'];
  W('Both wings are '+X+', so everything near them loses '+X+'.','Only one wing needs to be '+X+', and you don’t know which.',{});
  W('The wings hold the same two notes, so they’re a naked pair.','They don’t share a row, column or box, so they aren’t a pair.',{});
  W('The link’s ends see the wings, so squares that see an end lose '+X+'.','The link is about '+Y+', not '+X+'. Seeing one of its ends says nothing about '+X+'.',{});
  W('Both ends of the link are '+Y+', so neither wing can be '+Y+'.','A strong link means exactly one end is '+Y+', never both.',{});
  W('One wing will be '+X+', so any square that sees either wing loses its '+X+'.','You don’t know which wing it’ll be, so seeing just one isn’t enough.',{});
 }
 if(t===S.ER){
  const e=f.er,NL=unitName(e.nearU),FL=unitName(e.farU);
  q='Why can the marked '+n+' be erased?';
  right=['If it were '+n+', the link’s '+n+' would be in '+NL+', and the box would have no room for '+aN(n)+'.','Whichever end of the link is '+n+', this square sees '+aN(n)+': the far end itself, or the box’s '+n+' in '+FL+'.'];
  W('The box’s '+n+'s all sit in one line, so the rest of that line loses its '+n+'.','They sit in a row and a column, not in one line.',{outline:[e.boxU]});
  W('This square sees both ends of the strong link.','It doesn’t see the near end of the link.',{});
  W('Both ends of the link are '+n+', so squares near them lose '+n+'.','A strong link means exactly one end is '+n+', never both.',{});
  W('The box’s '+n+' must be in '+NL+', so '+FL+' loses its '+n+'s.','You don’t know yet which line holds the box’s '+n+'.',{});
  W('The empty part of the box can’t hold '+aN(n)+', so squares in line with it can’t either.','The empty part just has no '+n+' notes. On its own it rules nothing out.',{outline:[e.boxU]});
 }
 if(t===S.STRONG){
  const U=unitName(x.unit),[a,c]=move.key,both=size(m[a])===2&&size(m[c])===2;
  q='Why is this a strong link?';
  right=['The '+n+' has no other place to go in '+U+'.','Only these two squares in '+U+' can be '+n+'.'];
  W('Both squares have exactly two notes each.','Count the notes: '+list(values(m[a]))+' in one, '+list(values(m[c]))+' in the other.',{},!both);
  W('Both squares will end up as '+n+'.','They share '+U+', so they can’t both be '+n+'.',{});
  for(const v of commonUnits(move.key).filter(v=>v!==x.unit)){const o=units[v].filter(i=>!b[i]&&m[i]&bit(n));
   W('Only these two squares in '+unitName(v)+' can be '+n+'.','Not in '+unitName(v)+': it has '+numWord(o.length)+' '+n+' notes (outlined). Count them in '+U+'.',{outline:[v]},o.length>2&&!units[v].some(i=>b[i]===n))}
  W('No other square on the board can be '+n+'.','Other squares on the board can still be '+n+'.',{});
 }
 if(t===S.CORNER){
  const U=unitName(x.unit),k=move.key.length,K=numWord(k),blank=units[x.unit].filter(j=>!b[j]);
  q='Why mark '+aN(n)+' in these '+K+' squares?';
  right=['They’re the only squares in '+U+' that can still take '+aN(n)+'.','Every other empty square in '+U+' already sees '+aN(n)+', so it’s one of these.'];
  W('The '+n+' goes in '+(k===2?'both':'all three')+' of them, so each one gets a mark.','A box holds just one '+n+', so it can’t go in '+(k===2?'both':'all three')+'.',{});
  W(cap(U)+' has just '+K+' empty squares left, so they get the marks.',cap(U)+' has '+numWord(blank.length)+' empty squares.',{outline:[x.unit]},blank.length>k);
  for(const [w,U2] of [['row',rowOf],['column',colOf]]){const o=blank.filter(j=>!move.key.includes(j)&&!units[U2(j)].some(c=>b[c]===n));
   W('They’re the only squares in '+U+' with no '+n+' in their '+w+'.','Not the only ones: the outlined '+plural(o.length,'square')+' '+(o.length===1?'has':'have')+' no '+n+' in '+(o.length===1?'its':'their')+' '+w+' either. '+(o.length===1?'It’s':'They’re')+' blocked by '+aN(n)+' in '+(o.length===1?'its':'their')+' '+(w==='row'?'column':'row')+'.',{miss:o},o.length>0)}
  W('Every square on the board that could be '+aN(n)+' gets a corner mark.','Only a box that’s down to two or three places gets marks. More than that is just clutter.',{});
 }
 if(t===S.CENTER){
  const i=x.cell,ns=x.notes,D=list(ns),missing=u=>digits.filter(d=>!units[u].some(j=>b[j]===d));
  q='Why are '+D+' the center marks here?';
  right=['Every other digit is already in its row, column or box.','Its row, column and box already hold every other digit.'];
  for(const [u,w] of [[rowOf(i),'row'],[colOf(i),'column'],[boxOf(i),'box']]){const M=missing(u);W(D+' are the only digits missing from its '+w+'.','Its '+w+' alone is still missing '+list(M)+'.',{outline:[u]},M.length>ns.length)}
  const rc=digits.filter(d=>![rowOf(i),colOf(i)].some(u=>units[u].some(j=>b[j]===d))),boxOnly=rc.filter(d=>!ns.includes(d));
  W(D+' are the only digits its row and column don’t have.','Its row and column still leave '+list(rc)+'.',{outline:[rowOf(i),colOf(i)]},boxOnly.length>0);
  W('Center marks list the digits this square can’t be.','It’s the other way round: center marks are what a square can still be.',{});
 }
 // a wording of the right answer and three wrong ones, picked per board so a round can't be learned by heart
 if(Array.isArray(right))right=right[hash(x.id+'r')%right.length];
 // three wrong ones whose lengths keep the right answer from standing out
 const pool_=seededShuffle(opts,hash(x.id+'w')),fits=w=>{const avg=w.reduce((a,o)=>a+o.text.length,0)/w.length;return right.length<=avg*1.6&&right.length>=avg*0.6};
 const wrongs=[...choose(pool_,3)].find(fits)??pool_.slice(0,3);
 const all=seededShuffle([{text:right,right:true},...wrongs],hash(x.id+'opts'));
 return {q,all};
}
