import assert from 'node:assert/strict';
import fs from 'node:fs';
import {engine,ids,transfer,identify,installFile} from '../src/engines.js';
const {files}=JSON.parse(fs.readFileSync('packs.json'));
const cache=new Map();
globalThis.location=new URL('https://test.invalid/');
globalThis.caches={open:async()=>({
 keys:async()=>[...cache.keys()].map(url=>new URL(url,location).href).map(url=>({url})),
 match:async key=>new Response(cache.get(key)),
 put:async(key,r)=>cache.set(key,await r.blob())
})};
for(const id of ids){
 const pack=engine(id,files);
 if(id==='cb'){
  assert.equal(pack.size,1555105907);
  assert(pack.blocks.every(b=>b.size<=16*1024*1024&&b.sha256.length===64));
  continue;
 }
 const chunks=[];
 globalThis.fetch=async path=>new Response(fs.readFileSync('.'+path));
 await transfer(pack,()=>{},p=>chunks.push(p));
 assert.equal(cache.size,0);
 const file=new Blob(chunks);
 assert.equal((await identify(file,files)).id,id);
 await assert.rejects(identify(file.slice(0,-1),files));
 const byte=new Uint8Array(await file.slice(-1).arrayBuffer())[0]^1;
 await assert.rejects(installFile(new Blob([file.slice(0,-1),Uint8Array.of(byte)]),pack,()=>{}));
 assert.equal(cache.size,0);
 globalThis.fetch=()=>assert.fail('La importación debe funcionar sin red');
 await installFile(file,pack,()=>{});
 assert.equal(cache.size,pack.blocks.length);
 await transfer(pack,()=>{},()=>{});
 cache.clear();
 console.log(id,pack.size,'OK');
}
