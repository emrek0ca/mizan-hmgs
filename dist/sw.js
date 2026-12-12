
const scope=new URL(self.registration.scope).pathname
const prefix=scope==='/'?'mizan-':'mizan@'+scope+'-'
const version=prefix+'2cf09cc86e0f67a4'
const files=["/","/adliye.webp","/icon-180.png","/icon-192.png","/icon-512.png","/index.html","/manifest.webmanifest","/mizan.svg","/assets/dm-sans-latin-ext-wght-normal-BOFOeGcA.woff2","/assets/dm-sans-latin-wght-normal-Xz1IZZA0.woff2","/assets/index-7mBoCeFJ.js","/assets/index-CFLrzS3s.css","/assets/source-serif-4-cyrillic-ext-wght-normal-DHTKMUil.woff2","/assets/source-serif-4-cyrillic-wght-normal-B1g8a0vD.woff2","/assets/source-serif-4-greek-wght-normal-BpXpdlRW.woff2","/assets/source-serif-4-latin-ext-wght-normal-BVZ5su8S.woff2","/assets/source-serif-4-latin-wght-normal-DMe4EKeb.woff2","/assets/source-serif-4-vietnamese-wght-normal-BsaNuasd.woff2","/data/1136.json","/data/193.json","/data/2004.json","/data/213.json","/data/2577.json","/data/2709.json","/data/2942.json","/data/4721.json","/data/4857.json","/data/5237.json","/data/5271.json","/data/5510.json","/data/5718.json","/data/6098.json","/data/6100.json","/data/6102.json","/data/6183.json","/data/6216.json","/data/6356.json","/data/657.json","/data/7036.json","/data/index.json","/data/wiki.json"].map(file=>scope+file.slice(1))
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(version)
 await cache.addAll(files)
 // Publish a complete bundle even when an older reader is still open.
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==version)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(u.origin!==self.location.origin||!files.includes(u.pathname)||e.request.method!=='GET')return
 e.respondWith((async()=>{
  const cache=await caches.open(version)
  if(e.request.mode==='navigate'){
   // A reload should see new releases. The cached HTML still points to its own offline assets.
   try{
    const response=await fetch(e.request,{cache:'no-cache'})
    if(response.ok)return response
   }catch{}
  }
  return (await cache.match(u.pathname))||fetch(e.request)
 })())
})
