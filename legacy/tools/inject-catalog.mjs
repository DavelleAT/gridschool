// Writes tools/catalog.json into js/data.js (between the CATALOG markers).
import fs from 'node:fs';
import path from 'node:path';
import {root,dataPath} from './engine.mjs';
const cat=JSON.parse(fs.readFileSync(path.join(root,'tools/catalog.json'),'utf8'));
// Spot practice boards moved through time (tools/build-spot-boards.mjs), per skill
const spotPath=path.join(root,'tools/spot-boards.json'),spot=fs.existsSync(spotPath)?JSON.parse(fs.readFileSync(spotPath,'utf8')):{};
const slim={};
// (only the skills with a yes-or-no Practice question have "no move" boards)
for(const t of Object.keys(cat).sort((a,b)=>a-b)){slim[t]={};for(const k of ['ex','drill','none','apply','watch'])if(cat[t][k])slim[t][k]=cat[t][k].map(({g,...p})=>p);if(spot[t])slim[t].spot=spot[t]}
const html=fs.readFileSync(dataPath,'utf8');
const out=html.replace(/\/\*CATALOG\*\/[\s\S]*?\/\*END\*\//,()=>'/*CATALOG*/'+JSON.stringify(slim)+'/*END*/');
if(out===html&&!html.includes('/*CATALOG*/'))throw new Error('markers missing');
fs.writeFileSync(dataPath,out);
console.log('catalog injected:',Object.keys(slim).map(t=>t+':'+['ex','drill','none','apply'].map(k=>slim[t][k]?.length??'-').join('/')).join(' '));
