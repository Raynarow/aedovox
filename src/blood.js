export async function start(bytes) {
  const {instance:{exports:e}}=await WebAssembly.instantiate(bytes);
  e.__wasm_call_ctors?.();
  function scratch(n, fn) {
    const p=e.blood_alloc(n,16)>>>0;
    if (!p) throw Error('Falta memoria para procesar la frase.');
    try {return fn(p)} finally {e.blood_free(p,n)}
  }
  function cut(t,max) {
    const n=Math.min(t.length,max+1);
    return scratch(n*2,p=>{
      const input=new Uint16Array(e.memory.buffer,p,n);
      for(let i=0;i<n;i++)input[i]=t.charCodeAt(i);
      return Number(e.av_cut(p,n,BigInt(max)));
    });
  }
  return {
    split(text,max=260){
      const result=[];
      while(text.length>max){
        const k=cut(text,max);
        if(!k)throw Error('Límite inválido');
        result.push(text.slice(0,k).trim());
        text=text.slice(k).trimStart();
      }
      if(text)result.push(text);
      return result;
    },
    nuclei(units){
      const n=units.length;if(!n)return [];
      return scratch(n*5,p=>{
        const input=new Uint8Array(e.memory.buffer,p+n*4,n);
        units.forEach((u,i)=>input[i]=!u.v?0:u.acc||'aeo'.includes(u.p)?2:u.fromY?3:1);
        e.av_nuclei(p+n*4,n,p,n);
        const out=new Uint32Array(e.memory.buffer,p,n),groups=[];
        for(let i=0;i<n;i++){
          if(!out[i])continue;
          if(!i||out[i]!==out[i-1])groups.push({main:out[i]-1,idx:[]});
          groups.at(-1).idx.push(i);
        }
        return groups;
      });
    },
    energy(x,w,out){
      if(!out.length)return;
      scratch(x.byteLength+out.byteLength,p=>{
        new Float32Array(e.memory.buffer,p,x.length).set(x);
        e.av_energy(p,x.length,BigInt(w),p+x.byteLength,out.length);
        out.set(new Float32Array(e.memory.buffer,p+x.byteLength,out.length));
      });
    },
    pcm(x,target){
      if(!x.length)return;
      scratch(x.length*6,p=>{
        new Float32Array(e.memory.buffer,p,x.length).set(x);
        const out=p+x.byteLength;
        e.av_pcm(p,x.length,out,x.length);
        target.set(new Int16Array(e.memory.buffer,out,x.length));
      });
    },
    buffer:(s,r)=>e.av_buffer(Math.round(s*100),Math.round(r*100)),
    recommend:(p,k,r,l)=>['system','kokoro','pocket'][e.av_engine(p*100,k*100,r*100,+l)],
    threads:(pocket)=>globalThis.crossOriginIsolated?e.av_threads(navigator.hardwareConcurrency||2,navigator.deviceMemory||0,+pocket):1
  }
}
export const loadBlood=()=>fetch('/motor.wasm').then(r=>r.arrayBuffer()).then(start);
