/* sw.js — TELTNAUG minimal service worker (P2-5).
 *
 * Strategy (per docs/GAME_PLAN.md): cache-first for the shell (teltnaug.html/index.html) and art
 * assets, network-first for navigations (offline fallback: the precached index.html), so the game
 * loads with zero network after one online visit. Everything else falls through to
 * the network. The relay is a WebSocket, not fetch — untouched by this worker.
 *
 * UPDATING THE GAME: bump CACHE ('teltnaug-v1' -> 'teltnaug-v2') whenever teltnaug.html or the
 * art changes and redeploy. activate() prunes every other cache, so clients self-update on
 * their next visit. The precache list uses paths relative to this file, so the whole bundle
 * works under any subpath (e.g. https://host/teltnaug/).
 */
const CACHE='teltnaug-v3'; // SF-3: v2 -> v3 — unslop pass 2027-01-01 (HUD slots, touch chrome, a11y contrast, scores table); clients must pick up the new shell
// Precache only files that are guaranteed to exist at these paths — a directory entry ('./')
// 404s on hosts without an index.html and addAll() fails atomically on ANY miss, which would
// wedge install forever. './index.html' doubles as the OFFLINE NAVIGATION FALLBACK: the fetch
// handler below answers directory navigations (the live /teltnaug/ entry URL) from it when the
// network is down — before SF-3 those navigations were never intercepted at all.
const SHELL=[
  './teltnaug.html',
  './index.html',
  './manifest.webmanifest',
  './assets/pwa/icon-192.png',
  './assets/pwa/icon-512.png',
];
const CACHEABLE=/\.(html|json|webmanifest|png|js|css|ico|svg|woff2?)$/;

self.addEventListener('install',e=>{
  e.waitUntil(
    caches.open(CACHE).then(async c=>{
      // Cache each entry independently — one missing asset must never wedge the whole install.
      for(const u of SHELL){try{await c.add(u);}catch(err){console.warn('[sw] precache skipped',u,err);}}
    }).then(()=>self.skipWaiting())
  );
});
self.addEventListener('activate',e=>{
  e.waitUntil(
    caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k))))
      .then(()=>self.clients.claim())
  );
});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);
  if(url.origin!==self.location.origin)return; // same-origin only
  if(e.request.mode==='navigate'){ // SF-3: intercept NAVIGATIONS (the /teltnaug/ directory URL included) — network-first, cached shell as the offline fallback
    e.respondWith(
      fetch(e.request).then(res=>{
        if(res&&res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(e.request,cp));}
        return res;
      }).catch(()=>caches.match(e.request).then(hit=>hit||caches.match('./index.html'))) // offline: the exact cached navigation, else the precached index.html
    );
    return;
  }
  if(!CACHEABLE.test(url.pathname))return;      // game files + art only
  e.respondWith(
    caches.match(e.request,{ignoreSearch:true}).then(hit=>{
      if(hit)return hit; // cache-first
      return fetch(e.request).then(res=>{
        if(res&&res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(e.request,cp));}
        return res;
      }).catch(()=>caches.match('./teltnaug.html')); // offline + not cached: the shell is all we can do
    })
  );
});