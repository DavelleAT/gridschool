// Writes tools/catalog.json into index.html (between the CATALOG markers).
import fs from 'node:fs';
import path from 'node:path';
import {root,htmlPath} from './engine.mjs';
const cat=JSON.parse(fs.readFileSync(path.join(root,'tools/catalog.json'),'utf8'));
const slim={};
for(const t of Object.keys(cat).sort((a,b)=>a-b)){slim[t]={};for(const k of ['ex','drill','none','apply'])slim[t][k]=cat[t][k].map(({g,...p})=>p)}
const html=fs.readFileSync(htmlPath,'utf8');
const out=html.replace(/\/\*CATALOG\*\/[\s\S]*?\/\*END\*\//,'/*CATALOG*/'+JSON.stringify(slim)+'/*END*/');
if(out===html&&!html.includes('/*CATALOG*/'))throw new Error('markers missing');
fs.writeFileSync(htmlPath,out);
console.log('catalog injected:',Object.keys(slim).map(t=>t+':'+['ex','drill','none','apply'].map(k=>slim[t][k].length).join('/')).join(' '));
