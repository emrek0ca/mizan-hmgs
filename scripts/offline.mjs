import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
const files = [
  '/',
  ...readdirSync('dist', { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.name !== 'sw.js')
    .map((f) => join(f.parentPath, f.name).replaceAll('\\', '/').slice(4)),
]
const hash = createHash('sha256')
for (const f of files.slice(1)) hash.update(readFileSync('dist' + f))
writeFileSync(
  'dist/sw.js',
  `
const scope=new URL(self.registration.scope).pathname
const prefix=scope==='/'?'mizan-':'mizan@'+scope+'-'
const version=prefix+'${hash.digest('hex').slice(0, 16)}'
const files=${JSON.stringify(files)}.map(file=>scope+file.slice(1))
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
`,
)
