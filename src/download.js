import {remember} from './chapters.js';
const name=id=>'av-audio-'+id;
export const status=id=>localStorage.getItem(name(id));
async function path(key){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
 return '/__audio/'+Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function lookup(id,key){
 if(!status(id))return;
 return (await caches.open(name(id))).match(await path(key));
}
export async function discard(id){
 if('caches' in window)await caches.delete(name(id));
 localStorage.removeItem(name(id));localStorage.removeItem('av-chapters-'+id);
}
export async function download(ctx,role,signal,update,selection){
 const {R,pickVoice,neuralSpeed,ttsKey,fetchTTS,ttsMarks,settings}=ctx;
 const {book,lang}=R,base=pickVoice(lang),texts=selection?.texts||R.pages.flat();
 if(!texts.length||!base?.id)throw Error('Elegí una voz neuronal y un libro con texto.');
 const cache=await caches.open(name(book.id));
 const label=(selection&&!selection.whole?selection.chapters.length+" cap. · ":"")+base.label+' · '+settings.rate+'×';
 let bytes=0;
 for(const [i,t] of texts.entries()){
  signal.throwIfAborted();
  if(R.book!==book)throw new DOMException('Cancelado','AbortError');
  const v=role(t)||base,speed=neuralSpeed(t,v.engine).ks;
  const url=await path(ttsKey(t,v.id,speed,lang));
  let response=await cache.match(url);
  if(!response){
   const src=await fetchTTS(t,v.id,speed,lang);
   signal.throwIfAborted();
   const blob=await (await fetch(src)).blob();
   const headers={'Content-Type':blob.type,'X-Size':String(blob.size)};
   if(ttsMarks.has(src))headers['X-Marcas']=ttsMarks.get(src).join(',');
   response=new Response(blob,{headers});
   await cache.put(url,response.clone());
  }
  bytes+=Number(response.headers.get('X-Size'));
  const msg=(i+1===texts.length?'Disponible sin conexión':'Parcial · '+Math.floor(100*(i+1)/texts.length)+'%')+' · '+label+' · '+(bytes/1048576).toFixed(1)+' MB';
  localStorage.setItem(name(book.id),msg);
  update(msg);
 }
 if(selection)remember(book,selection.chapters,ttsKey('',base.id,settings.rate,lang)+JSON.stringify(R.notes.cast||[]));
}

// Assemble the rest of a chapter without a synthesis worker or a JS timer per sentence.
export async function track(ctx,role,signal){
 const {R,pickVoice,neuralSpeed,ttsKey,chapterAt}=ctx;
 const base=pickVoice(R.lang),end=chapterAt(R.page,R.s)?.end||{page:R.page+1,s:0};
 const pieces=[],positions=[];
 let bytes=0,header,rate=1;
 for(let page=R.page;page<=Math.min(end.page,R.pages.length-1);page++){
  for(let s=page===R.page?R.s:0;s<R.pages[page].length;s++){
   if(page===end.page&&s>=end.s)break;
   signal.throwIfAborted();
   const t=R.pages[page][s],v=role(t)||base;
   const {ks,playback}=neuralSpeed(t,v.engine);
   const response=await lookup(R.book.id,ttsKey(t,v.id,ks,R.lang));
   if(!response)throw Error('Falta audio para esta selección. Verificá la voz y la velocidad o actualizá la descarga.');
   const blob=await response.blob();
   if(!header){header=new DataView(await blob.slice(0,44).arrayBuffer());rate=playback}
   positions.push({page,s,at:bytes/48000});
   pieces.push(blob.slice(44));bytes+=blob.size-44;
   if(bytes>256*1024*1024)throw Error('Capítulo demasiado largo para unirlo. Usá el lector o exportá MP3.');
  }
 }
 signal.throwIfAborted();
 if(!header)throw Error('No hay audio en esta página.');
 header.setUint32(4,36+bytes,true);header.setUint32(40,bytes,true);
 return {blob:new Blob([header,...pieces],{type:'audio/wav'}),positions,rate};
}
