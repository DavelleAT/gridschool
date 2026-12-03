// Writes tools/play-puzzles.json into js/data.js as the Play library (the line starting `const playLibrary=`).
// Each puzzle is [givens as 81 digits, hardest technique id, steps per technique], easier first.
//   node tools/inject-play.mjs
import fs from 'node:fs';
import path from 'node:path';
import {root,dataPath} from './engine.mjs';
export const LEVEL_KEYS=['easy','medium','hard','expert'];
export const slimPlay=data=>Object.fromEntries(LEVEL_KEYS.map(l=>[l,data[l].map(q=>[q.p,q.hardest,q.uses])]));
export const playLine=data=>'const playLibrary='+JSON.stringify(slimPlay(data))+';';
if(process.argv[1]&&path.resolve(process.argv[1])===new URL(import.meta.url).pathname){
  const data=JSON.parse(fs.readFileSync(path.join(root,'tools/play-puzzles.json'),'utf8'));
  const src=fs.readFileSync(dataPath,'utf8');
  const re=/^const (?:playLibrary|library)=.*;$/m;
  if(!re.test(src))throw new Error('no library line in js/data.js');
  fs.writeFileSync(dataPath,src.replace(re,()=>playLine(data)));
  console.log('Play library injected:',LEVEL_KEYS.map(l=>l+' '+data[l].length).join(', '));
}
