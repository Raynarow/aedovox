import {session,floats} from './cb-session.js';
self.onmessage=async({data:audio})=>{
 try{
  const encoder=await session('speech_encoder');
  const out=await encoder.run({audio_values:floats(audio,[1,audio.length])});
  self.postMessage(encoder.outputNames.map(name=>out[name].data));
 }catch(e){self.postMessage({error:e.message||String(e)})}
};
