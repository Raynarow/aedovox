export const root='https://huggingface.co/onnx-community/chatterbox-multilingual-ONNX/resolve/452d3f434aa592098f1eedac9099f33642ab2da5/';
export const cacheName='av-chatterbox-452d3f43';
export const files=
{
 "onnx/conditional_decoder.onnx": [
  6350448,
  "1656d0d31332bae1854839959a3139300ebb67c178651dfa3f8c5fbfa5351351"
 ],
 "onnx/conditional_decoder.onnx_data": [
  533970816,
  "51d58345a272747665ec9d5bb61e01835258a940e321a288582ac4c18cf01b5a"
 ],
 "onnx/embed_tokens.onnx": [
  13286,
  "f785819ca4f6271262d5bb8971d62796c3a909e3b031982c113dbe83a4c3b854"
 ],
 "onnx/embed_tokens.onnx_data": [
  68390912,
  "2a15f7dd73b2ee47f6edf87740324011594b5a528ed6471ae55e327ed6cad68c"
 ],
 "onnx/language_model_q4.onnx": [
  227911,
  "7f8cdca83b2493536cbf3acf421199808a3d68736f55f4eabd20ef8a99da4313"
 ],
 "onnx/language_model_q4.onnx_data": [
  353621248,
  "e79ab8784122a501718868b9631ff46e151c552d9b24e50f25d721f375e3526c"
 ],
 "onnx/speech_encoder.onnx": [
  1184608,
  "8f1c8a0f89b77bf9cd5dd8f2e034eb2c79dc00fe70d41196b28c257643b00ccb"
 ],
 "onnx/speech_encoder.onnx_data": [
  591274880,
  "92f8f290fc9720e169bc2412c507209e20b03f6564bc3243739e25c56f7dfb8f"
 ],
 "tokenizer.json": [
  71798,
  "29d48c4a178f6af3ad5130097c34744639e9294847b38a7b912c8c68027cb819"
 ]
};
export const weight=(Object.values(files).reduce((n,[size])=>n+size,0)/1e9).toFixed(2)+' GB';
export const chunk=16*1024*1024;
export const parts=path=>Array.from({length:Math.ceil(files[path][0]/chunk)},(_,i)=>root+path+'?part='+i);
export async function asset(path){
 const cache=await caches.open(cacheName),data=new Uint8Array(files[path][0]);
 let offset=0;
 for(const url of parts(path)){
  const response=await cache.match(url);
  if(!response)throw Error('Descargá Chatterbox en Voces sin conexión.');
  const bytes=new Uint8Array(await response.arrayBuffer());
  data.set(bytes,offset);offset+=bytes.length;
 }
 return data;
}
