// Los WAV internos son PCM mono de 16 bits. Revisar también los guardados antes de esta versión.
export async function checkedAudio(blob){
 if(!blob.size)throw Error('Audio vacío');
 if(blob.type.includes('wav')){
  const data=await blob.arrayBuffer();
  if(data.byteLength<=44||data.byteLength%2||!new Int16Array(data,44).some(x=>Math.abs(x)>32))
   throw Error('Audio sin señal');
 }
 return blob;
}

// El mismo elemento conserva el permiso de reproducción al cambiar de frase.
export function playClip(audio,{url,offset,rate,valid,finish,fail}){
 audio.onended=audio.onerror=null;
 audio.src=url;
 audio.muted=false;
 if(offset>0)audio.currentTime=offset;
 audio.playbackRate=rate;
 audio.preservesPitch=true;
 audio.onerror=()=>{if(valid())fail(Error('No se pudo decodificar el audio'))};
 audio.onended=()=>{
  if(!valid()||!audio.ended)return;
  audio.onended=audio.onerror=null;
  if(audio.muted||audio.volume===0||!audio.currentTime)return fail(Error('Reproducción sin sonido'));
  finish();
 };
 return audio.play();
}
