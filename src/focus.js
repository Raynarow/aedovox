// Audio time is already adjusted for pause, seeking and playbackRate.
export function wordIndex(starts,time){
 let lo=0,hi=starts.length;
 while(lo<hi){
  const mid=(lo+hi)>>1;
  if(starts[mid]<=time)lo=mid+1;else hi=mid;
 }
 return lo-1;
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
   paint(m?.length===words.length?wordIndex(m,audio.currentTime):wordIndex(weights,audio.currentTime/audio.duration));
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
    total+=Math.max(1,(token.match(/[aeiouáéíóúâêôãõüà]+/gi)||[]).length+2*(token.match(/\d/g)||[]).length)+.35+(/[.,;:!?…]$/.test(token)?1.2:0);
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
