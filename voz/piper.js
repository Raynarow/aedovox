import {ipa} from './es419.js';
import * as ort from '../vendor/ort/ort.wasm.min.mjs';
import {loadBlood} from '../src/blood.js';
ort.env.wasm.wasmPaths=new URL('../vendor/ort/',import.meta.url).href;
const ready=loadBlood();
const models={'pi:ar':'es_AR-daniela-high'};
let current,config,session;
async function load(voice){
 if(current===voice)return;
 if(!models[voice])throw Error('Voz desconocida');
 const base=new URL('../modelo/piper/'+models[voice]+'.onnx',import.meta.url).href;
 const cache=await caches.open('av-'+voice.slice(3));
 async function read(url){
  const hit=await cache.match(url);
  if(hit)return hit;
  const r=await fetch(url);
  if(!r.ok)throw Error('Descargá la voz regional en Voces sin conexión.');
  await cache.put(url,r.clone()).catch(()=>{});
  return r;
 }
 const json=await (await read(base+'.json')).json();
 const parts=[];
 for(let i=0;i<4;i++)parts.push(await (await read(base+'.'+i+'.bin')).blob());
 const data=await new Blob(parts).arrayBuffer();
 await session?.release();current=null;session=null;
 session=await ort.InferenceSession.create(data,{executionProviders:['wasm']});
 config=json;current=voice;
}
const tensor=(ids,dims)=>new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),dims);
self.onmessage=async({data:{id,text,voice,expr="equilibrada"}})=>{
 try{
  const blood=await ready;
  if(!session)ort.env.wasm.numThreads=blood.threads(false);
  await load(voice);
  const start=performance.now();
  const {noise_scale,length_scale,noise_w}=config.inference;
  const parts=[];
  const rhythm={sutil:.74,equilibrada:1,expresiva:1.24}[expr]||1;
  const pieces=text.trim().split(/(?<=[,;:!?…])\s+(?=.{8})/u);
  for(const [i,piece] of pieces.entries()){
   const ids=(await ipa(piece)).phoneme_ids;
   if(ids.length<5)continue;
   const emphasis=/[?!]$/.test(piece);
   const pace=length_scale*1.25*(emphasis?1.04:1);
   const scales=Float32Array.of(noise_scale*1.02,pace,noise_w*.85);
   const result=await session.run({input:tensor(ids,[1,ids.length]),input_lengths:tensor([ids.length],[1]),scales:new ort.Tensor('float32',scales,[3])});
   parts.push(result[session.outputNames[0]].data);
   if(i<pieces.length-1)parts.push(new Float32Array(Math.round(config.audio.sample_rate*rhythm*(emphasis?.16:.075))));
  }
  if(!parts.length)throw Error('Sin fonemas reconocibles');
  const src=new Float32Array(parts.reduce((size,x)=>size+x.length,0));
  let offset=0;for(const part of parts){src.set(part,offset);offset+=part.length}
  const sr=24000,ratio=config.audio.sample_rate/sr;
  const audio=new Float32Array(Math.floor(src.length/ratio));
  let peak=0.01;
  for(const v of src)peak=Math.max(peak,Math.abs(v));
  for(let i=0;i<audio.length;i++){
   const x=i*ratio,j=Math.floor(x);
   audio[i]=(src[j]+((src[j+1]??src[j])-src[j])*(x-j))*.94/peak;
  }
  self.postMessage({id,audio,sr,secs:(performance.now()-start)/1000},[audio.buffer]);
 }catch(e){self.postMessage({id,error:e.message})}
};
