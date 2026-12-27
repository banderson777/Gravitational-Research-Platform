'use strict';
// No fetch handler or cache. Only this origin's push subscription is in scope.
self.addEventListener('push',event=>{
 event.waitUntil(self.registration.showNotification('Gravitational Research Platform',{
  body:'New shared project activity. Open Live projects to review notifications.',
  tag:'grp-project-activity',renotify:true
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const url=new URL('/#lab/notebook',self.location.origin);
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const notebook=windows.find(w=>w.url===url.href);
  if(notebook)return notebook.focus();
  return self.clients.openWindow(url.href);
 })());
});
