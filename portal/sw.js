const CACHE='detailing-shell-v4';
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/portal/offline.html','/images/brand-icon-20260917.png'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('detailing-shell-')&&k!==CACHE).map(k=>caches.delete(k)))),self.clients.claim()])));
self.addEventListener('fetch',event=>{if(event.request.mode==='navigate'&&new URL(event.request.url).pathname.startsWith('/portal/'))event.respondWith(fetch(event.request).catch(()=>caches.match('/portal/offline.html')));});
// Only a generic message can appear on the lock screen.
self.addEventListener('push',event=>{
 let data={};
 try{data=event.data.json();}catch{}
 event.waitUntil(self.registration.showNotification('Detailing Experts',{
  body:data?.test?'¡Listo! Ya puedes recibir avisos del taller.':'Tienes una actualización en tu portal.',
  data:{previewTest:data?.previewTest===true},icon:'/images/app-192.png',tag:data?.test?'portal-test':data?.notificationId||'portal-update'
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
