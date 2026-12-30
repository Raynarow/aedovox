// Audio time is already adjusted for pause, seeking and playbackRate.
export function wordIndex(starts,time){
 let lo=0,hi=starts.length;
 while(lo<hi){
  const mid=(lo+hi)>>1;
  if(starts[mid]<=time)lo=mid+1;else hi=mid;
 }
 return lo-1;
}
function wordWeight(token){
 return Math.max(1,(token.match(/[aeiouáéíóúâêôãõüà]+/gi)||[]).length+2*(token.match(/\d/g)||[]).length)+.35;
}
// Show the next word a little before its estimated onset. Cap the lead
// on short words to keep the first word visible even at high speed.
export function focusTime(time,rate){
 return time+Math.min(.16*rate,time*.75);
}
export function focusTracker(node,audio,marks,state){
 let sentence,words=[],weights=[],selected,frame;
 function paint(i){
  const next=words[i];
  if(next===selected)return;
  selected?.classList.remove('spoken-word');
  selected=next;
  if(!next)return;
  next.classList.add('spoken-word');
  const box=node.parentElement,rect=next.getBoundingClientRect(),area=box.getBoundingClientRect();
  if(rect.bottom>area.bottom||rect.top<area.top)box.scrollTop+=rect.top-area.top-area.height/2;
 }
 function tick(){
  frame=0;
  if(!state.book||state.minimized||!node.closest('.desktop-focus')||!state.playing)return;
  if(state.wordAt>=0){paint(state.wordAt);return}
  if(audio.paused||audio.ended||state.srcKey!==state.page+':'+state.s)return;
  if(Number.isFinite(audio.duration)&&audio.duration>0){
   const m=marks.get(audio.src);
   const at=focusTime(audio.currentTime,audio.playbackRate);
   paint(m?.length===words.length?wordIndex(m,at):wordIndex(weights,at/audio.duration));
  }
  frame=requestAnimationFrame(tick);
 }
 function sync(text){
  if(sentence!==text){
   sentence=text;words=[];weights=[];selected=null;
   const fragment=document.createDocumentFragment();
   let total=0;
   for(const token of text.match(/\S+|\s+/gu)||[]){
    if(!token.trim()){fragment.append(token);continue}
    const span=document.createElement('span');
    span.textContent=token;words.push(span);fragment.append(span);
    weights.push(total);
    total+=wordWeight(token)+(/[.,;:!?…]$/.test(token)?1.2:0);
   }
   weights=weights.map(v=>v/total);
   node.replaceChildren(fragment);
  }
  if(!frame)tick();
 }
 audio.addEventListener('playing',()=>{if(!frame)tick()});
 audio.addEventListener('ended',()=>paint(-1));
 return {sync,boundary:()=>tick()};
}

// Estimate word onsets from the same 10 ms RMS frames used to trim the clip.
// Ignore long internal silences when distributing speech across the words.
export function speechMarks(text,energy,secondsPerFrame){
 const words=text.match(/\S+/gu);
 if(!words?.length||!energy.length)return;
 const sorted=energy.slice().sort();
 const threshold=Math.max(.0045,sorted[Math.floor(sorted.length*.95)]*.06);
 const active=[];
 for(let i=0;i<energy.length;){
  if(energy[i]>threshold){active.push(i++);continue}
  const start=i;
  while(i<energy.length&&energy[i]<=threshold)i++;
  if(active.length&&i<energy.length&&(i-start)*secondsPerFrame<.09)
   for(let j=start;j<i;j++)active.push(j);
 }
 if(active.length<words.length)return;
 const weights=words.map(wordWeight);
 const total=weights.reduce((a,b)=>a+b,0);
 let sum=0;
 return weights.map(weight=>{
  const frame=active[Math.floor(active.length*sum/total)];
  sum+=weight;
  return Math.round(frame*secondsPerFrame*1000)/1000;
 });
}
