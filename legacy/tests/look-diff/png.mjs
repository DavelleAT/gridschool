// A small PNG reader and writer for look-diff (no dependencies): reads the 8-bit, non-interlaced RGB/RGBA PNGs
// Chromium writes, and writes RGBA PNGs for the diff images.
import zlib from 'node:zlib';

const SIG=Buffer.from([137,80,78,71,13,10,26,10]);

export function readPng(buf){
  if(!buf.subarray(0,8).equals(SIG))throw new Error('not a PNG');
  let o=8,w=0,h=0,depth=0,type=0,inter=0;const idat=[];
  while(o<buf.length){
    const len=buf.readUInt32BE(o),kind=buf.toString('ascii',o+4,o+8),data=buf.subarray(o+8,o+8+len);o+=12+len;
    if(kind==='IHDR'){w=data.readUInt32BE(0);h=data.readUInt32BE(4);depth=data[8];type=data[9];inter=data[12]}
    else if(kind==='IDAT')idat.push(data);
    else if(kind==='IEND')break;
  }
  const ch={2:3,6:4,0:1,4:2}[type];
  if(depth!==8||!ch||inter)throw new Error('unsupported PNG (depth '+depth+', type '+type+', interlace '+inter+')');
  const raw=zlib.inflateSync(Buffer.concat(idat)),stride=w*ch,px=Buffer.alloc(w*h*4);
  let prev=Buffer.alloc(stride),cur=Buffer.alloc(stride);
  for(let y=0;y<h;y++){
    const f=raw[y*(stride+1)],line=raw.subarray(y*(stride+1)+1,(y+1)*(stride+1));
    for(let x=0;x<stride;x++){
      const a=x>=ch?cur[x-ch]:0,b=prev[x],c=x>=ch?prev[x-ch]:0;let v=line[x];
      if(f===1)v+=a;else if(f===2)v+=b;else if(f===3)v+=(a+b)>>1;
      else if(f===4){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);v+=pa<=pb&&pa<=pc?a:pb<=pc?b:c}
      cur[x]=v&255;
    }
    for(let x=0;x<w;x++){
      const s=x*ch,d=(y*w+x)*4;
      if(ch>=3){px[d]=cur[s];px[d+1]=cur[s+1];px[d+2]=cur[s+2];px[d+3]=ch===4?cur[s+3]:255}
      else{px[d]=px[d+1]=px[d+2]=cur[s];px[d+3]=ch===2?cur[s+1]:255}
    }
    [prev,cur]=[cur,prev];
  }
  return {w,h,px};
}

const crcTable=new Int32Array(256).map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c});
const crc=b=>{let c=-1;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^-1)>>>0};
const chunk=(kind,data)=>{const len=Buffer.alloc(4),body=Buffer.concat([Buffer.from(kind,'ascii'),data]),sum=Buffer.alloc(4);len.writeUInt32BE(data.length);sum.writeUInt32BE(crc(body));return Buffer.concat([len,body,sum])};

export function writePng({w,h,px}){
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=6;
  const raw=Buffer.alloc(h*(w*4+1));
  for(let y=0;y<h;y++)px.copy(raw,y*(w*4+1)+1,y*w*4,(y+1)*w*4);
  return Buffer.concat([SIG,chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw,{level:6})),chunk('IEND',Buffer.alloc(0))]);
}

// Pixels that differ between two images (a size change counts every pixel outside the shared area). The diff image
// is image B faded to gray with the differing pixels in red; where only one image has pixels, they are magenta.
export function diffPng(a,b){
  const w=Math.max(a.w,b.w),h=Math.max(a.h,b.h),out=Buffer.alloc(w*h*4);let n=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const d=(y*w+x)*4,inA=x<a.w&&y<a.h,inB=x<b.w&&y<b.h;
    if(!inA||!inB){n++;out[d]=255;out[d+1]=0;out[d+2]=255;out[d+3]=255;continue}
    const ia=(y*a.w+x)*4,ib=(y*b.w+x)*4;
    const same=a.px[ia]===b.px[ib]&&a.px[ia+1]===b.px[ib+1]&&a.px[ia+2]===b.px[ib+2]&&a.px[ia+3]===b.px[ib+3];
    if(same){const g=Math.round(200+(b.px[ib]*.3+b.px[ib+1]*.59+b.px[ib+2]*.11)*55/255);out[d]=out[d+1]=out[d+2]=g;out[d+3]=255}
    else{n++;out[d]=255;out[d+1]=0;out[d+2]=0;out[d+3]=255}
  }
  return {n,image:{w,h,px:out}};
}
