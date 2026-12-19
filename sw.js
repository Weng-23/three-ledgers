'use strict';
const CACHE='three-ledgers-1.7.2',ENTRY='./index.html?v=172',FILES=[ENTRY,'./style.css?v=172','./core.js?v=172','./app.js?v=172','./shift-calendar.js?v=172','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const absolute=f=>new URL(f,self.registration.scope).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(absolute(f),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('three-ledgers-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(self.registration.scope))return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match(absolute(ENTRY))));return;}
 if(FILES.some(p=>absolute(p)===u.href))e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});
