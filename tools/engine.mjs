// Loads the solving engine straight out of index.html so tools and tests use the exact code the app runs.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
export const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
export const htmlPath=path.join(root,'index.html');
export function loadEngine(extra=''){
  const html=fs.readFileSync(htmlPath,'utf8');
  const src=html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
  const ctx={};vm.createContext(ctx);
  vm.runInContext(src+'\n'+extra+'\n;this.E={digits,cells,row,col,box,rows,cols,boxes,units,peers,bit,values,size,candidates,find,apply,trace,solutions,logicOrder,choose,movesFor,techRank,toolsUpTo,applyTools,GROUPS,ORDER,decodeNotes,encodeNotes,strongLinks,colourChains,SPOT_SKILLS,spotOneDigit,symmetry,symBoard,symMove,symMask,spotSources,spotLevel,spotBoard,spotFair,spotEmpty,spotShift,SPOT_SQ,spotSingles};',ctx);
  return ctx.E;
}
