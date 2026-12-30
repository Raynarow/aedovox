// Intercambio manual de progreso. Nunca incluye títulos, archivos, notas ni voces.
export async function sync({db,R,savePosition},status){
 if(R.book){status('Cerrá el libro del minirreproductor antes de sincronizar.');return}
 const options={types:[{description:'Progreso de Aedovox',accept:{'application/json':['.json']}}]};
 const first=confirm('Aceptar para crear un archivo de progreso nuevo. Cancelar para elegir uno existente. Solo se sincronizan posiciones de libros con el mismo identificador.');
 const handle=first?await window.showSaveFilePicker({...options,suggestedName:'progreso-aedovox.json'}):(await window.showOpenFilePicker(options))[0];
 const original=await handle.getFile();
 if(first&&original.size)throw Error('Para conservar el contenido elegí un archivo nuevo.');
 const data=first?{format:'Aedovox-position-1',items:[]}:JSON.parse(await original.text());
 if(data.format!=='Aedovox-position-1'||!Array.isArray(data.items))throw Error('No es un archivo de progreso.');
 const merged=new Map(data.items.map(r=>[r.id,r])),updates=[];
 for(const b of await db.books()){
  if(b.guide||b.temp)continue;
  const id=b.hash||b.id,remote=merged.get(id);
  if(remote&&Number.isSafeInteger(remote.time)&&remote.time>(b.lastOpenedAt||0)){
   const {page,s}=remote.pos||{};
   if(!Number.isSafeInteger(page)||!Number.isSafeInteger(s)||page<0||s<0||!(s<b.counts?.[page])||!Number.isFinite(remote.progress)||remote.progress<0||remote.progress>1)throw Error('Posición incompatible con la biblioteca. No se aplicaron cambios.');
   updates.push([b.id,{pos:{page,s},progress:remote.progress,lastOpenedAt:remote.time}]);
  }else merged.set(id,{id,time:b.lastOpenedAt||0,pos:b.pos,progress:b.progress||0});
 }
 if(!confirm('Se guardarán '+merged.size+' posiciones en el archivo y se actualizarán '+updates.length+' libros locales. ¿Continuar?'))return;
 if((await handle.getFile()).lastModified!==original.lastModified)throw Error('El archivo cambió. Volvé a sincronizar.');
 const out=await handle.createWritable();
 try{await out.write(JSON.stringify({format:data.format,items:[...merged.values()]}));await out.close()}catch(e){await out.abort().catch(()=>{});throw e}
 for(const [id,patch] of updates)await db.savePos({id,...patch});
 status('Progreso sincronizado.');
 if(updates.length)location.reload();
}
