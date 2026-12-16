const CACHE='experts-shell-v5';
const icon='/portal/icons/experts-192.png';
const badge='/portal/icons/experts-badge-96.png';
const offline='/portal/offline.html';
const assets=new Set(['/portal/icon.svg','/portal/manifest.webmanifest','/portal/icons/experts-favicon-32.png','/portal/icons/experts-180.png',icon,badge]);
self.addEventListener('install',event=>event.waitUntil(
 caches.open(CACHE).then(cache=>cache.addAll([offline,...assets])).then(()=>self.skipWaiting())
));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([
 caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('detailing-shell-')||k.startsWith('experts-shell-'))&&k!==CACHE).map(k=>caches.delete(k)))),
 self.clients.claim()
])));
self.addEventListener('fetch',event=>{
 const {request}=event;
 const url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 if(request.mode==='navigate'&&url.pathname.startsWith('/portal/')){
  event.respondWith(fetch(request).catch(()=>caches.match(offline)));
 }else if(assets.has(url.pathname)&&!url.search){
  event.respondWith(fetch(request).catch(()=>caches.match(request)));
 }
});
// Only a generic message can appear on the lock screen.
self.addEventListener('push',event=>{
 let data={};
 try{data=event.data.json();}catch{}
 event.waitUntil(self.registration.showNotification('Experts',{
  body:data?.test?'¡Listo! Ya puedes recibir avisos del taller.':'Tienes una actualización en tu portal.',
  data:{previewTest:data?.previewTest===true},icon,badge,tag:data?.test?'portal-test':data?.notificationId||'portal-update'
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const previewTest=event.notification.data?.previewTest===true;
  const destination=new URL(previewTest?'/portal/?vista=cliente#avisos':'/portal/#avisos',self.location.origin);
  const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of clients){
   const url=new URL(client.url);
   if(url.origin===destination.origin&&url.pathname===destination.pathname&&!url.searchParams.has('demo')){
    client.postMessage({type:'open-notices',previewTest});
    return client.focus();
   }
  }
  return self.clients.openWindow(destination.href);
 })());
});
