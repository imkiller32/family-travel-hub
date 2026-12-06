const CACHE="family-travel-hub-shell-v10";
const SHELL=["/","/index.html","/app.js","/itinerary.js","/itinerary-import-parser.js","/document-import.js","/workspace.css","/document-import.css","/manifest.webmanifest","/icon-192.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
// Network-first for pages (so updates arrive without a cache-name bump), cache fallback offline.
// Other same-origin files: serve cached copy immediately and refresh it in the background.
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET"||new URL(r.url).origin!==self.location.origin)return;
 const page=r.mode==="navigate"||new URL(r.url).pathname.endsWith(".html");
 const save=res=>{if(res.ok){const c=res.clone();caches.open(CACHE).then(x=>x.put(r,c))}return res};
 e.respondWith(page?fetch(r).then(save).catch(()=>caches.match(r).then(c=>c||caches.match("/index.html")))
  :caches.match(r).then(c=>{const n=fetch(r).then(save).catch(()=>c);return c||n}))});
