// What look-diff records about one screen: every rendered element (tag, a position path, its own text, its box
// and the computed values of the visual properties below, plus ::before / ::after when they have content) and a
// few page-level facts. Runs in the page (page.evaluate), so dump() must stay self-contained.
// Class names, ids and data-* attributes are deliberately left out: renaming them must not count as a change.

export const PROPS=[
  'display','position','top','right','bottom','left','z-index','float','visibility','opacity','overflow-x','overflow-y',
  'width','height','box-sizing','vertical-align',
  'margin-top','margin-right','margin-bottom','margin-left','padding-top','padding-right','padding-bottom','padding-left',
  'row-gap','column-gap',
  'color','background-color','background-image','background-size','background-position','background-repeat','background-clip','background-origin',
  'border-top-color','border-right-color','border-bottom-color','border-left-color',
  'border-top-width','border-right-width','border-bottom-width','border-left-width',
  'border-top-style','border-right-style','border-bottom-style','border-left-style',
  'border-top-left-radius','border-top-right-radius','border-bottom-right-radius','border-bottom-left-radius',
  'outline-color','outline-style','outline-width','outline-offset','box-shadow','text-shadow',
  'font-family','font-size','font-weight','font-style','font-stretch','font-variant-numeric','font-feature-settings','font-variation-settings',
  'line-height','letter-spacing','word-spacing','text-transform','text-align','text-indent','white-space','text-overflow','overflow-wrap','word-break',
  'text-decoration-line','text-decoration-color','text-decoration-style','text-decoration-thickness','text-underline-offset',
  'list-style-type','list-style-position',
  'transform','transform-origin','rotate','scale','translate','filter','backdrop-filter','clip-path','mask-image','mix-blend-mode','isolation',
  'cursor','caret-color','accent-color','appearance','color-scheme','scrollbar-width','scrollbar-color','object-fit',
  'fill','fill-opacity','stroke','stroke-width','stroke-dasharray','stroke-linecap','stroke-linejoin','stroke-opacity',
  'animation-name','animation-duration','animation-timing-function','animation-delay','animation-iteration-count','animation-direction','animation-fill-mode',
  'transition-property','transition-duration','transition-timing-function','transition-delay',
];

export function dump(PROPS){
  const r2=v=>Math.round(v*2)/2;
  // long decimals (color-mix, transforms) are cut to 3 places so float noise can't show as a change
  const tidy=s=>s.replace(/-?\d+\.\d{4,}/g,m=>String(Math.round(parseFloat(m)*1000)/1000));
  const styles=[],seen=new Map();
  const sid=o=>{const k=JSON.stringify(o);let i=seen.get(k);if(i===undefined){i=styles.length;styles.push(o);seen.set(k,i)}return i};
  const read=cs=>{const o={};for(const k of PROPS)o[k]=tidy(cs.getPropertyValue(k));return o};
  const SVG_ATTRS=['d','points','x','y','width','height','cx','cy','r','rx','ry','x1','y1','x2','y2','viewBox','transform','href','xlink:href','fill','stroke','stroke-width','preserveAspectRatio','text-anchor','dominant-baseline'];
  const els=[];
  const walk=(el,path)=>{
    const cs=getComputedStyle(el);
    if(cs.display==='none')return;
    const rec={p:path,s:sid(read(cs))};
    const r=el.getBoundingClientRect();
    rec.b=[r2(r.left+scrollX),r2(r.top+scrollY),r2(r.width),r2(r.height)];
    let text='';for(const n of el.childNodes)if(n.nodeType===3)text+=n.nodeValue;
    text=text.replace(/\s+/g,' ').trim();if(text)rec.t=text;
    const at={};
    if(el instanceof SVGElement)for(const a of SVG_ATTRS)if(el.hasAttribute(a))at[a]=el.getAttribute(a);
    if(el.localName==='img'){at.src=el.getAttribute('src');at.alt=el.getAttribute('alt')}
    if(el.localName==='input'||el.localName==='textarea'){at.value=el.value;at.placeholder=el.placeholder;at.type=el.type;if(el.type==='checkbox'||el.type==='radio')at.checked=el.checked}
    if(el.localName==='a')at.href=el.getAttribute('href');
    if(el.disabled)at.disabled=true;
    if(el.scrollTop||el.scrollLeft)at.scroll=[Math.round(el.scrollTop),Math.round(el.scrollLeft)];
    if(Object.keys(at).length)rec.a=at;
    for(const pe of ['::before','::after']){
      const ps=getComputedStyle(el,pe),c=ps.getPropertyValue('content');
      if(c&&c!=='none'&&c!=='normal')rec[pe==='::before'?'pb':'pa']=sid({content:c,...read(ps)});
    }
    if(el.localName==='input'||el.localName==='textarea'){const ps=getComputedStyle(el,'::placeholder');rec.ph=sid({color:ps.color,opacity:ps.opacity,'font-style':ps.fontStyle})}
    els.push(rec);
    const count={};
    for(const c of el.children){const tag=c.localName;count[tag]=(count[tag]||0)+1;walk(c,path+'>'+tag+(count[tag]>1?'['+count[tag]+']':''))}
  };
  walk(document.documentElement,'html');
  const page={
    title:document.title,
    themeColor:document.querySelector('meta[name="theme-color"]')?.getAttribute('content')??null,
    size:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],
    fonts:[...document.fonts].map(f=>f.family+' '+f.weight+' '+f.style+' '+f.status).sort(),
  };
  return {page,els,styles};
}
