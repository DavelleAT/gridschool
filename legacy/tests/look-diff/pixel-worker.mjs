// look-diff compare: counts the differing pixels of screenshot pairs off the main thread, and writes the diff images.
import {parentPort} from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import {readPng,writePng,diffPng} from './png.mjs';

parentPort.on('message',({id,a,b,out})=>{
  try{
    const A=readPng(fs.readFileSync(a)),B=readPng(fs.readFileSync(b)),d=diffPng(A,B);
    if(d.n){fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,writePng(d.image))}
    parentPort.postMessage({id,n:d.n,sizeA:[A.w,A.h],sizeB:[B.w,B.h]});
  }catch(e){parentPort.postMessage({id,error:e.message})}
});
