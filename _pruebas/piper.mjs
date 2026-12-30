import {createRequire} from "node:module";globalThis.require=createRequire(import.meta.url);globalThis.__dirname=process.cwd();globalThis.location=new URL("http://localhost/");
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
const lang=process.argv[2]||'es';
globalThis.navigator.gpu;
globalThis.self=globalThis;
globalThis.caches={open:async()=>({match:async()=>null,keys:async()=>[],put:async()=>{}})};
globalThis.fetch=async u=>new Response(fs.readFileSync(u==='/motor.wasm'?'motor.wasm':fileURLToPath(u)),{headers:{'Content-Type':'application/wasm'}});
await import('../voz/piper.js');
for(const voice of ['pi:ar']){
 globalThis.postMessage=r=>{
  if(r.error)throw Error(r.error);
  if(r.audio.length<24000||!r.audio.every(Number.isFinite)||!r.audio.some(x=>x>.1))throw Error('Audio inválido');
  console.log(voice,r.audio.length/r.sr,r.secs);
 };
 await self.onmessage({data:{voice,text:'Buenos días. Esta es una prueba de lectura en español.'}});
}
