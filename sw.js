const BUILD="ae8d242b9988";
const shell='av-base-'+BUILD;
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const r=await fetch('/packs.json',{cache:'reload'}),manifest=await r.clone().json();
 if(manifest.version!==BUILD)throw Error('Actualización pendiente');
 const c=await caches.open(shell);
 await c.addAll(manifest.files.filter(f=>f.pack==='base').map(f=>f.url));
 await c.put('/packs.json',r);
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if((key.startsWith('av-base-')&&key!==shell)||(key.startsWith('av-previews-')&&key!=='av-previews-'+BUILD))await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(u.origin!==location.origin||e.request.method!=='GET'||u.pathname==='/version.txt'||u.pathname.startsWith('/api/'))return;
 e.respondWith((async()=>{
 const p=u.pathname==='/'?'/index.html':u.pathname;
 const cached=await (await caches.open(shell)).match(p)||await caches.match(p);
 if(!cached&&p.startsWith('/voces/aeda/')&&p.endsWith('.flac')){
  const full=await fetch(p);
  if(!full.ok)return full;
  await (await caches.open('av-previews-'+BUILD)).put(p,full.clone()).catch(()=>{});
  return full;
 }
 if(!cached)return fetch(e.request);
 const range=e.request.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/);
 if(range&&/\.(wav|flac)$/.test(p)){
  const b=await cached.blob(),a=+range[1],z=range[2]?Math.min(+range[2],b.size-1):b.size-1;
  return new Response(b.slice(a,z+1),{status:206,headers:{'Content-Type':cached.headers.get('Content-Type'),'Content-Range':'bytes '+a+'-'+z+'/'+b.size,'Content-Length':z-a+1}});
 }
 return cached;
 })());
});
