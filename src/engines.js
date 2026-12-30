// El archivo lleva solo un identificador y los bytes en el orden del manifiesto.
// Las rutas y huellas siempre proceden de la aplicación instalada.
import {root,cacheName,files,chunk,parts} from '../voz/cb-model.js';
import hashes from '../voz/cb-hashes.js';
export const storage=p=>({es:'aedovox-pocket-v1',en:'aedovox-pocket-v1',pt:'aedovox-pocket-v1',ko:'voz-alta-modelo-v1',cb:cacheName})[p]||'av-'+p;
export const ids=['es','en','pt','ko','ar','cb'];
export function engine(id,manifest=[]){
 if(!ids.includes(id))throw Error('Motor incompatible.');
 const groups=id==='cb'?Object.entries(files).map(([path,[size]])=>({
  url:root+path,blocks:parts(path).map((url,i)=>({url,size:Math.min(chunk,size-i*chunk),sha256:hashes[path][i]}))
 })):manifest.filter(x=>x.pack===id).map(x=>({url:x.url,blocks:[x]}));
 const blocks=groups.flatMap(g=>g.blocks);
 if(!blocks.length||blocks.some(x=>!x.sha256))throw Error('Actualizá el lector antes de continuar.');
 const size=blocks.reduce((n,x)=>n+x.size,0);
 const header=new TextEncoder().encode('AEDOVOX-MOTOR-1/'+id+'\n');
 return {id,groups,blocks,size,header};
}
async function verify(blob,block){
 if(blob?.size===block.size){
  const sum=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
  if(Array.from(sum,b=>b.toString(16).padStart(2,'0')).join('')===block.sha256)return;
 }
 throw Error('Motor incompleto, dañado o de otra versión.');
}
async function* split(stream,blocks){
 const reader=stream.getReader();
 let rest=new Uint8Array(0);
 try{
  for(const block of blocks){
   const data=new Uint8Array(block.size);
   let pos=0;
   while(pos<data.length){
    if(!rest.length){
     const {done,value}=await reader.read();
     if(done)throw Error('Descarga incompleta.');
     rest=value;
    }
    const n=Math.min(rest.length,data.length-pos);
    data.set(rest.subarray(0,n),pos);rest=rest.subarray(n);pos+=n;
   }
   yield new Blob([data]);
  }
 }finally{await reader.cancel().catch(()=>{})}
}
function progress(report,total){
 let n=0;
 return size=>{n+=size;report(Math.floor(n*100/total)+' %')};
}
// Si hay un destino, se escribe directamente al archivo sin instalar otra copia.
export async function transfer(pack,report,write){
 const cache=await caches.open(storage(pack.id));
 const tick=progress(report,pack.size);
 if(write)await write(pack.header);
 const keys=new Set((await cache.keys()).map(k=>k.url));
 const has=b=>keys.has(new URL(b.url,location.href).href);
 if(!write){
  const free=await navigator.storage?.estimate?.();
  const needed=pack.blocks.reduce((n,b)=>n+(has(b)?0:b.size),0);
  if(free&&free.quota-free.usage<needed)throw Error('Espacio insuficiente.');
 }
 for(const group of pack.groups){
  const cached=group.blocks.every(has);
  if(cached&&!write){for(const b of group.blocks)tick(b.size);continue}
  let source;
  if(!cached){
   const r=await fetch(group.url,{credentials:'omit',referrerPolicy:'no-referrer'});
   if(!r.ok)throw Error('Descarga · '+r.status);
   source=split(r.body,group.blocks);
  }
  try{
   for(const b of group.blocks){
    const blob=cached?await (await cache.match(b.url)).blob():(await source.next()).value;
    await verify(blob,b);
    if(write)await write(blob);
    else await cache.put(b.url,new Response(blob));
    tick(b.size);
   }
  }finally{await source?.return()}
 }
}
export async function identify(file,manifest){
 const text=await file.slice(0,19).text();
 const id=ids.find(k=>text==='AEDOVOX-MOTOR-1/'+k+'\n');
 const pack=engine(id,manifest);
 if(file.size!==pack.header.length+pack.size)throw Error('Tamaño de archivo incorrecto.');
 return pack;
}
export async function installFile(file,pack,report){
 const tick=progress(report,pack.size*2);
 const cache=await caches.open(storage(pack.id));
 // Validar el archivo entero antes de tocar los motores ya instalados.
 for(const check of [true,false]){
  let offset=pack.header.length;
  for(const b of pack.blocks){
   const blob=file.slice(offset,offset+b.size);
   if(check)await verify(blob,b);
   else await cache.put(b.url,new Response(blob));
   offset+=b.size;tick(b.size);
  }
 }
}
