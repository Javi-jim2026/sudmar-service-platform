// Cache the app shell only. Operational records and contacts are never cached here.
// On an authenticated release, retain this separation and handle logout on the server.
const CACHE='sudmar-shell-v39-seleccion-exportar-20261230';
const ASSETS=['./','./index.html','./styles.css','./brand.css','./bitacora.css','./enhancements.css','./ops-pilot.css','./inventory.css','./multi-equipment.css','./assets/brand/sudmar-energy.png','./assets/brand/sudmar-energy-report.png','./src/app.js','./src/bitacora.js','./src/bitacora-logo.js','./src/bitacora-print.js','./src/evidence-request.js','./src/unsaved-guard.js','./src/ticket-list.js','./src/ticket-export.js','./src/visibility.js','./src/multi-equipment.js','./src/enhancements.js','./src/ops-pilot.js','./src/inventory.js','./src/config.js','./src/core.js','./src/operations.js','./src/checklist.js','./src/icons.js','./src/repository.js','./manifest.webmanifest','./assets/brand/mark.svg','./assets/brand/icon-192.png','./assets/brand/icon-512.png','./assets/brand/icon-180.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('sudmar-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.includes('/data/')||url.pathname.includes('/api/'))return;
 const allowed=ASSETS.map(path=>new URL(path,self.registration.scope).pathname);
 if(!allowed.includes(url.pathname))return;
 event.respondWith(fetch(event.request).catch(()=>caches.match(event.request,{ignoreSearch:true}).then(cached=>cached||Response.error())));
});
