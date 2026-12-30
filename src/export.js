export function save(name,blob){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=name.replace(/[\\/:*?"<>|]/g,'-');
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
export async function audioBook(ctx,whole,role,signal,update,mp3=false){
 const {R,pickVoice,chapterAt,rangeTexts,tts}=ctx;
 const c=chapterAt(R.page,R.s),name=R.book.title,lang=R.lang;
 const texts=whole?.texts||(whole?R.pages.flat():c?rangeTexts(R.pages,c,c.end):R.pages[R.page]);
 if(!texts.length)throw Error('No hay texto en esta selección.');
 const base=pickVoice(lang);
 const voices=texts.map(t=>role(t)||base);
 if(voices.some(v=>!v?.id))throw Error('Para exportar, elegí una voz neuronal para cada parte.');
 const file=(name+(whole?.chapters&&!whole.whole?' - '+(whole.chapters.length===1?whole.chapters[0].title:whole.chapters.length+' capítulos'):whole?'':' - '+(c?.title||'Página'))).replace(/[\\/:*?"<>|]/g,'-').slice(0,130)+(mp3?'.mp3':'.wav');
 const sink=window.showSaveFilePicker?await (await window.showSaveFilePicker({suggestedName:file,types:[mp3?{description:'MP3',accept:{'audio/mpeg':['.mp3']}}:{description:'Audio WAV',accept:{'audio/wav':['.wav']}}]})).createWritable():null;
 const parts=[];
 let bytes=0,header,worker;
 async function encode(blob){
  const data=blob?await blob.arrayBuffer():null;
  return new Promise((resolve,reject)=>{
   worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(new Blob([data.out]));
   worker.onerror=()=>reject(Error('No se pudo generar el MP3.'));
   worker.postMessage(data,data?[data]:[]);
  });
 }
 try{
  if(mp3)worker=new Worker(new URL('./mp3.js',import.meta.url),{type:'module'});else if(sink)await sink.write(new Uint8Array(44));
  for(let i=0;i<texts.length;i++){
   signal.throwIfAborted();
   update('Generando frase '+(i+1)+' de '+texts.length);
   const url=await tts(texts[i],voices[i].id,lang);
   signal.throwIfAborted();
   const b=await (await fetch(url)).blob();
   header??=new DataView(await b.slice(0,44).arrayBuffer());
   let part=new Blob([b.slice(44),new Uint8Array(5760)]);
   if(mp3)part=await encode(part);
   bytes+=part.size;
   if(bytes>(sink?4294967200:256*1024*1024))throw Error('El libro es demasiado largo para un solo archivo. Exportá por capítulos.');
   if(sink)await sink.write(part);else parts.push(part);
  }
  if(mp3){
   const end=await encode(null);
   signal.throwIfAborted();
   if(sink){await sink.write(end);await sink.close()}else save(file,new Blob([...parts,end],{type:'audio/mpeg'}));
   update('MP3 listo · '+((bytes+end.size)/1048576).toFixed(1)+' MB');
   return;
  }
  header.setUint32(4,36+bytes,true);header.setUint32(40,bytes,true);
  if(sink){await sink.seek(0);await sink.write(header.buffer);await sink.close();}
  else save(file,new Blob([header,...parts],{type:'audio/wav'}));
  update('WAV listo · '+(bytes/1048576).toFixed(1)+' MB');
 }catch(e){await sink?.abort();throw e}finally{worker?.terminate()}
}
