// Offline support. Network first (so updates show up right away), falling back to the saved copy
// when there is no connection. Bump CACHE when the list of files changes.
const CACHE='gridschool-v54';
const NETWORK_TIMEOUT_MS=4000;
const FILES=['./','./index.html','./css/app.css','./css/v2-board.css','./css/v2-lessons.css','./css/v2-play.css','./css/v2-welcome.css','./css/v2-scale.css','./js/core/curriculum.js','./js/core/engine.js','./js/core/spot-stream.js','./js/data.js','./js/lessons.js','./js/progress.js','./js/model/practice.js','./js/teach/prompts.js','./js/ui/task-board.js','./js/teach/check.js','./js/teach/hints.js','./js/model/use-it.js','./js/board.js',
  './js/walkthroughs.js','./js/pip.js','./js/screens.js','./js/spot.js','./js/play.js','./js/settings.js','./js/sound.js','./js/welcome.js','./js/app.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/apple-touch-icon.png','./icons/favicon-32.png','./icons/favicon.svg','./icons/mark.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||new URL(req.url).origin!==location.origin)return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    try{
      const net=await Promise.race([fetch(req),new Promise((_,no)=>setTimeout(()=>no(new Error('slow')),NETWORK_TIMEOUT_MS))]);
      if(net.ok)cache.put(req,net.clone());
      return net;
    }catch(err){
      return (await cache.match(req,{ignoreSearch:true}))||(req.mode==='navigate'&&await cache.match('./index.html'))||Response.error();
    }
  })());
});
