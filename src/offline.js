const locale=document.documentElement.lang;
const names=locale==='en'?{base:'Reader and engines',es:'Pocket Spanish',en:'Pocket English',ko:'Kokoro · 3 languages',ocr:'Scans',books:'Classics'}:locale==='pt'?{base:'Leitor e motores',es:'Pocket espanhol',en:'Pocket inglês',ko:'Kokoro · 3 idiomas',ocr:'Digitalizações',books:'Clássicos'}:{base:'Lector y motores',es:'Pocket español',en:'Pocket inglés',ko:'Kokoro · 3 idiomas',ocr:'Escaneos',books:'Clásicos'};
Object.assign(names,{ar:'Piper · Daniela (AR)',pt:locale==='en'?'Pocket Portuguese':locale==='pt'?'Pocket português':'Pocket portugués'});
const storage=p=>({es:'aedovox-pocket-v1',en:'aedovox-pocket-v1',pt:'aedovox-pocket-v1',ko:'voz-alta-modelo-v1'})[p]||'av-'+p;
const mb=n=>(n/1048576).toFixed(1)+' MiB';
const id=s=>document.getElementById('av-'+s);
let busy=false;
export async function packs(){
  if(busy)return;
  const usage=await navigator.storage?.estimate?.();
  id('usage').textContent=usage?'Espacio utilizado · '+mb(usage.usage)+' de '+mb(usage.quota):'Espacio no informado';
  const {files,version}=await (await fetch('/packs.json')).json();
  const list=id('packs');list.replaceChildren();
  for(const [p,label] of Object.entries(names)){
    const group=files.filter(f=>f.pack===p);
    const name=p==='base'?'av-base-'+version:storage(p);
    const c=await caches.open(name),keys=new Set((await c.keys()).map(k=>new URL(k.url).pathname));
    const missing=group.filter(f=>!keys.has(f.url));
    const done=!missing.length&&(p!=='base'||!!navigator.serviceWorker?.controller);
    const row=document.createElement('div'),btn=document.createElement('button');
    btn.className='btn';btn.disabled=done&&p==='base';
    btn.textContent=done?(p==='base'?'Listo':'Quitar'):'Descargar';
    btn.setAttribute('aria-label',window.VOZ_I18N.t(btn.textContent)+' · '+label);
    const info=document.createElement('span'),detail=document.createElement('small');
    const sum=files=>files.reduce((n,f)=>n+f.size,0);
    const profile=group.find(f=>f.url.endsWith('/aeda.bin'));
    const remaining=locale==='en'?'remaining':locale==='pt'?'restantes':'pendientes';
    info.textContent=label+' · '+mb(sum(group))+(done?' ✓':'');
    detail.textContent=[profile?'Aeda · '+profile.size/1024+' KiB':'',missing.length&&missing.length!==group.length?mb(sum(missing))+' '+remaining:''].filter(Boolean).join(' · ');
    if(detail.textContent)info.append(detail);
    row.append(info,btn);
    list.append(row);
    btn.onclick=async()=>{
      if(busy)return;
      busy=true;
      const status=id('progress');
      try{
        if(p==='base'){
          status.textContent='Preparando el lector…';
          const reg=await navigator.serviceWorker.register('/sw.js');
          const active=reg.installing||reg.waiting||reg.active;
          if(!active||active.state==='redundant')throw Error('No se pudo instalar el lector.');
          if(active.state!=='activated')await new Promise((resolve,reject)=>{
            active.onstatechange=()=>{if(active.state==='activated')resolve();if(active.state==='redundant')reject(Error('No se pudo preparar.'))};
          });
          await navigator.storage?.persist?.();
        }else if(done){
          if(!confirm('¿Quitar '+label+' de este dispositivo? Tus libros se conservan.'))return;
          for(const f of group)await c.delete(f.url);
        }else{
          let i=0;
          for(const f of missing){
            status.textContent=label+' · '+(++i)+' / '+missing.length;
            const r=await fetch(f.url);
            if(!r.ok)throw Error('No se pudo descargar '+f.url);
            await c.put(f.url,r);
          }
        }
        status.textContent=label+' · '+window.VOZ_I18N.t(done?'Quitar':'Listo');
      }catch(e){status.textContent=e.message}
      finally{busy=false;await packs()}
    };
  }
}

// A downloaded chapter must also reopen the reader, text tools and local database offline.
export async function ensureReader(){
 if(window.AV_DESKTOP)return;
 if(!('serviceWorker' in navigator)||!('caches' in window))throw Error('Este navegador no permite guardar el lector sin conexión.');
 if(!navigator.serviceWorker.controller){
  const reg=await navigator.serviceWorker.register('/sw.js');
  const worker=reg.installing||reg.waiting||reg.active;
  if(!worker)throw Error('No se pudo instalar el lector.');
  if(worker.state!=='activated')await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('No se pudo completar la instalación del lector.')),90000);
   worker.addEventListener('statechange',()=>{
    if(worker.state==='activated'||worker.state==='redundant'){
     clearTimeout(timer);
     if(worker.state==='activated')resolve();else reject(Error('Falló la instalación del lector.'));
    }
   });
  });
 }
 const {version,files}=await (await fetch('/packs.json')).json();
 const cache=await caches.open('av-base-'+version);
 const found=new Set((await cache.keys()).map(req=>new URL(req.url).pathname));
 const missing=files.filter(f=>f.pack==='base'&&!found.has(f.url));
 if(missing.length)await cache.addAll(missing.map(f=>f.url));
 await navigator.storage?.persist?.().catch(()=>{});
}
