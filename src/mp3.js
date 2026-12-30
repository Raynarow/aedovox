import {Mp3Encoder} from '../vendor/lamejs.js';
let encoder;
self.onmessage=({data})=>{
 try{
  encoder??=new Mp3Encoder(1,24000,80);
  const out=data?encoder.encodeBuffer(new Int16Array(data)):encoder.flush();
  self.postMessage({out},[out.buffer]);
 }catch(err){self.postMessage({error:err.message})}
};
