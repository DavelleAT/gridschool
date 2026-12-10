// Load the app’s core scripts in order for tools and tests.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
export const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
export const htmlPath=path.join(root,'index.html');
export const enginePath=path.join(root,'js/core/engine.js');
// js/data.js holds the catalog (between the CATALOG markers) and the Play library
export const dataPath=path.join(root,'js/data.js');
export const readCatalog=()=>JSON.parse(fs.readFileSync(dataPath,'utf8').match(/\/\*CATALOG\*\/([\s\S]*?)\/\*END\*\//)[1]);
export function loadEngine(extra=''){
  const src=[path.join(root,'js/core/curriculum.js'),enginePath,path.join(root,'js/core/spot-stream.js')].map(file=>fs.readFileSync(file,'utf8')).join('\n');
  const ctx={};vm.createContext(ctx);
  // `find` is the old name of findMoves, kept so older tool code and loadEngine(extra) snippets still work
  vm.runInContext(src+'\nvar find=findMoves;\n'+extra+'\n;this.E={find,erWide,digits,cells,row,col,box,rows,cols,boxes,units,peers,bit,values,size,candidates,findMoves,apply,trace,solutions,logicOrder,choose,movesFor,techRank,toolsUpTo,applyTools,GROUPS,ORDER,decodeNotes,encodeNotes,strongLinks,colourChains,SPOT_SKILLS,spotOneDigit,symmetry,symBoard,symMove,symMask,spotSources,spotLevel,spotBoard,spotFair,spotEmpty,spotShift,SPOT_SQ,spotSingles};',ctx);
  return ctx.E;
}
