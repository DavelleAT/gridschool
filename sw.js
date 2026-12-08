// Offline support. Network first (so updates show up right away), falling back to the saved copy when there is no
// connection or the server answers with an error (a 503 on a bad day mustn't blank the app). Bump CACHE when the list
// of files changes. Only Gridschool's own caches (CACHE_PREFIX) are ever deleted: Cache Storage is shared by the origin.
const CACHE_PREFIX='gridschool-',CACHE=CACHE_PREFIX+'v54';
const NETWORK_TIMEOUT_MS=4000;
const FILES=['./','./index.html','./css/app.css','./css/v2-board.css','./css/v2-lessons.css','./css/v2-play.css','./css/v2-welcome.css','./css/v2-scale.css','./js/core/curriculum.js','./js/core/engine.js','./js/core/spot-stream.js','./js/data.js','./js/lessons.js','./js/progress.js','./js/model/practice.js','./js/teach/prompts.js','./js/ui/task-board.js','./js/teach/check.js','./js/teach/hints.js','./js/model/use-it.js','./js/board.js',
  './js/walkthroughs.js','./js/pip.js','./js/screens.js','./js/spot.js','./js/play.js','./js/settings.js','./js/sound.js','./js/welcome.js','./js/app.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/apple-touch-icon.png','./icons/favicon-32.png','./icons/favicon.svg','./icons/mark.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith(CACHE_PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||new URL(req.url).origin!==location.origin)return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const saved=async()=>(await cache.match(req,{ignoreSearch:true}))||(req.mode==='navigate'&&await cache.match('./index.html'))||null;
    try{
      const net=await Promise.race([fetch(req),new Promise((_,no)=>setTimeout(()=>no(new Error('slow')),NETWORK_TIMEOUT_MS))]);
      if(net.ok){cache.put(req,net.clone());return net}
      // an HTTP error (503, 404 mid-deploy...): the saved copy if there is one, else the error as it came
      return (await saved())||net;
    }catch(err){
      return (await saved())||Response.error();
    }
  })());
});
