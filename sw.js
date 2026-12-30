/* Examy Studio — service worker: instant launch from cache, background update.
   Never touches localStorage: user exams/bank live there and must survive every update. */
const CACHE='examy-studio-v2.4.15-73';
const CORE=['./','index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{
  /* Tolerate a single missing asset: a failed addAll would block the update forever
     and leave a stale/mixed cache serving a blank page. */
  e.waitUntil(caches.open(CACHE)
    .then(c=>Promise.allSettled(CORE.map(u=>c.add(u))))
    .then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys()
    .then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k))))
    .then(()=>self.clients.claim()));
});
function offlinePage(){
  return new Response('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"></head>'+
    '<body style="font-family:sans-serif;background:#F7F6FA;color:#453B5E;text-align:center;padding:60px 24px">'+
    '<h2>Examy Studio</h2><p>لا يوجد اتصال بالإنترنت الآن. بياناتك محفوظة على جهازك.</p>'+
    '<button onclick="location.reload()" style="background:#5A4E78;color:#fff;border:0;border-radius:12px;padding:14px 28px;font-size:16px;font-weight:800">حاول مرة أخرى</button>'+
    '</body></html>',{headers:{'Content-Type':'text/html; charset=utf-8'}});
}
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return; /* update.json etc. always network */
  if(req.mode==='navigate'){
    /* Stale-while-revalidate: launch instantly from cache instead of a black
       launch screen while the network fetch of the 4MB page hangs; refresh
       the cached copy in the background for the next launch. */
    e.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      const cached=await cache.match('index.html',{ignoreSearch:true});
      const network=fetch(req).then(res=>{
        if(res&&res.ok) cache.put('index.html',res.clone());
        return res;
      }).catch(()=>null);
      if(cached){ e.waitUntil(network); return cached; }
      const res=await network;
      return res||offlinePage();
    })());
    return;
  }
  e.respondWith(caches.match(req,{ignoreSearch:true}).then(hit=>hit||fetch(req).then(res=>{
    if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy));}
    return res;
  })));
});

/* Web Push: ready for a VAPID sending server. No private key lives here. */
self.addEventListener('push',e=>{
  let data={};
  try{data=e.data?e.data.json():{};}catch(_){data={body:e.data?e.data.text():''};}
  const title=data.title||'Examy Studio';
  const options={
    body:data.body||'يوجد جديد في Examy Studio',
    icon:'icons/icon-192.png',
    badge:'icons/icon-192.png',
    dir:'rtl',lang:'ar',
    tag:data.tag||'examy-update',
    data:{url:data.url||'./'}
  };
  e.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const target=(e.notification.data&&e.notification.data.url)||'./';
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const c of list){if('focus' in c)return c.focus();}
    return clients.openWindow(target);
  }));
});
