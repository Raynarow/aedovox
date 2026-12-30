import {createRequire} from 'node:module';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
globalThis.require=createRequire(import.meta.url);
globalThis.__dirname=process.cwd();
globalThis.location=new URL('http://localhost/');
globalThis.self=globalThis;
globalThis.caches={open:async()=>({match:async()=>null,keys:async()=>[],put:async()=>{}})};
globalThis.fetch=async u=>new Response(fs.readFileSync(u==='/motor.wasm'?'motor.wasm':fileURLToPath(u)),{headers:{'Content-Type':'application/wasm'}});
await import('../voz/pocket.js');
const lines={es:'Hay libros que nos acompañan toda la vida. Elegí una historia, ponete los auriculares y dejá que empiece la aventura.',en:'Some books stay with us for a lifetime. Choose a story, put on your headphones, and let the adventure begin.',pt:'Há livros que nos acompanham a vida inteira. Escolha uma história, coloque os fones e deixe a aventura começar.'};
for(const [lang,text] of Object.entries(lines)){
 if(process.argv[2]&&process.argv[2]!==lang)continue;
 const r=await new Promise((resolve,reject)=>{
  globalThis.postMessage=r=>{
   if(r.type==='error')reject(Error(r.error));
   if(r.type==='audio')resolve(r);
  };
  self.onmessage({data:{id:lang,type:'tts',lang,voice:'aeda',text}});
 });
 if(r.emb||r.lang!==lang||!r.audio.every(Number.isFinite)||!r.audio.some(x=>x>.02))throw Error('Audio inválido');
 console.log(lang,r.audio.length/r.sr,r.secs);
 if(process.env.TEST_AUDIO){
  const a=Buffer.alloc(44+2*r.audio.length);
  fs.readFileSync('demo.wav').copy(a,0,0,44);
  a.writeUInt32LE(a.length-8,4);a.writeUInt32LE(a.length-44,40);
  r.audio.forEach((v,i)=>a.writeInt16LE(Math.max(-32767,Math.min(32767,v*32767)),44+i*2));
  fs.writeFileSync(process.env.TEST_AUDIO+lang+'.wav',a);
 }
}
