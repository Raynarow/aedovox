const locale=document.documentElement.lang;
const names=locale==='en'?{base:'Reader and engines',es:'Pocket Spanish',en:'Pocket English',ko:'Kokoro · 3 languages',ocr:'Scans',books:'Classics'}:locale==='pt'?{base:'Leitor e motores',es:'Pocket espanhol',en:'Pocket inglês',ko:'Kokoro · 3 idiomas',ocr:'Digitalizações',books:'Clássicos'}:{base:'Lector y motores',es:'Pocket español',en:'Pocket inglés',ko:'Kokoro · 3 idiomas',ocr:'Escaneos',books:'Clásicos'};
Object.assign(names,{ar:'Piper · Daniela (AR)',pt:locale==='en'?'Pocket Portuguese':locale==='pt'?'Pocket português':'Pocket portugués'});
import {storage,ids,engine,identify,installFile,transfer} from './engines.js';
import {save} from './export.js';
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
  if(!window.AV_DESKTOP){
    portable(files);
    const cb=await import('./chatterbox.js'),done=await cb.installed();
    const row=document.createElement('div'),btn=document.createElement('button'),info=document.createElement('span');
    info.textContent='Chatterbox · '+cb.weight+(done?' ✓':'');
    btn.className='btn';btn.textContent=window.VOZ_I18N.t(done?'Quitar':'Descargar');
    row.append(info,btn);list.append(row);
    btn.onclick=async()=>{
      if(busy)return;
      busy=true;btn.disabled=true;
      const report=s=>id('progress').textContent=s;
      try{
        if(done){if(!confirm('¿Quitar Chatterbox?'))return;await cb.remove()}
        else if(!await cb.request(report))return;
        report('Chatterbox · '+window.VOZ_I18N.t(done?'Quitar':'Listo'));
      }catch(e){report(e.message)}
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

function portable(files){
 const panel=id('portable'),menu=id('engine'),out=id('engine-save'),input=id('engine-file'),pick=id('engine-open');
 const words={
  es:['Guardar o importar un motor','Para otro navegador o dispositivo. La importación guarda una copia en este navegador. No incluye tus voces personales.','Motor','Guardar archivo','Importar archivo','Importar','Listo'],
  en:['Save or import a voice engine','For a different browser or device. Importing stores a copy in this browser. Personal voices are not included.','Voice engine','Save file','Import file','Import','Done'],
  pt:['Salvar ou importar um motor','Para outro navegador ou dispositivo. A importação salva uma cópia neste navegador. Não inclui suas vozes pessoais.','Motor','Salvar arquivo','Importar arquivo','Importar','Pronto']
 }[locale]||null;
 if(!words)return;
 panel.hidden=false;
 panel.querySelector('summary').textContent=words[0];
 id('engine-help').textContent=words[1];
 menu.setAttribute('aria-label',words[2]);out.textContent=words[3];pick.textContent=words[4];
 const label=p=>p.id==='cb'?'Chatterbox · '+(p.size/1e9).toFixed(2)+' GB':names[p.id]+' · '+mb(p.size);
 if(!menu.options.length)for(const k of ids)menu.add(new Option(label(engine(k,files)),k));
 const report=s=>id('progress').textContent=s;
 async function run(task){
  if(busy)return;
  busy=out.disabled=pick.disabled=menu.disabled=true;
  try{await task()}
  catch(e){report(e.name==='AbortError'?'':e.message)}
  finally{busy=out.disabled=pick.disabled=menu.disabled=false;input.value='';await packs()}
 }
 out.onclick=()=>run(async()=>{
  const pack=engine(menu.value,files),name='Aedovox-'+(pack.id==='cb'?'Chatterbox':pack.id==='ar'?'Daniela':pack.id==='ko'?'Kokoro':'Pocket-'+pack.id)+'.avmotor';
  const sink=window.showSaveFilePicker?await (await window.showSaveFilePicker({suggestedName:name})).createWritable():null;
  const buffers=[];
  try{
   report(label(pack)+' · 0 %');
   await transfer(pack,s=>report(label(pack)+' · '+s),chunk=>sink?sink.write(chunk):buffers.push(chunk));
   if(sink)await sink.close();else save(name,new Blob(buffers,{type:'application/octet-stream'}));
   report(name+' · '+words[6]);
  }catch(e){await sink?.abort().catch(()=>{});throw e}
 });
 pick.onclick=()=>input.click();
 input.onchange=()=>run(async()=>{
  const file=input.files[0];if(!file)return;
  const pack=await identify(file,files);
  if(!confirm(words[5]+' · '+label(pack)+'?'))return;
  report(label(pack)+' · 0 %');
  await installFile(file,pack,s=>report(label(pack)+' · '+s));
  await ensureReader();
  report(label(pack)+' · '+words[6]);
 });
}
