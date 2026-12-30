import {session,ort,floats} from './cb-session.js';
import {asset} from './cb-model.js';
const ids=a=>new ort.Tensor('int64',BigInt64Array.from(a,BigInt),[1,a.length]);
async function load(){
 const {model}=JSON.parse(new TextDecoder().decode(await asset('tokenizer.json')));
 const ranks=new Map(model.merges.map((pair,i)=>[pair,i]));
 const embed=await session('embed_tokens'),lm=await session('language_model_q4'),decoder=await session('conditional_decoder');
 return {model,ranks,embed,lm,decoder};
}
function encode(text,lang,{model:{vocab},ranks}){
 const out=[6563,255,vocab['['+lang+']']];
 for(const word of text.trim().normalize().match(/[\p{L}\p{M}\p{N}_]+|[^\p{L}\p{M}\p{N}_\s]+|\s+/gu)||[]){
  if(!word.trim()){out.push(2);continue}
  const chars=[...word];
  while(chars.length>1){
   let best=Infinity,at=-1;
   for(let i=1;i<chars.length;i++){
    const rank=ranks.get(chars[i-1]+' '+chars[i]);
    if(rank<best){best=rank;at=i-1}
   }
   if(at<0)break;
   chars.splice(at,2,chars[at]+chars[at+1]);
  }
  for(const c of chars)out.push(vocab[c]??vocab['[UNK]']);
 }
 return [...out,0,6561,6561];
}
async function speak(text,lang,model,progress,expression){
 const {prefix,prompt,speaker_embeddings,speaker_features,embed,lm,decoder}=model;
 let tokens=encode(text,lang,model),length=0;
 const past={},spoken=[],seen=new Set([6561]);
 for(const name of lm.inputNames)if(name.startsWith('past_key_values.'))past[name]=floats(new Float32Array(),[1,16,0,64]);
 for(let step=0;step<Math.min(450,65+text.length*3);step++){
  if(step%10===0)progress(step);
  const positions=step?[step]:tokens.map((id,i)=>id>=6561?0:i-1);
  const result=await embed.run({input_ids:ids(tokens),position_ids:ids(positions),exaggeration:floats(Float32Array.of(expression),[1])});
  let inputs_embeds=result[embed.outputNames[0]];
  if(!step){
   const data=new Float32Array(prefix.length+inputs_embeds.data.length);
   data.set(prefix);data.set(inputs_embeds.data,prefix.length);
   inputs_embeds=floats(data,[1,data.length/1024,1024]);
  }
  length+=inputs_embeds.dims[1];
  const attention_mask=new ort.Tensor('int64',new BigInt64Array(length).fill(1n),[1,length]);
  const outputs=await lm.run({inputs_embeds,attention_mask,...past});
  const scores=outputs.logits.data.subarray(-outputs.logits.dims.at(-1));
  for(const id of seen)scores[id]*=scores[id]<0?1.2:1/1.2;
  let next=0;
  for(let i=1;i<scores.length;i++)if(scores[i]>scores[next])next=i;
  if(next===6562)break;
  spoken.push(next);seen.add(next);tokens=[next];
  for(const name in past)past[name]=outputs[name.replace('past_key_values','present')];
 }
 if(!spoken.length)throw Error('Aeda · sin voz');
 progress(-1);
 const output=await decoder.run({speech_tokens:ids([...prompt,...spoken]),speaker_embeddings,speaker_features});
 return output[decoder.outputNames[0]].data;
}
let ready;
self.onmessage=async({data:{id,text,lang,expr,profile}})=>{
 try{
  const expression=expr==='sutil' ? .35 : expr==='expresiva' ? .9 : .5;
  const [prefix,prompt,speaker,features]=profile;
  const model={...await (ready??=load()),prefix,prompt,speaker_embeddings:floats(speaker,[1,192]),speaker_features:floats(features,[1,features.length/80,80])};
  const start=performance.now(),parts=[];
  let value=text.trim();
  while(value){
   const cut=value.length<=150?value.length:value.lastIndexOf(' ',150)>0?value.lastIndexOf(' ',150):150;
   parts.push(await speak(value.slice(0,cut),lang,model,step=>self.postMessage({id,step,part:parts.length+1}),expression));
   value=value.slice(cut).trim();
  }
  const audio=new Float32Array(parts.reduce((sum,x)=>sum+x.length,0));
  let at=0;
  for(const part of parts){audio.set(part,at);at+=part.length}
  self.postMessage({id,audio,sr:24000,secs:(performance.now()-start)/1000},[audio.buffer]);
 }catch(e){self.postMessage({id,error:e.message||String(e)})}
};
