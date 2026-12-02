// Renders the app icons (PNG) from an SVG drawn in the sticker style.  node tools/make-icons.mjs
import {chromium} from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import {root} from './engine.mjs';

// 3x3 sticker grid: ink outline, hard shadow, coloured squares like the header logo.
export function iconSvg({pad=0.16,bg='#6b4cf6'}={}){
  const S=512,inner=S*(1-2*pad),x0=S*pad,y0=S*pad,cell=inner/3,ink='#2a2140';
  const fill=['#ff6b6b','#fff','#ffd43b','#fff','#b197fc','#fff','#51cf66','#fff','#4dabf7'];
  const sh=inner*0.045,bw=inner*0.035,r=inner*0.09;
  let s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">';
  s+='<rect width="512" height="512" fill="'+bg+'"/>';
  s+='<g fill="rgba(255,255,255,.18)">';for(let i=13;i<512;i+=26)for(let j=13;j<512;j+=26)s+='<circle cx="'+i+'" cy="'+j+'" r="2.2"/>';s+='</g>';
  s+='<rect x="'+(x0+sh)+'" y="'+(y0+sh)+'" width="'+inner+'" height="'+inner+'" rx="'+r+'" fill="'+ink+'"/>';
  s+='<rect x="'+x0+'" y="'+y0+'" width="'+inner+'" height="'+inner+'" rx="'+r+'" fill="#fff" stroke="'+ink+'" stroke-width="'+bw+'"/>';
  for(const k of [1,2]){const a=x0+k*cell,b=y0+k*cell;s+='<line x1="'+a+'" y1="'+(y0+bw/2)+'" x2="'+a+'" y2="'+(y0+inner-bw/2)+'" stroke="'+ink+'" stroke-width="'+bw*0.55+'"/><line x1="'+(x0+bw/2)+'" y1="'+b+'" x2="'+(x0+inner-bw/2)+'" y2="'+b+'" stroke="'+ink+'" stroke-width="'+bw*0.55+'"/>'}
  const g=cell*0.15;
  fill.forEach((f,k)=>{if(f==='#fff')return;const cx=x0+(k%3)*cell+g,cy=y0+Math.floor(k/3)*cell+g;s+='<rect x="'+cx+'" y="'+cy+'" width="'+(cell-2*g)+'" height="'+(cell-2*g)+'" rx="'+cell*0.16+'" fill="'+f+'" stroke="'+ink+'" stroke-width="'+bw*0.7+'"/>'});
  s+='</svg>';return s;
}
if(import.meta.url==='file://'+process.argv[1]){
  const out=path.join(root,'icons');fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch();const page=await browser.newPage();
  const shot=async(name,size,opts)=>{
    await page.setViewportSize({width:size,height:size});
    await page.setContent('<html><body style="margin:0">'+iconSvg(opts).replace('width="512" height="512"','width="'+size+'" height="'+size+'"')+'</body></html>');
    await page.screenshot({path:path.join(out,name),clip:{x:0,y:0,width:size,height:size}});
  };
  await shot('icon-512.png',512,{pad:.16});
  await shot('icon-192.png',192,{pad:.16});
  await shot('apple-touch-icon.png',180,{pad:.16});
  await shot('icon-maskable-512.png',512,{pad:.24});
  await shot('favicon-32.png',32,{pad:.06});
  await browser.close();
  console.log('icons written to',out);
}
