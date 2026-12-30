import {cacheName,files,weight,parts} from '../voz/cb-model.js';
export {weight};
const entries=Object.entries(files);
let pending,reader,profile,active=false;
const lang=()=>document.documentElement.lang;
export async function installed(){
 if(!globalThis.caches)return false;
 const keys=new Set((await (await caches.open(cacheName)).keys()).map(r=>r.url));
 return entries.every(([p])=>parts(p).every(k=>keys.has(k)));
}
export async function remove(){
 if(active||pending)throw Error('Chatterbox está en uso.');
 reader?.terminate();reader=null;profile=null;
 await caches.delete(cacheName);
 window.dispatchEvent(new Event('cb-removed'));
}
async function download(report){
 const {engine,transfer}=await import('./engines.js');
 await transfer(engine('cb'),s=>report('Chatterbox · '+s));
}
export async function request(report){
 if(pending)return pending;
 if(await installed())return true;
 if(pending)return pending;
 const prompt={en:'Download Chatterbox for Aeda and your voices? High memory use. Speech can be slow.',pt:'Baixar Chatterbox para Aeda e suas vozes? Usa muita memória e a leitura pode demorar.'}[lang()]||'¿Descargar Chatterbox para Aeda y tus voces? Usa mucha memoria y la lectura puede tardar.';
 if(!confirm(prompt+' ('+weight+' · Hugging Face)'))return false;
 pending=download(report).then(async()=>{
  const {ensureReader}=await import('./offline.js');
  await ensureReader();return true;
 }).finally(()=>pending=null);
 return pending;
}
function call(worker,data){
 return new Promise((resolve,reject)=>{
  worker.onerror=e=>reject(Error(e.message||'Chatterbox'));
  worker.onmessage=({data:r})=>{
   if(r.error)reject(Error(r.error));
   else if(r.step===undefined)resolve(r);
  };
  worker.postMessage(data);
 });
}
export async function generate(key,req,getAudio){
 if(!await installed())throw Error('Descargá Chatterbox en Voces sin conexión.');
 active=true;
 try{
  if(profile?.key!==key){
   reader?.terminate();reader=null;
   const audio=await getAudio();
   const encoder=new Worker('/voz/cb-encoder.js',{type:'module'});
   try{profile={key,data:await call(encoder,audio.slice(0,240000))}}
   finally{encoder.terminate()}
  }
  reader??=new Worker('/voz/chatterbox.js',{type:'module'});
  return await call(reader,{text:req.text,lang:req.lang,expr:req.expr,profile:profile.data});
 }catch(e){reader?.terminate();reader=null;throw e}
 finally{active=false}
}
